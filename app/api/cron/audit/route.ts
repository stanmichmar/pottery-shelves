import { NextResponse } from 'next/server'
import { supabaseAdmin } from '@/lib/supabase'
import { getMemberByEmail } from '@/lib/neon'
import { sendAuditReport, sendExportReport } from '@/lib/email'
import type { Assignment } from '@/lib/supabase'

const DAYS = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday']

function shouldRunToday(
  frequency: string,
  dayOfWeek: string,
  dayOfMonth: number,
  lastRanAt: string | null,
): boolean {
  const now = new Date()
  if (lastRanAt) {
    const daysSince = (now.getTime() - new Date(lastRanAt).getTime()) / 86_400_000
    if (daysSince < 0.9) return false // already ran today
  }
  if (frequency === 'daily') return true
  if (frequency === 'weekly') return DAYS[now.getDay()] === (dayOfWeek ?? 'monday').toLowerCase()
  if (frequency === 'monthly') return now.getDate() === (dayOfMonth ?? 1)
  return false
}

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

async function buildCsvRows(db: ReturnType<typeof supabaseAdmin>) {
  const { data: allShelves } = await db.from('shelves').select('*').order('slot_id')
  const { data: allAssignments } = await db.from('current_assignments').select('*')
  if (!allShelves || !allAssignments) return null
  const assignMap = new Map<string, typeof allAssignments[0]>()
  for (const a of allAssignments) assignMap.set(a.slot_id, a)
  return allShelves.map(shelf => {
    const a = assignMap.get(shelf.slot_id)
    return {
      unit: shelf.unit, slot_id: shelf.slot_id, type: shelf.type,
      status: a ? 'Taken' : 'Free', member_name: a?.member_name ?? '',
      membership: a?.neon_membership_status ?? '', email: a?.member_email ?? '',
      since: a?.claimed_at ? new Date(a.claimed_at).toLocaleDateString('en-US') : '',
    }
  })
}

// Called by Vercel Cron daily — checks DB settings to decide what to run
export async function GET(request: Request) {
  const authHeader = request.headers.get('authorization')
  if (process.env.CRON_SECRET && authHeader !== `Bearer ${process.env.CRON_SECRET}`) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  const db = supabaseAdmin()
  const { data: settings } = await db.from('app_settings').select('*').eq('id', 1).single()

  const now = new Date()
  const date = now.toISOString().slice(0, 10)
  const ran: string[] = []

  // ── Audit ──────────────────────────────────────────────────────────────────
  if (
    settings?.audit_auto_run &&
    shouldRunToday(settings.audit_frequency, settings.audit_day_of_week, settings.audit_day_of_month, settings.last_audit_at)
  ) {
    const { data: current, error } = await db
      .from('current_assignments')
      .select('id, member_email, member_name')

    if (!error) {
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

      await db.from('app_settings').update({ last_audit_at: now.toISOString() }).eq('id', 1)

      if (settings.audit_auto_email) {
        const recipients: string[] = Array.isArray(settings.audit_recipients) ? settings.audit_recipients : []
        if (recipients.length) {
          const csvRows = await buildCsvRows(db)
          if (csvRows) {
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

      ran.push('audit')
    }
  }

  // ── Export ─────────────────────────────────────────────────────────────────
  if (
    settings?.export_auto_email &&
    shouldRunToday(settings.export_frequency, settings.export_day_of_week, settings.export_day_of_month, settings.last_export_at)
  ) {
    const recipients: string[] = Array.isArray(settings.export_recipients) ? settings.export_recipients : []
    if (recipients.length) {
      const csvRows = await buildCsvRows(db)
      if (csvRows) {
        await sendExportReport({ csvContent: buildCsv(csvRows), date, recipients }).catch(() => {/* silent */})
        await db.from('app_settings').update({ last_export_at: now.toISOString() }).eq('id', 1)
        ran.push('export')
      }
    }
  }

  return NextResponse.json(ran.length ? { ran } : { skipped: 'nothing scheduled for today' })
}
