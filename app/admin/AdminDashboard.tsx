'use client'

import { useState, useMemo } from 'react'
import { useRouter } from 'next/navigation'
import { mateOf } from '@/lib/utils'
import type { Shelf, Assignment } from '@/lib/supabase'
import UnitsView from './UnitsView'
import SettingsView from './SettingsView'

type SortKey = 'unit' | 'slot_id' | 'shelf_status' | 'member_name' | 'member_status' | 'email' | 'since'
type SortDir = 'asc' | 'desc'
type Tab = 'table' | 'units' | 'settings'

interface Row { shelf: Shelf; assignment: Assignment | null }
interface AuditResult { email: string; name: string; status: string }
interface Props { shelves: Shelf[]; assignments: Assignment[] }

export default function AdminDashboard({ shelves, assignments }: Props) {
  const router = useRouter()
  const [tab, setTab] = useState<Tab>('table')
  const [sort, setSort] = useState<{ key: SortKey; dir: SortDir }>({ key: 'unit', dir: 'asc' })
  const [auditing, setAuditing] = useState(false)
  const [auditResults, setAuditResults] = useState<{ checked: number; active: number; results: AuditResult[] } | null>(null)
  const [auditError, setAuditError] = useState('')
  const [notifying, setNotifying] = useState<Set<string>>(new Set())
  const [notified, setNotified] = useState<Set<string>>(new Set())
  const [addMemberOpen, setAddMemberOpen] = useState(false)
  const [removeMemberOpen, setRemoveMemberOpen] = useState(false)

  async function handleNotify(assignmentId: string) {
    setNotifying(prev => new Set(prev).add(assignmentId))
    try {
      await fetch('/api/admin/notify-lapsed', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ assignmentId }),
      })
      setNotified(prev => new Set(prev).add(assignmentId))
    } finally {
      setNotifying(prev => { const s = new Set(prev); s.delete(assignmentId); return s })
    }
  }

  const currentMap = useMemo(() => {
    const m = new Map<string, Assignment>()
    for (const a of assignments) m.set(a.slot_id, a)
    return m
  }, [assignments])

  const memberShelves = useMemo(() => shelves.filter(s => s.unit_type !== 'ops'), [shelves])

  const stats = useMemo(() => {
    const halfShelves = memberShelves.filter(s => s.type === 'half')
    const fullShelves = memberShelves.filter(s => s.type === 'full')
    const halfTaken = halfShelves.filter(s => currentMap.has(s.slot_id)).length
    const fullTaken = fullShelves.filter(s => currentMap.has(s.slot_id)).length
    const freeHalfSet = new Set(halfShelves.filter(s => !currentMap.has(s.slot_id)).map(s => s.slot_id))
    const halfFree = freeHalfSet.size
    const countedPairs = new Set<string>()
    let possibleFullFree = 0
    for (const slotId of freeHalfSet) {
      const mate = mateOf(slotId)
      if (mate && freeHalfSet.has(mate)) {
        const key = [slotId, mate].sort().join('|')
        if (!countedPairs.has(key)) { countedPairs.add(key); possibleFullFree++ }
      }
    }
    const activeEmails = new Set(assignments.filter(a => a.neon_membership_status === 'Active').map(a => a.member_email))
    return { halfTaken, fullTaken, halfFree, possibleFullFree, activeMembers: activeEmails.size }
  }, [memberShelves, assignments, currentMap])

  const rows: Row[] = useMemo(
    () => memberShelves.map(shelf => ({ shelf, assignment: currentMap.get(shelf.slot_id) ?? null })),
    [memberShelves, currentMap]
  )

  const freeShelves = useMemo(() => memberShelves.filter(s => !currentMap.has(s.slot_id)), [memberShelves, currentMap])
  const takenRows = useMemo(() => rows.filter(r => r.assignment !== null) as { shelf: Shelf; assignment: Assignment }[], [rows])

  const sortedRows = useMemo(() => {
    return [...rows].sort((a, b) => {
      let av = '', bv = ''
      switch (sort.key) {
        case 'unit':          av = a.shelf.unit;                                bv = b.shelf.unit; break
        case 'slot_id':       av = a.shelf.slot_id;                            bv = b.shelf.slot_id; break
        case 'shelf_status':  av = a.assignment ? 'Taken' : 'Free';            bv = b.assignment ? 'Taken' : 'Free'; break
        case 'member_name':   av = a.assignment?.member_name ?? '';             bv = b.assignment?.member_name ?? ''; break
        case 'member_status': av = a.assignment?.neon_membership_status ?? '';  bv = b.assignment?.neon_membership_status ?? ''; break
        case 'email':         av = a.assignment?.member_email ?? '';            bv = b.assignment?.member_email ?? ''; break
        case 'since':         av = a.assignment?.claimed_at ?? '';              bv = b.assignment?.claimed_at ?? ''; break
      }
      const cmp = av.localeCompare(bv, undefined, { numeric: true })
      return sort.dir === 'asc' ? cmp : -cmp
    })
  }, [rows, sort])

  function toggleSort(key: SortKey) {
    setSort(prev => prev.key === key ? { key, dir: prev.dir === 'asc' ? 'desc' : 'asc' } : { key, dir: 'asc' })
  }

  async function runAudit() {
    setAuditing(true)
    setAuditError('')
    setAuditResults(null)
    try {
      const res = await fetch('/api/admin/audit', { method: 'POST' })
      const data = await res.json()
      if (!res.ok) { setAuditError(data.error ?? 'Audit failed.'); return }
      setAuditResults(data)
      router.refresh()
    } catch {
      setAuditError('Network error. Please try again.')
    } finally {
      setAuditing(false)
    }
  }

  const statCards = [
    { label: 'Half Shelves Taken',    value: stats.halfTaken,        accent: 'from-rose-500/20 to-transparent',    num: 'text-rose-400',    border: 'border-rose-500/30' },
    { label: 'Full Shelves Taken',    value: stats.fullTaken,        accent: 'from-orange-500/20 to-transparent',  num: 'text-orange-400',  border: 'border-orange-500/30' },
    { label: 'Half Shelves Free',     value: stats.halfFree,         accent: 'from-violet-500/20 to-transparent',  num: 'text-violet-400',  border: 'border-violet-500/30' },
    { label: 'Full Shelves Free',     value: stats.possibleFullFree, accent: 'from-sky-500/20 to-transparent',     num: 'text-sky-400',     border: 'border-sky-500/30', note: 'Adjacent free pairs' },
    { label: 'Active Members',        value: stats.activeMembers,    accent: 'from-emerald-500/20 to-transparent', num: 'text-emerald-400', border: 'border-emerald-500/30', note: 'Run audit to refresh' },
  ]

  return (
    <div className="min-h-screen bg-zinc-950 text-zinc-100">
      <div className="max-w-7xl mx-auto px-6 py-8">

        {/* Header */}
        <div className="flex items-center justify-between mb-8 gap-4 flex-wrap">
          <div>
            <h1 className="text-xl font-bold tracking-tight">POTS Dashboard</h1>
            <p className="text-zinc-500 text-xs mt-1 font-mono">
              ↕ {sort.key.replace(/_/g, ' ')} · {sort.dir}
            </p>
          </div>
          <div className="flex items-center gap-2 flex-wrap">
          <button
            onClick={() => setAddMemberOpen(true)}
            className="flex items-center gap-2 px-4 py-2 bg-emerald-600 hover:bg-emerald-500 active:bg-emerald-700 text-white rounded-lg font-medium text-sm transition-colors"
          >
            <svg width="13" height="13" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M12 4.5v15m7.5-7.5h-15" />
            </svg>
            Add Member
          </button>
          <button
            onClick={() => setRemoveMemberOpen(true)}
            className="flex items-center gap-2 px-4 py-2 bg-rose-600 hover:bg-rose-500 active:bg-rose-700 text-white rounded-lg font-medium text-sm transition-colors"
          >
            <svg width="13" height="13" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M5 12h14" />
            </svg>
            Remove Member
          </button>
          <button
            onClick={runAudit}
            disabled={auditing}
            className="flex items-center gap-2 px-4 py-2 bg-violet-600 hover:bg-violet-500 active:bg-violet-700 disabled:opacity-40 text-white rounded-lg font-medium text-sm transition-colors"
          >
            {auditing ? (
              <>
                <span className="w-3.5 h-3.5 border-2 border-white/30 border-t-white rounded-full animate-spin inline-block" />
                Checking…
              </>
            ) : (
              <>
                <svg width="13" height="13" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M16.023 9.348h4.992v-.001M2.985 19.644v-4.992m0 0h4.992m-4.993 0 3.181 3.183a8.25 8.25 0 0 0 13.803-3.7M4.031 9.865a8.25 8.25 0 0 1 13.803-3.7l3.181 3.182m0-4.991v4.99" />
                </svg>
                Run Audit
              </>
            )}
          </button>
          </div>
        </div>

        {/* Banners */}
        {auditResults && (
          <div className="mb-6 bg-emerald-950/60 border border-emerald-800/50 text-emerald-300 rounded-xl px-4 py-3 text-sm flex items-center gap-2.5">
            <svg width="16" height="16" fill="currentColor" viewBox="0 0 20 20" className="shrink-0">
              <path fillRule="evenodd" d="M10 18a8 8 0 1 0 0-16 8 8 0 0 0 0 16Zm3.857-9.809a.75.75 0 0 0-1.214-.882l-3.483 4.79-1.88-1.88a.75.75 0 1 0-1.06 1.061l2.5 2.5a.75.75 0 0 0 1.137-.089l4-5.5Z" clipRule="evenodd" />
            </svg>
            <span>Audit complete — {auditResults.checked} members · <strong>{auditResults.active} active</strong> · {auditResults.checked - auditResults.active} inactive/lapsed</span>
          </div>
        )}
        {auditError && (
          <div className="mb-6 bg-red-950/60 border border-red-800/50 text-red-300 rounded-xl px-4 py-3 text-sm">
            {auditError}
          </div>
        )}

        {/* Tab switcher */}
        <div className="flex gap-1 bg-zinc-900 border border-zinc-800 rounded-xl p-1 mb-6 w-fit">
          {(['table', 'units', 'settings'] as Tab[]).map(t => (
            <button
              key={t}
              onClick={() => setTab(t)}
              className={`px-4 py-1.5 rounded-lg text-sm font-semibold capitalize transition-colors ${
                tab === t ? 'bg-zinc-700 text-zinc-100' : 'text-zinc-500 hover:text-zinc-300'
              }`}
            >
              {t === 'table' ? 'Member Shelf Management' : t === 'units' ? 'Shelving Unit Management' : 'Settings'}
            </button>
          ))}
        </div>

        {tab === 'table' && (
          <>
            {/* Stats */}
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3 mb-8">
              {statCards.map(s => (
                <div key={s.label} className={`relative bg-zinc-900 border ${s.border} rounded-xl p-4 overflow-hidden`}>
                  <div className={`absolute inset-0 bg-gradient-to-br ${s.accent} pointer-events-none`} />
                  <div className={`relative text-4xl font-black ${s.num} leading-none mb-2`}>{s.value}</div>
                  <div className="relative text-xs font-semibold text-zinc-400 leading-snug">{s.label}</div>
                  {s.note && <div className="relative text-[10px] text-zinc-600 mt-1.5">{s.note}</div>}
                </div>
              ))}
            </div>

            {/* Table */}
            <div className="bg-zinc-900 border border-zinc-800 rounded-xl overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b border-zinc-800">
                      {([
                        { key: 'unit',          label: 'Unit' },
                        { key: 'slot_id',       label: 'Shelf' },
                        { key: 'shelf_status',  label: 'Status' },
                        { key: 'member_name',   label: 'Member' },
                        { key: 'member_status', label: 'Membership' },
                        { key: 'email',         label: 'Email' },
                        { key: 'since',         label: 'Since' },
                      ] as { key: SortKey; label: string }[]).map(col => (
                        <th
                          key={col.key}
                          onClick={() => toggleSort(col.key)}
                          className="text-left px-4 py-3 text-[11px] font-semibold text-zinc-500 uppercase tracking-wider cursor-pointer select-none hover:text-zinc-200 transition-colors whitespace-nowrap"
                        >
                          <span className="flex items-center gap-1.5">
                            {col.label}
                            <SortIcon active={sort.key === col.key} dir={sort.dir} />
                          </span>
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {sortedRows.map(({ shelf, assignment }, i) => (
                      <tr
                        key={shelf.slot_id}
                        className={`border-b border-zinc-800/50 hover:bg-zinc-800/30 transition-colors last:border-0 ${i % 2 === 0 ? '' : 'bg-zinc-900/30'}`}
                      >
                        <td className="px-4 py-3 text-zinc-400 font-medium">{shelf.unit}</td>
                        <td className="px-4 py-3 font-mono font-bold text-zinc-100 text-xs tracking-wider">{shelf.slot_id}</td>
                        <td className="px-4 py-3">
                          <ShelfStatusPill taken={!!assignment} />
                        </td>
                        <td className="px-4 py-3 text-zinc-200">
                          {assignment ? <span className="text-sm">{assignment.member_name}</span> : <Dash />}
                        </td>
                        <td className="px-4 py-3">
                          {assignment ? <MemberStatusPill status={assignment.neon_membership_status} /> : <Dash />}
                        </td>
                        <td className="px-4 py-3 text-zinc-500 text-xs">
                          <div className="flex items-center gap-2">
                            {assignment ? <span>{assignment.member_email}</span> : <Dash />}
                            {assignment?.neon_membership_status === 'Lapsed' && (
                              notified.has(assignment.id) ? (
                                <span className="text-[10px] font-semibold text-emerald-500 px-2 py-0.5 rounded-full bg-emerald-500/10">Sent</span>
                              ) : (
                                <button
                                  onClick={() => handleNotify(assignment.id)}
                                  disabled={notifying.has(assignment.id)}
                                  className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-amber-500/10 text-amber-400 hover:bg-amber-500/20 disabled:opacity-40 transition-colors whitespace-nowrap"
                                >
                                  {notifying.has(assignment.id) ? 'Sending…' : 'Notify'}
                                </button>
                              )
                            )}
                          </div>
                        </td>
                        <td className="px-4 py-3 text-zinc-500 text-xs tabular-nums">
                          {assignment?.claimed_at ? new Date(assignment.claimed_at).toLocaleDateString('en-US') : <Dash />}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </>
        )}
        {tab === 'units' && <UnitsView shelves={shelves} assignments={assignments} />}
        {tab === 'settings' && <SettingsView />}

      </div>

      {addMemberOpen && (
        <AddMemberModal
          freeShelves={freeShelves}
          onClose={() => setAddMemberOpen(false)}
          onSuccess={() => { setAddMemberOpen(false); router.refresh() }}
        />
      )}
      {removeMemberOpen && (
        <RemoveMemberModal
          takenRows={takenRows}
          onClose={() => setRemoveMemberOpen(false)}
          onSuccess={() => { setRemoveMemberOpen(false); router.refresh() }}
        />
      )}
    </div>
  )
}

// Sub-components

function Dash() {
  return <span className="text-zinc-700">—</span>
}

function SortIcon({ active, dir }: { active: boolean; dir: SortDir }) {
  if (!active) return <span className="text-zinc-700 text-[10px]">⇅</span>
  return <span className="text-violet-400 text-[10px]">{dir === 'asc' ? '↑' : '↓'}</span>
}

function ShelfStatusPill({ taken }: { taken: boolean }) {
  return (
    <span className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-semibold ${
      taken ? 'bg-rose-500/10 text-rose-400' : 'bg-emerald-500/10 text-emerald-400'
    }`}>
      <span className={`w-1.5 h-1.5 rounded-full ${taken ? 'bg-rose-400' : 'bg-emerald-400'}`} />
      {taken ? 'Taken' : 'Free'}
    </span>
  )
}

function MemberStatusPill({ status }: { status: string | null }) {
  if (!status) return <span className="text-zinc-600 text-xs">Not checked</span>
  const styles: Record<string, string> = {
    'Active':   'bg-emerald-500/10 text-emerald-400',
    'Inactive': 'bg-zinc-500/10 text-zinc-400',
    'Lapsed':   'bg-amber-500/10 text-amber-400',
    'Unknown':  'bg-zinc-500/10 text-zinc-500',
  }
  return (
    <span className={`inline-block px-2.5 py-0.5 rounded-full text-xs font-semibold ${styles[status] ?? 'bg-zinc-500/10 text-zinc-500'}`}>
      {status}
    </span>
  )
}


// ── Add / Remove Member Modals ────────────────────────────────────────────────

const modalInputCls = 'w-full px-3 py-2.5 bg-zinc-800 border border-zinc-700 focus:border-violet-500 focus:ring-1 focus:ring-violet-500/20 rounded-xl text-zinc-100 placeholder-zinc-600 outline-none text-sm transition'
const modalSelectCls = 'w-full px-3 py-2.5 bg-zinc-800 border border-zinc-700 focus:border-violet-500 rounded-xl text-zinc-100 outline-none text-sm transition'

function ModalField({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-1.5">
      <label className="text-xs font-semibold text-zinc-500 uppercase tracking-wider">{label}</label>
      {children}
    </div>
  )
}

function ModalOverlay({ children }: { children: React.ReactNode }) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm">
      {children}
    </div>
  )
}

function AddMemberModal({ freeShelves, onClose, onSuccess }: {
  freeShelves: Shelf[]
  onClose: () => void
  onSuccess: () => void
}) {
  const [slotId, setSlotId] = useState(freeShelves[0]?.slot_id ?? '')
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [phone, setPhone] = useState('')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    setSaving(true)
    setError('')
    try {
      const res = await fetch('/api/admin/assign', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ slotId, memberName: name, memberEmail: email, phoneLast4: phone }),
      })
      const data = await res.json()
      if (!res.ok) { setError(data.error); return }
      onSuccess()
    } catch {
      setError('Network error.')
    } finally {
      setSaving(false)
    }
  }

  if (freeShelves.length === 0) {
    return (
      <ModalOverlay>
        <div className="bg-zinc-900 border border-zinc-700 rounded-2xl p-6 w-full max-w-sm shadow-2xl">
          <h3 className="font-bold text-zinc-100 mb-2">Add Member</h3>
          <p className="text-zinc-400 text-sm mb-4">No free shelves available.</p>
          <button onClick={onClose} className="w-full py-2 rounded-xl bg-zinc-800 hover:bg-zinc-700 text-zinc-300 font-medium text-sm transition-colors">Close</button>
        </div>
      </ModalOverlay>
    )
  }

  return (
    <ModalOverlay>
      <div className="bg-zinc-900 border border-zinc-700 rounded-2xl p-6 w-full max-w-sm shadow-2xl">
        <h3 className="font-bold text-zinc-100 mb-1">Add Member</h3>
        <p className="text-zinc-500 text-sm mb-5">Manually assign a member to a free shelf.</p>
        <form onSubmit={handleSubmit} className="flex flex-col gap-4">
          <ModalField label="Shelf">
            <select value={slotId} onChange={e => setSlotId(e.target.value)} className={modalSelectCls}>
              {freeShelves.map(s => (
                <option key={s.slot_id} value={s.slot_id}>{s.slot_id} — {s.type}</option>
              ))}
            </select>
          </ModalField>
          <ModalField label="Member Name">
            <input type="text" required autoFocus value={name} onChange={e => setName(e.target.value)} className={modalInputCls} placeholder="Full name" />
          </ModalField>
          <ModalField label="Email">
            <input type="email" required value={email} onChange={e => setEmail(e.target.value)} className={modalInputCls} placeholder="member@example.com" />
          </ModalField>
          <ModalField label="Last 4 of Phone">
            <input
              type="text" inputMode="numeric" pattern="[0-9]{4}" maxLength={4} required
              value={phone}
              onChange={e => setPhone(e.target.value.replace(/\D/g, '').slice(0, 4))}
              className={modalInputCls} placeholder="1234"
            />
            <p className="text-xs text-zinc-600">Used to verify identity when vacating.</p>
          </ModalField>
          {error && <div className="text-xs text-red-400 bg-red-950/40 border border-red-800/40 rounded-lg px-3 py-2">{error}</div>}
          <div className="flex gap-2 pt-1">
            <button type="button" onClick={onClose} className="flex-1 py-2.5 rounded-xl bg-zinc-800 hover:bg-zinc-700 text-zinc-300 font-medium text-sm transition-colors">Cancel</button>
            <button type="submit" disabled={saving} className="flex-1 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-40 text-white font-medium text-sm transition-colors">
              {saving ? 'Adding…' : 'Add Member'}
            </button>
          </div>
        </form>
      </div>
    </ModalOverlay>
  )
}

function RemoveMemberModal({ takenRows, onClose, onSuccess }: {
  takenRows: { shelf: Shelf; assignment: Assignment }[]
  onClose: () => void
  onSuccess: () => void
}) {
  const [selectedId, setSelectedId] = useState(takenRows[0]?.assignment.id ?? '')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')

  const selected = takenRows.find(r => r.assignment.id === selectedId)

  async function handleRemove() {
    if (!selectedId) return
    setSaving(true)
    setError('')
    try {
      const res = await fetch(`/api/admin/assignments/${selectedId}/vacate`, { method: 'POST' })
      const data = await res.json()
      if (!res.ok) { setError(data.error); return }
      onSuccess()
    } catch {
      setError('Network error.')
    } finally {
      setSaving(false)
    }
  }

  if (takenRows.length === 0) {
    return (
      <ModalOverlay>
        <div className="bg-zinc-900 border border-zinc-700 rounded-2xl p-6 w-full max-w-sm shadow-2xl">
          <h3 className="font-bold text-zinc-100 mb-2">Remove Member</h3>
          <p className="text-zinc-400 text-sm mb-4">No shelves are currently taken.</p>
          <button onClick={onClose} className="w-full py-2 rounded-xl bg-zinc-800 hover:bg-zinc-700 text-zinc-300 font-medium text-sm transition-colors">Close</button>
        </div>
      </ModalOverlay>
    )
  }

  return (
    <ModalOverlay>
      <div className="bg-zinc-900 border border-zinc-700 rounded-2xl p-6 w-full max-w-sm shadow-2xl">
        <h3 className="font-bold text-zinc-100 mb-1">Remove Member</h3>
        <p className="text-zinc-500 text-sm mb-5">Vacate a shelf and remove its assignment.</p>
        <div className="flex flex-col gap-4">
          <ModalField label="Shelf">
            <select value={selectedId} onChange={e => setSelectedId(e.target.value)} className={modalSelectCls}>
              {takenRows.map(r => (
                <option key={r.assignment.id} value={r.assignment.id}>
                  {r.shelf.slot_id} — {r.assignment.member_name}
                </option>
              ))}
            </select>
          </ModalField>
          {selected && (
            <div className="bg-zinc-800/60 border border-zinc-700/50 rounded-xl p-3 space-y-1.5 text-sm">
              <div className="flex gap-3"><span className="text-zinc-600 w-12 shrink-0 text-xs">Member</span><span className="text-zinc-300 text-xs">{selected.assignment.member_name}</span></div>
              <div className="flex gap-3"><span className="text-zinc-600 w-12 shrink-0 text-xs">Email</span><span className="text-zinc-400 text-xs">{selected.assignment.member_email}</span></div>
              <div className="flex gap-3"><span className="text-zinc-600 w-12 shrink-0 text-xs">Since</span><span className="text-zinc-500 text-xs">{new Date(selected.assignment.claimed_at).toLocaleDateString('en-US')}</span></div>
            </div>
          )}
          {error && <div className="text-xs text-red-400 bg-red-950/40 border border-red-800/40 rounded-lg px-3 py-2">{error}</div>}
          <div className="flex gap-2 pt-1">
            <button onClick={onClose} className="flex-1 py-2.5 rounded-xl bg-zinc-800 hover:bg-zinc-700 text-zinc-300 font-medium text-sm transition-colors">Cancel</button>
            <button onClick={handleRemove} disabled={saving} className="flex-1 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-500 disabled:opacity-40 text-white font-medium text-sm transition-colors">
              {saving ? 'Removing…' : 'Remove Member'}
            </button>
          </div>
        </div>
      </div>
    </ModalOverlay>
  )
}
