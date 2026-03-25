import { NextResponse } from 'next/server'
import { supabaseAdmin } from '@/lib/supabase'
import { sendVacateConfirmation } from '@/lib/email'
import { getActorEmail, logChange } from '@/lib/changelog'

export async function POST(
  _req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params
  const [db, actor] = [supabaseAdmin(), await getActorEmail()]

  // Fetch assignment before vacating so we can email the member
  const { data: assignment } = await db
    .from('current_assignments')
    .select('member_name, member_email, slot_id')
    .eq('id', id)
    .maybeSingle()

  const { error } = await db
    .from('assignments')
    .update({ vacated_at: new Date().toISOString(), vacated_by: 'admin' })
    .eq('id', id)

  if (error) return NextResponse.json({ error: error.message }, { status: 500 })

  if (assignment) {
    logChange({ action: 'remove', actor, slotId: assignment.slot_id, memberName: assignment.member_name, memberEmail: assignment.member_email }).catch(() => {})
    sendVacateConfirmation({
      to: assignment.member_email,
      name: assignment.member_name,
      slotId: assignment.slot_id,
    }).catch(console.error)
  }

  return NextResponse.json({ ok: true })
}
