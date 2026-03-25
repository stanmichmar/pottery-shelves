'use client'

import { useState, useEffect, useMemo } from 'react'
import { useRouter } from 'next/navigation'

interface ShelfRecord {
  slot_id: string
  unit: string
  type: 'half' | 'full'
  unit_type: 'member' | 'ops'
}

interface AssignmentRecord {
  id: string
  slot_id: string
  member_name: string
  member_email: string
  claimed_at: string
}

interface ShelfOption {
  slotId: string
  display: string
  unit: string
  claimFull: boolean
}

interface AssignmentGroup {
  label: string
  sublabel: string
  representative: AssignmentRecord
  isPair: boolean
}

type Step =
  | 'home'
  | 'claim-type'
  | 'claim-select'
  | 'claim-form'
  | 'claim-success'
  | 'vacate-select'
  | 'vacate-confirm'
  | 'vacate-success'
  | 'move-from'
  | 'move-type'
  | 'move-select'
  | 'move-confirm'
  | 'move-success'
  | 'update-form'
  | 'update-success'

interface Props {
  email: string
  name: string
  accountId: string
}

const inputCls = 'w-full px-4 py-3 bg-zinc-800 border border-zinc-700 focus:border-[#b24a9a] focus:ring-2 focus:ring-[#b24a9a]/20 rounded-xl text-zinc-100 placeholder-zinc-600 outline-none text-sm transition'

function clientMateOf(slotId: string): string | null {
  const parts = slotId.split('.')
  if (parts.length < 3) return null
  const side = parts[2].toUpperCase()
  if (side !== 'L' && side !== 'R') return null
  return `${parts[0]}.${parts[1]}.${side === 'L' ? 'R' : 'L'}`
}

function groupAssignments(assignments: AssignmentRecord[]): AssignmentGroup[] {
  const seenIds = new Set<string>()
  const groups: AssignmentGroup[] = []
  for (const a of assignments) {
    if (seenIds.has(a.id)) continue
    seenIds.add(a.id)
    const mateSlotId = clientMateOf(a.slot_id)
    const mate = mateSlotId
      ? assignments.find(b => b.slot_id === mateSlotId && b.member_email === a.member_email)
      : null
    if (mate && !seenIds.has(mate.id)) {
      seenIds.add(mate.id)
      const parts = a.slot_id.split('.')
      groups.push({
        label: `${parts[0]}.${parts[1]} — Full Shelf`,
        sublabel: `${a.slot_id} + ${mate.slot_id}`,
        representative: a,
        isPair: true,
      })
    } else {
      groups.push({ label: a.slot_id, sublabel: 'Half Shelf', representative: a, isPair: false })
    }
  }
  return groups
}

// ── Shelf cell inside the member unit card ────────────────────────────────────
function MemberShelfCell({ slotId, isTaken, isSelectable }: {
  slotId: string; isTaken: boolean; isSelectable: boolean
}) {
  return (
    <div className={`flex-1 rounded-lg px-2.5 py-2 border min-w-0 transition-all ${
      isTaken
        ? 'bg-zinc-800/70 border-zinc-700/60'
        : isSelectable
          ? 'bg-emerald-500/5 border-emerald-500/30'
          : 'bg-transparent border-zinc-800 border-dashed opacity-40'
    }`}>
      <div className="font-mono text-[9px] text-zinc-600 truncate mb-0.5">{slotId}</div>
      {isTaken
        ? <div className="text-xs font-medium text-zinc-500 truncate">Taken</div>
        : isSelectable
          ? <div className="text-xs font-semibold text-emerald-400 truncate">Available</div>
          : <div className="text-xs text-zinc-700 italic truncate">—</div>
      }
    </div>
  )
}

