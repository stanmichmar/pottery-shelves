import { NextResponse } from 'next/server'
import { supabaseAdmin } from '@/lib/supabase'
import { logChange } from '@/lib/changelog'

export async function POST(request: Request) {
  const { email, pin, newEmail, newPin } = await request.json() as {
    email: string
    pin: string
    newEmail?: string
    newPin?: string
  }

  if (!email || !pin) {
    return NextResponse.json({ error: 'Email and PIN are required.' }, { status: 400 })
  }
  if (!newEmail && !newPin) {
    return NextResponse.json({ error: 'Nothing to update.' }, { status: 400 })
  }

  const db = supabaseAdmin()

  // Find all active assignments for this member
  const { data: assignments, error } = await db
    .from('current_assignments')
    .select('id, phone_last4')
    .eq('member_email', email.toLowerCase())

  if (error) return NextResponse.json({ error: 'Database error.' }, { status: 500 })
  if (!assignments?.length) return NextResponse.json({ error: 'No active shelf found for that email.' }, { status: 404 })

  // Validate PIN
  const adminPin = process.env.ADMIN_PIN
  const validPin = assignments[0].phone_last4 === pin || (adminPin && pin === adminPin)
  if (!validPin) return NextResponse.json({ error: 'Incorrect PIN.' }, { status: 403 })

  const ids = assignments.map(a => a.id)
  const updates: Record<string, string> = {}
  if (newEmail) updates.member_email = newEmail.toLowerCase().trim()
  if (newPin) updates.phone_last4 = newPin

  const { error: updateError } = await db
    .from('assignments')
    .update(updates)
    .in('id', ids)

  if (updateError) return NextResponse.json({ error: updateError.message }, { status: 500 })

  logChange({
    action: 'member_update',
    actor: email.toLowerCase(),
    memberEmail: newEmail ? newEmail.toLowerCase().trim() : email.toLowerCase(),
    details: { ...(newEmail ? { newEmail: newEmail.toLowerCase().trim() } : {}), ...(newPin ? { pinChanged: true } : {}) },
  }).catch(() => {})

  return NextResponse.json({ ok: true })
}
