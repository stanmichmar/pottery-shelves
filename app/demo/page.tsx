// Demo page — fully interactive mock, no database required
// Remove this file before going to production
'use client'

import { useState, useEffect, useMemo, useRef } from 'react'
import AdminDashboard from '../admin/AdminDashboard'
import MemberFlow from '../member/MemberFlow'
import type { Shelf, Assignment } from '@/lib/supabase'

// ── Initial mock data ────────────────────────────────────────────────────────

const INITIAL_SHELVES: Shelf[] = [
  // Unit A — Member Shelving, 5 rows
  { slot_id: 'A.5.L', unit: 'A', type: 'half', unit_type: 'member', label: null, on_hold: false, created_at: '' },
  { slot_id: 'A.5.R', unit: 'A', type: 'half', unit_type: 'member', label: null, on_hold: false, created_at: '' },
  { slot_id: 'A.4.L', unit: 'A', type: 'half', unit_type: 'member', label: null, on_hold: false, created_at: '' },
  { slot_id: 'A.4.R', unit: 'A', type: 'half', unit_type: 'member', label: null, on_hold: false, created_at: '' },
  { slot_id: 'A.3.F', unit: 'A', type: 'full', unit_type: 'member', label: null, on_hold: false, created_at: '' },
  { slot_id: 'A.2.L', unit: 'A', type: 'half', unit_type: 'member', label: null, on_hold: false, created_at: '' },
  { slot_id: 'A.2.R', unit: 'A', type: 'half', unit_type: 'member', label: null, on_hold: false, created_at: '' },
  { slot_id: 'A.1.L', unit: 'A', type: 'half', unit_type: 'member', label: null, on_hold: false, created_at: '' },
  { slot_id: 'A.1.R', unit: 'A', type: 'half', unit_type: 'member', label: null, on_hold: false, created_at: '' },
  // Unit B — Member Shelving, 5 rows
  { slot_id: 'B.5.L', unit: 'B', type: 'half', unit_type: 'member', label: null, on_hold: false, created_at: '' },
  { slot_id: 'B.5.R', unit: 'B', type: 'half', unit_type: 'member', label: null, on_hold: false, created_at: '' },
  { slot_id: 'B.4.F', unit: 'B', type: 'full', unit_type: 'member', label: null, on_hold: false, created_at: '' },
  { slot_id: 'B.3.L', unit: 'B', type: 'half', unit_type: 'member', label: null, on_hold: false, created_at: '' },
  { slot_id: 'B.3.R', unit: 'B', type: 'half', unit_type: 'member', label: null, on_hold: false, created_at: '' },
  { slot_id: 'B.2.L', unit: 'B', type: 'half', unit_type: 'member', label: null, on_hold: false, created_at: '' },
  { slot_id: 'B.2.R', unit: 'B', type: 'half', unit_type: 'member', label: null, on_hold: false, created_at: '' },
  { slot_id: 'B.1.L', unit: 'B', type: 'half', unit_type: 'member', label: null, on_hold: false, created_at: '' },
  { slot_id: 'B.1.R', unit: 'B', type: 'half', unit_type: 'member', label: null, on_hold: false, created_at: '' },
  // Unit C — Ops Shelving with labels
  { slot_id: 'C.3.F', unit: 'C', type: 'full', unit_type: 'ops', label: 'Kiln Tools',     on_hold: false, created_at: '' },
  { slot_id: 'C.2.F', unit: 'C', type: 'full', unit_type: 'ops', label: 'Glaze Supplies', on_hold: false, created_at: '' },
  { slot_id: 'C.1.F', unit: 'C', type: 'full', unit_type: 'ops', label: 'Clay Storage',   on_hold: false, created_at: '' },
]