// ── Unit card for member shelf selection ──────────────────────────────────────
function MemberUnitCard({ unit, rowMap, takenSlots, claimType, onSelect }: {
  unit: string
  rowMap: Map<string, ShelfRecord[]>
  takenSlots: Set<string>
  claimType: 'half' | 'full'
  onSelect: (opt: ShelfOption) => void
}) {
  const sortedRows = [...rowMap.keys()].sort((a, b) => parseInt(b) - parseInt(a))

  return (
    <div className="bg-zinc-900 border border-zinc-800 rounded-2xl overflow-hidden">
      <div className="flex items-center gap-2.5 px-4 py-3 border-b border-zinc-800">
        <div className="w-8 h-8 rounded-lg bg-[#b24a9a]/10 border border-[#b24a9a]/20 flex items-center justify-center font-black text-[#b24a9a] text-sm">
          {unit}
        </div>
        <span className="font-semibold text-zinc-200 text-sm">Unit {unit}</span>
        <span className="text-xs text-zinc-600">{sortedRows.length} rows</span>
        <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-emerald-500/10 border border-emerald-500/20 text-emerald-400">Members</span>
      </div>
      <div className="p-3 flex flex-col gap-1.5">
        {sortedRows.map(rowNum => {
          const rowShelves = rowMap.get(rowNum)!
          const isFull = rowShelves.length === 1 && rowShelves[0].type === 'full'

          if (isFull) {
            const shelf = rowShelves[0]
            const isTaken = takenSlots.has(shelf.slot_id)
            const isSelectable = claimType === 'full' && !isTaken
            return (
              <div key={rowNum} className="flex gap-1.5 items-stretch">
                <span className="text-[10px] font-mono text-zinc-700 w-5 text-right shrink-0 pt-2">{rowNum}</span>
                <div
                  onClick={isSelectable ? () => onSelect({ slotId: shelf.slot_id, display: shelf.slot_id, unit, claimFull: false }) : undefined}
                  className={`flex-1 rounded-lg px-2.5 py-2 border min-w-0 transition-all ${
                    isTaken
                      ? 'bg-zinc-800/70 border-zinc-700/60'
                      : isSelectable
                        ? 'bg-emerald-500/5 border-emerald-500/30 hover:bg-emerald-500/15 hover:border-emerald-500/60 cursor-pointer'
                        : 'bg-transparent border-zinc-800 border-dashed opacity-40'
                  }`}
                >
                  <div className="font-mono text-[9px] text-zinc-600 truncate mb-0.5">{shelf.slot_id}</div>
                  {isTaken
                    ? <div className="text-xs font-medium text-zinc-500">Taken</div>
                    : isSelectable
                      ? <div className="text-xs font-semibold text-emerald-400">Available</div>
                      : <div className="text-xs text-zinc-700 italic">Half shelf only</div>
                  }
                </div>
              </div>
            )
          }

          const sorted = [...rowShelves].sort((a, b) => a.slot_id.localeCompare(b.slot_id))
          const bothFree = sorted.every(s => !takenSlots.has(s.slot_id))

          if (claimType === 'full') {
            const isSelectable = bothFree
            const opt: ShelfOption = {
              slotId: sorted[0].slot_id,
              display: `${sorted[0].slot_id} + ${sorted[1]?.slot_id ?? ''}`,
              unit,
              claimFull: true,
            }
            return (
              <div
                key={rowNum}
                onClick={isSelectable ? () => onSelect(opt) : undefined}
                className={`flex gap-1.5 items-stretch ${isSelectable ? 'cursor-pointer group' : ''}`}
              >
                <span className="text-[10px] font-mono text-zinc-700 w-5 text-right shrink-0 pt-2">{rowNum}</span>
                {sorted.map(shelf => {
                  const isTaken = takenSlots.has(shelf.slot_id)
                  return (
                    <div key={shelf.slot_id} className={`flex-1 rounded-lg px-2.5 py-2 border min-w-0 transition-all ${
                      isTaken
                        ? 'bg-zinc-800/70 border-zinc-700/60'
                        : isSelectable
                          ? 'bg-emerald-500/5 border-emerald-500/30 group-hover:bg-emerald-500/15 group-hover:border-emerald-500/60'
                          : 'bg-transparent border-zinc-800 border-dashed opacity-40'
                    }`}>
                      <div className="font-mono text-[9px] text-zinc-600 truncate mb-0.5">{shelf.slot_id}</div>
                      {isTaken
                        ? <div className="text-xs font-medium text-zinc-500">Taken</div>
                        : isSelectable
                          ? <div className="text-xs font-semibold text-emerald-400">Available</div>
                          : <div className="text-xs text-zinc-700 italic">—</div>
                      }
                    </div>
                  )
                })}
              </div>
            )
          }

          return (
            <div key={rowNum} className="flex gap-1.5 items-stretch">
              <span className="text-[10px] font-mono text-zinc-700 w-5 text-right shrink-0 pt-2">{rowNum}</span>
              {sorted.map(shelf => {
                const isTaken = takenSlots.has(shelf.slot_id)
                return (
                  <div
                    key={shelf.slot_id}
                    onClick={!isTaken ? () => onSelect({ slotId: shelf.slot_id, display: shelf.slot_id, unit, claimFull: false }) : undefined}
                    className={`flex-1 rounded-lg px-2.5 py-2 border min-w-0 transition-all ${
                      isTaken
                        ? 'bg-zinc-800/70 border-zinc-700/60'
                        : 'bg-emerald-500/5 border-emerald-500/30 hover:bg-emerald-500/15 hover:border-emerald-500/60 cursor-pointer'
                    }`}
                  >
                    <div className="font-mono text-[9px] text-zinc-600 truncate mb-0.5">{shelf.slot_id}</div>
                    {isTaken
                      ? <div className="text-xs font-medium text-zinc-500">Taken</div>
                      : <div className="text-xs font-semibold text-emerald-400">Available</div>
                    }
                  </div>
                )
              })}
            </div>
          )
        })}
      </div>
    </div>
  )
}

// ── Shared screen wrapper ──────────────────────────────────────────────────────
function Screen({ title, subtitle, onBack, wide, children }: {
  title: string; subtitle?: string; onBack?: () => void; wide?: boolean; children: React.ReactNode
}) {
  return (
    <div className="min-h-screen bg-zinc-950 px-5 pt-10 pb-10">
      <div className={`mx-auto ${wide ? 'max-w-3xl' : 'max-w-sm'}`}>
        <div className="flex items-center gap-3 mb-6">
          {onBack && (
            <button onClick={onBack} className="w-8 h-8 rounded-xl bg-zinc-800 hover:bg-zinc-700 flex items-center justify-center text-zinc-400 hover:text-zinc-100 transition-colors shrink-0">
              <svg width="14" height="14" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M15.75 19.5 8.25 12l7.5-7.5" />
              </svg>
            </button>
          )}
          <div>
            <h2 className="font-bold text-zinc-100 text-lg leading-tight">{title}</h2>
            {subtitle && <p className="text-zinc-500 text-xs mt-0.5">{subtitle}</p>}
          </div>
        </div>
        {children}
      </div>
    </div>
  )
}

