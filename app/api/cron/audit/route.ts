import { NextResponse } from 'next/server'
import { supabaseAdmin } from '@/lib/supabase'
import { getMemberByEmail } from '@/lib/neon'
import { sendAuditReport } from '@/lib/email'
import type { Assignment } from '@/lib/supabase'

// Called by Vercel Cron daily — checks DB settings to decide whether to run
export async function GET(request: Request) {
  const authHeader = request.headers.get('authorization')
  if (process.env.CRON_SECRET && authHeader !== `Bearer ${process.env.CRON_SECRET}`) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  const db = supabaseAdmin()
  const { data: settings } = await db.from('app_settings').select('*').eq('id', 1).single()
  if (!settings?.audit_auto_run) return NextResponse.json({ skipped: 'auto_run disabled' })

  // Frequency check
  if (settings.last_audit_at) {
    const daysSince = (Date.now() - new Date(settings.last_audit_at).getTime()) / 86_400_000
    const minDays = settings.audit_frequency === 'daily' ? 1 : settings.audit_frequency === 'weekly' ? 7 : 30
    if (daysSince < minDays * 0.9) {
      return NextResponse.json({ skipped: 'frequency not reached', daysSince: daysSince.toFixed(1) })
    }
  }

  // Run audit
  const { data: current, error } = await db
    .from('current_assignments')
    .select('id, member_email, member_name')

  if (error) return NextResponse.json({ error: 'Database error.' }, { status: 500 })

  const byEmail = new Map<string, Assignment['id'][]>()
  for (const row of (current ?? [])) {
    const ids = byEmail.get(row.member_email) ?? []
    ids.push(row.id)
    byEmail.set(row.member_email, ids)
  }

  const results: { email: string; name: string; status: string }[] = []
  await Promise.allSettled(
    Array.from(byEmail.entries()).map(async ([email, ids]) => {
      const member = await getMemberByEmail(email)
      const status = member?.membershipStatus ?? 'Unknown'
      await db.from('assignments').update({ neon_membership_status: status }).in('id', ids)
      const name = (current ?? []).find(r => r.member_email === email)?.member_name ?? ''
      results.push({ email, name, status })
    })
  )

  const now = new Date()
  await db.from('app_settings').update({ last_audit_at: now.toISOString() }).eq('id', 1)

  // Email report if enabled
  if (settings.audit_auto_email) {
    const recipients: string[] = Array.isArray(settings.audit_recipients) ? settings.audit_recipients : []
    if (recipients.length) {
      const { data: allShelves } = await db.from('shelves').select('*').order('slot_id')
      const { data: allAssignments } = await db.from('current_assignments').select('*')

      if (allShelves && allAssignments) {
        const assignMap = new Map<string, typeof allAssignments[0]>()
        for (const a of allAssignments) assignMap.set(a.slot_id, a)

        const escape = (v: string) => `"${v.replace(/"/g, '""')}"`
        const headers = ['Unit', 'Shelf', 'Type', 'Status', 'Member', 'Membership', 'Email', 'Since']
        const csvRows = allShelves.map(shelf => {
          const a = assignMap.get(shelf.slot_id)
          return [
            shelf.unit, shelf.slot_id, shelf.type,
            a ? 'Taken' : 'Free', a?.member_name ?? '',
            a?.neon_membership_status ?? '', a?.member_email ?? '',
            a?.claimed_at ? new Date(a.claimed_at).toLocaleDateString('en-US') : '',
          ]
        })
        const csv = [headers.join(','), ...csvRows.map(r => r.map(escape).join(','))].join('\r\n')

        await sendAuditReport({
          csvContent: csv,
          checked: results.length,
          active: results.filter(r => r.status === 'Active').length,
          date: now.toISOString().slice(0, 10),
          recipients,
        }).catch(() => {/* silent */})
      }
    }
  }

  return NextResponse.json({
    checked: results.length,
    active: results.filter(r => r.status === 'Active').length,
  })
}
