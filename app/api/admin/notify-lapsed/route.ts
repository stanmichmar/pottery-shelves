import { NextResponse } from 'next/server'
import { supabaseAdmin } from '@/lib/supabase'
import { sendLapsedWarning } from '@/lib/email'

export async function POST(request: Request) {
  const { assignmentId } = await request.json() as { assignmentId: string }
  if (!assignmentId) return NextResponse.json({ error: 'Missing assignmentId.' }, { status: 400 })

  const db = supabaseAdmin()
  const { data, error } = await db
    .from('current_assignments')
    .select('member_name, member_email, slot_id, neon_membership_status')
    .eq('id', assignmentId)
    .single()

  if (error || !data) return NextResponse.json({ error: 'Assignment not found.' }, { status: 404 })
  if (data.neon_membership_status !== 'Lapsed') {
    return NextResponse.json({ error: 'Member is not lapsed.' }, { status: 400 })
  }

  await sendLapsedWarning({ to: data.member_email, name: data.member_name, slotId: data.slot_id })

  return NextResponse.json({ ok: true })
}
