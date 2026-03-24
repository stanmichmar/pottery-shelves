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

interface Props {
  email: string
  name: string
  accountId: string
}

const inputCls = 'w-full px-4 py-3 bg-zinc-800 border border-zinc-700 focus:border-violet-500 focus:ring-2 focus:ring-violet-500/20 rounded-xl text-zinc-100 placeholder-zinc-600 outline-none text-sm transition'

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
      {/* Card header */}
      <div className="flex items-center gap-2.5 px-4 py-3 border-b border-zinc-800">
        <div className="w-8 h-8 rounded-lg bg-violet-500/10 border border-violet-500/20 flex items-center justify-center font-black text-violet-400 text-sm">
          {unit}
        </div>
        <span className="font-semibold text-zinc-200 text-sm">Unit {unit}</span>
        <span className="text-xs text-zinc-600">{sortedRows.length} rows</span>
        <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-emerald-500/10 border border-emerald-500/20 text-emerald-400">Members</span>
      </div>

      {/* Rows */}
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
                      : <div className="text-xs text-zinc-700 italic">Full Shelf Only</div>
                  }
                </div>
              </div>
            )
          }

          // Half-shelf pair
          const sorted = [...rowShelves].sort((a, b) => a.slot_id.localeCompare(b.slot_id))
          const bothFree = sorted.every(s => !takenSlots.has(s.slot_id))

          if (claimType === 'full') {
            // Whole row is one selectable unit only if both halves are free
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

          // Half mode — each shelf individually selectable
          return (
            <div key={rowNum} className="flex gap-1.5 items-stretch">
              <span className="text-[10px] font-mono text-zinc-700 w-5 text-right shrink-0 pt-2">{rowNum}</span>
              {sorted.map(shelf => {
                const isTaken = takenSlots.has(shelf.slot_id)
                const isSelectable = !isTaken
                return (
                  <div
                    key={shelf.slot_id}
                    onClick={isSelectable ? () => onSelect({ slotId: shelf.slot_id, display: shelf.slot_id, unit, claimFull: false }) : undefined}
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

// ── Shared screen wrapper (must be outside MemberFlow to avoid remounts) ──────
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
  const [memberName, setMemberName] = useState(name)
  const [pin, setPin] = useState('')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [loadingData, setLoadingData] = useState(false)
  const [claimedSlots, setClaimedSlots] = useState<string[]>([])
  const [moveFromAssignment, setMoveFromAssignment] = useState<AssignmentRecord | null>(null)
  const [moveClaimType, setMoveClaimType] = useState<'half' | 'full'>('half')
  const [movedFrom, setMovedFrom] = useState('')

  useEffect(() => {
    if (!email) { router.replace('/'); return }
    // Load assignments on mount to know if member already has a shelf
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

  // Group member shelves into unit → row → shelves map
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

  // Count available options for the current claim type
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
    setSelectedShelf(null)
    setSelectedAssignment(null)
    setClaimedSlots([])
    setMemberName(name)
  }

  async function handleClaim() {
    if (!selectedShelf) return
    if (!memberName.trim()) { setError('Please enter your name.'); return }
    if (!/^\d{4}$/.test(pin)) { setError('PIN must be exactly 4 digits.'); return }
    setSaving(true)
    setError('')
    try {
      const res = await fetch('/api/claim', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          slotId: selectedShelf.slotId,
          name: memberName.trim(),
          email,
          phone_last4: pin,
          claimFull: selectedShelf.claimFull,
          neonAccountId: accountId || null,
        }),
      })
      const data = await res.json()
      if (!res.ok) { setError(data.error); return }
      setClaimedSlots([data.slotId, ...(data.mate ? [data.mate] : [])])
      setStep('claim-success')
    } catch {
      setError('Network error. Please try again.')
    } finally {
      setSaving(false)
    }
  }

  async function handleVacate() {
    if (!selectedAssignment) return
    if (!/^\d{4}$/.test(pin)) { setError('PIN must be exactly 4 digits.'); return }
    setSaving(true)
    setError('')
    try {
      const res = await fetch('/api/vacate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ slotId: selectedAssignment.slot_id, pin }),
      })
      const data = await res.json()
      if (!res.ok) { setError(data.error); return }
      setStep('vacate-success')
    } catch {
      setError('Network error. Please try again.')
    } finally {
      setSaving(false)
    }
  }

  async function handleMove() {
    if (!moveFromAssignment || !selectedShelf) return
    if (!/^\d{4}$/.test(pin)) { setError('PIN must be exactly 4 digits.'); return }
    setSaving(true)
    setError('')
    try {
      const res = await fetch('/api/member/move', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          fromSlotId: moveFromAssignment.slot_id,
          toSlotId: selectedShelf.slotId,
          claimFull: selectedShelf.claimFull,
          pin,
        }),
      })
      const data = await res.json()
      if (!res.ok) { setError(data.error); return }
      setMovedFrom(moveFromAssignment.slot_id)
      setClaimedSlots([data.toSlotId, ...(data.mate ? [data.mate] : [])])
      setStep('move-success')
    } catch {
      setError('Network error. Please try again.')
    } finally {
      setSaving(false)
    }
  }

  // ── Home ───────────────────────────────────────────────────────────────────
  if (step === 'home') {
    const hasShelf = myAssignments.length > 0
    return (
      <div className="min-h-screen bg-zinc-950 flex items-start justify-center p-5 pt-10">
        <div className="w-full max-w-sm">
          <div className="text-center mb-8">
            <div className="w-12 h-12 rounded-2xl bg-violet-500/10 border border-violet-500/20 flex items-center justify-center mx-auto mb-4">
              <svg width="22" height="22" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.8} className="text-violet-400">
                <path strokeLinecap="round" strokeLinejoin="round" d="M3 7.5h18M3 12h18M3 16.5h18" />
              </svg>
            </div>
            <p className="text-zinc-500 text-xs uppercase tracking-wider font-semibold mb-1">
              {hasShelf ? 'Welcome back' : 'Welcome'}
            </p>
            <h1 className="text-xl font-bold text-zinc-100">{hasShelf ? (name || email) : email}</h1>
          </div>
          <div className="space-y-3">
            <button
              onClick={() => { loadShelves(); setStep('claim-type') }}
              className="w-full bg-zinc-900 border border-zinc-800 hover:border-violet-500/40 hover:bg-violet-500/5 rounded-2xl p-5 text-left transition-all group"
            >
              <div className="flex items-center gap-4">
                <div className="w-10 h-10 rounded-xl bg-emerald-500/10 border border-emerald-500/20 group-hover:border-emerald-500/40 flex items-center justify-center shrink-0 transition-colors">
                  <svg width="18" height="18" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2} className="text-emerald-400">
                    <path strokeLinecap="round" strokeLinejoin="round" d="M12 4.5v15m7.5-7.5h-15" />
                  </svg>
                </div>
                <div>
                  <div className="font-semibold text-zinc-100 text-sm group-hover:text-white transition-colors">Claim a Shelf</div>
                  <div className="text-xs text-zinc-600 mt-0.5">Reserve a half or full shelf</div>
                </div>
              </div>
            </button>

            {hasShelf && (
              <>
                <button
                  onClick={() => {
                    if (myAssignments.length === 1) {
                      setMoveFromAssignment(myAssignments[0])
                      loadShelves()
                      setStep('move-type')
                    } else {
                      setStep('move-from')
                    }
                  }}
                  className="w-full bg-zinc-900 border border-zinc-800 hover:border-violet-500/30 hover:bg-violet-500/5 rounded-2xl p-5 text-left transition-all group"
                >
                  <div className="flex items-center gap-4">
                    <div className="w-10 h-10 rounded-xl bg-violet-500/10 border border-violet-500/20 group-hover:border-violet-500/30 flex items-center justify-center shrink-0 transition-colors">
                      <svg width="18" height="18" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2} className="text-violet-400">
                        <path strokeLinecap="round" strokeLinejoin="round" d="M7.5 21 3 16.5m0 0L7.5 12M3 16.5h13.5m0-13.5L21 7.5m0 0L16.5 12M21 7.5H7.5" />
                      </svg>
                    </div>
                    <div>
                      <div className="font-semibold text-zinc-100 text-sm group-hover:text-white transition-colors">Move My Shelf</div>
                      <div className="text-xs text-zinc-600 mt-0.5">Switch to a different available shelf</div>
                    </div>
                  </div>
                </button>
                <button
                  onClick={() => setStep('vacate-select')}
                  className="w-full bg-zinc-900 border border-zinc-800 hover:border-rose-500/30 hover:bg-rose-500/5 rounded-2xl p-5 text-left transition-all group"
                >
                  <div className="flex items-center gap-4">
                    <div className="w-10 h-10 rounded-xl bg-rose-500/10 border border-rose-500/20 group-hover:border-rose-500/30 flex items-center justify-center shrink-0 transition-colors">
                      <svg width="18" height="18" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2} className="text-rose-400">
                        <path strokeLinecap="round" strokeLinejoin="round" d="M6 18 18 6M6 6l12 12" />
                      </svg>
                    </div>
                    <div>
                      <div className="font-semibold text-zinc-100 text-sm group-hover:text-white transition-colors">Vacate My Shelf</div>
                      <div className="text-xs text-zinc-600 mt-0.5">Release a shelf you currently hold</div>
                    </div>
                  </div>
                </button>
              </>
            )}
          </div>
          <button onClick={() => router.push('/')} className="w-full mt-4 py-2 text-xs text-zinc-700 hover:text-zinc-500 transition-colors">
            Not you? Back to login
          </button>
        </div>
      </div>
    )
  }

  // ── Claim Type ─────────────────────────────────────────────────────────────
  if (step === 'claim-type') {
    return (
      <Screen title="Choose Shelf Size" subtitle="Select the type of shelf you need" onBack={reset}>
        <div className="bg-zinc-900 border border-zinc-800 rounded-2xl p-6 shadow-xl space-y-3">
          {([
            { type: 'half' as const, label: 'Half Shelf', desc: 'One side of a shelf row' },
            { type: 'full' as const, label: 'Full Shelf', desc: 'Both sides of a row or a full-width shelf' },
          ]).map(({ type, label, desc }) => (
            <button
              key={type}
              onClick={() => { setClaimType(type); setStep('claim-select') }}
              className="w-full bg-zinc-800 hover:bg-zinc-700 border border-zinc-700 hover:border-violet-500/40 rounded-xl p-4 text-left transition-all group"
            >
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
      <Screen
        title={`Select a ${claimType === 'half' ? 'Half' : 'Full'} Shelf`}
        subtitle={loadingData ? 'Loading…' : `${availableCount} available — tap a shelf to select`}
        onBack={() => setStep('claim-type')}
        wide
      >
        {loadingData ? (
          <div className="py-16 text-center text-zinc-600 text-sm">Loading shelves…</div>
        ) : availableCount === 0 ? (
          <div className="bg-zinc-900 border border-zinc-800 rounded-2xl p-8 text-center">
            <p className="text-zinc-500 text-sm mb-3">No {claimType} shelves available right now.</p>
            <button onClick={() => setStep('claim-type')} className="text-violet-400 hover:text-violet-300 text-xs transition-colors">
              Try a different size
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
            {sortedUnits.map(unit => (
              <MemberUnitCard
                key={unit}
                unit={unit}
                rowMap={unitMap.get(unit)!}
                takenSlots={takenSlots}
                claimType={claimType}
                onSelect={opt => { setSelectedShelf(opt); setStep('claim-form') }}
              />
            ))}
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
            <span className="font-mono font-bold text-violet-400 text-sm">{selectedShelf?.display}</span>
          </div>
          <div className="flex flex-col gap-1.5">
            <label className="text-xs font-semibold text-zinc-500 uppercase tracking-wider">Your Name</label>
            <input
              type="text" required autoFocus
              value={memberName} onChange={e => setMemberName(e.target.value)}
              placeholder="Full name" className={inputCls}
            />
          </div>
          <div className="flex flex-col gap-1.5">
            <label className="text-xs font-semibold text-zinc-500 uppercase tracking-wider">4-Digit PIN</label>
            <p className="text-xs text-zinc-600">Choose any 4-digit PIN and remember it — you&apos;ll need it to vacate or move your shelf later.</p>
            <input
              type="tel" inputMode="numeric" pattern="[0-9]{4}" maxLength={4} required
              value={pin} onChange={e => setPin(e.target.value.replace(/\D/g, '').slice(0, 4))}
              placeholder="1234" className={inputCls}
            />
          </div>
          {error && <div className="bg-red-950/60 border border-red-800/50 text-red-300 rounded-xl px-4 py-3 text-xs">{error}</div>}
          <button
            onClick={handleClaim}
            disabled={saving || pin.length < 4 || !memberName.trim()}
            className="w-full py-3 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-40 text-white font-semibold text-sm transition-colors"
          >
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
              <svg width="26" height="26" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2} className="text-emerald-400">
                <path strokeLinecap="round" strokeLinejoin="round" d="m4.5 12.75 6 6 9-13.5" />
              </svg>
            </div>
            <p className="text-zinc-400 text-sm mb-3">You&apos;ve been assigned</p>
            <div className="flex flex-wrap gap-2 justify-center mb-4">
              {claimedSlots.map(s => (
                <span key={s} className="font-mono font-bold text-violet-400 bg-violet-500/10 border border-violet-500/20 px-3 py-1.5 rounded-lg text-sm">{s}</span>
              ))}
            </div>
            <p className="text-xs text-zinc-600">A confirmation email has been sent to {email}.</p>
          </div>
          <button onClick={() => router.push('/')} className="w-full mt-4 py-3 rounded-xl bg-zinc-800 hover:bg-zinc-700 text-zinc-300 font-semibold text-sm transition-colors">
            Done
          </button>
        </div>
      </Screen>
    )
  }

  // ── Vacate Select ──────────────────────────────────────────────────────────
  if (step === 'vacate-select') {
    return (
      <Screen
        title="Your Shelves"
        subtitle={loadingData ? 'Loading…' : `${myAssignments.length} active shelf${myAssignments.length !== 1 ? 's' : ''}`}
        onBack={reset}
      >
        <div className="bg-zinc-900 border border-zinc-800 rounded-2xl p-6 shadow-xl">
          {loadingData ? (
            <div className="py-8 text-center text-zinc-600 text-sm">Loading your shelves…</div>
          ) : myAssignments.length === 0 ? (
            <div className="py-8 text-center">
              <p className="text-zinc-500 text-sm">You don&apos;t have any active shelves.</p>
              <button onClick={reset} className="mt-3 text-violet-400 hover:text-violet-300 text-xs transition-colors">Go back</button>
            </div>
          ) : (
            <div className="space-y-2">
              {myAssignments.map(a => (
                <button
                  key={a.id}
                  onClick={() => { setSelectedAssignment(a); setStep('vacate-confirm') }}
                  className="w-full bg-zinc-800 hover:bg-rose-500/10 border border-zinc-700 hover:border-rose-500/30 rounded-xl p-4 text-left transition-all group"
                >
                  <div className="flex items-center justify-between">
                    <span className="font-mono font-bold text-zinc-200 group-hover:text-rose-300 transition-colors text-sm">{a.slot_id}</span>
                    <span className="text-[10px] text-zinc-600 group-hover:text-rose-500 transition-colors">Tap to vacate →</span>
                  </div>
                  <div className="text-xs text-zinc-600 mt-1">
                    Claimed {new Date(a.claimed_at).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })}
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
    return (
      <Screen title="Vacate Shelf" subtitle="This cannot be undone" onBack={() => { setPin(''); setError(''); setStep('vacate-select') }}>
        <div className="bg-zinc-900 border border-zinc-800 rounded-2xl p-6 shadow-xl space-y-4">
          <div className="bg-zinc-800 rounded-xl p-4 space-y-2">
            <div className="flex justify-between items-center">
              <span className="text-xs text-zinc-500 uppercase tracking-wider font-semibold">Shelf</span>
              <span className="font-mono font-bold text-rose-400 text-sm">{selectedAssignment?.slot_id}</span>
            </div>
            <div className="flex justify-between items-center">
              <span className="text-xs text-zinc-500 uppercase tracking-wider font-semibold">Claimed</span>
              <span className="text-xs text-zinc-400">
                {selectedAssignment && new Date(selectedAssignment.claimed_at).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })}
              </span>
            </div>
          </div>
          <div className="flex flex-col gap-1.5">
            <label className="text-xs font-semibold text-zinc-500 uppercase tracking-wider">Confirm with your PIN</label>
            <input
              type="tel" inputMode="numeric" pattern="[0-9]{4}" maxLength={4} autoFocus required
              value={pin} onChange={e => setPin(e.target.value.replace(/\D/g, '').slice(0, 4))}
              placeholder="4-digit PIN" className={inputCls}
            />
          </div>
          {error && <div className="bg-red-950/60 border border-red-800/50 text-red-300 rounded-xl px-4 py-3 text-xs">{error}</div>}
          <button
            onClick={handleVacate}
            disabled={saving || pin.length < 4}
            className="w-full py-3 rounded-xl bg-rose-600 hover:bg-rose-500 disabled:opacity-40 text-white font-semibold text-sm transition-colors"
          >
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
              <svg width="26" height="26" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2} className="text-zinc-400">
                <path strokeLinecap="round" strokeLinejoin="round" d="m4.5 12.75 6 6 9-13.5" />
              </svg>
            </div>
            <p className="text-zinc-400 text-sm mb-2">
              Shelf <span className="font-mono text-zinc-200 font-bold">{selectedAssignment?.slot_id}</span> has been released.
            </p>
            <p className="text-xs text-zinc-600">A confirmation email has been sent to {email}.</p>
          </div>
          <button onClick={() => router.push('/')} className="w-full mt-4 py-3 rounded-xl bg-zinc-800 hover:bg-zinc-700 text-zinc-300 font-semibold text-sm transition-colors">
            Done
          </button>
        </div>
      </Screen>
    )
  }

  // ── Move From (pick which shelf to move if multiple) ──────────────────────
  if (step === 'move-from') {
    return (
      <Screen title="Which shelf are you moving?" onBack={reset}>
        <div className="bg-zinc-900 border border-zinc-800 rounded-2xl p-6 shadow-xl">
          <div className="space-y-2">
            {myAssignments.map(a => (
              <button
                key={a.id}
                onClick={() => { setMoveFromAssignment(a); loadShelves(); setStep('move-type') }}
                className="w-full bg-zinc-800 hover:bg-violet-500/10 border border-zinc-700 hover:border-violet-500/30 rounded-xl p-4 text-left transition-all group"
              >
                <div className="flex items-center justify-between">
                  <span className="font-mono font-bold text-zinc-200 group-hover:text-violet-300 transition-colors text-sm">{a.slot_id}</span>
                  <span className="text-[10px] text-zinc-600 group-hover:text-violet-500 transition-colors">Select →</span>
                </div>
                <div className="text-xs text-zinc-600 mt-1">
                  Claimed {new Date(a.claimed_at).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })}
                </div>
              </button>
            ))}
          </div>
        </div>
      </Screen>
    )
  }

  // ── Move Type (choose half or full) ────────────────────────────────────────
  if (step === 'move-type') {
    return (
      <Screen title="Choose New Shelf Size" subtitle="What size shelf do you want to move to?" onBack={() => myAssignments.length === 1 ? reset() : setStep('move-from')}>
        <div className="bg-zinc-900 border border-zinc-800 rounded-2xl p-6 shadow-xl space-y-3">
          {([
            { type: 'half' as const, label: 'Half Shelf', desc: 'One side of a shelf row' },
            { type: 'full' as const, label: 'Full Shelf', desc: 'Both sides of a row or a full-width shelf' },
          ]).map(({ type, label, desc }) => (
            <button
              key={type}
              onClick={() => { setMoveClaimType(type); setStep('move-select') }}
              className="w-full bg-zinc-800 hover:bg-zinc-700 border border-zinc-700 hover:border-violet-500/40 rounded-xl p-4 text-left transition-all group"
            >
              <div className="font-semibold text-zinc-100 text-sm group-hover:text-white mb-1">{label}</div>
              <div className="text-xs text-zinc-500">{desc}</div>
            </button>
          ))}
        </div>
      </Screen>
    )
  }

  // ── Move Select (pick new shelf) ───────────────────────────────────────────
  if (step === 'move-select') {
    // Exclude the shelf being moved from takenSlots so it shows as available
    const moveFromSlot = moveFromAssignment?.slot_id
    const moveTakenSlots = moveFromSlot
      ? new Set([...takenSlots].filter(s => s !== moveFromSlot))
      : takenSlots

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
      <Screen
        title={`Select a ${moveClaimType === 'half' ? 'Half' : 'Full'} Shelf`}
        subtitle={loadingData ? 'Loading…' : `${moveAvailableCount} available — tap a shelf to select`}
        onBack={() => setStep('move-type')}
        wide
      >
        {loadingData ? (
          <div className="py-16 text-center text-zinc-600 text-sm">Loading shelves…</div>
        ) : moveAvailableCount === 0 ? (
          <div className="bg-zinc-900 border border-zinc-800 rounded-2xl p-8 text-center">
            <p className="text-zinc-500 text-sm mb-3">No {moveClaimType} shelves available right now.</p>
            <button onClick={() => setStep('move-type')} className="text-violet-400 hover:text-violet-300 text-xs transition-colors">
              Try a different size
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
            {sortedUnits.map(unit => (
              <MemberUnitCard
                key={unit}
                unit={unit}
                rowMap={unitMap.get(unit)!}
                takenSlots={moveTakenSlots}
                claimType={moveClaimType}
                onSelect={opt => { setSelectedShelf(opt); setStep('move-confirm') }}
              />
            ))}
          </div>
        )}
      </Screen>
    )
  }

  // ── Move Confirm ───────────────────────────────────────────────────────────
  if (step === 'move-confirm') {
    return (
      <Screen title="Confirm Move" subtitle="This will vacate your current shelf" onBack={() => { setPin(''); setError(''); setStep('move-select') }}>
        <div className="bg-zinc-900 border border-zinc-800 rounded-2xl p-6 shadow-xl space-y-4">
          <div className="bg-zinc-800 rounded-xl p-4 space-y-2">
            <div className="flex justify-between items-center">
              <span className="text-xs text-zinc-500 uppercase tracking-wider font-semibold">Moving from</span>
              <span className="font-mono font-bold text-rose-400 text-sm">{moveFromAssignment?.slot_id}</span>
            </div>
            <div className="flex justify-between items-center">
              <span className="text-xs text-zinc-500 uppercase tracking-wider font-semibold">Moving to</span>
              <span className="font-mono font-bold text-emerald-400 text-sm">{selectedShelf?.display}</span>
            </div>
          </div>
          <div className="flex flex-col gap-1.5">
            <label className="text-xs font-semibold text-zinc-500 uppercase tracking-wider">Confirm with your PIN</label>
            <input
              type="tel" inputMode="numeric" pattern="[0-9]{4}" maxLength={4} autoFocus required
              value={pin} onChange={e => setPin(e.target.value.replace(/\D/g, '').slice(0, 4))}
              placeholder="4-digit PIN" className={inputCls}
            />
          </div>
          {error && <div className="bg-red-950/60 border border-red-800/50 text-red-300 rounded-xl px-4 py-3 text-xs">{error}</div>}
          <button
            onClick={handleMove}
            disabled={saving || pin.length < 4}
            className="w-full py-3 rounded-xl bg-violet-600 hover:bg-violet-500 disabled:opacity-40 text-white font-semibold text-sm transition-colors"
          >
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
            <div className="w-14 h-14 rounded-full bg-violet-500/10 border border-violet-500/20 flex items-center justify-center mx-auto mb-4">
              <svg width="26" height="26" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2} className="text-violet-400">
                <path strokeLinecap="round" strokeLinejoin="round" d="m4.5 12.75 6 6 9-13.5" />
              </svg>
            </div>
            <p className="text-zinc-400 text-sm mb-1">
              Vacated <span className="font-mono text-rose-400 font-bold">{movedFrom}</span>
            </p>
            <p className="text-zinc-400 text-sm mb-3">
              Now assigned to
            </p>
            <div className="flex flex-wrap gap-2 justify-center mb-4">
              {claimedSlots.map(s => (
                <span key={s} className="font-mono font-bold text-violet-400 bg-violet-500/10 border border-violet-500/20 px-3 py-1.5 rounded-lg text-sm">{s}</span>
              ))}
            </div>
            <p className="text-xs text-zinc-600">A confirmation email has been sent to {email}.</p>
          </div>
          <button onClick={() => router.push('/')} className="w-full mt-4 py-3 rounded-xl bg-zinc-800 hover:bg-zinc-700 text-zinc-300 font-semibold text-sm transition-colors">
            Done
          </button>
        </div>
      </Screen>
    )
  }

  return null
}
