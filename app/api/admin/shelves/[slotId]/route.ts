import { NextResponse } from 'next/server'
import { supabaseAdmin } from '@/lib/supabase'

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ slotId: string }> }
) {
  const { slotId } = await params
  const { label } = await request.json() as { label: string | null }
  const db = supabaseAdmin()

  const { error } = await db
    .from('shelves')
    .update({ label: label || null })
    .eq('slot_id', slotId)

  if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  return NextResponse.json({ ok: true })
}