// ── Main component ─────────────────────────────────────────────────────────────
export default function MemberFlow({ email, name, accountId }: Props) {
  const router = useRouter()

  const [step, setStep] = useState<Step>('home')
  const [claimType, setClaimType] = useState<'half' | 'full'>('half')
  const [shelves, setShelves] = useState<ShelfRecord[]>([])
  const [takenSlots, setTakenSlots] = useState<Set<string>>(new Set())
  const [myAssignments, setMyAssignments] = useState<AssignmentRecord[]>([])
  const [selectedShelf, setSelectedShelf] = useState<ShelfOption | null>(null)
  const [selectedAssignment, setSelectedAssignment] = useState<AssignmentRecord | null>(null)
  const [firstName, setFirstName] = useState(() => name.split(' ')[0] ?? '')
  const [lastName, setLastName] = useState(() => name.split(' ').slice(1).join(' '))
  const [pin, setPin] = useState('')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [loadingData, setLoadingData] = useState(false)
  const [claimedSlots, setClaimedSlots] = useState<string[]>([])
  const [vacatedSlots, setVacatedSlots] = useState<string[]>([])
  const [moveFromAssignment, setMoveFromAssignment] = useState<AssignmentRecord | null>(null)
  const [moveClaimType, setMoveClaimType] = useState<'half' | 'full'>('half')
  const [movedFrom, setMovedFrom] = useState('')
  const [newEmail, setNewEmail] = useState('')
  const [newPin, setNewPin] = useState('')

  useEffect(() => {
    if (!email) { router.replace('/'); return }
    fetch(`/api/member/assignments?email=${encodeURIComponent(email)}`)
      .then(r => r.json())
      .then(data => { if (Array.isArray(data)) setMyAssignments(data) })
      .catch(() => {})
  }, [email, router])

  async function loadShelves() {
    setLoadingData(true)
    try {
      const res = await fetch('/api/shelves')
      const data = await res.json()
      setShelves(data.shelves ?? [])
      setTakenSlots(new Set(data.takenSlots ?? []))
    } finally {
      setLoadingData(false)
    }
  }

  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  async function loadMyAssignments() {
    setLoadingData(true)
    try {
      const res = await fetch(`/api/member/assignments?email=${encodeURIComponent(email)}`)
      const data = await res.json()
      setMyAssignments(Array.isArray(data) ? data : [])
    } finally {
      setLoadingData(false)
    }
  }

  const unitMap = useMemo(() => {
    const units = new Map<string, Map<string, ShelfRecord[]>>()
    for (const shelf of shelves) {
      if (shelf.unit_type !== 'member') continue
      const parts = shelf.slot_id.split('.')
      const unit = parts[0]
      const row = parts[1]
      if (!units.has(unit)) units.set(unit, new Map())
      const rows = units.get(unit)!
      if (!rows.has(row)) rows.set(row, [])
      rows.get(row)!.push(shelf)
    }
    return units
  }, [shelves])

  const sortedUnits = useMemo(() => [...unitMap.keys()].sort(), [unitMap])

  const myGroups = useMemo(() => groupAssignments(myAssignments), [myAssignments])

  const availableCount = useMemo(() => {
    let count = 0
    for (const rowMap of unitMap.values()) {
      for (const rowShelves of rowMap.values()) {
        const isFull = rowShelves.length === 1 && rowShelves[0].type === 'full'
        if (claimType === 'full') {
          if (isFull && !takenSlots.has(rowShelves[0].slot_id)) count++
          else if (!isFull && rowShelves.every(s => !takenSlots.has(s.slot_id))) count++
        } else {
          if (!isFull) count += rowShelves.filter(s => !takenSlots.has(s.slot_id)).length
        }
      }
    }
    return count
  }, [unitMap, takenSlots, claimType])

  function reset() {
    setStep('home')
    setError('')
    setPin('')
    setNewEmail('')
    setNewPin('')
    setSelectedShelf(null)
    setSelectedAssignment(null)
    setClaimedSlots([])
    setVacatedSlots([])
    setFirstName(name.split(' ')[0] ?? '')
    setLastName(name.split(' ').slice(1).join(' '))
  }

  async function handleClaim() {
    if (!selectedShelf) return
    if (!firstName.trim()) { setError('Please enter your first name.'); return }
    if (!lastName.trim()) { setError('Please enter your last name.'); return }
    if (!/^\d{4}$/.test(pin)) { setError('PIN must be exactly 4 digits.'); return }
    const memberName = `${firstName.trim()} ${lastName.trim()}`
    setSaving(true); setError('')
    try {
      const res = await fetch('/api/claim', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ slotId: selectedShelf.slotId, name: memberName, email, phone_last4: pin, claimFull: selectedShelf.claimFull, neonAccountId: accountId || null }),
      })
      const data = await res.json()
      if (!res.ok) { setError(data.error); return }
      setClaimedSlots([data.slotId, ...(data.mate ? [data.mate] : [])])
      setStep('claim-success')
    } catch { setError('Network error. Please try again.') }
    finally { setSaving(false) }
  }

  async function handleVacate() {
    if (!selectedAssignment) return
    if (!/^\d{4}$/.test(pin)) { setError('PIN must be exactly 4 digits.'); return }
    setSaving(true); setError('')
    try {
      const res = await fetch('/api/vacate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ slotId: selectedAssignment.slot_id, pin }),
      })
      const data = await res.json()
      if (!res.ok) { setError(data.error); return }
      setVacatedSlots([data.slotId, ...(data.mate ? [data.mate] : [])])
      setStep('vacate-success')
    } catch { setError('Network error. Please try again.') }
    finally { setSaving(false) }
  }

  async function handleMove() {
    if (!moveFromAssignment || !selectedShelf) return
    if (!/^\d{4}$/.test(pin)) { setError('PIN must be exactly 4 digits.'); return }
    setSaving(true); setError('')
    try {
      const res = await fetch('/api/member/move', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ fromSlotId: moveFromAssignment.slot_id, toSlotId: selectedShelf.slotId, claimFull: selectedShelf.claimFull, pin }),
      })
      const data = await res.json()
      if (!res.ok) { setError(data.error); return }
      setMovedFrom(moveFromAssignment.slot_id)
      setClaimedSlots([data.toSlotId, ...(data.mate ? [data.mate] : [])])
      setStep('move-success')
    } catch { setError('Network error. Please try again.') }
    finally { setSaving(false) }
  }

  async function handleUpdate() {
    if (!/^\d{4}$/.test(pin)) { setError('PIN must be exactly 4 digits.'); return }
    if (newEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(newEmail)) { setError('Enter a valid email address.'); return }
    if (newPin && !/^\d{4}$/.test(newPin)) { setError('New PIN must be exactly 4 digits.'); return }
    if (!newEmail && !newPin) { setError('Enter a new email, a new PIN, or both.'); return }
    setSaving(true); setError('')
    try {
      const res = await fetch('/api/member/update', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, pin, newEmail: newEmail || undefined, newPin: newPin || undefined }),
      })
      const data = await res.json()
      if (!res.ok) { setError(data.error); return }
      setStep('update-success')
    } catch { setError('Network error. Please try again.') }
    finally { setSaving(false) }
  }

  // ── Home ───────────────────────────────────────────────────────────────────
  if (step === 'home') {
    const hasShelf = myAssignments.length > 0
    return (
      <div className="min-h-screen bg-zinc-950 flex items-start justify-center p-5 pt-10">
        <div className="w-full max-w-sm">
          <div className="text-center mb-8">
            <img src="/ceramics_wordmark.svg" alt="Asmbly Ceramics" className="h-12 w-auto mx-auto mb-5" />
            <p className="text-lg font-semibold tracking-tight text-zinc-100 mt-4">
              {hasShelf ? (
                <><span className="text-zinc-500 font-light">Welcome back, </span><span style={{ color: '#b24a9a' }}>{name || email}</span></>
              ) : (
                <><span className="text-zinc-500 font-light">Welcome, </span><span className="text-zinc-100">{email}</span></>
              )}
            </p>
          </div>
          <div className="space-y-3">
            {!hasShelf && (
              <button onClick={() => { loadShelves(); setStep('claim-type') }} className="w-full bg-zinc-900 border border-zinc-800 hover:border-[#b24a9a]/40 hover:bg-[#b24a9a]/5 rounded-2xl p-5 text-left transition-all group">
                <div className="flex items-center gap-4">
                  <div className="w-10 h-10 rounded-xl bg-emerald-500/10 border border-emerald-500/20 group-hover:border-emerald-500/40 flex items-center justify-center shrink-0 transition-colors">
                    <svg width="18" height="18" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2} className="text-emerald-400"><path strokeLinecap="round" strokeLinejoin="round" d="M12 4.5v15m7.5-7.5h-15" /></svg>
                  </div>
                  <div>
                    <div className="font-semibold text-zinc-100 text-sm group-hover:text-white transition-colors">Claim a Shelf</div>
                    <div className="text-xs text-zinc-600 mt-0.5">Reserve a half or full shelf</div>
                  </div>
                </div>
              </button>
            )}
            {hasShelf && (
              <>
                <button
                  onClick={() => {
                    if (myGroups.length === 1) { setMoveFromAssignment(myGroups[0].representative); loadShelves(); setStep('move-type') }
                    else { setStep('move-from') }
                  }}
                  className="w-full bg-zinc-900 border border-zinc-800 hover:border-[#b24a9a]/30 hover:bg-[#b24a9a]/5 rounded-2xl p-5 text-left transition-all group"
                >
                  <div className="flex items-center gap-4">
                    <div className="w-10 h-10 rounded-xl bg-[#b24a9a]/10 border border-[#b24a9a]/20 group-hover:border-[#b24a9a]/30 flex items-center justify-center shrink-0 transition-colors">
                      <svg width="18" height="18" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2} className="text-[#b24a9a]"><path strokeLinecap="round" strokeLinejoin="round" d="M7.5 21 3 16.5m0 0L7.5 12M3 16.5h13.5m0-13.5L21 7.5m0 0L16.5 12M21 7.5H7.5" /></svg>
                    </div>
                    <div>
                      <div className="font-semibold text-zinc-100 text-sm group-hover:text-white transition-colors">Move My Shelf</div>
                      <div className="text-xs text-zinc-600 mt-0.5">Switch to a different available shelf</div>
                    </div>
                  </div>
                </button>
                <button onClick={() => setStep('vacate-select')} className="w-full bg-zinc-900 border border-zinc-800 hover:border-rose-500/30 hover:bg-rose-500/5 rounded-2xl p-5 text-left transition-all group">
                  <div className="flex items-center gap-4">
                    <div className="w-10 h-10 rounded-xl bg-rose-500/10 border border-rose-500/20 group-hover:border-rose-500/30 flex items-center justify-center shrink-0 transition-colors">
                      <svg width="18" height="18" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2} className="text-rose-400"><path strokeLinecap="round" strokeLinejoin="round" d="M6 18 18 6M6 6l12 12" /></svg>
                    </div>
                    <div>
                      <div className="font-semibold text-zinc-100 text-sm group-hover:text-white transition-colors">Vacate My Shelf</div>
                      <div className="text-xs text-zinc-600 mt-0.5">Release a shelf you currently hold</div>
                    </div>
                  </div>
                </button>
                <button onClick={() => setStep('update-form')} className="w-full bg-zinc-900 border border-zinc-800 hover:border-zinc-600 rounded-2xl p-5 text-left transition-all group">
                  <div className="flex items-center gap-4">
                    <div className="w-10 h-10 rounded-xl bg-zinc-800 border border-zinc-700 flex items-center justify-center shrink-0 transition-colors">
                      <svg width="18" height="18" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2} className="text-zinc-400"><path strokeLinecap="round" strokeLinejoin="round" d="m16.862 4.487 1.687-1.688a1.875 1.875 0 1 1 2.652 2.652L10.582 16.07a4.5 4.5 0 0 1-1.897 1.13L6 18l.8-2.685a4.5 4.5 0 0 1 1.13-1.897l8.932-8.931Z" /></svg>
                    </div>
                    <div>
                      <div className="font-semibold text-zinc-100 text-sm group-hover:text-white transition-colors">Update My Details</div>
                      <div className="text-xs text-zinc-600 mt-0.5">Change your email address or PIN</div>
                    </div>
                  </div>
                </button>
              </>
            )}
          </div>
          <button onClick={() => router.push('/')} className="w-full mt-4 py-2 text-xs text-zinc-700 hover:text-zinc-500 transition-colors">Not you? Back to login</button>
        </div>
      </div>
    )
  }

  // ── Claim Type ─────────────────────────────────────────────────────────────
  if (step === 'claim-type') {
    return (
      <Screen title="Choose Shelf Size" subtitle="Select the type of shelf you need" onBack={reset}>
        <div className="bg-zinc-900 border border-zinc-800 rounded-2xl p-6 shadow-xl space-y-3">
          {([{ type: 'half' as const, label: 'Half Shelf', desc: 'One side of a shelf row' }, { type: 'full' as const, label: 'Full Shelf', desc: 'Both sides of a row or a full-width shelf' }]).map(({ type, label, desc }) => (
            <button key={type} onClick={() => { setClaimType(type); setStep('claim-select') }} className="w-full bg-zinc-800 hover:bg-zinc-700 border border-zinc-700 hover:border-[#b24a9a]/40 rounded-xl p-4 text-left transition-all group">
              <div className="font-semibold text-zinc-100 text-sm group-hover:text-white mb-1">{label}</div>
              <div className="text-xs text-zinc-500">{desc}</div>
            </button>
          ))}
        </div>
      </Screen>
    )
  }

  // ── Claim Select ───────────────────────────────────────────────────────────
  if (step === 'claim-select') {
    return (
      <Screen title={`Select a ${claimType === 'half' ? 'Half' : 'Full'} Shelf`} subtitle={loadingData ? 'Loading…' : `${availableCount} available — tap a shelf to select`} onBack={() => setStep('claim-type')} wide>
        {loadingData ? <div className="py-16 text-center text-zinc-600 text-sm">Loading shelves…</div>
          : availableCount === 0 ? (
            <div className="bg-zinc-900 border border-zinc-800 rounded-2xl p-8 text-center">
              <p className="text-zinc-500 text-sm mb-3">No {claimType} shelves available right now.</p>
              <button onClick={() => setStep('claim-type')} className="text-[#b24a9a] hover:text-[#c45aab] text-xs transition-colors">Try a different size</button>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
              {sortedUnits.map(unit => <MemberUnitCard key={unit} unit={unit} rowMap={unitMap.get(unit)!} takenSlots={takenSlots} claimType={claimType} onSelect={opt => { setSelectedShelf(opt); setStep('claim-form') }} />)}
            </div>
          )}
      </Screen>
    )
  }

  // ── Claim Form ─────────────────────────────────────────────────────────────
  if (step === 'claim-form') {
    return (
      <Screen title="Confirm Your Claim" onBack={() => setStep('claim-select')}>
        <div className="bg-zinc-900 border border-zinc-800 rounded-2xl p-6 shadow-xl space-y-4">
          <div className="bg-zinc-800 rounded-xl px-4 py-3 flex items-center justify-between">
            <span className="text-xs text-zinc-500 uppercase tracking-wider font-semibold">Selected Shelf</span>
            <span className="font-mono font-bold text-[#b24a9a] text-sm">{selectedShelf?.display}</span>
          </div>
          <div className="flex gap-3">
            <div className="flex flex-col gap-1.5 flex-1">
              <label className="text-xs font-semibold text-zinc-500 uppercase tracking-wider">First Name</label>
              <input type="text" required autoFocus value={firstName}
                onChange={e => setFirstName(e.target.value.length === 1 ? e.target.value.toUpperCase() : e.target.value)}
                placeholder="Jane" className={inputCls} />
            </div>
            <div className="flex flex-col gap-1.5 flex-1">
              <label className="text-xs font-semibold text-zinc-500 uppercase tracking-wider">Last Name</label>
              <input type="text" required value={lastName}
                onChange={e => setLastName(e.target.value.length === 1 ? e.target.value.toUpperCase() : e.target.value)}
                placeholder="Doe" className={inputCls} />
            </div>
          </div>
          <div className="flex flex-col gap-1.5">
            <label className="text-xs font-semibold text-zinc-500 uppercase tracking-wider">4-Digit PIN</label>
            <p className="text-xs text-zinc-600">Choose any 4-digit PIN and remember it — you&apos;ll need it to vacate or move your shelf later.</p>
            <input type="tel" inputMode="numeric" pattern="[0-9]{4}" maxLength={4} required value={pin} onChange={e => setPin(e.target.value.replace(/\D/g, '').slice(0, 4))} placeholder="1234" className={inputCls} />
          </div>
          {error && <div className="bg-red-950/60 border border-red-800/50 text-red-300 rounded-xl px-4 py-3 text-xs">{error}</div>}
          <button onClick={handleClaim} disabled={saving || pin.length < 4 || !firstName.trim() || !lastName.trim()} className="w-full py-3 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-40 text-white font-semibold text-sm transition-colors">
            {saving ? 'Claiming…' : 'Claim Shelf'}
          </button>
        </div>
      </Screen>
    )
  }

  // ── Claim Success ──────────────────────────────────────────────────────────
  if (step === 'claim-success') {
    return (
      <Screen title="Shelf Claimed!">
        <div className="bg-zinc-900 border border-zinc-800 rounded-2xl p-6 shadow-xl">
          <div className="text-center py-4">
            <div className="w-14 h-14 rounded-full bg-emerald-500/10 border border-emerald-500/20 flex items-center justify-center mx-auto mb-4">
              <svg width="26" height="26" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2} className="text-emerald-400"><path strokeLinecap="round" strokeLinejoin="round" d="m4.5 12.75 6 6 9-13.5" /></svg>
            </div>
            <p className="text-zinc-400 text-sm mb-3">You&apos;ve been assigned</p>
            <div className="flex flex-wrap gap-2 justify-center mb-4">
              {claimedSlots.map(s => <span key={s} className="font-mono font-bold text-[#b24a9a] bg-[#b24a9a]/10 border border-[#b24a9a]/20 px-3 py-1.5 rounded-lg text-sm">{s}</span>)}
            </div>
            <p className="text-xs text-zinc-600">A confirmation email has been sent to {email}.</p>
          </div>
          <button onClick={() => router.push('/')} className="w-full mt-4 py-3 rounded-xl bg-zinc-800 hover:bg-zinc-700 text-zinc-300 font-semibold text-sm transition-colors">Done</button>
        </div>
      </Screen>
    )
  }

  // ── Vacate Select ──────────────────────────────────────────────────────────
  if (step === 'vacate-select') {
    return (
      <Screen title="Your Shelves" subtitle={loadingData ? 'Loading…' : `${myGroups.length} active shelf${myGroups.length !== 1 ? 's' : ''}`} onBack={reset}>
        <div className="bg-zinc-900 border border-zinc-800 rounded-2xl p-6 shadow-xl">
          {loadingData ? <div className="py-8 text-center text-zinc-600 text-sm">Loading your shelves…</div>
            : myGroups.length === 0 ? (
              <div className="py-8 text-center">
                <p className="text-zinc-500 text-sm">You don&apos;t have any active shelves.</p>
                <button onClick={reset} className="mt-3 text-[#b24a9a] hover:text-[#c45aab] text-xs transition-colors">Go back</button>
              </div>
            ) : (
              <div className="space-y-2">
                {myGroups.map(g => (
                  <button key={g.representative.id} onClick={() => { setSelectedAssignment(g.representative); setStep('vacate-confirm') }} className="w-full bg-zinc-800 hover:bg-rose-500/10 border border-zinc-700 hover:border-rose-500/30 rounded-xl p-4 text-left transition-all group">
                    <div className="flex items-center justify-between">
                      <span className="font-mono font-bold text-zinc-200 group-hover:text-rose-300 transition-colors text-sm">{g.label}</span>
                      <span className="text-[10px] text-zinc-600 group-hover:text-rose-500 transition-colors">Tap to vacate →</span>
                    </div>
                    <div className="text-xs text-zinc-600 mt-1">
                      {g.isPair ? g.sublabel + ' · ' : ''}Claimed {new Date(g.representative.claimed_at).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })}
                    </div>
                  </button>
                ))}
              </div>
            )}
        </div>
      </Screen>
    )
  }

  // ── Vacate Confirm ─────────────────────────────────────────────────────────
  if (step === 'vacate-confirm') {
    const vacateGroup = myGroups.find(g => g.representative.id === selectedAssignment?.id)
    return (
      <Screen title="Vacate Shelf" subtitle="This cannot be undone" onBack={() => { setPin(''); setError(''); setStep('vacate-select') }}>
        <div className="bg-zinc-900 border border-zinc-800 rounded-2xl p-6 shadow-xl space-y-4">
          <div className="bg-zinc-800 rounded-xl p-4 space-y-2">
            <div className="flex justify-between items-center">
              <span className="text-xs text-zinc-500 uppercase tracking-wider font-semibold">Shelf</span>
              <span className="font-mono font-bold text-rose-400 text-sm">{vacateGroup?.label ?? selectedAssignment?.slot_id}</span>
            </div>
            <div className="flex justify-between items-center">
              <span className="text-xs text-zinc-500 uppercase tracking-wider font-semibold">Claimed</span>
              <span className="text-xs text-zinc-400">{selectedAssignment && new Date(selectedAssignment.claimed_at).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })}</span>
            </div>
          </div>
          <div className="flex flex-col gap-1.5">
            <label className="text-xs font-semibold text-zinc-500 uppercase tracking-wider">Confirm with your PIN</label>
            <input type="tel" inputMode="numeric" pattern="[0-9]{4}" maxLength={4} autoFocus required value={pin} onChange={e => setPin(e.target.value.replace(/\D/g, '').slice(0, 4))} placeholder="4-digit PIN" className={inputCls} />
          </div>
          {error && <div className="bg-red-950/60 border border-red-800/50 text-red-300 rounded-xl px-4 py-3 text-xs">{error}</div>}
          <button onClick={handleVacate} disabled={saving || pin.length < 4} className="w-full py-3 rounded-xl bg-rose-600 hover:bg-rose-500 disabled:opacity-40 text-white font-semibold text-sm transition-colors">
            {saving ? 'Vacating…' : 'Vacate Shelf'}
          </button>
        </div>
      </Screen>
    )
  }

  // ── Vacate Success ─────────────────────────────────────────────────────────
  if (step === 'vacate-success') {
    return (
      <Screen title="Shelf Released">
        <div className="bg-zinc-900 border border-zinc-800 rounded-2xl p-6 shadow-xl">
          <div className="text-center py-4">
            <div className="w-14 h-14 rounded-full bg-zinc-800 border border-zinc-700 flex items-center justify-center mx-auto mb-4">
              <svg width="26" height="26" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2} className="text-zinc-400"><path strokeLinecap="round" strokeLinejoin="round" d="m4.5 12.75 6 6 9-13.5" /></svg>
            </div>
            <p className="text-zinc-400 text-sm mb-2">
              {vacatedSlots.length > 1
                ? <>Shelves <span className="font-mono text-zinc-200 font-bold">{vacatedSlots.join(' + ')}</span> have been released.</>
                : <>Shelf <span className="font-mono text-zinc-200 font-bold">{vacatedSlots[0] ?? selectedAssignment?.slot_id}</span> has been released.</>
              }
            </p>
            <p className="text-xs text-zinc-600">A confirmation email has been sent to {email}.</p>
          </div>
          <button onClick={() => router.push('/')} className="w-full mt-4 py-3 rounded-xl bg-zinc-800 hover:bg-zinc-700 text-zinc-300 font-semibold text-sm transition-colors">Done</button>
        </div>
      </Screen>
    )
  }

  // ── Move From ──────────────────────────────────────────────────────────────
  if (step === 'move-from') {
    return (
      <Screen title="Which shelf are you moving?" onBack={reset}>
        <div className="bg-zinc-900 border border-zinc-800 rounded-2xl p-6 shadow-xl">
          <div className="space-y-2">
            {myGroups.map(g => (
              <button key={g.representative.id} onClick={() => { setMoveFromAssignment(g.representative); loadShelves(); setStep('move-type') }} className="w-full bg-zinc-800 hover:bg-[#b24a9a]/10 border border-zinc-700 hover:border-[#b24a9a]/30 rounded-xl p-4 text-left transition-all group">
                <div className="flex items-center justify-between">
                  <span className="font-mono font-bold text-zinc-200 group-hover:text-[#c45aab] transition-colors text-sm">{g.label}</span>
                  <span className="text-[10px] text-zinc-600 group-hover:text-[#b24a9a] transition-colors">Select →</span>
                </div>
                <div className="text-xs text-zinc-600 mt-1">
                  {g.isPair ? g.sublabel + ' · ' : ''}Claimed {new Date(g.representative.claimed_at).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })}
                </div>
              </button>
            ))}
          </div>
        </div>
      </Screen>
    )
  }

  // ── Move Type ──────────────────────────────────────────────────────────────
  if (step === 'move-type') {
    return (
      <Screen title="Choose New Shelf Size" subtitle="What size shelf do you want to move to?" onBack={() => myGroups.length === 1 ? reset() : setStep('move-from')}>
        <div className="bg-zinc-900 border border-zinc-800 rounded-2xl p-6 shadow-xl space-y-3">
          {([{ type: 'half' as const, label: 'Half Shelf', desc: 'One side of a shelf row' }, { type: 'full' as const, label: 'Full Shelf', desc: 'Both sides of a row or a full-width shelf' }]).map(({ type, label, desc }) => (
            <button key={type} onClick={() => { setMoveClaimType(type); setStep('move-select') }} className="w-full bg-zinc-800 hover:bg-zinc-700 border border-zinc-700 hover:border-[#b24a9a]/40 rounded-xl p-4 text-left transition-all group">
              <div className="font-semibold text-zinc-100 text-sm group-hover:text-white mb-1">{label}</div>
              <div className="text-xs text-zinc-500">{desc}</div>
            </button>
          ))}
        </div>
      </Screen>
    )
  }

  // ── Move Select ────────────────────────────────────────────────────────────
  if (step === 'move-select') {
    const moveFromSlot = moveFromAssignment?.slot_id
    const moveFromMate = moveFromSlot ? clientMateOf(moveFromSlot) : null
    const slotsToExclude = new Set([moveFromSlot, moveFromMate].filter(Boolean) as string[])
    const moveTakenSlots = slotsToExclude.size > 0 ? new Set([...takenSlots].filter(s => !slotsToExclude.has(s))) : takenSlots

    let moveAvailableCount = 0
    for (const rowMap of unitMap.values()) {
      for (const rowShelves of rowMap.values()) {
        const isFull = rowShelves.length === 1 && rowShelves[0].type === 'full'
        if (moveClaimType === 'full') {
          if (isFull && !moveTakenSlots.has(rowShelves[0].slot_id)) moveAvailableCount++
          else if (!isFull && rowShelves.every(s => !moveTakenSlots.has(s.slot_id))) moveAvailableCount++
        } else {
          if (!isFull) moveAvailableCount += rowShelves.filter(s => !moveTakenSlots.has(s.slot_id)).length
        }
      }
    }

    return (
      <Screen title={`Select a ${moveClaimType === 'half' ? 'Half' : 'Full'} Shelf`} subtitle={loadingData ? 'Loading…' : `${moveAvailableCount} available — tap a shelf to select`} onBack={() => setStep('move-type')} wide>
        {loadingData ? <div className="py-16 text-center text-zinc-600 text-sm">Loading shelves…</div>
          : moveAvailableCount === 0 ? (
            <div className="bg-zinc-900 border border-zinc-800 rounded-2xl p-8 text-center">
              <p className="text-zinc-500 text-sm mb-3">No {moveClaimType} shelves available right now.</p>
              <button onClick={() => setStep('move-type')} className="text-[#b24a9a] hover:text-[#c45aab] text-xs transition-colors">Try a different size</button>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
              {sortedUnits.map(unit => <MemberUnitCard key={unit} unit={unit} rowMap={unitMap.get(unit)!} takenSlots={moveTakenSlots} claimType={moveClaimType} onSelect={opt => { setSelectedShelf(opt); setStep('move-confirm') }} />)}
            </div>
          )}
      </Screen>
    )
  }

  // ── Move Confirm ───────────────────────────────────────────────────────────
  if (step === 'move-confirm') {
    const moveFromGroup = myGroups.find(g => g.representative.id === moveFromAssignment?.id)
    return (
      <Screen title="Confirm Move" subtitle="This will release your current shelf" onBack={() => { setPin(''); setError(''); setStep('move-select') }}>
        <div className="bg-zinc-900 border border-zinc-800 rounded-2xl p-6 shadow-xl space-y-4">
          <div className="bg-zinc-800 rounded-xl p-4 space-y-2">
            <div className="flex justify-between items-center">
              <span className="text-xs text-zinc-500 uppercase tracking-wider font-semibold">Moving From</span>
              <span className="font-mono font-bold text-zinc-400 text-sm">{moveFromGroup?.label ?? moveFromAssignment?.slot_id}</span>
            </div>
            <div className="flex justify-between items-center">
              <span className="text-xs text-zinc-500 uppercase tracking-wider font-semibold">Moving To</span>
              <span className="font-mono font-bold text-[#b24a9a] text-sm">{selectedShelf?.display}</span>
            </div>
          </div>
          <div className="flex flex-col gap-1.5">
            <label className="text-xs font-semibold text-zinc-500 uppercase tracking-wider">Confirm with your PIN</label>
            <input type="tel" inputMode="numeric" pattern="[0-9]{4}" maxLength={4} autoFocus required value={pin} onChange={e => setPin(e.target.value.replace(/\D/g, '').slice(0, 4))} placeholder="4-digit PIN" className={inputCls} />
          </div>
          {error && <div className="bg-red-950/60 border border-red-800/50 text-red-300 rounded-xl px-4 py-3 text-xs">{error}</div>}
          <button onClick={handleMove} disabled={saving || pin.length < 4} className="w-full py-3 rounded-xl bg-[#b24a9a] hover:bg-[#c45aab] disabled:opacity-40 text-white font-semibold text-sm transition-colors">
            {saving ? 'Moving…' : 'Confirm Move'}
          </button>
        </div>
      </Screen>
    )
  }

  // ── Move Success ───────────────────────────────────────────────────────────
  if (step === 'move-success') {
    return (
      <Screen title="Shelf Moved!">
        <div className="bg-zinc-900 border border-zinc-800 rounded-2xl p-6 shadow-xl">
          <div className="text-center py-4">
            <div className="w-14 h-14 rounded-full bg-[#b24a9a]/10 border border-[#b24a9a]/20 flex items-center justify-center mx-auto mb-4">
              <svg width="26" height="26" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2} className="text-[#b24a9a]"><path strokeLinecap="round" strokeLinejoin="round" d="m4.5 12.75 6 6 9-13.5" /></svg>
            </div>
            <p className="text-zinc-400 text-sm mb-1">Moved from <span className="font-mono text-zinc-400 font-bold">{movedFrom}</span></p>
            <p className="text-zinc-400 text-sm mb-3">You&apos;ve been assigned</p>
            <div className="flex flex-wrap gap-2 justify-center mb-4">
              {claimedSlots.map(s => <span key={s} className="font-mono font-bold text-[#b24a9a] bg-[#b24a9a]/10 border border-[#b24a9a]/20 px-3 py-1.5 rounded-lg text-sm">{s}</span>)}
            </div>
            <p className="text-xs text-zinc-600">A confirmation email has been sent to {email}.</p>
          </div>
          <button onClick={() => router.push('/')} className="w-full mt-4 py-3 rounded-xl bg-zinc-800 hover:bg-zinc-700 text-zinc-300 font-semibold text-sm transition-colors">Done</button>
        </div>
      </Screen>
    )
  }

  // ── Update Form ────────────────────────────────────────────────────────────
  if (step === 'update-form') {
    return (
      <Screen title="Update My Details" subtitle="Change your email address or PIN" onBack={() => { setPin(''); setNewEmail(''); setNewPin(''); setError(''); setStep('home') }}>
        <div className="bg-zinc-900 border border-zinc-800 rounded-2xl p-6 shadow-xl space-y-4">
          <div className="flex flex-col gap-1.5">
            <label className="text-xs font-semibold text-zinc-500 uppercase tracking-wider">Your Email</label>
            <input type="email" inputMode="email" autoFocus value={email} readOnly className={`${inputCls} opacity-60`} />
          </div>
          <div className="flex flex-col gap-1.5">
            <label className="text-xs font-semibold text-zinc-500 uppercase tracking-wider">Current PIN</label>
            <input type="tel" inputMode="numeric" pattern="[0-9]{4}" maxLength={4} value={pin} onChange={e => setPin(e.target.value.replace(/\D/g, '').slice(0, 4))} placeholder="4-digit PIN" className={inputCls} />
          </div>
          <div className="border-t border-zinc-800 pt-4 space-y-4">
            <p className="text-xs text-zinc-500">Fill in only the fields you want to change.</p>
            <div className="flex flex-col gap-1.5">
              <label className="text-xs font-semibold text-zinc-500 uppercase tracking-wider">New Email Address</label>
              <input type="email" inputMode="email" value={newEmail} onChange={e => setNewEmail(e.target.value)} placeholder="leave blank to keep current" className={inputCls} />
            </div>
            <div className="flex flex-col gap-1.5">
              <label className="text-xs font-semibold text-zinc-500 uppercase tracking-wider">New PIN (4 digits)</label>
              <input type="tel" inputMode="numeric" pattern="[0-9]{4}" maxLength={4} value={newPin} onChange={e => setNewPin(e.target.value.replace(/\D/g, '').slice(0, 4))} placeholder="leave blank to keep current" className={inputCls} />
            </div>
          </div>
          {error && <div className="bg-red-950/60 border border-red-800/50 text-red-300 rounded-xl px-4 py-3 text-xs">{error}</div>}
          <button
            onClick={handleUpdate}
            disabled={saving || pin.length < 4 || (!newEmail && !newPin)}
            className="w-full py-3 rounded-xl bg-[#b24a9a] hover:bg-[#c45aab] disabled:opacity-40 text-white font-semibold text-sm transition-colors"
          >
            {saving ? 'Saving…' : 'Save Changes'}
          </button>
        </div>
      </Screen>
    )
  }

  // ── Update Success ─────────────────────────────────────────────────────────
  if (step === 'update-success') {
    return (
      <Screen title="Details Updated!">
        <div className="bg-zinc-900 border border-zinc-800 rounded-2xl p-6 shadow-xl">
          <div className="text-center py-4">
            <div className="w-14 h-14 rounded-full bg-emerald-500/10 border border-emerald-500/20 flex items-center justify-center mx-auto mb-4">
              <svg width="26" height="26" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2} className="text-emerald-400"><path strokeLinecap="round" strokeLinejoin="round" d="m4.5 12.75 6 6 9-13.5" /></svg>
            </div>
            <p className="text-zinc-300 font-semibold mb-1">Your details have been updated.</p>
            <p className="text-zinc-500 text-xs mt-3">Changes take effect immediately.</p>
          </div>
          <button onClick={() => { reset(); router.push('/') }} className="w-full mt-4 py-3 rounded-xl bg-zinc-800 hover:bg-zinc-700 text-zinc-300 font-semibold text-sm transition-colors">Done</button>
        </div>
      </Screen>
    )
  }

  return null
}