const INITIAL_ASSIGNMENTS: Assignment[] = [
  { id: '1', slot_id: 'A.5.L', member_name: 'Jane Potter', member_email: 'jane@asmbly.org',  phone_last4: '1234', neon_account_id: null, neon_membership_status: 'Active',   member_type: 'standard',  claimed_at: '2026-03-01T10:00:00Z', vacated_at: null, vacated_by: null },
  { id: '2', slot_id: 'A.5.R', member_name: 'Sam Throw',   member_email: 'sam@asmbly.org',   phone_last4: '2345', neon_account_id: null, neon_membership_status: 'Active',   member_type: 'volunteer', claimed_at: '2026-02-20T09:00:00Z', vacated_at: null, vacated_by: null },
  { id: '3', slot_id: 'A.4.L', member_name: 'Mark Clay',   member_email: 'mark@asmbly.org',  phone_last4: '5678', neon_account_id: null, neon_membership_status: 'Lapsed',   member_type: 'standard',  claimed_at: '2026-02-14T09:00:00Z', vacated_at: null, vacated_by: null },
  { id: '4', slot_id: 'A.4.R', member_name: 'Mark Clay',   member_email: 'mark@asmbly.org',  phone_last4: '5678', neon_account_id: null, neon_membership_status: 'Lapsed',   member_type: 'standard',  claimed_at: '2026-02-14T09:00:00Z', vacated_at: null, vacated_by: null },
  { id: '5', slot_id: 'A.3.F', member_name: 'Rita Kiln',   member_email: 'rita@asmbly.org',  phone_last4: '9012', neon_account_id: null, neon_membership_status: 'Active',   member_type: 'comped',    claimed_at: '2026-01-20T14:00:00Z', vacated_at: null, vacated_by: null },
  { id: '6', slot_id: 'B.5.L', member_name: 'Sue Wheel',   member_email: 'sue@asmbly.org',   phone_last4: '3456', neon_account_id: null, neon_membership_status: null,       member_type: 'standard',  claimed_at: '2026-03-10T11:00:00Z', vacated_at: null, vacated_by: null },
  { id: '7', slot_id: 'B.4.F', member_name: 'Tom Glaze',   member_email: 'tom@asmbly.org',   phone_last4: '7890', neon_account_id: null, neon_membership_status: 'Inactive', member_type: 'standard',  claimed_at: '2026-02-28T16:00:00Z', vacated_at: null, vacated_by: null },
]

const INITIAL_SETTINGS = {
  id: 1, email_from: 'ceramics@asmbly.org',
  audit_auto_email: true, audit_recipients: ['ceramics@asmbly.org'],
  audit_auto_run: false, audit_frequency: 'weekly', last_audit_at: null,
}

const INITIAL_ADMINS = [
  { id: 'admin-1', email: 'ceramics@asmbly.org', role: 'super_user', created_at: '2026-01-01T00:00:00Z' },
]

// Active Neon members (for mock check-member)
const MOCK_MEMBERS: Record<string, { name: string; accountId: string }> = {
  'jane@asmbly.org':     { name: 'Jane Potter',  accountId: 'neon-1' },
  'sam@asmbly.org':      { name: 'Sam Throw',    accountId: 'neon-2' },
  'rita@asmbly.org':     { name: 'Rita Kiln',    accountId: 'neon-3' },
  'sue@asmbly.org':      { name: 'Sue Wheel',    accountId: 'neon-4' },
  'new@asmbly.org':      { name: 'New Member',   accountId: 'neon-5' },
  'ceramics@asmbly.org': { name: 'Ceramics Admin', accountId: 'neon-admin' },
}

// ── Mock response helper ─────────────────────────────────────────────────────

function mockOk(body: unknown = { ok: true }, status = 200): Promise<Response> {
  return Promise.resolve(new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  }))
}

// ── Demo login component ──────────────────────────────────────────────────────

type Scene = 'login' | 'member-claim' | 'member-vacate' | 'admin'

const DEMO_ADMIN_EMAIL = 'ceramics@asmbly.org'
const DEMO_ADMIN_PASSWORD = 'Doodle2026!'

// Members who have active assignments in the initial data
const MEMBERS_WITH_SHELVES = new Set(['jane@asmbly.org', 'sam@asmbly.org', 'rita@asmbly.org', 'sue@asmbly.org'])

type MemberInfo = { email: string; name: string; accountId: string }

type DemoLoginProps = {
  setScene: (s: Scene) => void
  setMemberInfo: (m: MemberInfo) => void
  allAssignments: Assignment[]
}

