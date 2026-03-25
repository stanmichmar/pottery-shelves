import { NextRequest, NextResponse } from 'next/server'
import { supabaseAdmin, getCurrentAssignment, mateOf } from '@/lib/supabase'
import { sendVacateConfirmation } from '@/lib/email'
import { logChange } from '@/lib/changelog'

export async function POST(req: NextRequest) {
  const { slotId, pin } = await req.json()
  if (!slotId || !pin) {
    return NextResponse.json({ error: 'Missing slot or PIN.' }, { status: 400 })
  }

  const db = supabaseAdmin()
  const assignment = await getCurrentAssignment(slotId)

  if (!assignment) {
    return NextResponse.json({ error: 'This shelf is already free.' }, { status: 400 })
  }

  const isAdmin  = pin === process.env.ADMIN_PIN
  const isSelf   = assignment.phone_last4 === pin

  if (!isAdmin && !isSelf) {
    return NextResponse.json({ error: 'Incorrect PIN.' }, { status: 403 })
  }

  const vacatedBy = isAdmin ? 'admin' : 'member'
  const now = new Date().toISOString()

  // Check for a linked mate (paired full-shelf claim)
  const mate = mateOf(slotId)
  const mateAssignment = mate ? await getCurrentAssignment(mate) : null
  const isLinkedPair = mateAssignment &&
    mateAssignment.member_email === assignment.member_email &&
    Math.abs(new Date(mateAssignment.claimed_at).getTime() - new Date(assignment.claimed_at).getTime()) <= 120_000

  // Vacate the slot(s)
  const idsToVacate = [assignment.id, ...(isLinkedPair ? [mateAssignment!.id] : [])]
  const { error } = await db
    .from('assignments')
    .update({ vacated_at: now, vacated_by: vacatedBy })
    .in('id', idsToVacate)

  if (error) {
    console.error('vacate error:', error)
    return NextResponse.json({ error: 'Database error. Please try again.' }, { status: 500 })
  }

  // Send confirmation email (non-blocking)
  sendVacateConfirmation({
    to: assignment.member_email,
    name: assignment.member_name,
    slotId,
  }).catch(console.error)

  logChange({
    action: 'remove',
    actor: isAdmin ? 'admin' : assignment.member_email,
    slotId: idsToVacate.length > 1 ? `${slotId} + ${mate}` : slotId,
    memberName: assignment.member_name,
    memberEmail: assignment.member_email,
    details: { source: vacatedBy, slots: idsToVacate },
  }).catch(() => {})

  return NextResponse.json({
    success: true,
    slotId,
    mate: isLinkedPair ? mate : null,
  })
}
