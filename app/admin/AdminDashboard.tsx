'use client'

import { useState, useMemo, useEffect, useRef } from 'react'
import { useRouter } from 'next/navigation'
import { mateOf } from '@/lib/utils'
import type { Shelf, Assignment } from '@/lib/supabase'
import UnitsView from './UnitsView'
import SettingsView from './SettingsView'
import HistoryView from './HistoryView'

type SortKey = 'unit' | 'slot_id' | 'shelf_status' | 'size' | 'member_name' | 'member_status' | 'member_type' | 'email' | 'since'
type SortDir = 'asc' | 'desc'
type Tab = 'table' | 'units' | 'history' | 'settings'
type FilterKey = 'all' | 'free' | 'on-hold' | 'taken' | 'half' | 'full' | 'active' | 'lapsed' | 'inactive' | 'volunteer' | 'comped'

interface Row { shelf: Shelf; assignment: Assignment | null }
interface AuditResult { email: string; name: string; status: string }
interface Props { shelves: Shelf[]; assignments: Assignment[] }

export default function AdminDashboard({ shelves, assignments }: Props) {
  const router = useRouter()
  const [tab, setTab] = useState<Tab>('table')
  const [sort, setSort] = useState<{ key: SortKey; dir: SortDir }>({ key: 'unit', dir: 'asc' })
  const [search, setSearch] = useState('')
  const [activeFilters, setActiveFilters] = useState<Set<FilterKey>>(new Set())
  const [auditing, setAuditing] = useState(false)
  const [auditResults, setAuditResults] = useState<{ checked: number; active: number; results: AuditResult[] } | null>(null)
  const [auditError, setAuditError] = useState('')
  const [notifying, setNotifying] = useState<Set<string>>(new Set())
  const [notified, setNotified] = useState<Set<string>>(new Set())
  const [manageMembersOpen, setManageMembersOpen] = useState(false)
  const [typeOverrides, setTypeOverrides] = useState<Record<string, string>>({})
  const [holdOverrides, setHoldOverrides] = useState<Record<string, boolean>>({})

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

  async function handleMemberTypeChange(assignmentId: string, newType: string): Promise<void> {
    const label = newType.charAt(0).toUpperCase() + newType.slice(1)
    if (!window.confirm(`Change member type to "${label}"?`)) return

    // If this is one half of a same-owner pair, update both assignments
    const thisAssignment = assignments.find(a => a.id === assignmentId)
    const mateSlotId = thisAssignment ? mateOf(thisAssignment.slot_id) : null
    const mateAssignment = mateSlotId ? assignments.find(a => a.slot_id === mateSlotId) : null
    const isSameOwner = mateAssignment != null && (
      mateAssignment.member_email === thisAssignment?.member_email ||
      mateAssignment.member_name.toLowerCase() === thisAssignment?.member_name.toLowerCase()
    )
    const idsToUpdate = [assignmentId, ...(isSameOwner ? [mateAssignment!.id] : [])]

    setTypeOverrides(prev => {
      const next = { ...prev }
      for (const id of idsToUpdate) next[id] = newType
      return next
    })
    await Promise.all(idsToUpdate.map(id =>
      fetch(`/api/admin/assignments/${id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ field: 'member_type', value: newType }),
      })
    ))
  }

  async function handleHoldToggle(slotId: string, currentHold: boolean): Promise<void> {
    const msg = currentHold
      ? `Remove hold on shelf ${slotId}? Members will be able to select it.`
      : `Put shelf ${slotId} on hold? Members will not be able to select it.`
    if (!window.confirm(msg)) return
    setHoldOverrides(prev => ({ ...prev, [slotId]: !currentHold }))
    await fetch(`/api/admin/shelves/${encodeURIComponent(slotId)}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ on_hold: !currentHold }),
    })
    router.refresh()
  }

  const currentMap = useMemo(() => {
    const m = new Map<string, Assignment>()
    for (const a of assignments) m.set(a.slot_id, a)
    return m
  }, [assignments])

  const memberShelves = useMemo(() => shelves.filter(s => s.unit_type !== 'ops'), [shelves])

  const stats = useMemo(() => {
    // Detect half vs full by slot_id pattern (L/R = half, F = full) as the
    // reliable source — DB `type` column may be stale or inconsistently cased.
    const isHalfSlot = (slotId: string) => /\.(L|R)$/i.test(slotId)
    const isFullSlot = (slotId: string) => /\.F$/i.test(slotId)

    const halfShelves = memberShelves.filter(s => isHalfSlot(s.slot_id))
    const fullShelves = memberShelves.filter(s => isFullSlot(s.slot_id))

    // For half shelves: same-owner adjacent pairs count as Full, lone halves count as Half
    const seenHalf = new Set<string>()
    let singleHalfTaken = 0
    let halfPairsTaken = 0
    for (const shelf of halfShelves) {
      if (!currentMap.has(shelf.slot_id) || seenHalf.has(shelf.slot_id)) continue
      seenHalf.add(shelf.slot_id)
      const assignment = currentMap.get(shelf.slot_id)!
      const mateId = mateOf(shelf.slot_id)
      const mateAssignment = mateId ? currentMap.get(mateId) ?? null : null
      const sameOwner = mateAssignment != null && (
        mateAssignment.member_email === assignment.member_email ||
        mateAssignment.member_name.toLowerCase() === assignment.member_name.toLowerCase()
      )
      if (mateId && mateAssignment && sameOwner && !seenHalf.has(mateId)) {
        seenHalf.add(mateId)
        halfPairsTaken++
      } else {
        singleHalfTaken++
      }
    }
    const halfTaken = singleHalfTaken
    const fullTaken = fullShelves.filter(s => currentMap.has(s.slot_id)).length + halfPairsTaken

    const freeHalfSet = new Set(
      halfShelves
        .filter(s => !currentMap.has(s.slot_id) && !(holdOverrides[s.slot_id] ?? s.on_hold))
        .map(s => s.slot_id)
    )
    const halfFree = freeHalfSet.size
    const halfOnHold = halfShelves.filter(s => !currentMap.has(s.slot_id) && (holdOverrides[s.slot_id] ?? s.on_hold)).length
    const countedPairs = new Set<string>()
    let possibleFullFree = 0
    for (const slotId of freeHalfSet) {
      const mate = mateOf(slotId)
      if (mate && freeHalfSet.has(mate)) {
        const key = [slotId, mate].sort().join('|')
        if (!countedPairs.has(key)) { countedPairs.add(key); possibleFullFree++ }
      }
    }

    // Count unique members — deduplicate by email OR name so a member with
    // two half-shelves (two assignments) is only counted once.
    function uniqueCount(subset: Assignment[]): number {
      const seenEmails = new Set<string>()
      const seenNames = new Set<string>()
      let n = 0
      for (const a of subset) {
        const email = a.member_email?.toLowerCase() ?? ''
        const name = a.member_name?.toLowerCase() ?? ''
        if ((email && seenEmails.has(email)) || (name && seenNames.has(name))) continue
        if (email) seenEmails.add(email)
        if (name) seenNames.add(name)
        n++
      }
      return n
    }

    const activeMembers = uniqueCount(assignments.filter(a => a.neon_membership_status === 'Active'))
    const lapsedMembers = uniqueCount(assignments.filter(a => a.neon_membership_status === 'Lapsed'))
    const volunteerMembers = uniqueCount(assignments.filter(a =>
      (typeOverrides[a.id] ?? a.member_type ?? 'standard') === 'volunteer'
    ))
    const compedMembers = uniqueCount(assignments.filter(a =>
      (typeOverrides[a.id] ?? a.member_type ?? 'standard') === 'comped'
    ))

    const fullOnHold = fullShelves.filter(s => !currentMap.has(s.slot_id) && (holdOverrides[s.slot_id] ?? s.on_hold)).length
    return { halfTaken, fullTaken, halfFree, halfOnHold, fullOnHold, possibleFullFree, activeMembers, lapsedMembers, volunteerMembers, compedMembers }
  }, [memberShelves, assignments, currentMap, typeOverrides, holdOverrides])

  const shelfMap = useMemo(() => {
    const m = new Map<string, Shelf>()
    for (const s of memberShelves) m.set(s.slot_id, s)
    return m
  }, [memberShelves])

  const rows: Row[] = useMemo(
    () => memberShelves.map(shelf => ({ shelf, assignment: currentMap.get(shelf.slot_id) ?? null })),
    [memberShelves, currentMap]
  )

  const freeShelves = useMemo(() => memberShelves.filter(s => !currentMap.has(s.slot_id) && !(holdOverrides[s.slot_id] ?? s.on_hold)), [memberShelves, currentMap, holdOverrides])
  const takenRows = useMemo(() => rows.filter(r => r.assignment !== null) as { shelf: Shelf; assignment: Assignment }[], [rows])

  const sortedRows = useMemo(() => {
    return [...rows].sort((a, b) => {
      let av = '', bv = ''
      switch (sort.key) {
        case 'unit':          av = a.shelf.unit;                                 bv = b.shelf.unit; break
        case 'slot_id':       av = a.shelf.slot_id;                              bv = b.shelf.slot_id; break
        case 'shelf_status':  av = a.assignment ? 'Taken' : 'Free';             bv = b.assignment ? 'Taken' : 'Free'; break
        case 'member_name':   av = a.assignment?.member_name ?? '';              bv = b.assignment?.member_name ?? ''; break
        case 'member_status': av = a.assignment?.neon_membership_status ?? '';   bv = b.assignment?.neon_membership_status ?? ''; break
        case 'member_type':   av = a.assignment?.member_type ?? 'standard';      bv = b.assignment?.member_type ?? 'standard'; break
        case 'email':         av = a.assignment?.member_email ?? '';             bv = b.assignment?.member_email ?? ''; break
        case 'since':         av = a.assignment?.claimed_at ?? '';               bv = b.assignment?.claimed_at ?? ''; break
      }
      const cmp = av.localeCompare(bv, undefined, { numeric: true })
      return sort.dir === 'asc' ? cmp : -cmp
    })
  }, [rows, sort])

  const filteredRows = useMemo(() => {
    return sortedRows.filter(({ shelf, assignment }) => {
      if (search) {
        const q = search.toLowerCase()
        const matchName = assignment?.member_name?.toLowerCase().includes(q) ?? false
        const matchEmail = assignment?.member_email?.toLowerCase().includes(q) ?? false
        const matchSlot = shelf.slot_id.toLowerCase().includes(q)
        if (!matchName && !matchEmail && !matchSlot) return false
      }
      for (const f of activeFilters) {
        switch (f) {
          case 'free':      if (!(!assignment && !(holdOverrides[shelf.slot_id] ?? shelf.on_hold))) return false; break
          case 'on-hold':   if (assignment || !(holdOverrides[shelf.slot_id] ?? shelf.on_hold ?? false)) return false; break
          case 'taken':     if (!assignment) return false; break
          case 'active':    if (assignment?.neon_membership_status !== 'Active') return false; break
          case 'lapsed':    if (assignment?.neon_membership_status !== 'Lapsed') return false; break
          case 'inactive':  if (assignment?.neon_membership_status !== 'Inactive') return false; break
          case 'volunteer': if ((assignment?.member_type ?? 'standard') !== 'volunteer') return false; break
          case 'comped':    if ((assignment?.member_type ?? 'standard') !== 'comped') return false; break
        }
      }
      return true
    })
  }, [sortedRows, search, activeFilters, holdOverrides])

  // Combine adjacent half-shelf pairs belonging to same member into one display row
  interface DisplayRow {
    key: string
    shelf: Shelf
    mateShelf: Shelf | null
    shelfDisplay: string
    assignment: Assignment | null
    size: 'Half' | 'Full'
  }

  const displayRows = useMemo<DisplayRow[]>(() => {
    const seen = new Set<string>()
    const result: DisplayRow[] = []
    for (const { shelf, assignment } of filteredRows) {
      if (seen.has(shelf.slot_id)) continue
      seen.add(shelf.slot_id)
      if (shelf.type === 'half' && assignment) {
        const mateId = mateOf(shelf.slot_id)
        const mateShelf = mateId ? shelfMap.get(mateId) ?? null : null
        const mateAssignment = mateId ? currentMap.get(mateId) ?? null : null
        const sameOwner = mateAssignment != null && (
          mateAssignment.member_email === assignment.member_email ||
          mateAssignment.member_name.toLowerCase() === assignment.member_name.toLowerCase()
        )
        if (mateShelf && mateAssignment && !seen.has(mateId!) && sameOwner) {
          seen.add(mateId!)
          const [a, b] = [shelf.slot_id, mateId!].sort()
          result.push({ key: shelf.slot_id, shelf, mateShelf, shelfDisplay: `${a}, ${b}`, assignment, size: 'Full' })
          continue
        }
      }
      result.push({
        key: shelf.slot_id,
        shelf,
        mateShelf: null,
        shelfDisplay: shelf.slot_id,
        assignment,
        size: shelf.type === 'full' ? 'Full' : 'Half',
      })
    }
    return result
  }, [filteredRows, shelfMap, currentMap])

  const sortedDisplayRows = useMemo(() => {
    let result = displayRows
    if (activeFilters.has('half')) result = result.filter(r => r.size === 'Half')
    if (activeFilters.has('full')) result = result.filter(r => r.size === 'Full')
    if (sort.key !== 'size') return result
    return [...result].sort((a, b) => {
      const cmp = a.size.localeCompare(b.size) // 'Full' < 'Half' alphabetically
      return sort.dir === 'asc' ? cmp : -cmp
    })
  }, [displayRows, sort, activeFilters])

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

  function handleExport() {
    const date = new Date().toLocaleDateString('en-US')
    const iso = new Date().toISOString().slice(0, 10)
    const lines: string[] = []

    lines.push('# POTS Dashboard Export')
    lines.push(`# Exported,${date}`)
    lines.push('')
    lines.push('# Summary')
    lines.push('Metric,Value')
    lines.push(`Half Shelves Taken,${stats.halfTaken}`)
    lines.push(`Full Shelves Taken,${stats.fullTaken}`)
    lines.push(`Half Shelves Free,${stats.halfFree}`)
    lines.push(`Full Shelves Free (Adjacent Pairs),${stats.possibleFullFree}`)
    lines.push(`Active Members,${stats.activeMembers}`)
    lines.push(`Lapsed Members,${stats.lapsedMembers}`)
    lines.push(`Volunteer Members,${stats.volunteerMembers}`)
    lines.push(`Comped Members,${stats.compedMembers}`)
    lines.push('')
    lines.push('# Member Shelf Data')
    lines.push('Unit,Shelf,Size,Status,Member,Membership Status,Member Type,Email,Claimed Date')

    // Build export display rows from sortedRows
    const exportSeen = new Set<string>()
    for (const { shelf, assignment } of sortedRows) {
      if (exportSeen.has(shelf.slot_id)) continue
      exportSeen.add(shelf.slot_id)
      let shelfDisplay = shelf.slot_id
      let size = shelf.type === 'full' ? 'Full' : 'Half'
      if (shelf.type === 'half' && assignment) {
        const mid = mateOf(shelf.slot_id)
        const mateA = mid ? currentMap.get(mid) : null
        if (mateA && !exportSeen.has(mid!) && (mateA.member_email === assignment.member_email || mateA.member_name.toLowerCase() === assignment.member_name.toLowerCase())) {
          exportSeen.add(mid!)
          const [a, b] = [shelf.slot_id, mid!].sort()
          shelfDisplay = `${a}/${b}`
          size = 'Full'
        }
      }
      const status = assignment ? 'Taken' : 'Free'
      const member = (assignment?.member_name ?? '').replace(/"/g, '""')
      const membership = assignment?.neon_membership_status ?? ''
      const mtype = assignment?.member_type ?? ''
      const email = assignment?.member_email ?? ''
      const since = assignment?.claimed_at ? new Date(assignment.claimed_at).toLocaleDateString('en-US') : ''
      lines.push(`${shelf.unit},"${shelfDisplay}",${size},${status},"${member}","${membership}","${mtype}","${email}","${since}"`)
    }

    const blob = new Blob([lines.join('\n')], { type: 'text/csv' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `pots-export-${iso}.csv`
    document.body.appendChild(a)
    a.click()
    document.body.removeChild(a)
    URL.revokeObjectURL(url)
  }

  const statCards = [
    { label: 'Half Shelves Taken',    value: stats.halfTaken,        accent: 'from-blue-500/20 to-transparent',     num: 'text-blue-400',    border: 'border-blue-500/30' },
    { label: 'Full Shelves Taken',    value: stats.fullTaken,        accent: 'from-blue-500/20 to-transparent',     num: 'text-blue-400',    border: 'border-blue-500/30' },
    { label: 'Half Shelves Free',     value: stats.halfFree,         accent: 'from-orange-500/20 to-transparent',   num: 'text-orange-400',  border: 'border-orange-500/30' },
    { label: 'Full Shelves Free',     value: stats.possibleFullFree, accent: 'from-orange-500/20 to-transparent',   num: 'text-orange-400',  border: 'border-orange-500/30', note: 'Adjacent pairs' },
    { label: 'Half Shelves On Hold',  value: stats.halfOnHold,       accent: 'from-amber-500/20 to-transparent',    num: 'text-amber-400',   border: 'border-amber-500/30' },
    { label: 'Full Shelves On Hold',  value: stats.fullOnHold,       accent: 'from-amber-500/20 to-transparent',    num: 'text-amber-400',   border: 'border-amber-500/30' },
    { label: 'Active Memberships',    value: stats.activeMembers,    accent: 'from-emerald-500/20 to-transparent',  num: 'text-emerald-400', border: 'border-emerald-500/30', note: 'Run audit to refresh' },
    { label: 'Lapsed Memberships',    value: stats.lapsedMembers,    accent: 'from-red-500/20 to-transparent',      num: 'text-red-400',     border: 'border-red-500/30',     note: 'Run audit to refresh' },
    { label: 'Volunteer Memberships', value: stats.volunteerMembers, accent: 'from-purple-500/20 to-transparent',   num: 'text-purple-400',  border: 'border-purple-500/30' },
    { label: 'Comped Memberships',    value: stats.compedMembers,    accent: 'from-pink-500/20 to-transparent',     num: 'text-pink-400',    border: 'border-pink-500/30' },
  ]

  const filterOptions: { key: FilterKey; label: string }[] = [
    { key: 'all',       label: 'All' },
    { key: 'free',      label: 'Free' },
    { key: 'on-hold',   label: 'On Hold' },
    { key: 'taken',     label: 'Taken' },
    { key: 'half',      label: 'Half' },
    { key: 'full',      label: 'Full' },
    { key: 'active',    label: 'Active' },
    { key: 'lapsed',    label: 'Lapsed' },
    { key: 'inactive',  label: 'Inactive' },
    { key: 'volunteer', label: 'Volunteer' },
    { key: 'comped',    label: 'Comped' },
  ]

  return (
    <div className="min-h-screen bg-zinc-950 text-zinc-100">
      <div className="max-w-7xl mx-auto px-6 py-8">

        {/* Header */}
        <div className="flex items-center justify-between mb-8 gap-4 flex-wrap">
          <div className="flex items-center gap-4">
            <img src="/ceramics_wordmark.svg" alt="Asmbly Ceramics" className="h-10 w-auto" />
            <div className="h-6 w-px bg-zinc-700" />
            <span className="text-xs font-semibold tracking-[0.2em] uppercase text-zinc-500">POTS Dashboard</span>
          </div>
          <div className="flex items-center gap-2 flex-wrap">
            <button
              onClick={() => setManageMembersOpen(true)}
              className="flex items-center gap-2 px-4 py-2 bg-emerald-600 hover:bg-emerald-500 active:bg-emerald-700 text-white rounded-lg font-medium text-sm transition-colors"
            >
              <svg width="13" height="13" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M15 19.128a9.38 9.38 0 0 0 2.625.372 9.337 9.337 0 0 0 4.121-.952 4.125 4.125 0 0 0-7.533-2.493M15 19.128v-.003c0-1.113-.285-2.16-.786-3.07M15 19.128v.106A12.318 12.318 0 0 1 8.624 21c-2.331 0-4.512-.645-6.374-1.766l-.001-.109a6.375 6.375 0 0 1 11.964-3.07M12 6.375a3.375 3.375 0 1 1-6.75 0 3.375 3.375 0 0 1 6.75 0Zm8.25 2.25a2.625 2.625 0 1 1-5.25 0 2.625 2.625 0 0 1 5.25 0Z" />
              </svg>
              Manage Members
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
            <button
              onClick={handleExport}
              className="flex items-center gap-2 px-4 py-2 bg-yellow-500 hover:bg-yellow-400 active:bg-yellow-600 text-zinc-900 rounded-lg font-medium text-sm transition-colors"
            >
              <svg width="13" height="13" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M3 16.5v2.25A2.25 2.25 0 0 0 5.25 21h13.5A2.25 2.25 0 0 0 21 18.75V16.5M16.5 12 12 16.5m0 0L7.5 12m4.5 4.5V3" />
              </svg>
              Export Roster
            </button>
          </div>
        </div>

        {/* Audit results panel */}
        {auditResults && (
          <div className="mb-6 bg-zinc-900 border border-zinc-800 rounded-2xl overflow-hidden">
            <div className="flex items-center gap-3 px-5 py-3.5 border-b border-zinc-800">
              <svg width="15" height="15" fill="currentColor" viewBox="0 0 20 20" className="text-emerald-400 shrink-0">
                <path fillRule="evenodd" d="M10 18a8 8 0 1 0 0-16 8 8 0 0 0 0 16Zm3.857-9.809a.75.75 0 0 0-1.214-.882l-3.483 4.79-1.88-1.88a.75.75 0 1 0-1.06 1.061l2.5 2.5a.75.75 0 0 0 1.137-.089l4-5.5Z" clipRule="evenodd" />
              </svg>
              <span className="text-sm text-emerald-300 font-medium">Audit complete</span>
              <div className="flex gap-3 ml-2 text-xs">
                <span className="text-zinc-400">{auditResults.checked} checked</span>
                <span className="text-emerald-400 font-semibold">{auditResults.active} active</span>
                {auditResults.checked - auditResults.active > 0 && (
                  <span className="text-rose-400 font-semibold">{auditResults.checked - auditResults.active} lapsed/inactive</span>
                )}
              </div>
              <button onClick={() => setAuditResults(null)} className="ml-auto text-zinc-600 hover:text-zinc-400 transition-colors text-xs">Dismiss</button>
            </div>
            <div className="overflow-x-auto max-h-64 overflow-y-auto">
              <table className="w-full text-xs">
                <thead className="sticky top-0 bg-zinc-900/95">
                  <tr className="text-zinc-500 border-b border-zinc-800">
                    <th className="text-left px-5 py-2 font-semibold">Member</th>
                    <th className="text-left px-5 py-2 font-semibold">Email</th>
                    <th className="text-left px-5 py-2 font-semibold">Status</th>
                  </tr>
                </thead>
                <tbody>
                  {auditResults.results.map(r => (
                    <tr key={r.email} className="border-b border-zinc-800/50 hover:bg-zinc-800/30 transition-colors">
                      <td className="px-5 py-2.5 text-zinc-200">{r.name}</td>
                      <td className="px-5 py-2.5 text-zinc-400 font-mono">{r.email}</td>
                      <td className="px-5 py-2.5">
                        <span className={`font-semibold px-2 py-0.5 rounded-full text-[10px] ${
                          r.status === 'Active' ? 'bg-emerald-500/10 text-emerald-400' :
                          r.status === 'Lapsed' ? 'bg-rose-500/10 text-rose-400' :
                          'bg-zinc-700/60 text-zinc-400'
                        }`}>{r.status}</span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
        {auditError && (
          <div className="mb-6 bg-red-950/60 border border-red-800/50 text-red-300 rounded-xl px-4 py-3 text-sm">
            {auditError}
          </div>
        )}

        {/* Tab switcher */}
        <div className="flex gap-1 bg-zinc-900 border border-zinc-800 rounded-xl p-1 mb-6 w-fit">
          {(['table', 'units', 'history', 'settings'] as Tab[]).map(t => (
            <button
              key={t}
              onClick={() => setTab(t)}
              className={`px-4 py-1.5 rounded-lg text-sm font-semibold capitalize transition-colors ${
                tab === t ? 'bg-zinc-700 text-zinc-100' : 'text-zinc-500 hover:text-zinc-300'
              }`}
            >
              {t === 'table' ? 'Member Shelf Management' : t === 'units' ? 'Shelving Unit Management' : t === 'history' ? 'History' : 'Settings'}
            </button>
          ))}
        </div>

        {tab === 'table' && (
          <>
            {/* Stats */}
            {(() => {
              const shelfCards = statCards.slice(0, 6)
              const memberCards = statCards.slice(6)
              const cardCls = (s: typeof statCards[0]) =>
                `relative bg-zinc-900 border ${s.border} rounded-xl p-3 overflow-hidden`
              const renderCard = (s: typeof statCards[0]) => (
                <div key={s.label} className={cardCls(s)}>
                  <div className={`absolute inset-0 bg-gradient-to-br ${s.accent} pointer-events-none`} />
                  <div className={`relative text-4xl font-black ${s.num} leading-none mb-1.5`}>{s.value}</div>
                  <div className="relative text-xs font-bold text-white leading-snug">{s.label}</div>
                  {s.note && <div className="relative text-[9px] text-zinc-600 mt-1">{s.note}</div>}
                </div>
              )
              return (
                <div className="flex flex-col gap-2 mb-6">
                  <div className="grid grid-cols-6 gap-2">{shelfCards.map(renderCard)}</div>
                  <div className="grid grid-cols-4 gap-2">{memberCards.map(renderCard)}</div>
                </div>
              )
            })()}

            {/* Search + Filter */}
            <div className="flex flex-col gap-2 mb-4">
              <div className="relative w-full">
                <svg width="14" height="14" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5} className="absolute left-3 top-1/2 -translate-y-1/2 text-zinc-500 pointer-events-none">
                  <path strokeLinecap="round" strokeLinejoin="round" d="m21 21-5.197-5.197m0 0A7.5 7.5 0 1 0 5.196 5.196a7.5 7.5 0 0 0 10.607 10.607Z" />
                </svg>
                <input
                  type="text"
                  value={search}
                  onChange={e => setSearch(e.target.value)}
                  placeholder="Search member, email, shelf…"
                  className="w-full pl-9 pr-4 py-2 bg-zinc-900 border border-zinc-800 focus:border-violet-500 focus:ring-1 focus:ring-violet-500/20 rounded-xl text-zinc-100 placeholder-zinc-600 outline-none text-sm transition"
                />
                {search && (
                  <button onClick={() => setSearch('')} className="absolute right-3 top-1/2 -translate-y-1/2 text-zinc-600 hover:text-zinc-300 transition-colors">
                    <svg width="12" height="12" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5}>
                      <path strokeLinecap="round" strokeLinejoin="round" d="M6 18 18 6M6 6l12 12" />
                    </svg>
                  </button>
                )}
              </div>
              <div className="flex gap-1 flex-wrap items-center">
                <button
                  onClick={() => setActiveFilters(new Set())}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
                    activeFilters.size === 0
                      ? 'bg-violet-600 text-white'
                      : 'bg-zinc-900 border border-zinc-800 text-zinc-500 hover:text-zinc-300 hover:border-zinc-600'
                  }`}
                >
                  All
                </button>
                {filterOptions.filter(o => o.key !== 'all').map(opt => (
                  <button
                    key={opt.key}
                    onClick={() => setActiveFilters(prev => {
                      const next = new Set(prev)
                      next.has(opt.key) ? next.delete(opt.key) : next.add(opt.key)
                      return next
                    })}
                    className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
                      activeFilters.has(opt.key)
                        ? 'bg-violet-600 text-white'
                        : 'bg-zinc-900 border border-zinc-800 text-zinc-500 hover:text-zinc-300 hover:border-zinc-600'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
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
                        { key: 'size',          label: 'Size' },
                        { key: 'member_name',   label: 'Member' },
                        { key: 'member_status', label: 'Membership' },
                        { key: 'member_type',   label: 'Type' },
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
                    {sortedDisplayRows.length === 0 && (
                      <tr>
                        <td colSpan={9} className="px-4 py-10 text-center text-zinc-600 text-sm">
                          No results match your search or filter.
                        </td>
                      </tr>
                    )}
                    {sortedDisplayRows.map(({ key, shelf, shelfDisplay, assignment, size }, i) => (
                      <tr
                        key={key}
                        className={`border-b border-zinc-800/50 hover:bg-zinc-800/30 transition-colors last:border-0 ${i % 2 === 0 ? '' : 'bg-zinc-900/30'}`}
                      >
                        <td className="px-4 py-3 text-zinc-400 font-medium">{shelf.unit}</td>
                        <td className="px-4 py-3 font-mono font-bold text-zinc-100 text-xs tracking-wider">{shelfDisplay}</td>
                        <td className="px-4 py-3">
                          {assignment ? (
                            <ShelfStatusPill taken={true} />
                          ) : (() => {
                            const isOnHold = holdOverrides[shelf.slot_id] ?? shelf.on_hold ?? false
                            return (
                              <button
                                onClick={() => handleHoldToggle(shelf.slot_id, isOnHold)}
                                className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-semibold transition-colors ${
                                  isOnHold
                                    ? 'bg-amber-500/10 text-amber-400 hover:bg-amber-500/20'
                                    : 'bg-emerald-500/10 text-emerald-400 hover:bg-emerald-500/20'
                                }`}
                              >
                                <span className={`w-1.5 h-1.5 rounded-full ${isOnHold ? 'bg-amber-400' : 'bg-emerald-400'}`} />
                                {isOnHold ? 'On Hold' : 'Free'}
                              </button>
                            )
                          })()}
                        </td>
                        <td className="px-4 py-3">
                          <span className={`text-xs font-semibold px-2 py-0.5 rounded-full ${
                            size === 'Full'
                              ? 'bg-blue-500/10 text-blue-400'
                              : 'bg-zinc-700/60 text-zinc-400'
                          }`}>{size}</span>
                        </td>
                        <td className="px-4 py-3 text-zinc-200">
                          {assignment ? <span className="text-sm">{assignment.member_name}</span> : <Dash />}
                        </td>
                        <td className="px-4 py-3">
                          {assignment ? <MemberStatusPill status={assignment.neon_membership_status} /> : <Dash />}
                        </td>
                        <td className="px-4 py-3">
                          {assignment ? (
                            <MemberTypeSelect
                              assignmentId={assignment.id}
                              memberType={(typeOverrides[assignment.id] ?? assignment.member_type ?? 'standard') as 'standard' | 'volunteer' | 'comped'}
                              onChange={handleMemberTypeChange}
                            />
                          ) : <Dash />}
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
              {sortedDisplayRows.length > 0 && (
                <div className="px-4 py-2 border-t border-zinc-800 text-[11px] text-zinc-600">
                  Showing {sortedDisplayRows.length} of {rows.length} shelves
                </div>
              )}
            </div>
          </>
        )}
        {tab === 'units' && <UnitsView shelves={shelves} assignments={assignments} typeOverrides={typeOverrides} holdOverrides={holdOverrides} onHoldToggle={handleHoldToggle} />}
        {tab === 'history' && <HistoryView />}
        {tab === 'settings' && <SettingsView />}

      </div>

      {manageMembersOpen && (
        <ManageMembersModal
          freeShelves={freeShelves}
          takenRows={takenRows}
          onClose={() => setManageMembersOpen(false)}
          onSuccess={() => { setManageMembersOpen(false); router.refresh() }}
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

function MemberTypeSelect({ assignmentId, memberType, onChange }: {
  assignmentId: string
  memberType: 'standard' | 'volunteer' | 'comped'
  onChange: (id: string, type: string) => void
}) {
  const styles: Record<string, string> = {
    standard:  'bg-zinc-800 text-zinc-400 border-zinc-700 hover:border-zinc-500',
    volunteer: 'bg-purple-500/10 text-purple-400 border-purple-500/20 hover:border-purple-500/50',
    comped:    'bg-pink-500/10 text-pink-400 border-pink-500/20 hover:border-pink-500/50',
  }
  return (
    <select
      value={memberType}
      onChange={e => onChange(assignmentId, e.target.value)}
      className={`text-xs font-semibold px-2.5 py-0.5 rounded-full border cursor-pointer outline-none transition-colors ${styles[memberType] ?? styles.standard}`}
    >
      <option value="standard">Standard</option>
      <option value="volunteer">Volunteer</option>
      <option value="comped">Comped</option>
    </select>
  )
}


// ── Add / Remove Member Modals ────────────────────────────────────────────────

type ModalColor = 'emerald' | 'blue' | 'rose'
const modalFocus: Record<ModalColor, string> = {
  emerald: 'focus:border-emerald-500 focus:ring-1 focus:ring-emerald-500/20',
  blue:    'focus:border-blue-500 focus:ring-1 focus:ring-blue-500/20',
  rose:    'focus:border-rose-500 focus:ring-1 focus:ring-rose-500/20',
}
function modalInputCls(c: ModalColor)  { return `w-full px-3 py-2.5 bg-zinc-800 border border-zinc-700 ${modalFocus[c]} rounded-xl text-zinc-100 placeholder-zinc-600 outline-none text-sm transition` }
function modalSelectCls(c: ModalColor) { return `w-full px-3 py-2.5 bg-zinc-800 border border-zinc-700 ${modalFocus[c]} rounded-xl text-zinc-100 outline-none text-sm transition` }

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

function MemberCombobox({ entries, value, onChange, color = 'blue' }: {
  entries: { key: string; label: string }[]
  value: string
  onChange: (key: string) => void
  color?: ModalColor
}) {
  const [query, setQuery] = useState('')
  const [open, setOpen] = useState(false)
  const ref = useRef<HTMLDivElement>(null)

  const selected = entries.find(e => e.key === value)
  const filtered = query.trim()
    ? entries.filter(e => e.label.toLowerCase().includes(query.toLowerCase()))
    : entries

  useEffect(() => {
    function handler(e: MouseEvent) {
      if (ref.current && !ref.current.contains(e.target as Node)) {
        setOpen(false); setQuery('')
      }
    }
    document.addEventListener('mousedown', handler)
    return () => document.removeEventListener('mousedown', handler)
  }, [])

  return (
    <div ref={ref} className="relative">
      <input
        type="text"
        value={open ? query : (selected?.label ?? '')}
        placeholder="Search members…"
        onFocus={() => { setOpen(true); setQuery('') }}
        onChange={e => setQuery(e.target.value)}
        className={modalSelectCls(color) + ' cursor-text'}
      />
      {open && (
        <div className="absolute z-50 w-full mt-1 bg-zinc-800 border border-zinc-700 rounded-xl shadow-xl max-h-48 overflow-y-auto">
          {filtered.length === 0
            ? <p className="px-3 py-2 text-xs text-zinc-500">No matches</p>
            : filtered.map(e => (
              <button key={e.key} onMouseDown={() => { onChange(e.key); setOpen(false); setQuery('') }}
                className={`w-full text-left px-3 py-2 text-sm transition-colors hover:bg-zinc-700 ${e.key === value ? { emerald: 'text-emerald-400', blue: 'text-blue-400', rose: 'text-rose-400' }[color] : 'text-zinc-200'}`}>
                {e.label}
              </button>
            ))
          }
        </div>
      )}
    </div>
  )
}

function ManageMembersModal({ freeShelves, takenRows, onClose, onSuccess }: {
  freeShelves: Shelf[]
  takenRows: { shelf: Shelf; assignment: Assignment }[]
  onClose: () => void
  onSuccess: () => void
}) {
  const [tab, setTab] = useState<'add' | 'move' | 'remove'>('add')
  const tabs = [
    { key: 'add' as const,    label: 'Add Member',    activeClass: 'bg-emerald-600' },
    { key: 'move' as const,   label: 'Move Member',   activeClass: 'bg-blue-600' },
    { key: 'remove' as const, label: 'Remove Member', activeClass: 'bg-rose-600' },
  ]
  return (
    <ModalOverlay>
      <div className="bg-zinc-900 border border-zinc-700 rounded-2xl w-full max-w-md shadow-2xl flex flex-col max-h-[90vh]">
        {/* Header */}
        <div className="flex items-center justify-between px-6 pt-5 pb-4 border-b border-zinc-800 shrink-0">
          <h3 className="font-bold text-zinc-100">Manage Members</h3>
          <button onClick={onClose} className="text-zinc-600 hover:text-zinc-300 transition-colors p-1">
            <svg width="14" height="14" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M6 18 18 6M6 6l12 12" />
            </svg>
          </button>
        </div>
        {/* Tabs */}
        <div className="flex gap-1 px-6 pt-3 shrink-0">
          {tabs.map(t => (
            <button
              key={t.key}
              onClick={() => setTab(t.key)}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                tab === t.key ? `${t.activeClass} text-white` : 'text-zinc-500 hover:text-zinc-300 bg-zinc-800'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
        {/* Content */}
        <div className="overflow-y-auto px-6 py-5">
          {tab === 'add'    && <AddMemberSection    freeShelves={freeShelves} onClose={onClose} onSuccess={onSuccess} />}
          {tab === 'remove' && <RemoveMemberSection takenRows={takenRows}    onClose={onClose} onSuccess={onSuccess} />}
          {tab === 'move'   && <MoveMemberSection   freeShelves={freeShelves} takenRows={takenRows} onClose={onClose} onSuccess={onSuccess} />}
        </div>
      </div>
    </ModalOverlay>
  )
}

function AddMemberSection({ freeShelves, onClose, onSuccess }: {
  freeShelves: Shelf[]
  onClose: () => void
  onSuccess: () => void
}) {
  const [shelfType, setShelfType] = useState<'half' | 'full'>('half')
  const [firstName, setFirstName] = useState('')
  const [lastName, setLastName] = useState('')
  const [email, setEmail] = useState('')
  const [phone, setPhone] = useState('')
  const [memberType, setMemberType] = useState<'standard' | 'volunteer' | 'comped'>('standard')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')

  const halfOptions = useMemo(
    () => freeShelves.filter(s => /\.(L|R)$/i.test(s.slot_id)).map(s => ({ slotId: s.slot_id, display: s.slot_id, claimFull: false })),
    [freeShelves]
  )
  const fullOptions = useMemo(() => {
    const opts: { slotId: string; display: string; claimFull: boolean }[] = []
    freeShelves.filter(s => /\.F$/i.test(s.slot_id)).forEach(s => opts.push({ slotId: s.slot_id, display: s.slot_id, claimFull: false }))
    const freeSet = new Set(freeShelves.map(s => s.slot_id))
    const seen = new Set<string>()
    for (const s of freeShelves) {
      if (!/\.L$/i.test(s.slot_id)) continue
      const parts = s.slot_id.split('.')
      const mate = `${parts[0]}.${parts[1]}.R`
      if (freeSet.has(mate) && !seen.has(s.slot_id)) {
        seen.add(s.slot_id); seen.add(mate)
        opts.push({ slotId: s.slot_id, display: `${parts[0]}.${parts[1]} — Full Pair`, claimFull: true })
      }
    }
    return opts
  }, [freeShelves])

  const currentOptions = shelfType === 'half' ? halfOptions : fullOptions
  const [selectedSlotId, setSelectedSlotId] = useState(halfOptions[0]?.slotId ?? '')

  function handleTypeChange(type: 'half' | 'full') {
    setShelfType(type)
    const opts = type === 'half' ? halfOptions : fullOptions
    setSelectedSlotId(opts[0]?.slotId ?? '')
  }

  const chosenOption = currentOptions.find(o => o.slotId === selectedSlotId)

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    if (!chosenOption) return
    const fullName = `${firstName.trim()} ${lastName.trim()}`
    const shelf = chosenOption.claimFull
      ? `${chosenOption.slotId.replace(/\.L$/i, '')} (Full)`
      : chosenOption.slotId
    if (!window.confirm(`Add "${fullName}" to shelf ${shelf}?`)) return
    setSaving(true); setError('')
    try {
      const res = await fetch('/api/admin/assign', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ slotId: chosenOption.slotId, memberName: fullName, memberEmail: email, phoneLast4: phone, memberType, claimFull: chosenOption.claimFull }),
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

  if (halfOptions.length === 0 && fullOptions.length === 0) {
    return <p className="text-zinc-400 text-sm py-2">No free shelves available.</p>
  }

  return (
    <form onSubmit={handleSubmit} className="flex flex-col gap-4">
      <ModalField label="Shelf Type">
        <div className="flex rounded-xl overflow-hidden border border-zinc-700">
          {(['half', 'full'] as const).map(t => (
            <button key={t} type="button" onClick={() => handleTypeChange(t)}
              className={`flex-1 py-2 text-sm font-semibold transition-colors ${shelfType === t ? 'bg-emerald-600 text-white' : 'bg-zinc-800 text-zinc-400 hover:text-zinc-200'}`}>
              {t === 'half' ? 'Half Shelf' : 'Full Shelf'}
            </button>
          ))}
        </div>
      </ModalField>
      <ModalField label="Shelf">
        {currentOptions.length === 0 ? (
          <p className="text-zinc-500 text-xs py-1">No free {shelfType} shelves available.</p>
        ) : (
          <select value={selectedSlotId} onChange={e => setSelectedSlotId(e.target.value)} className={modalSelectCls('emerald')}>
            {currentOptions.map(o => <option key={o.slotId} value={o.slotId}>{o.display}</option>)}
          </select>
        )}
      </ModalField>
      <ModalField label="First Name">
        <input type="text" required autoFocus value={firstName}
          onChange={e => setFirstName(e.target.value.length === 1 ? e.target.value.toUpperCase() : e.target.value)}
          className={modalInputCls('emerald')} placeholder="Jane" />
      </ModalField>
      <ModalField label="Last Name">
        <input type="text" required value={lastName}
          onChange={e => setLastName(e.target.value.length === 1 ? e.target.value.toUpperCase() : e.target.value)}
          className={modalInputCls('emerald')} placeholder="Doe" />
      </ModalField>
      <ModalField label="Email">
        <input type="email" required value={email} onChange={e => setEmail(e.target.value)} className={modalInputCls('emerald')} placeholder="member@example.com" />
      </ModalField>
      <ModalField label="4-Digit PIN">
        <input type="text" inputMode="numeric" pattern="[0-9]{4}" maxLength={4} required
          value={phone} onChange={e => setPhone(e.target.value.replace(/\D/g, '').slice(0, 4))}
          className={modalInputCls('emerald')} placeholder="1234" />
        <p className="text-xs text-zinc-600">Used to verify identity when vacating.</p>
      </ModalField>
      <ModalField label="Member Type">
        <select value={memberType} onChange={e => setMemberType(e.target.value as 'standard' | 'volunteer' | 'comped')} className={modalSelectCls('emerald')}>
          <option value="standard">Standard</option>
          <option value="volunteer">Volunteer</option>
          <option value="comped">Comped</option>
        </select>
      </ModalField>
      {error && <div className="text-xs text-red-400 bg-red-950/40 border border-red-800/40 rounded-lg px-3 py-2">{error}</div>}
      <div className="flex gap-2 pt-1">
        <button type="button" onClick={onClose} className="flex-1 py-2.5 rounded-xl bg-zinc-800 hover:bg-zinc-700 text-zinc-300 font-medium text-sm transition-colors">Cancel</button>
        <button type="submit" disabled={saving || currentOptions.length === 0} className="flex-1 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-40 text-white font-medium text-sm transition-colors">
          {saving ? 'Adding…' : 'Add Member'}
        </button>
      </div>
    </form>
  )
}

function RemoveMemberSection({ takenRows, onClose, onSuccess }: {
  takenRows: { shelf: Shelf; assignment: Assignment }[]
  onClose: () => void
  onSuccess: () => void
}) {
  const memberEntries = useMemo(() => {
    const byKey = new Map<string, { key: string; name: string; ids: string[]; slots: string[]; email: string; since: string; pair: [string, string] | null }>()
    for (const { shelf, assignment } of takenRows) {
      const key = (assignment.member_email || assignment.member_name).toLowerCase()
      if (!byKey.has(key)) byKey.set(key, { key, name: assignment.member_name, ids: [], slots: [], email: assignment.member_email, since: assignment.claimed_at, pair: null })
      const entry = byKey.get(key)!
      entry.ids.push(assignment.id)
      entry.slots.push(shelf.slot_id)
    }
    return [...byKey.values()]
      .map(e => {
        const slots = [...e.slots].sort()
        let pair: [string, string] | null = null
        for (const slot of slots) {
          if (!/\.L$/i.test(slot)) continue
          const mate = slot.replace(/\.L$/i, '.R')
          if (slots.includes(mate)) { pair = [slot, mate]; break }
        }
        return { ...e, slots, pair }
      })
      .sort((a, b) => a.name.localeCompare(b.name))
  }, [takenRows])

  const [memberKey, setMemberKey] = useState(memberEntries[0]?.key ?? '')
  const [removeAction, setRemoveAction] = useState<'full-pair' | 'half-L' | 'half-R' | 'single'>(() =>
    memberEntries[0]?.pair ? 'full-pair' : 'single'
  )
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')

  const selected = useMemo(() => memberEntries.find(e => e.key === memberKey), [memberEntries, memberKey])
  const comboEntries = useMemo(() => memberEntries.map(e => ({ key: e.key, label: e.name })), [memberEntries])

  useEffect(() => {
    setRemoveAction(selected?.pair ? 'full-pair' : 'single')
    setError('')
  }, [memberKey]) // eslint-disable-line react-hooks/exhaustive-deps

  // Determine which assignment IDs to vacate based on removeAction
  const idsToRemove = useMemo(() => {
    if (!selected) return []
    if (removeAction === 'full-pair' || removeAction === 'single') return selected.ids
    const targetSlot = removeAction === 'half-L' ? selected.pair?.[0] : selected.pair?.[1]
    return selected.ids.filter((id, i) => selected.slots[i] === targetSlot)
  }, [selected, removeAction])

  async function handleRemove() {
    if (!idsToRemove.length || !selected) return
    const slots = idsToRemove.length === selected.ids.length
      ? selected.slots.join(', ')
      : (removeAction === 'half-L' ? selected.pair?.[0] : selected.pair?.[1]) ?? selected.slots[0]
    if (!window.confirm(`Remove "${selected.name}" from shelf ${slots}? They will receive a confirmation email.`)) return
    setSaving(true); setError('')
    try {
      for (const id of idsToRemove) {
        const res = await fetch(`/api/admin/assignments/${id}/vacate`, { method: 'POST' })
        const data = await res.json()
        if (!res.ok) { setError(data.error); return }
      }
      onSuccess()
    } catch {
      setError('Network error.')
    } finally {
      setSaving(false)
    }
  }

  if (takenRows.length === 0) {
    return <p className="text-zinc-400 text-sm py-2">No shelves are currently taken.</p>
  }

  return (
    <div className="flex flex-col gap-4">
      <p className="text-zinc-500 text-sm">Vacate a member&apos;s shelf and remove their assignment.</p>
      <ModalField label="Member">
        <MemberCombobox entries={comboEntries} value={memberKey} onChange={setMemberKey} color="rose" />
      </ModalField>
      {selected && (
        <div className="bg-zinc-800/60 border border-zinc-700/50 rounded-xl p-3 space-y-1.5">
          <div className="flex gap-3"><span className="text-zinc-600 w-12 shrink-0 text-xs">Shelf</span><span className="text-zinc-300 text-xs font-mono">{selected.slots.join(', ')}</span></div>
          <div className="flex gap-3"><span className="text-zinc-600 w-12 shrink-0 text-xs">Email</span><span className="text-zinc-400 text-xs">{selected.email}</span></div>
          <div className="flex gap-3"><span className="text-zinc-600 w-12 shrink-0 text-xs">Since</span><span className="text-zinc-500 text-xs">{new Date(selected.since).toLocaleDateString('en-US')}</span></div>
        </div>
      )}
      {selected?.pair && (
        <ModalField label="What to Remove">
          <div className="flex flex-col gap-1">
            {([
              { value: 'full-pair' as const, label: `Full shelf — ${selected.pair[0]} + ${selected.pair[1]}` },
              { value: 'half-L' as const,    label: `${selected.pair[0]} only` },
              { value: 'half-R' as const,    label: `${selected.pair[1]} only` },
            ]).map(opt => (
              <label key={opt.value} className="flex items-start gap-2.5 cursor-pointer bg-zinc-800 rounded-xl px-3 py-2.5">
                <input type="radio" name="removeAction" value={opt.value} checked={removeAction === opt.value}
                  onChange={() => setRemoveAction(opt.value)} className="mt-0.5 accent-rose-500" />
                <span className="text-sm text-zinc-300">{opt.label}</span>
              </label>
            ))}
          </div>
        </ModalField>
      )}
      {error && <div className="text-xs text-red-400 bg-red-950/40 border border-red-800/40 rounded-lg px-3 py-2">{error}</div>}
      <div className="flex gap-2 pt-1">
        <button onClick={onClose} className="flex-1 py-2.5 rounded-xl bg-zinc-800 hover:bg-zinc-700 text-zinc-300 font-medium text-sm transition-colors">Cancel</button>
        <button onClick={handleRemove} disabled={saving} className="flex-1 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-500 disabled:opacity-40 text-white font-medium text-sm transition-colors">
          {saving ? 'Removing…' : 'Remove Member'}
        </button>
      </div>
    </div>
  )
}

function MoveMemberSection({ freeShelves, takenRows, onClose, onSuccess }: {
  freeShelves: Shelf[]
  takenRows: { shelf: Shelf; assignment: Assignment }[]
  onClose: () => void
  onSuccess: () => void
}) {
  // Build unique member entries, detecting adjacent same-owner pairs
  const memberEntries = useMemo(() => {
    const byKey = new Map<string, { key: string; name: string; slots: string[] }>()
    for (const { shelf, assignment } of takenRows) {
      const key = (assignment.member_email || assignment.member_name).toLowerCase()
      if (!byKey.has(key)) byKey.set(key, { key, name: assignment.member_name, slots: [] })
      byKey.get(key)!.slots.push(shelf.slot_id)
    }
    return [...byKey.values()]
      .map(e => {
        const slots = [...e.slots].sort()
        let pair: [string, string] | null = null
        for (const slot of slots) {
          if (!/\.L$/i.test(slot)) continue
          const mate = slot.replace(/\.L$/i, '.R')
          if (slots.includes(mate)) { pair = [slot, mate]; break }
        }
        return { ...e, slots, pair }
      })
      .sort((a, b) => a.name.localeCompare(b.name))
  }, [takenRows])

  const [memberKey, setMemberKey] = useState(memberEntries[0]?.key ?? '')
  const [moveAction, setMoveAction] = useState<'full-pair' | 'half-L' | 'half-R' | 'single'>(() =>
    memberEntries[0]?.pair ? 'full-pair' : 'single'
  )
  const [destType, setDestType] = useState<'half' | 'full'>('half')
  const [toSlotId, setToSlotId] = useState('')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')

  const selectedMember = useMemo(() => memberEntries.find(e => e.key === memberKey), [memberEntries, memberKey])

  // Reset move action and destType when member selection changes
  useEffect(() => {
    setMoveAction(selectedMember?.pair ? 'full-pair' : 'single')
    setDestType('half')
    setError('')
  }, [memberKey]) // eslint-disable-line react-hooks/exhaustive-deps

  const freeSlotIds = useMemo(() => new Set(freeShelves.map(s => s.slot_id)), [freeShelves])

  const destShelves = useMemo(() => {
    if (!selectedMember) return freeShelves
    if (moveAction === 'full-pair') {
      // Only show L slots where both halves are free
      return freeShelves.filter(s => {
        if (!/\.L$/i.test(s.slot_id)) return false
        const parts = s.slot_id.split('.')
        return freeSlotIds.has(`${parts[0]}.${parts[1]}.R`)
      })
    }
    if (moveAction === 'half-L' || moveAction === 'half-R') {
      return freeShelves.filter(s => /\.(L|R)$/i.test(s.slot_id))
    }
    // single shelf member — filter by destType toggle
    if (destType === 'full') {
      return freeShelves.filter(s => {
        if (!/\.L$/i.test(s.slot_id)) return false
        const parts = s.slot_id.split('.')
        return freeSlotIds.has(`${parts[0]}.${parts[1]}.R`)
      })
    }
    return freeShelves.filter(s => /\.(L|R)$/i.test(s.slot_id))
  }, [freeShelves, freeSlotIds, selectedMember, moveAction, destType])

  // Keep toSlotId valid when destShelves changes
  useEffect(() => {
    setToSlotId(prev => destShelves.find(s => s.slot_id === prev) ? prev : (destShelves[0]?.slot_id ?? ''))
  }, [destShelves])

  const { fromSlotId, claimFull } = useMemo(() => {
    if (!selectedMember) return { fromSlotId: '', claimFull: false }
    if (moveAction === 'full-pair') return { fromSlotId: selectedMember.pair?.[0] ?? selectedMember.slots[0], claimFull: true }
    if (moveAction === 'half-R') return { fromSlotId: selectedMember.pair?.[1] ?? selectedMember.slots[0], claimFull: false }
    if (moveAction === 'single') return { fromSlotId: selectedMember.slots[0], claimFull: destType === 'full' }
    return { fromSlotId: selectedMember.slots[0], claimFull: false }
  }, [selectedMember, moveAction, destType])

  async function handleMove() {
    if (!fromSlotId || !toSlotId || !selectedMember) return
    const destLabel = claimFull ? `${toSlotId.replace(/\.L$/i, '')} (Full)` : toSlotId
    if (!window.confirm(`Move "${selectedMember.name}" from ${fromSlotId} to ${destLabel}?`)) return
    setSaving(true); setError('')
    try {
      const res = await fetch('/api/admin/move', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ fromSlotId, toSlotId, claimFull }),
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

  if (takenRows.length === 0) return <p className="text-zinc-400 text-sm py-2">No members are currently assigned.</p>
  if (freeShelves.length === 0) return <p className="text-zinc-400 text-sm py-2">No free shelves available to move to.</p>

  return (
    <div className="flex flex-col gap-4">
      <p className="text-zinc-500 text-sm">Move a member&apos;s shelf to a different available shelf.</p>
      <ModalField label="Member">
        <MemberCombobox entries={memberEntries.map(e => ({ key: e.key, label: e.name }))} value={memberKey} onChange={setMemberKey} color="blue" />
      </ModalField>
      {selectedMember && (
        <div className="bg-zinc-800/60 border border-zinc-700/50 rounded-xl p-3">
          <div className="flex gap-3"><span className="text-zinc-600 w-16 shrink-0 text-xs">Current</span><span className="text-zinc-300 text-xs font-mono">{selectedMember.slots.join(', ')}</span></div>
        </div>
      )}
      {selectedMember?.pair && (
        <ModalField label="What to Move">
          <div className="flex flex-col gap-1">
            {([
              { value: 'full-pair' as const, label: `Full shelf — ${selectedMember.pair[0]} + ${selectedMember.pair[1]}` },
              { value: 'half-L' as const, label: `${selectedMember.pair[0]} only — ${selectedMember.pair[1]} will be vacated` },
              { value: 'half-R' as const, label: `${selectedMember.pair[1]} only — ${selectedMember.pair[0]} will be vacated` },
            ]).map(opt => (
              <label key={opt.value} className="flex items-start gap-2.5 cursor-pointer bg-zinc-800 rounded-xl px-3 py-2.5">
                <input type="radio" name="moveAction" value={opt.value} checked={moveAction === opt.value}
                  onChange={() => setMoveAction(opt.value)} className="mt-0.5 accent-violet-500" />
                <span className="text-sm text-zinc-300">{opt.label}</span>
              </label>
            ))}
          </div>
        </ModalField>
      )}
      {moveAction === 'single' && (
        <ModalField label="Shelf Type">
          <div className="flex rounded-xl overflow-hidden border border-zinc-700">
            {(['half', 'full'] as const).map(t => (
              <button key={t} onClick={() => setDestType(t)}
                className={`flex-1 py-2 text-sm font-medium transition-colors ${destType === t ? 'bg-blue-600 text-white' : 'bg-zinc-800 text-zinc-400 hover:text-zinc-200'}`}>
                {t === 'half' ? 'Half Shelf' : 'Full Shelf'}
              </button>
            ))}
          </div>
        </ModalField>
      )}
      <ModalField label="Move To">
        {destShelves.length === 0 ? (
          <p className="text-zinc-500 text-xs py-1">No compatible free shelves available.</p>
        ) : (
          <select value={toSlotId} onChange={e => setToSlotId(e.target.value)} className={modalSelectCls('blue')}>
            {destShelves.map(s => {
              const display = (moveAction === 'full-pair' || (moveAction === 'single' && destType === 'full'))
                ? (() => { const p = s.slot_id.split('.'); return `${p[0]}.${p[1]} — Full Pair` })()
                : s.slot_id
              return <option key={s.slot_id} value={s.slot_id}>{display}</option>
            })}
          </select>
        )}
      </ModalField>
      {error && <div className="text-xs text-red-400 bg-red-950/40 border border-red-800/40 rounded-lg px-3 py-2">{error}</div>}
      <div className="flex gap-2 pt-1">
        <button onClick={onClose} className="flex-1 py-2.5 rounded-xl bg-zinc-800 hover:bg-zinc-700 text-zinc-300 font-medium text-sm transition-colors">Cancel</button>
        <button onClick={handleMove} disabled={saving || !toSlotId || destShelves.length === 0}
          className="flex-1 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-500 disabled:opacity-40 text-white font-medium text-sm transition-colors">
          {saving ? 'Moving…' : 'Move Member'}
        </button>
      </div>
    </div>
  )
}