function DemoLoginPage({ setScene, setMemberInfo, allAssignments }: DemoLoginProps) {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [role, setRole] = useState<'member' | 'admin'>('member')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    setLoading(true)
    setError('')

    if (role === 'admin') {
      await new Promise(r => setTimeout(r, 400))
      const emailLower = email.trim().toLowerCase()
      if (emailLower !== DEMO_ADMIN_EMAIL || password !== DEMO_ADMIN_PASSWORD) {
        setError('Invalid email or password.')
        setLoading(false)
        return
      }
      setScene('admin')
    } else {
      // Use the intercepted fetch so MOCK_MEMBERS is the source of truth
      const res = await fetch('/api/check-member', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: email.trim().toLowerCase() }),
      })
      const data = await res.json()
      if (!res.ok) { setError(data.error); setLoading(false); return }

      const memberEmail = (data.email as string).toLowerCase()
      const hasShelf = allAssignments.some(
        a => !a.vacated_at && a.member_email.toLowerCase() === memberEmail
      )
      setMemberInfo({ email: data.email, name: data.name, accountId: data.accountId ?? '' })
      setScene(hasShelf ? 'member-vacate' : 'member-claim')
    }
  }

  return (
    <div className="min-h-screen bg-zinc-950 flex items-center justify-center p-5">
      <div className="w-full max-w-sm">
        <div className="text-center mb-8">
          <div className="w-12 h-12 rounded-2xl bg-violet-500/10 border border-violet-500/20 flex items-center justify-center mx-auto mb-5">
            <svg width="22" height="22" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.8} className="text-violet-400">
              <path strokeLinecap="round" strokeLinejoin="round" d="M3 7.5h18M3 12h18M3 16.5h18" />
            </svg>
          </div>
          <h1 className="text-xl font-bold tracking-tight text-zinc-100">Pottery Shelves</h1>
          <p className="text-zinc-600 text-sm mt-1">Asmbly Ceramics</p>
        </div>

        <div className="bg-zinc-900 border border-zinc-800 rounded-2xl p-7 shadow-2xl">
          <div className="flex gap-1 bg-zinc-800 rounded-xl p-1 mb-6">
            {(['member', 'admin'] as const).map(r => (
              <button
                key={r}
                type="button"
                onClick={() => { setRole(r); setError('') }}
                className={`flex-1 py-2 rounded-lg text-sm font-semibold transition-colors ${
                  role === r ? 'bg-zinc-700 text-zinc-100' : 'text-zinc-500 hover:text-zinc-300'
                }`}
              >
                {r === 'member' ? 'Member' : 'Admin'}
              </button>
            ))}
          </div>

          <form onSubmit={handleSubmit} className="flex flex-col gap-4">
            <div className="flex flex-col gap-1.5">
              <label className="text-xs font-semibold text-zinc-500 uppercase tracking-wider">Email</label>
              <input
                type="email"
                required
                autoFocus
                value={email}
                onChange={e => setEmail(e.target.value)}
                placeholder={role === 'admin' ? 'admin@example.com' : 'your@email.com'}
                className="w-full px-4 py-3 bg-zinc-800 border border-zinc-700 focus:border-violet-500 focus:ring-2 focus:ring-violet-500/20 rounded-xl text-zinc-100 placeholder-zinc-600 outline-none text-sm transition"
              />
            </div>

            {role === 'admin' && (
              <div className="flex flex-col gap-1.5">
                <label className="text-xs font-semibold text-zinc-500 uppercase tracking-wider">Password</label>
                <input
                  type="password"
                  required
                  value={password}
                  onChange={e => setPassword(e.target.value)}
                  placeholder="••••••••"
                  className="w-full px-4 py-3 bg-zinc-800 border border-zinc-700 focus:border-violet-500 focus:ring-2 focus:ring-violet-500/20 rounded-xl text-zinc-100 placeholder-zinc-600 outline-none text-sm transition"
                />
              </div>
            )}

            {error && (
              <div className="bg-red-950/60 border border-red-800/50 text-red-300 rounded-xl px-4 py-3 text-xs">
                {error}
              </div>
            )}

            <button
              type="submit"
              disabled={loading}
              className="w-full py-3 rounded-xl bg-violet-600 hover:bg-violet-500 active:bg-violet-700 disabled:opacity-40 text-white font-semibold text-sm transition-colors mt-1"
            >
              {loading
                ? (role === 'member' ? 'Checking membership…' : 'Signing in…')
                : 'Continue'}
            </button>
          </form>

          <p className="text-center text-xs text-zinc-600 mt-5">
            Try: <span className="text-zinc-500">jane@asmbly.org</span> (has shelf) ·{' '}
            <span className="text-zinc-500">new@asmbly.org</span> (no shelf)
          </p>
        </div>
      </div>
    </div>
  )
}

// ── Demo page ─────────────────────────────────────────────────────────────────

