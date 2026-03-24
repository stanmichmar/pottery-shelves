import { NextResponse } from 'next/server'
import { supabaseAdmin } from '@/lib/supabase'

const ALLOWED: Record<string, true> = {
  member_name: true,
  member_email: true,
  neon_membership_status: true,
  member_type: true,
}

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params
  const { field, value } = await request.json() as { field: string; value: string }

  if (!ALLOWED[field]) return NextResponse.json({ error: 'Invalid field.' }, { status: 400 })

  const db = supabaseAdmin()
  const { error } = await db
    .from('assignments')
    .update({ [field]: value })
    .eq('id', id)
    .is('vacated_at', null)

  if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  return NextResponse.json({ ok: true })
}
