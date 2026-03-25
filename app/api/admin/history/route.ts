import { NextResponse } from 'next/server'
import { supabaseAdmin } from '@/lib/supabase'

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url)
  const all = searchParams.get('all') === 'true'
  const page = Math.max(0, parseInt(searchParams.get('page') ?? '0', 10))
  const limit = 50
  const offset = page * limit

  const db = supabaseAdmin()

  if (all) {
    const { data, error } = await db
      .from('change_log')
      .select('*')
      .order('created_at', { ascending: false })
    if (error) return NextResponse.json({ error: error.message }, { status: 500 })
    return NextResponse.json({ entries: data ?? [] })
  }

  const { data, error, count } = await db
    .from('change_log')
    .select('*', { count: 'exact' })
    .order('created_at', { ascending: false })
    .range(offset, offset + limit - 1)

  if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  return NextResponse.json({ entries: data ?? [], total: count ?? 0, page, limit })
}
