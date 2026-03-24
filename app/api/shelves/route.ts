import { NextResponse } from 'next/server'
import { supabaseAdmin } from '@/lib/supabase'

export async function GET() {
  const db = supabaseAdmin()

  const [{ data: shelves }, { data: assignments }] = await Promise.all([
    db.from('shelves').select('slot_id, unit, type, unit_type, on_hold').eq('unit_type', 'member'),
    db.from('assignments').select('slot_id').is('vacated_at', null),
  ])

  const takenSlots = [
    ...(assignments ?? []).map(a => a.slot_id),
    ...(shelves ?? []).filter(s => s.on_hold).map(s => s.slot_id),
  ]

  return NextResponse.json({
    shelves: shelves ?? [],
    takenSlots,
  })
}
