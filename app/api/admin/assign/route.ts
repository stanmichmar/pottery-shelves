import { NextResponse } from 'next/server'
import { supabaseAdmin } from '@/lib/supabase'
import { mateOf } from '@/lib/utils'
import { getActorEmail, logChange } from '@/lib/changelog'

export async function POST(request: Request) {
  const { slotId, memberName, memberEmail, phoneLast4, memberType, claimFull } = await request.json() as {
    slotId: string; memberName: string; memberEmail: string; phoneLast4: string
    memberType?: 'standard' | 'volunteer' | 'comped'
    claimFull?: boolean
  }

  if (!slotId || !memberName || !memberEmail || !phoneLast4) {
    return NextResponse.json({ error: 'All fields are required.' }, { status: 400 })
  }

  const [db, actor] = [supabaseAdmin(), await getActorEmail()]
  const now = new Date().toISOString()

  // Ensure primary shelf is free and not on hold
  const { data: shelf } = await db.from('shelves').select('on_hold').eq('slot_id', slotId).maybeSingle()
  if (shelf?.on_hold) return NextResponse.json({ error: 'Shelf is on hold.' }, { status: 409 })

  const { data: existing } = await db
    .from('current_assignments')
    .select('id')
    .eq('slot_id', slotId)
    .maybeSingle()

  if (existing) return NextResponse.json({ error: 'Shelf is already taken.' }, { status: 409 })

  const slotsToAssign = [slotId]

  if (claimFull) {
    const mate = mateOf(slotId)
    if (!mate) return NextResponse.json({ error: 'Cannot claim full shelf: slot is not a half-shelf.' }, { status: 400 })
    const { data: mateShelf } = await db.from('shelves').select('on_hold').eq('slot_id', mate).maybeSingle()
    if (mateShelf?.on_hold) return NextResponse.json({ error: 'Adjacent shelf is on hold.' }, { status: 409 })
    const { data: mateExisting } = await db
      .from('current_assignments')
      .select('id')
      .eq('slot_id', mate)
      .maybeSingle()
    if (mateExisting) return NextResponse.json({ error: 'Adjacent shelf is already taken.' }, { status: 409 })
    slotsToAssign.push(mate)
  }

  const record = { member_name: memberName, member_email: memberEmail, phone_last4: phoneLast4, member_type: memberType ?? 'standard', claimed_at: now }
  const { error } = await db.from('assignments').insert(slotsToAssign.map(s => ({ ...record, slot_id: s })))

  if (error) return NextResponse.json({ error: error.message }, { status: 500 })

  logChange({
    action: 'assign',
    actor,
    slotId: slotsToAssign.join(', '),
    memberName,
    memberEmail,
    details: { slots: slotsToAssign, memberType: memberType ?? 'standard' },
  }).catch(() => {})

  return NextResponse.json({ ok: true })
}
