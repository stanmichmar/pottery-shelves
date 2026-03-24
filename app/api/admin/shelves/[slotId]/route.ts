import { NextResponse } from 'next/server'
import { supabaseAdmin } from '@/lib/supabase'

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ slotId: string }> }
) {
  const { slotId } = await params
  const body = await request.json() as { label?: string | null; on_hold?: boolean }
  const db = supabaseAdmin()

  const update: Record<string, unknown> = {}
  if ('label' in body) update.label = body.label || null
  if ('on_hold' in body) update.on_hold = !!body.on_hold

  const { error } = await db
    .from('shelves')
    .update(update)
    .eq('slot_id', slotId)

  if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  return NextResponse.json({ ok: true })
}
