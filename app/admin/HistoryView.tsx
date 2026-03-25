'use client'

import { useEffect, useState, useCallback } from 'react'

interface LogEntry {
  id: string
  action: string
  actor: string
  slot_id: string | null
  member_name: string | null
  member_email: string | null
  details: Record<string, unknown>
  created_at: string
}

const ACTION_LABELS: Record<string, { label: string; color: string }> = {
  assign:        { label: 'Assigned',       color: 'text-emerald-400 bg-emerald-500/10 border-emerald-500/20' },
  remove:        { label: 'Removed',        color: 'text-rose-400 bg-rose-500/10 border-rose-500/20' },
  move:          { label: 'Moved',          color: 'text-blue-400 bg-blue-500/10 border-blue-500/20' },
  edit:          { label: 'Edited',         color: 'text-amber-400 bg-amber-500/10 border-amber-500/20' },
  member_update: { label: 'Member Update',  color: 'text-violet-400 bg-violet-500/10 border-violet-500/20' },
  audit:         { label: 'Audit',          color: 'text-zinc-300 bg-zinc-700/50 border-zinc-600/30' },
}

function ActionPill({ action }: { action: string }) {
  const meta = ACTION_LABELS[action] ?? { label: action, color: 'text-zinc-400 bg-zinc-800 border-zinc-700' }
  return (
    <span className={`inline-flex items-center px-2 py-0.5 rounded-md border text-xs font-semibold ${meta.color}`}>
      {meta.label}
    </span>
  )
}

function DetailSummary({ action, details, slotId }: { action: string; details: Record<string, unknown>; slotId: string | null }) {
  if (action === 'move') {
    const from = details.from as string | undefined
    const to = (details.to as string[] | undefined)?.join(' + ')
    if (from && to) return <span className="font-mono text-xs text-zinc-400">{from} → {to}</span>
  }
  if (action === 'edit') {
    const field = details.field as string | undefined
    const value = details.value as string | undefined
    if (field) return <span className="text-xs text-zinc-400">Set <span className="font-mono text-zinc-300">{field}</span> to &ldquo;{value}&rdquo;</span>
  }
  if (action === 'member_update') {
    const parts: string[] = []
    if (details.newEmail) parts.push(`email → ${details.newEmail}`)
    if (details.pinChanged) parts.push('PIN changed')
    return <span className="text-xs text-zinc-400">{parts.join(', ')}</span>
  }
  if (slotId) return <span className="font-mono text-xs text-zinc-400">{slotId}</span>
  return null
}

export default function HistoryView() {
  const [entries, setEntries] = useState<LogEntry[]>([])
  const [total, setTotal] = useState(0)
  const [page, setPage] = useState(0)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [filter, setFilter] = useState<string>('all')

  const load = useCallback(async (p: number) => {
    setLoading(true)
    setError('')
    try {
      const res = await fetch(`/api/admin/history?page=${p}`)
      const json = await res.json()
      if (!res.ok) { setError(json.error ?? 'Failed to load history'); return }
      setEntries(json.entries)
      setTotal(json.total)
      setPage(p)
    } catch {
      setError('Failed to load history')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => { load(0) }, [load])

  const filtered = filter === 'all' ? entries : entries.filter(e => e.action === filter)
  const totalPages = Math.ceil(total / 50)

  return (
    <div className="space-y-4">
      {/* Filter pills */}
      <div className="flex flex-wrap gap-2">
        {['all', 'assign', 'remove', 'move', 'edit', 'member_update'].map(f => (
          <button
            key={f}
            onClick={() => setFilter(f)}
            className={`px-3 py-1 rounded-lg text-xs font-semibold border transition-colors ${
              filter === f
                ? 'bg-zinc-700 border-zinc-600 text-zinc-100'
                : 'bg-zinc-900 border-zinc-800 text-zinc-500 hover:text-zinc-300'
            }`}
          >
            {f === 'all' ? 'All' : (ACTION_LABELS[f]?.label ?? f)}
          </button>
        ))}
      </div>

      {error && <div className="bg-red-950/60 border border-red-800/50 text-red-300 rounded-xl px-4 py-3 text-sm">{error}</div>}

      {loading ? (
        <div className="py-16 text-center text-zinc-600 text-sm">Loading history…</div>
      ) : filtered.length === 0 ? (
        <div className="py-16 text-center text-zinc-600 text-sm">No history entries yet.</div>
      ) : (
        <div className="bg-zinc-900 border border-zinc-800 rounded-2xl overflow-hidden">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-zinc-800">
                <th className="px-4 py-3 text-left text-xs font-semibold text-zinc-500 uppercase tracking-wider">When</th>
                <th className="px-4 py-3 text-left text-xs font-semibold text-zinc-500 uppercase tracking-wider">Action</th>
                <th className="px-4 py-3 text-left text-xs font-semibold text-zinc-500 uppercase tracking-wider">Member</th>
                <th className="px-4 py-3 text-left text-xs font-semibold text-zinc-500 uppercase tracking-wider">Detail</th>
                <th className="px-4 py-3 text-left text-xs font-semibold text-zinc-500 uppercase tracking-wider">By</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-800/60">
              {filtered.map(entry => (
                <tr key={entry.id} className="hover:bg-zinc-800/30 transition-colors">
                  <td className="px-4 py-3 text-zinc-500 text-xs tabular-nums whitespace-nowrap">
                    {new Date(entry.created_at).toLocaleString('en-US', {
                      month: 'short', day: 'numeric', year: 'numeric',
                      hour: 'numeric', minute: '2-digit',
                    })}
                  </td>
                  <td className="px-4 py-3"><ActionPill action={entry.action} /></td>
                  <td className="px-4 py-3">
                    <div className="text-zinc-200 text-xs font-medium leading-tight">{entry.member_name ?? <span className="text-zinc-600">—</span>}</div>
                    {entry.member_email && <div className="text-zinc-500 text-xs">{entry.member_email}</div>}
                  </td>
                  <td className="px-4 py-3">
                    <DetailSummary action={entry.action} details={entry.details} slotId={entry.slot_id} />
                  </td>
                  <td className="px-4 py-3 text-zinc-500 text-xs truncate max-w-[160px]">{entry.actor}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Pagination */}
      {totalPages > 1 && (
        <div className="flex items-center justify-between">
          <span className="text-xs text-zinc-600">{total} total entries</span>
          <div className="flex gap-2">
            <button
              onClick={() => load(page - 1)}
              disabled={page === 0 || loading}
              className="px-3 py-1.5 rounded-lg bg-zinc-900 border border-zinc-800 text-zinc-400 text-xs font-semibold disabled:opacity-40 hover:text-zinc-200 transition-colors"
            >
              Previous
            </button>
            <span className="px-3 py-1.5 text-xs text-zinc-500">Page {page + 1} of {totalPages}</span>
            <button
              onClick={() => load(page + 1)}
              disabled={page >= totalPages - 1 || loading}
              className="px-3 py-1.5 rounded-lg bg-zinc-900 border border-zinc-800 text-zinc-400 text-xs font-semibold disabled:opacity-40 hover:text-zinc-200 transition-colors"
            >
              Next
            </button>
          </div>
        </div>
      )}
    </div>
  )
}
