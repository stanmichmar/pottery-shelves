import { NextResponse } from 'next/server'
import { supabaseAdmin } from '@/lib/supabase'

export async function PATCH(
  req: Request,
  { params }: { params: Promise<{ unit: string }> }
) {
  const { unit } = await params
  const u = unit.toUpperCase()
  const { newLetter } = await req.json() as { newLetter: string }
  const newU = newLetter.toUpperCase().trim()

  if (!/^[A-Z]{1,2}$/.test(newU)) {
    return NextResponse.json({ error: 'Unit label must be 1–2 letters (e.g. A, AA, BA).' }, { status: 400 })
  }
  if (newU === u) return NextResponse.json({ ok: true })

  const db = supabaseAdmin()

  // Check new letter isn't already in use
  const { data: existing } = await db.from('shelves').select('slot_id').eq('unit', newU).limit(1)
  if (existing?.length) {
    return NextResponse.json({ error: `Unit ${newU} already exists.` }, { status: 409 })
  }

  // Fetch all shelves for this unit and rename each one
  // ON UPDATE CASCADE (migration 003) ensures assignments follow automatically
  const { data: unitShelves, error: fetchErr } = await db
    .from('shelves').select('slot_id, type, created_at').eq('unit', u)
  if (fetchErr || !unitShelves?.length) {
    return NextResponse.json({ error: 'Unit not found.' }, { status: 404 })
  }

  for (const shelf of unitShelves) {
    const newSlotId = shelf.slot_id.replace(`${u}.`, `${newU}.`)
    const { error } = await db
      .from('shelves')
      .update({ slot_id: newSlotId, unit: newU })
      .eq('slot_id', shelf.slot_id)
    if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  }

  return NextResponse.json({ ok: true, newUnit: newU })
}

export async function DELETE(
  _req: Request,
  { params }: { params: Promise<{ unit: string }> }
) {
  const db = supabaseAdmin()
  const { unit } = await params
  const u = unit.toUpperCase()

  const { data: active } = await db
    .from('current_assignments')
    .select('id')
    .like('slot_id', `${u}.%`)

  if (active?.length) {
    return NextResponse.json(
      { error: `Unit ${u} has ${active.length} active assignment(s). Vacate all shelves first.` },
      { status: 409 }
    )
  }

  const { error } = await db.from('shelves').delete().eq('unit', u)
  if (error) return NextResponse.json({ error: error.message }, { status: 500 })

  return NextResponse.json({ ok: true })
}
