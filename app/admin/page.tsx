import { supabaseAdmin } from '@/lib/supabase'
import AdminDashboard from './AdminDashboard'

export const dynamic = 'force-dynamic'

export default async function AdminPage() {
  const db = supabaseAdmin()

  const [{ data: shelves }, { data: current }] = await Promise.all([
    db.from('shelves').select('*').order('unit').order('slot_id'),
    db.from('current_assignments').select('*'),
  ]).catch(() => [{ data: [] }, { data: [] }]) as [{ data: any[] }, { data: any[] }]

  return (
    <AdminDashboard
      shelves={shelves ?? []}
      assignments={current ?? []}
    />
  )
}
