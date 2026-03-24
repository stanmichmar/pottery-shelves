import { NextResponse } from 'next/server'
import { supabaseAdmin } from '@/lib/supabase'
import { getMemberByEmail } from '@/lib/neon'
import { sendAuditReport } from '@/lib/email'
import type { Assignment } from '@/lib/supabase'

function buildCsv(rows: {
  unit: string; slot_id: string; type: string; status: string
  member_name: string; membership: string; email: string; since: string
}[]): string {
  const headers = ['Unit', 'Shelf', 'Type', 'Status', 'Member', 'Membership', 'Email', 'Since']
  const escape = (v: string) => `"${v.replace(/"/g, '""')}"`
  return [
    headers.join(','),
    ...rows.map(r =>
      [r.unit, r.slot_id, r.type, r.status, r.member_name, r.membership, r.email, r.since]
        .map(escape).join(',')
    ),
  ].join('\r\n')
}

export async function POST() {
  const db = supabaseAdmin()

  // Load settings
  const { data: settings } = await db.from('app_settings').select('*').eq('id', 1).single()

  // Get all current (non-vacated) assignments
  const { data: current, error } = await db
    .from('current_assignments')
    .select('id, member_email, member_name')

  if (error) return NextResponse.json({ error: 'Database error.' }, { status: 500 })
  if (!current?.length) return NextResponse.json({ checked: 0, results: [] })

  // Deduplicate by email — one Neon call per unique member
  const byEmail = new Map<string, Assignment['id'][]>()
  for (const row of current) {
    const ids = byEmail.get(row.member_email) ?? []
    ids.push(row.id)
    byEmail.set(row.member_email, ids)
  }

  // Check each unique email against Neon in parallel
  const results: { email: string; name: string; status: string }[] = []

  await Promise.allSettled(
    Array.from(byEmail.entries()).map(async ([email, ids]) => {
      const member = await getMemberByEmail(email)
      const status = member?.membershipStatus ?? 'Unknown'
      await db.from('assignments').update({ neon_membership_status: status }).in('id', ids)
      const name = current.find(r => r.member_email === email)?.member_name ?? ''
      results.push({ email, name, status })
    })
  )

  results.sort((a, b) => a.email.localeCompare(b.email))

  // Update last_audit_at
  await db.from('app_settings').update({ last_audit_at: new Date().toISOString() }).eq('id', 1)

  // Send report if auto_email is enabled in settings
  if (settings?.audit_auto_email) {
    const recipients: string[] = Array.isArray(settings.audit_recipients) ? settings.audit_recipients : []
    if (recipients.length) {
      const { data: allShelves } = await db.from('shelves').select('*').order('slot_id')
      const { data: allAssignments } = await db.from('current_assignments').select('*')

      if (allShelves && allAssignments) {
        const assignMap = new Map<string, typeof allAssignments[0]>()
        for (const a of allAssignments) assignMap.set(a.slot_id, a)

        const csvRows = allShelves.map(shelf => {
          const a = assignMap.get(shelf.slot_id)
          return {
            unit: shelf.unit, slot_id: shelf.slot_id, type: shelf.type,
            status: a ? 'Taken' : 'Free', member_name: a?.member_name ?? '',
            membership: a?.neon_membership_status ?? '', email: a?.member_email ?? '',
            since: a?.claimed_at ? new Date(a.claimed_at).toLocaleDateString('en-US') : '',
          }
        })

        const date = new Date().toISOString().slice(0, 10)
        sendAuditReport({
          csvContent: buildCsv(csvRows),
          checked: results.length,
          active: results.filter(r => r.status === 'Active').length,
          date,
          recipients,
        }).catch(() => {/* silent */})
      }
    }
  }

  return NextResponse.json({
    checked: results.length,
    active: results.filter(r => r.status === 'Active').length,
    results,
  })
}
