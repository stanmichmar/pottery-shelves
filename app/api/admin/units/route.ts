import { NextResponse } from 'next/server'
import { supabaseAdmin } from '@/lib/supabase'

export async function POST(request: Request) {
  const db = supabaseAdmin()
  const { unit, unit_type = 'member', rows } = await request.json() as {
    unit: string
    unit_type?: 'member' | 'ops'
    rows: Array<{ row: number; type: 'half' | 'full' }>
  }

  const u = unit?.toUpperCase().trim()
  if (!u || !/^[A-Z]{1,2}$/.test(u)) {
    return NextResponse.json({ error: 'Unit label must be 1–2 letters (e.g. A, AA, BA).' }, { status: 400 })
  }

  // Check it's not already taken
  const { data: existing } = await db.from('shelves').select('unit').eq('unit', u).limit(1)
  if (existing?.length) {
    return NextResponse.json({ error: `Unit ${u} already exists.` }, { status: 409 })
  }

  const shelves = []
  for (const { row, type } of rows) {
    if (type === 'half') {
      shelves.push({ slot_id: `${u}.${row}.L`, unit: u, type: 'half', unit_type })
      shelves.push({ slot_id: `${u}.${row}.R`, unit: u, type: 'half', unit_type })
    } else {
      shelves.push({ slot_id: `${u}.${row}.F`, unit: u, type: 'full', unit_type })
    }
  }

  const { error } = await db.from('shelves').insert(shelves)
  if (error) return NextResponse.json({ error: error.message }, { status: 500 })

  return NextResponse.json({ unit: u, created: shelves.length })
}
