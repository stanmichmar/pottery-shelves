import { createClient } from '@supabase/supabase-js'
export { mateOf } from './utils'

export type ShelfType = 'half' | 'full'

export interface Shelf {
  slot_id: string
  unit: string
  type: ShelfType
  unit_type: 'member' | 'ops'
  label: string | null
  on_hold: boolean
  created_at: string
}

export interface Assignment {
  id: string
  slot_id: string
  member_name: string
  member_email: string
  phone_last4: string
  neon_account_id: string | null
  neon_membership_status: string | null
  member_type: 'standard' | 'volunteer' | 'comped'
  claimed_at: string
  vacated_at: string | null
  vacated_by: string | null
}

// Browser client (public operations)
export const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
)

// Server client (admin operations — never exposed to browser)
export function supabaseAdmin() {
  return createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!
  )
}

export async function getShelf(slotId: string): Promise<Shelf | null> {
  const { data } = await supabase
    .from('shelves')
    .select('*')
    .eq('slot_id', slotId)
    .single()
  return data
}

export async function getCurrentAssignment(slotId: string): Promise<Assignment | null> {
  const { data } = await supabase
    .from('current_assignments')
    .select('*')
    .eq('slot_id', slotId)
    .single()
  return data
}

