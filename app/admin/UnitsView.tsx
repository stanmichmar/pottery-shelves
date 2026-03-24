'use client'

import { useState, useMemo, useCallback } from 'react'
import { useRouter } from 'next/navigation'
import type { Shelf, Assignment } from '@/lib/supabase'

interface Props {
  shelves: Shelf[]
  assignments: Assignment[]
  typeOverrides?: Record<string, string>
  holdOverrides?: Record<string, boolean>
  onHoldToggle?: (slotId: string, currentHold: boolean) => void
}

type RowConfig = { type: 'half' | 'full' }

export default function UnitsView({ shelves, assignments, typeOverrides = {}, holdOverrides = {}, onHoldToggle }: Props) {
  const router = useRouter()
  const [addingUnit, setAddingUnit] = useState(false)
  const [newUnitLetter, setNewUnitLetter] = useState('')
  const [newUnitType, setNewUnitType] = useState<'member' | 'ops'>('member')
  const [newRows, setNewRows] = useState<RowConfig[]>([
    { type: 'half' }, { type: 'half' }, { type: 'half' }, { type: 'half' }, { type: 'half' },
  ])
  const [saving, setSaving] = useState(false)
  const [saveError, setSaveError] = useState('')
  const [removingUnit, setRemovingUnit] = useState<string | null>(null)
  const [removeError, setRemoveError] = useState('')
  const [editingUnit, setEditingUnit] = useState<string | null>(null)
  const [editDraft, setEditDraft] = useState('')
  const [editSaving, setEditSaving] = useState(false)
  const [editError, setEditError] = useState('')

  const currentMap = useMemo(() => {
    const m = new Map<string, Assignment>()
    for (const a of assignments) m.set(a.slot_id, a)
    return m
  }, [assignments])

  const unitMap = useMemo(() => {
    const units = new Map<string, Map<string, Shelf[]>>()
    for (const shelf of shelves) {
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

  // Member units always sort before ops units
  const sortedUnits = useMemo(() => {
    const keys = [...unitMap.keys()]
    const member = keys.filter(u => {
      const firstRow = unitMap.get(u)!.get([...unitMap.get(u)!.keys()][0])!
      return firstRow[0].unit_type !== 'ops'
    }).sort()
    const ops = keys.filter(u => {
      const firstRow = unitMap.get(u)!.get([...unitMap.get(u)!.keys()][0])!
      return firstRow[0].unit_type === 'ops'
    }).sort()
    return [...member, ...ops]
  }, [unitMap])

  const nextLetter = useMemo(() => {
    for (let i = 0; i < 26; i++) {
      const letter = String.fromCharCode(65 + i)
      if (!unitMap.has(letter)) return letter
    }
    return null
  }, [unitMap])

  async function handleAddUnit() {
    setSaving(true)
    setSaveError('')
    try {
      const rows = newRows.map((r, i) => ({ row: newRows.length - i, type: r.type }))
      const res = await fetch('/api/admin/units', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ unit: newUnitLetter, unit_type: newUnitType, rows }),
      })
      const data = await res.json()
      if (!res.ok) { setSaveError(data.error); return }
      setAddingUnit(false)
      setNewUnitLetter('')
      setNewUnitType('member')
      setNewRows([{ type: 'half' }, { type: 'half' }, { type: 'half' }, { type: 'half' }, { type: 'half' }])
      router.refresh()
    } catch {
      setSaveError('Network error.')
    } finally {
      setSaving(false)
    }
  }

  async function handleRenameUnit(unit: string) {
    setEditSaving(true)
    setEditError('')
    try {
      const res = await fetch(`/api/admin/units/${unit}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ newLetter: editDraft }),
      })
      const data = await res.json()
      if (!res.ok) { setEditError(data.error); return }
      setEditingUnit(null)
      router.refresh()
    } catch {
      setEditError('Network error.')
    } finally {
      setEditSaving(false)
    }
  }

  const handleLabelSaved = useCallback(() => router.refresh(), [router])

  async function handleRemoveUnit(unit: string) {
    setRemoveError('')
    try {
      const res = await fetch(`/api/admin/units/${unit}`, { method: 'DELETE' })
      const data = await res.json()
      if (!res.ok) { setRemoveError(data.error); setRemovingUnit(null); return }
      setRemovingUnit(null)
      router.refresh()
    } catch {
      setRemoveError('Network error.')
    }
  }

  // Input sanitizer: member = letters only, ops = alphanumeric
  function sanitizeUnitInput(val: string, type: 'member' | 'ops') {
    const up = val.toUpperCase()
    return type === 'ops'
      ? up.replace(/[^A-Z0-9]/g, '').slice(0, 4)
      : up.replace(/[^A-Z]/g, '').slice(0, 2)
  }

  return (
    <div>
      {removeError && (
        <div className="mb-4 bg-red-950/60 border border-red-800/50 text-red-300 rounded-xl px-4 py-3 text-sm">
          {removeError}
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
        {sortedUnits.map(unit => {
          const rows = unitMap.get(unit)!
          const sortedRows = [...rows.keys()].sort((a, b) => parseInt(b) - parseInt(a))
          const isOps = rows.get([...rows.keys()][0])![0].unit_type === 'ops'

          return (
            <div key={unit} className="bg-zinc-900 border border-zinc-800 rounded-2xl overflow-hidden">
              <div className="flex items-center justify-between px-4 py-3 border-b border-zinc-800">
                <div className="flex items-center gap-2.5">
                  {editingUnit === unit ? (
                    <div className="flex items-center gap-1.5">
                      <input
                        autoFocus
                        maxLength={4}
                        value={editDraft}
                        onChange={e => { setEditDraft(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, '')); setEditError('') }}
                        onKeyDown={e => {
                          if (e.key === 'Enter') handleRenameUnit(unit)
                          if (e.key === 'Escape') setEditingUnit(null)
                        }}
                        className="w-14 h-8 rounded-lg bg-zinc-800 border border-violet-500 text-violet-400 font-black text-sm text-center outline-none"
                      />
                      <button
                        onClick={() => handleRenameUnit(unit)}
                        disabled={editSaving}
                        className="text-xs px-2 py-1 bg-violet-600 hover:bg-violet-500 disabled:opacity-40 text-white rounded-lg font-medium transition-colors"
                      >
                        {editSaving ? '…' : 'Save'}
                      </button>
                      <button
                        onClick={() => { setEditingUnit(null); setEditError('') }}
                        className="text-xs px-2 py-1 bg-zinc-700 hover:bg-zinc-600 text-zinc-300 rounded-lg font-medium transition-colors"
                      >
                        Cancel
                      </button>
                      {editError && <span className="text-xs text-rose-400">{editError}</span>}
                    </div>
                  ) : (
                    <>
                      <button
                        onClick={() => { setEditingUnit(unit); setEditDraft(unit); setEditError('') }}
                        title="Click to rename"
                        className="min-w-[2rem] h-8 px-2 rounded-lg bg-violet-500/10 border border-violet-500/20 hover:border-violet-500/50 flex items-center justify-center font-black text-violet-400 text-sm transition-colors"
                      >
                        {unit}
                      </button>
                      <span className="font-semibold text-zinc-200 text-sm">Unit {unit}</span>
                      <span className="text-xs text-zinc-600">{sortedRows.length} rows</span>
                      {isOps
                        ? <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-amber-500/10 border border-amber-500/20 text-amber-400">Ops</span>
                        : <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-emerald-500/10 border border-emerald-500/20 text-emerald-400">Members</span>
                      }
                    </>
                  )}
                </div>
                {removingUnit === unit ? (
                  <div className="flex items-center gap-1.5">
                    <span className="text-xs text-zinc-500">Remove?</span>
                    <button
                      onClick={() => handleRemoveUnit(unit)}
                      className="text-xs px-2.5 py-1 bg-rose-600 hover:bg-rose-500 text-white rounded-lg font-medium transition-colors"
                    >
                      Yes
                    </button>
                    <button
                      onClick={() => setRemovingUnit(null)}
                      className="text-xs px-2.5 py-1 bg-zinc-700 hover:bg-zinc-600 text-zinc-300 rounded-lg font-medium transition-colors"
                    >
                      No
                    </button>
                  </div>
                ) : (
                  <button
                    onClick={() => setRemovingUnit(unit)}
                    className="text-xs text-zinc-700 hover:text-rose-400 transition-colors px-2 py-1 rounded"
                  >
                    Remove
                  </button>
                )}
              </div>

              <div className="p-3 flex flex-col gap-1.5">
                {sortedRows.map(rowNum => {
                  const rowShelves = rows.get(rowNum)!
                  const isFull = rowShelves.length === 1 && rowShelves[0].type === 'full'

                  if (isFull) {
                    const shelf = rowShelves[0]
                    return (
                      <div key={rowNum} className="flex gap-1.5 items-stretch">
                        <span className="text-[10px] font-mono text-zinc-700 w-5 text-right shrink-0 pt-2">{rowNum}</span>
                        <ShelfCell shelf={shelf} assignment={currentMap.get(shelf.slot_id) ?? null} wide onSaved={handleLabelSaved} typeOverrides={typeOverrides} holdOverrides={holdOverrides} onHoldToggle={onHoldToggle} />
                      </div>
                    )
                  }

                  const sortedHalves = [...rowShelves].sort((a, b) => a.slot_id.localeCompare(b.slot_id))
                  return (
                    <div key={rowNum} className="flex gap-1.5 items-stretch">
                      <span className="text-[10px] font-mono text-zinc-700 w-5 text-right shrink-0 pt-2">{rowNum}</span>
                      {sortedHalves.map(shelf => (
                        <ShelfCell key={shelf.slot_id} shelf={shelf} assignment={currentMap.get(shelf.slot_id) ?? null} onSaved={handleLabelSaved} typeOverrides={typeOverrides} holdOverrides={holdOverrides} onHoldToggle={onHoldToggle} />
                      ))}
                    </div>
                  )
                })}
              </div>
            </div>
          )
        })}

        {/* Add unit button */}
        {!addingUnit && (
          <button
            onClick={() => setAddingUnit(true)}
            className="border-2 border-dashed border-zinc-800 hover:border-violet-500/40 hover:bg-violet-500/5 rounded-2xl p-8 flex flex-col items-center justify-center gap-3 transition-all group min-h-48"
          >
            <div className="w-10 h-10 rounded-xl bg-zinc-900 group-hover:bg-violet-500/10 border border-zinc-800 group-hover:border-violet-500/30 flex items-center justify-center transition-all">
              <svg width="18" height="18" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5} className="text-zinc-600 group-hover:text-violet-400 transition-colors">
                <path strokeLinecap="round" strokeLinejoin="round" d="M12 4.5v15m7.5-7.5h-15" />
              </svg>
            </div>
            <span className="text-sm font-semibold text-zinc-600 group-hover:text-zinc-300 transition-colors">
              Add Unit
            </span>
          </button>
        )}

        {/* Add unit form */}
        {addingUnit && (
          <div className="bg-zinc-900 border border-violet-500/30 rounded-2xl overflow-hidden">
            <div className="flex items-center justify-between px-4 py-3 border-b border-zinc-800">
              <div className="flex items-center gap-2.5">
                <input
                  autoFocus
                  maxLength={newUnitType === 'ops' ? 4 : 2}
                  value={newUnitLetter}
                  onChange={e => { setNewUnitLetter(sanitizeUnitInput(e.target.value, newUnitType)); setSaveError('') }}
                  placeholder={newUnitType === 'ops' ? 'KO1' : 'A'}
                  className="w-16 h-8 rounded-lg bg-zinc-800 border border-violet-500/50 focus:border-violet-500 text-violet-400 font-black text-sm text-center outline-none placeholder-zinc-700"
                />
                <span className="font-semibold text-zinc-200 text-sm">New Unit</span>
              </div>
              <button onClick={() => setAddingUnit(false)} className="text-zinc-600 hover:text-zinc-300 transition-colors p-1">
                <svg width="14" height="14" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M6 18 18 6M6 6l12 12" />
                </svg>
              </button>
            </div>

            <div className="p-4">
              {/* Shelving type */}
              <div className="mb-4">
                <span className="text-xs font-semibold text-zinc-500 uppercase tracking-wider block mb-2">Shelving Type</span>
                <div className="flex gap-2">
                  {(['member', 'ops'] as const).map(t => (
                    <button
                      key={t}
                      onClick={() => { setNewUnitType(t); setNewUnitLetter(sanitizeUnitInput(newUnitLetter, t)); setSaveError('') }}
                      className={`flex-1 py-2 rounded-lg text-sm font-semibold transition-colors ${
                        newUnitType === t ? 'bg-violet-600 text-white' : 'bg-zinc-800 text-zinc-400 hover:text-zinc-200'
                      }`}
                    >
                      {t === 'member' ? 'Member Shelving' : 'Ops Shelving'}
                    </button>
                  ))}
                </div>
                {newUnitType === 'ops' && (
                  <p className="text-[11px] text-zinc-600 mt-1.5">Use 2–4 alphanumeric characters, e.g. KO1, SO1, K1</p>
                )}
              </div>

              <div className="flex items-center justify-between mb-3">
                <span className="text-xs font-semibold text-zinc-500 uppercase tracking-wider">Configure Rows</span>
                <div className="flex items-center gap-2">
                  <button
                    onClick={() => setNewRows(r => r.length > 1 ? r.slice(0, -1) : r)}
                    className="w-7 h-7 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-zinc-400 flex items-center justify-center font-bold transition-colors"
                  >−</button>
                  <span className="text-sm font-bold text-zinc-200 w-4 text-center">{newRows.length}</span>
                  <button
                    onClick={() => setNewRows(r => r.length < 12 ? [...r, { type: 'half' }] : r)}
                    className="w-7 h-7 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-zinc-400 flex items-center justify-center font-bold transition-colors"
                  >+</button>
                </div>
              </div>

              <div className="flex flex-col gap-1.5 mb-4">
                {newRows.map((row, i) => (
                  <div key={i} className="flex items-center gap-2">
                    <span className="text-[10px] font-mono text-zinc-600 w-5 text-right">{newRows.length - i}</span>
                    <div className="flex gap-1 flex-1 bg-zinc-800 rounded-lg p-1">
                      {(['half', 'full'] as const).map(t => (
                        <button
                          key={t}
                          onClick={() => setNewRows(rows => rows.map((r, j) => j === i ? { type: t } : r))}
                          className={`flex-1 py-1.5 rounded-md text-xs font-semibold transition-all ${
                            row.type === t ? 'bg-violet-600 text-white' : 'text-zinc-500 hover:text-zinc-300'
                          }`}
                        >
                          {t === 'half' ? '½ Half' : 'Full Shelf'}
                        </button>
                      ))}
                    </div>
                  </div>
                ))}
              </div>

              {saveError && (
                <div className="mb-3 text-xs text-red-400 bg-red-950/40 border border-red-800/40 rounded-lg px-3 py-2">
                  {saveError}
                </div>
              )}

              <button
                onClick={handleAddUnit}
                disabled={saving}
                className="w-full py-2.5 rounded-xl bg-violet-600 hover:bg-violet-500 disabled:opacity-40 text-white font-semibold text-sm transition-colors"
              >
                {saving ? 'Creating…' : `Create Unit${newUnitLetter ? ` ${newUnitLetter}` : ''}`}
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  )
}

function ShelfCell({ shelf, assignment, wide, onSaved, typeOverrides = {}, holdOverrides = {}, onHoldToggle }: {
  shelf: Shelf; assignment: Assignment | null; wide?: boolean; onSaved: () => void
  typeOverrides?: Record<string, string>
  holdOverrides?: Record<string, boolean>
  onHoldToggle?: (slotId: string, currentHold: boolean) => void
}) {
  const [editing, setEditing] = useState(false)
  const [draft, setDraft] = useState('')
  const [saving, setSaving] = useState(false)

  const isTaken = !!assignment
  const canEdit = shelf.unit_type === 'ops'
  const isOnHold = holdOverrides[shelf.slot_id] ?? shelf.on_hold ?? false
  const memberType = (assignment ? (typeOverrides[assignment.id] ?? assignment.member_type ?? 'standard') : 'standard') as 'standard' | 'volunteer' | 'comped'

  const statusColor =
    !isTaken ? '' :
    assignment?.neon_membership_status === 'Active'   ? 'bg-emerald-400' :
    assignment?.neon_membership_status === 'Lapsed'   ? 'bg-amber-400'   :
    assignment?.neon_membership_status === 'Inactive' ? 'bg-zinc-500'    :
    'bg-zinc-600'

  // Background: on hold = amber, volunteer = purple, comped = pink, taken = dark, free = green tint or dashed
  const bgClass = !isTaken && isOnHold
    ? 'bg-amber-500/10 border-amber-500/30'
    : !isTaken
      ? (!canEdit ? 'bg-emerald-500/5 border-emerald-500/20' : 'bg-transparent border-zinc-800 border-dashed')
      : memberType === 'volunteer'
        ? 'bg-purple-500/15 border-purple-500/40'
        : memberType === 'comped'
          ? 'bg-pink-500/15 border-pink-500/40'
          : 'bg-zinc-800/70 border-zinc-700/60'

  // Member shelves: always show assignment data. Ops shelves: show editable label.
  const displayText = canEdit
    ? (shelf.label || null)
    : (isTaken ? assignment?.member_name : null)


  function startEditing() {
    if (!canEdit) return
    setDraft(shelf.label ?? '')
    setEditing(true)
  }

  async function saveLabel() {
    setSaving(true)
    await fetch(`/api/admin/shelves/${encodeURIComponent(shelf.slot_id)}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ label: draft.trim() || null }),
    })
    setSaving(false)
    setEditing(false)
    onSaved()
  }

  return (
    <div className={`flex-1 rounded-lg px-2.5 py-2 border min-w-0 ${bgClass}`}>
      <div className="flex items-center justify-between gap-1 mb-0.5">
        <span className="font-mono text-[9px] text-zinc-600 truncate">{shelf.slot_id}</span>
        {isTaken && !editing && <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${statusColor}`} />}
      </div>
      {canEdit && editing ? (
        <div className="flex items-center gap-1 mt-0.5">
          <input
            autoFocus
            value={draft}
            onChange={e => setDraft(e.target.value)}
            onKeyDown={e => {
              if (e.key === 'Enter') saveLabel()
              if (e.key === 'Escape') setEditing(false)
            }}
            placeholder="Label…"
            className="flex-1 min-w-0 text-xs bg-zinc-700 border border-violet-500/50 rounded px-1.5 py-0.5 text-zinc-100 placeholder-zinc-600 outline-none"
          />
          <button onClick={saveLabel} disabled={saving} className="text-emerald-400 hover:text-emerald-300 text-xs px-0.5">✓</button>
          <button onClick={() => setEditing(false)} className="text-zinc-600 hover:text-zinc-300 text-xs px-0.5">✕</button>
        </div>
      ) : (
        <div
          onClick={canEdit ? startEditing : undefined}
          title={canEdit ? 'Click to edit label' : undefined}
          className={`text-xs font-medium truncate ${canEdit ? 'cursor-pointer group' : ''}`}
        >
          {displayText
            ? <span className={`${canEdit ? 'group-hover:text-zinc-100 transition-colors' : ''} ${(canEdit && shelf.label) || (!canEdit && isTaken) ? 'text-zinc-200' : 'text-zinc-400'}`}>{displayText}</span>
            : canEdit
              ? <span className="italic text-zinc-700 group-hover:text-zinc-500 transition-colors">Free</span>
              : isOnHold
                ? <button onClick={() => onHoldToggle?.(shelf.slot_id, isOnHold)} title="Click to remove hold" className="text-xs font-semibold text-amber-400 hover:text-amber-300 transition-colors text-left">On Hold</button>
                : <button onClick={() => onHoldToggle?.(shelf.slot_id, isOnHold)} title="Click to place on hold" className="text-xs font-semibold text-emerald-400 hover:text-emerald-300 transition-colors text-left">Available</button>
          }
        </div>
      )}
      {/* Volunteer / Comped tag */}
      {isTaken && memberType === 'volunteer' && (
        <div className="mt-0.5">
          <span className="text-[8px] font-bold text-purple-400 uppercase tracking-wide">Volunteer Shelf</span>
        </div>
      )}
      {isTaken && memberType === 'comped' && (
        <div className="mt-0.5">
          <span className="text-[8px] font-bold text-pink-400 uppercase tracking-wide">Comped Shelf</span>
        </div>
      )}
    </div>
  )
}
