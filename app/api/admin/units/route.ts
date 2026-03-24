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

  // Member shelves: 1–2 letters only. Ops shelves: 2–4 alphanumeric (e.g. KO1, SO1)
  const memberPattern = /^[A-Z]{1,2}$/
  const opsPattern = /^[A-Z0-9]{2,4}$/
  const valid = unit_type === 'ops' ? opsPattern.test(u) : memberPattern.test(u)
  if (!u || !valid) {
    const hint = unit_type === 'ops'
      ? '2–4 letters/numbers (e.g. KO1, SO1, K1)'
      : '1–2 letters (e.g. A, AA, BA)'
    return NextResponse.json({ error: `Unit label must be ${hint}.` }, { status: 400 })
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
