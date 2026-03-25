import { NextRequest, NextResponse } from 'next/server'
import { supabaseAdmin, getShelf, getCurrentAssignment, mateOf } from '@/lib/supabase'
import { getMemberByEmail, isActiveMember } from '@/lib/neon'
import { sendClaimConfirmation } from '@/lib/email'
import { logChange } from '@/lib/changelog'

export async function POST(req: NextRequest) {
  const { slotId, name, email, phone_last4, claimFull, neonAccountId } = await req.json()

  // Basic validation
  if (!slotId || !name || !email || !/^\d{4}$/.test(phone_last4)) {
    return NextResponse.json({ error: 'Missing or invalid fields.' }, { status: 400 })
  }

  // Re-verify membership server-side (don't trust client)
  const member = await getMemberByEmail(email.trim().toLowerCase())
  if (!isActiveMember(member)) {
    return NextResponse.json({ error: 'Active membership required.' }, { status: 403 })
  }

  const db = supabaseAdmin()

  // Verify shelf exists
  const shelf = await getShelf(slotId)
  if (!shelf) {
    return NextResponse.json({ error: `Shelf "${slotId}" does not exist.` }, { status: 404 })
  }

  // Check shelf is free
  const existing = await getCurrentAssignment(slotId)
  if (existing) {
    return NextResponse.json({ error: 'This shelf was just taken. Please try another.' }, { status: 409 })
  }

  const mate = claimFull ? mateOf(slotId) : null

  // If claiming full, check mate is free too
  if (mate) {
    const mateExisting = await getCurrentAssignment(mate)
    if (mateExisting) {
      return NextResponse.json({ error: 'The paired half-shelf was just taken. Please try another.' }, { status: 409 })
    }
  }

  // Write assignment(s)
  const rows = [
    { slot_id: slotId, member_name: name, member_email: email, phone_last4, neon_account_id: neonAccountId ?? null },
    ...(mate ? [{ slot_id: mate, member_name: name, member_email: email, phone_last4, neon_account_id: neonAccountId ?? null }] : []),
  ]

  const { error } = await db.from('assignments').insert(rows)
  if (error) {
    console.error('claim insert error:', error)
    return NextResponse.json({ error: 'Database error. Please try again.' }, { status: 500 })
  }

  // Send confirmation email (non-blocking)
  sendClaimConfirmation({ to: email, name, slotId, mate: mate ?? undefined }).catch(console.error)

  logChange({
    action: 'assign',
    actor: email.trim().toLowerCase(),
    slotId: rows.map(r => r.slot_id).join(', '),
    memberName: name,
    memberEmail: email,
    details: { slots: rows.map(r => r.slot_id), source: 'member' },
  }).catch(() => {})

  return NextResponse.json({ success: true, slotId, mate })
}
