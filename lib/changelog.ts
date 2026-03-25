import { createServerClient } from '@supabase/ssr'
import { cookies } from 'next/headers'
import { supabaseAdmin } from './supabase'

export async function getActorEmail(): Promise<string> {
  try {
    const cookieStore = await cookies()
    const supabase = createServerClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
      { cookies: { getAll() { return cookieStore.getAll() }, setAll() {} } }
    )
    const { data: { user } } = await supabase.auth.getUser()
    return user?.email ?? 'unknown'
  } catch {
    return 'system'
  }
}

export async function logChange(params: {
  action: string
  actor?: string
  slotId?: string | null
  memberName?: string | null
  memberEmail?: string | null
  details?: Record<string, unknown>
}) {
  const db = supabaseAdmin()
  await db.from('change_log').insert({
    action: params.action,
    actor: params.actor ?? 'system',
    slot_id: params.slotId ?? null,
    member_name: params.memberName ?? null,
    member_email: params.memberEmail ?? null,
    details: params.details ?? {},
  }).then(({ error }) => {
    if (error) console.error('[changelog]', error.message)
  })
}