export default function DemoPage() {
  const [scene, setScene] = useState<Scene>('login')
  const [memberInfo, setMemberInfo] = useState<MemberInfo>({ email: '', name: '', accountId: '' })
  const [shelves, setShelves] = useState<Shelf[]>(INITIAL_SHELVES)
  const [allAssignments, setAllAssignments] = useState<Assignment[]>(INITIAL_ASSIGNMENTS)
  const [settings, setSettings] = useState(INITIAL_SETTINGS)
  const [admins, setAdmins] = useState(INITIAL_ADMINS)

  // Refs so the fetch mock can read current state without stale closures
  const shelvesRef = useRef(shelves)
  const allAssignmentsRef = useRef(allAssignments)
  const settingsRef = useRef(settings)
  const adminsRef = useRef(admins)
  useEffect(() => { shelvesRef.current = shelves }, [shelves])
  useEffect(() => { allAssignmentsRef.current = allAssignments }, [allAssignments])
  useEffect(() => { settingsRef.current = settings }, [settings])
  useEffect(() => { adminsRef.current = admins }, [admins])

  const currentAssignments = useMemo(
    () => allAssignments.filter(a => !a.vacated_at),
    [allAssignments]
  )

  // ── Fetch interceptor ──────────────────────────────────────────────────────
  useEffect(() => {
    const original = window.fetch.bind(window)

    window.fetch = async (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
      const url = typeof input === 'string' ? input
        : input instanceof URL ? input.href
        : (input as Request).url
      const method = (init?.method ?? (input instanceof Request ? input.method : 'GET')).toUpperCase()

      // Routes this mock handles
      const handled =
        url.startsWith('/api/admin/') ||
        url === '/api/shelves' ||
        url.startsWith('/api/member/') ||
        url === '/api/check-member' ||
        url === '/api/claim' ||
        url === '/api/vacate'

      if (!handled) return original(input, init)

      // Current user identity
      if (url === '/api/admin/me') {
        return mockOk({ email: 'ceramics@asmbly.org', role: 'super_user' })
      }

      const body = init?.body ? JSON.parse(init.body as string) : {}

      // ── Public shelves ────────────────────────────────────────────────────
      if (url === '/api/shelves') {
        const takenSlots = allAssignmentsRef.current
          .filter(a => !a.vacated_at)
          .map(a => a.slot_id)
        return mockOk({
          shelves: shelvesRef.current.filter(s => s.unit_type === 'member'),
          takenSlots,
        })
      }

      // ── Member assignments by email ────────────────────────────────────────
      if (url.startsWith('/api/member/assignments')) {
        const emailParam = new URL(url, 'http://localhost').searchParams.get('email') ?? ''
        const assignments = allAssignmentsRef.current.filter(
          a => !a.vacated_at && a.member_email.toLowerCase() === emailParam.toLowerCase()
        )
        return mockOk(assignments)
      }

      // ── Check member (Neon CRM mock) ──────────────────────────────────────
      if (url === '/api/check-member' && method === 'POST') {
        const email = (body.email ?? '').toLowerCase()
        const member = MOCK_MEMBERS[email]
        if (!member) return mockOk({ error: 'No account found with that email. Are you a member?' }, 404)
        return mockOk({ name: member.name, email, accountId: member.accountId })
      }

      // ── Claim (member) ────────────────────────────────────────────────────
      if (url === '/api/claim' && method === 'POST') {
        const { slotId, name, email, phone_last4, claimFull, neonAccountId } = body
        const taken = allAssignmentsRef.current.some(a => !a.vacated_at && a.slot_id === slotId)
        if (taken) return mockOk({ error: 'This shelf was just taken. Please try another.' }, 409)
        const newA: Assignment = {
          id: `demo-${Date.now()}`,
          slot_id: slotId,
          member_name: name,
          member_email: email,
          phone_last4,
          neon_account_id: neonAccountId ?? null,
          neon_membership_status: 'Active',
          member_type: 'standard',
          claimed_at: new Date().toISOString(),
          vacated_at: null,
          vacated_by: null,
        }
        const toAdd = [newA]
        let mate: string | null = null
        if (claimFull) {
          const parts = slotId.split('.')
          const mateSide = parts[2] === 'L' ? 'R' : 'L'
          mate = `${parts[0]}.${parts[1]}.${mateSide}`
          toAdd.push({ ...newA, id: `demo-${Date.now() + 1}`, slot_id: mate })
        }
        setAllAssignments(p => [...p, ...toAdd])
        return mockOk({ success: true, slotId, mate })
      }

      // ── Vacate (member) ───────────────────────────────────────────────────
      if (url === '/api/vacate' && method === 'POST') {
        const { slotId, pin } = body
        const assignment = allAssignmentsRef.current.find(a => !a.vacated_at && a.slot_id === slotId)
        if (!assignment) return mockOk({ error: 'This shelf is already free.' }, 400)
        if (assignment.phone_last4 !== pin) return mockOk({ error: 'Incorrect PIN.' }, 403)
        setAllAssignments(p => p.map(a =>
          !a.vacated_at && a.slot_id === slotId
            ? { ...a, vacated_at: new Date().toISOString(), vacated_by: 'member' }
            : a
        ))
        return mockOk({ success: true, slotId, mate: null })
      }

      // ── Admin routes ──────────────────────────────────────────────────────
      const path = url.replace('/api/admin/', '')
      const segments = path.split('/')

      // Settings
      if (segments[0] === 'settings') {
        if (method === 'GET') return mockOk(settingsRef.current)
        if (method === 'PATCH') { setSettings(p => ({ ...p, ...body })); return mockOk() }
      }

      // Admins
      if (segments[0] === 'admins') {
        if (method === 'GET') return mockOk(adminsRef.current)
        if (method === 'POST') {
          const n = { id: `admin-${Date.now()}`, email: body.email, role: body.role ?? 'user', created_at: new Date().toISOString() }
          setAdmins(p => [...p, n])
          return mockOk(n)
        }
        if (method === 'DELETE') {
          setAdmins(p => p.filter(a => a.id !== segments[1]))
          return mockOk()
        }
      }

      // Notify lapsed
      if (segments[0] === 'notify-lapsed') return mockOk()

      // Audit
      if (segments[0] === 'audit') {
        const statuses: Record<string, string> = {
          'jane@asmbly.org': 'Active', 'sam@asmbly.org': 'Active',
          'mark@asmbly.org': 'Lapsed', 'rita@asmbly.org': 'Active',
          'sue@asmbly.org': 'Active',  'tom@asmbly.org': 'Inactive',
        }
        setAllAssignments(p => p.map(a => ({
          ...a, neon_membership_status: statuses[a.member_email] ?? a.neon_membership_status,
        })))
        const current = allAssignmentsRef.current.filter(a => !a.vacated_at)
        const unique = [...new Map(current.map(a => [a.member_email, a])).values()]
        const results = unique.map(a => ({
          email: a.member_email, name: a.member_name,
          status: statuses[a.member_email] ?? 'Unknown',
        }))
        return mockOk({ checked: results.length, active: results.filter(r => r.status === 'Active').length, results })
      }

      // Assign (admin add member)
      if (segments[0] === 'assign') {
        const { slotId, memberName, memberEmail, phoneLast4 } = body
        const taken = allAssignmentsRef.current.filter(a => !a.vacated_at).some(a => a.slot_id === slotId)
        if (taken) return mockOk({ error: 'Shelf is already taken.' }, 409)
        const a: Assignment = {
          id: `demo-${Date.now()}`, slot_id: slotId,
          member_name: memberName, member_email: memberEmail, phone_last4: phoneLast4,
          neon_account_id: null, neon_membership_status: null, member_type: 'standard',
          claimed_at: new Date().toISOString(), vacated_at: null, vacated_by: null,
        }
        setAllAssignments(p => [...p, a])
        return mockOk()
      }

      // Assignments — vacate or patch
      if (segments[0] === 'assignments') {
        const id = segments[1]
        if (segments[2] === 'vacate') {
          setAllAssignments(p => p.map(a =>
            a.id === id ? { ...a, vacated_at: new Date().toISOString(), vacated_by: 'admin' } : a
          ))
          return mockOk()
        }
        if (method === 'PATCH') {
          const { field, value } = body
          setAllAssignments(p => p.map(a => a.id === id ? { ...a, [field]: value } : a))
          return mockOk()
        }
      }

      // Units
      if (segments[0] === 'units') {
        if (method === 'POST') {
          const { unit: u, unit_type = 'member', rows } = body as {
            unit: string; unit_type?: string; rows: { row: number; type: 'half' | 'full' }[]
          }
          if (shelvesRef.current.some(s => s.unit === u))
            return mockOk({ error: `Unit ${u} already exists.` }, 409)
          const newShelves: Shelf[] = []
          for (const { row, type } of rows) {
            const ut = (unit_type === 'ops' ? 'ops' : 'member') as 'member' | 'ops'
            if (type === 'half') {
              newShelves.push({ slot_id: `${u}.${row}.L`, unit: u, type: 'half', unit_type: ut, label: null, on_hold: false, created_at: '' })
              newShelves.push({ slot_id: `${u}.${row}.R`, unit: u, type: 'half', unit_type: ut, label: null, on_hold: false, created_at: '' })
            } else {
              newShelves.push({ slot_id: `${u}.${row}.F`, unit: u, type: 'full', unit_type: ut, label: null, on_hold: false, created_at: '' })
            }
          }
          setShelves(p => [...p, ...newShelves])
          return mockOk({ unit: u, created: newShelves.length })
        }

        const unitId = segments[1]
        if (method === 'DELETE') {
          const active = allAssignmentsRef.current.filter(a => !a.vacated_at && a.slot_id.startsWith(`${unitId}.`))
          if (active.length) return mockOk({ error: `Unit ${unitId} has ${active.length} active assignment(s). Vacate all shelves first.` }, 409)
          setShelves(p => p.filter(s => s.unit !== unitId))
          return mockOk()
        }
        if (method === 'PATCH') {
          const newU = body.newLetter?.toUpperCase()
          if (!newU) return mockOk({ error: 'Invalid letter.' }, 400)
          if (shelvesRef.current.some(s => s.unit === newU)) return mockOk({ error: `Unit ${newU} already exists.` }, 409)
          setShelves(p => p.map(s => s.unit === unitId
            ? { ...s, unit: newU, slot_id: s.slot_id.replace(`${unitId}.`, `${newU}.`) } : s))
          setAllAssignments(p => p.map(a => a.slot_id.startsWith(`${unitId}.`)
            ? { ...a, slot_id: a.slot_id.replace(`${unitId}.`, `${newU}.`) } : a))
          return mockOk({ ok: true, newUnit: newU })
        }
      }

      // Shelves — label update
      if (segments[0] === 'shelves') {
        const slotId = decodeURIComponent(segments[1])
        if (method === 'PATCH') {
          setShelves(p => p.map(s => s.slot_id === slotId ? { ...s, label: body.label ?? null } : s))
          return mockOk()
        }
      }

      return mockOk()
    }

    return () => { window.fetch = original }
  }, [])

  const scenes: { id: Scene; label: string }[] = [
    { id: 'login',        label: 'Login Page' },
    { id: 'member-claim', label: 'Member — Claim Shelf' },
    { id: 'member-vacate',label: 'Member — Vacate Shelf' },
    { id: 'admin',        label: 'Admin Dashboard' },
  ]

  return (
    <div>
      <div className="fixed top-0 left-0 right-0 z-50 bg-zinc-900 border-b border-zinc-800 px-4 py-2 flex gap-2 flex-wrap text-sm">
        <span className="font-semibold text-zinc-400 mr-1 self-center text-xs uppercase tracking-wider">Preview:</span>
        {scenes.map(s => (
          <button
            key={s.id}
            onClick={() => setScene(s.id)}
            className={`px-3 py-1 rounded-lg text-xs font-medium transition-colors ${
              scene === s.id
                ? 'bg-violet-600 text-white'
                : 'text-zinc-400 hover:text-zinc-200 hover:bg-zinc-800'
            }`}
          >
            {s.label}
          </button>
        ))}
      </div>

      <div className="pt-12">
        {scene === 'login' && (
          <DemoLoginPage setScene={setScene} setMemberInfo={setMemberInfo} allAssignments={allAssignments} />
        )}

        {(scene === 'member-claim' || scene === 'member-vacate') && (
          <MemberFlow
            email={memberInfo.email || (scene === 'member-claim' ? 'new@asmbly.org' : 'jane@asmbly.org')}
            name={memberInfo.name || (scene === 'member-claim' ? 'New Member' : 'Jane Potter')}
            accountId={memberInfo.accountId || (scene === 'member-claim' ? 'neon-5' : 'neon-1')}
          />
        )}

        {scene === 'admin' && (
          <AdminDashboard shelves={shelves} assignments={currentAssignments} />
        )}
      </div>
    </div>
  )
}
