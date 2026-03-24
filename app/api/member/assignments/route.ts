import { NextRequest, NextResponse } from 'next/server'
import { supabaseAdmin } from '@/lib/supabase'

export async function GET(req: NextRequest) {
  const email = req.nextUrl.searchParams.get('email')
  if (!email) return NextResponse.json({ error: 'Email required.' }, { status: 400 })

  const db = supabaseAdmin()
  const { data, error } = await db
    .from('assignments')
    .select('id, slot_id, member_name, member_email, claimed_at')
    .eq('member_email', email.trim().toLowerCase())
    .is('vacated_at', null)
    .order('claimed_at', { ascending: false })

  if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  return NextResponse.json(data ?? [])
}
