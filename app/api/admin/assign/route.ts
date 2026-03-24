import { NextResponse } from 'next/server'
import { supabaseAdmin } from '@/lib/supabase'

export async function POST(request: Request) {
  const { slotId, memberName, memberEmail, phoneLast4, memberType } = await request.json() as {
    slotId: string; memberName: string; memberEmail: string; phoneLast4: string
    memberType?: 'standard' | 'volunteer' | 'comped'
  }

  if (!slotId || !memberName || !memberEmail || !phoneLast4) {
    return NextResponse.json({ error: 'All fields are required.' }, { status: 400 })
  }

  const db = supabaseAdmin()

  // Ensure shelf is currently free
  const { data: existing } = await db
    .from('current_assignments')
    .select('id')
    .eq('slot_id', slotId)
    .maybeSingle()

  if (existing) return NextResponse.json({ error: 'Shelf is already taken.' }, { status: 409 })

  const { error } = await db.from('assignments').insert({
    slot_id: slotId,
    member_name: memberName,
    member_email: memberEmail,
    phone_last4: phoneLast4,
    member_type: memberType ?? 'standard',
  })

  if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  return NextResponse.json({ ok: true })
}
