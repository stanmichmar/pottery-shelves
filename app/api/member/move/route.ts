import { NextRequest, NextResponse } from 'next/server'
import { supabaseAdmin, getCurrentAssignment, getShelf, mateOf } from '@/lib/supabase'
import { sendClaimConfirmation } from '@/lib/email'
import { logChange } from '@/lib/changelog'

export async function POST(req: NextRequest) {
  const { fromSlotId, toSlotId, claimFull, pin } = await req.json()

  if (!fromSlotId || !toSlotId || !pin) {
    return NextResponse.json({ error: 'Missing required fields.' }, { status: 400 })
  }

  const db = supabaseAdmin()

  // Verify current assignment and PIN
  const fromAssignment = await getCurrentAssignment(fromSlotId)
  if (!fromAssignment) {
    return NextResponse.json({ error: 'No active assignment found for that shelf.' }, { status: 400 })
  }

  const isAdmin = pin === process.env.ADMIN_PIN
  const isSelf = fromAssignment.phone_last4 === pin
  if (!isAdmin && !isSelf) {
    return NextResponse.json({ error: 'Incorrect PIN.' }, { status: 403 })
  }

  // Verify target shelf exists and is free
  const toShelf = await getShelf(toSlotId)
  if (!toShelf) {
    return NextResponse.json({ error: 'Target shelf not found.' }, { status: 400 })
  }
  const existing = await getCurrentAssignment(toSlotId)
  if (existing) {
    return NextResponse.json({ error: 'That shelf is already taken.' }, { status: 409 })
  }

  const now = new Date().toISOString()

  // Check if FROM shelf has a linked mate (full-shelf pair)
  const fromMateId = mateOf(fromSlotId)
  const fromMateAssignment = fromMateId ? await getCurrentAssignment(fromMateId) : null
  const isLinkedPair =
    fromMateAssignment &&
    fromMateAssignment.member_email === fromAssignment.member_email &&
    Math.abs(
      new Date(fromMateAssignment.claimed_at).getTime() - new Date(fromAssignment.claimed_at).getTime()
    ) <= 120_000

  const idsToVacate = [fromAssignment.id, ...(isLinkedPair ? [fromMateAssignment!.id] : [])]

  // Vacate old shelf(ves)
  const { error: vacateError } = await db
    .from('assignments')
    .update({ vacated_at: now, vacated_by: 'member' })
    .in('id', idsToVacate)

  if (vacateError) {
    return NextResponse.json({ error: 'Database error during vacate.' }, { status: 500 })
  }

  // Determine new slots to claim
  const slotsToAssign: string[] = [toSlotId]
  let mate: string | null = null
  if (claimFull) {
    const parts = toSlotId.split('.')
    const mateSide = parts[2] === 'L' ? 'R' : 'L'
    mate = `${parts[0]}.${parts[1]}.${mateSide}`
    const mateExisting = await getCurrentAssignment(mate)
    if (mateExisting) {
      // Mate is taken — roll back vacate as best we can
      await db
        .from('assignments')
        .update({ vacated_at: null, vacated_by: null })
        .in('id', idsToVacate)
      return NextResponse.json({ error: 'The adjacent shelf is no longer available. Please choose another.' }, { status: 409 })
    }
    slotsToAssign.push(mate)
  }

  // Claim new shelf(ves)
  const newAssignments = slotsToAssign.map(slotId => ({
    slot_id: slotId,
    member_name: fromAssignment.member_name,
    member_email: fromAssignment.member_email,
    phone_last4: fromAssignment.phone_last4,
    neon_account_id: fromAssignment.neon_account_id,
    neon_membership_status: fromAssignment.neon_membership_status,
    member_type: fromAssignment.member_type,
    claimed_at: now,
  }))

  const { error: claimError } = await db.from('assignments').insert(newAssignments)

  if (claimError) {
    return NextResponse.json({ error: 'Database error during claim.' }, { status: 500 })
  }

  // Send confirmation email (non-blocking)
  sendClaimConfirmation({
    to: fromAssignment.member_email,
    name: fromAssignment.member_name,
    slotId: toSlotId,
    mate: mate ?? undefined,
  }).catch(console.error)

  logChange({
    action: 'move',
    actor: fromAssignment.member_email,
    slotId: slotsToAssign.join(', '),
    memberName: fromAssignment.member_name,
    memberEmail: fromAssignment.member_email,
    details: { from: fromSlotId, to: slotsToAssign, source: 'member' },
  }).catch(() => {})

  return NextResponse.json({ success: true, fromSlotId, toSlotId, mate })
}
