import { NextResponse } from 'next/server'
import { createServerClient } from '@supabase/ssr'
import { supabaseAdmin } from '@/lib/supabase'
import { cookies } from 'next/headers'

async function getCurrentUserRole(): Promise<string> {
  const cookieStore = await cookies()
  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    { cookies: { getAll() { return cookieStore.getAll() }, setAll() {} } }
  )
  const { data: { user } } = await supabase.auth.getUser()
  return (user?.app_metadata?.role as string) ?? 'user'
}

export async function GET() {
  const db = supabaseAdmin()
  const { data, error } = await db.auth.admin.listUsers()
  if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  const users = data.users.map(u => ({
    id: u.id,
    email: u.email ?? '',
    role: (u.app_metadata?.role as string) ?? 'user',
    created_at: u.created_at,
  }))
  return NextResponse.json(users)
}

export async function POST(request: Request) {
  const callerRole = await getCurrentUserRole()
  if (callerRole !== 'super_user') {
    return NextResponse.json({ error: 'Only Super Users can add admins.' }, { status: 403 })
  }

  const { email, password, role = 'user' } = await request.json() as {
    email: string; password: string; role?: string
  }
  if (!email || !password) {
    return NextResponse.json({ error: 'Email and password are required.' }, { status: 400 })
  }
  if (password.length < 6) {
    return NextResponse.json({ error: 'Password must be at least 6 characters.' }, { status: 400 })
  }

  const db = supabaseAdmin()
  const { data, error } = await db.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
    app_metadata: { role },
  })
  if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  return NextResponse.json({
    id: data.user.id,
    email: data.user.email,
    role: (data.user.app_metadata?.role as string) ?? 'user',
    created_at: data.user.created_at,
  })
}
