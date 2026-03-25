'use client'

import { useEffect, useState, useCallback, useMemo } from 'react'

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

type SortKey = 'created_at' | 'action' | 'member_name' | 'actor'
type SortDir = 'asc' | 'desc'

const ACTION_LABELS: Record<string, { label: string; color: string }> = {
  assign:        { label: 'Assigned',      color: 'text-emerald-400 bg-emerald-500/10 border-emerald-500/20' },
  remove:        { label: 'Removed',       color: 'text-rose-400 bg-rose-500/10 border-rose-500/20' },
  move:          { label: 'Moved',         color: 'text-blue-400 bg-blue-500/10 border-blue-500/20' },
  edit:          { label: 'Edited',        color: 'text-amber-400 bg-amber-500/10 border-amber-500/20' },
  member_update: { label: 'Member Update', color: 'text-violet-400 bg-violet-500/10 border-violet-500/20' },
  audit:         { label: 'Audit',         color: 'text-zinc-300 bg-zinc-700/50 border-zinc-600/30' },
}

function ActionPill({ action }: { action: string }) {
  const meta = ACTION_LABELS[action] ?? { label: action, color: 'text-zinc-400 bg-zinc-800 border-zinc-700' }
  return (
    <span className={`inline-flex items-center px-2 py-0.5 rounded-md border text-xs font-semibold ${meta.color}`}>
      {meta.label}
    </span>
  )
}

function detailText(action: string, details: Record<string, unknown>, slotId: string | null): string {
  if (action === 'move') {
    const from = details.from as string | undefined
    const to = (details.to as string[] | undefined)?.join(' + ')
    if (from && to) return `${from} → ${to}`
  }
  if (action === 'edit') {
    const field = details.field as string | undefined
    const value = details.value as string | undefined
    if (field) return `Set ${field} to "${value}"`
  }
  if (action === 'member_update') {
    const parts: string[] = []
    if (details.newEmail) parts.push(`email → ${details.newEmail}`)
    if (details.pinChanged) parts.push('PIN changed')
    return parts.join(', ')
  }
  return slotId ?? ''
}

function DetailSummary({ action, details, slotId }: { action: string; details: Record<string, unknown>; slotId: string | null }) {
  const text = detailText(action, details, slotId)
  if (!text) return null
  if (action === 'move' || slotId) return <span className="font-mono text-xs text-zinc-400">{text}</span>
  return <span className="text-xs text-zinc-400">{text}</span>
}

function SortIcon({ active, dir }: { active: boolean; dir: SortDir }) {
  return (
    <span className={`ml-1 inline-block transition-opacity ${active ? 'opacity-100' : 'opacity-30'}`}>
      {active && dir === 'desc' ? '↓' : '↑'}
    </span>
  )
}

function buildCsv(rows: LogEntry[]): string {
  const headers = ['Date', 'Action', 'Member', 'Email', 'Detail', 'By']
  const escape = (v: string) => `"${v.replace(/"/g, '""')}"`
  return [
    headers.join(','),
    ...rows.map(e => [
      new Date(e.created_at).toLocaleString('en-US'),
      ACTION_LABELS[e.action]?.label ?? e.action,
      e.member_name ?? '',
      e.member_email ?? '',
      detailText(e.action, e.details, e.slot_id),
      e.actor,
    ].map(escape).join(',')),
  ].join('\r\n')
}

export default function HistoryView() {
  const [entries, setEntries] = useState<LogEntry[]>([])
  const [total, setTotal] = useState(0)
  const [page, setPage] = useState(0)
  const [loading, setLoading] = useState(false)
  const [exporting, setExporting] = useState(false)
  const [error, setError] = useState('')
  const [filter, setFilter] = useState<string>('all')
  const [sort, setSort] = useState<{ key: SortKey; dir: SortDir }>({ key: 'created_at', dir: 'desc' })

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

  function toggleSort(key: SortKey) {
    setSort(s => s.key === key ? { key, dir: s.dir === 'asc' ? 'desc' : 'asc' } : { key, dir: 'asc' })
  }

  const filtered = useMemo(() => {
    const base = filter === 'all' ? entries : entries.filter(e => e.action === filter)
    return [...base].sort((a, b) => {
      let av = '', bv = ''
      if (sort.key === 'created_at') { av = a.created_at; bv = b.created_at }
      else if (sort.key === 'action') { av = a.action; bv = b.action }
      else if (sort.key === 'member_name') { av = a.member_name ?? ''; bv = b.member_name ?? '' }
      else if (sort.key === 'actor') { av = a.actor; bv = b.actor }
      return sort.dir === 'asc' ? av.localeCompare(bv) : bv.localeCompare(av)
    })
  }, [entries, filter, sort])

  const totalPages = Math.ceil(total / 50)

  async function handleExport() {
    setExporting(true)
    try {
      const res = await fetch('/api/admin/history?all=true')
      const json = await res.json()
      const all: LogEntry[] = json.entries ?? []
      const rows = filter === 'all' ? all : all.filter(e => e.action === filter)
      const csv = buildCsv(rows)
      const blob = new Blob([csv], { type: 'text/csv' })
      const url = URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = url
      a.download = `shelf-history-${new Date().toISOString().slice(0, 10)}.csv`
      a.click()
      URL.revokeObjectURL(url)
    } catch {
      setError('Export failed')
    } finally {
      setExporting(false)
    }
  }

  function thCls(key: SortKey) {
    return `px-4 py-3 text-left text-xs font-semibold uppercase tracking-wider cursor-pointer select-none transition-colors ${
      sort.key === key ? 'text-zinc-300' : 'text-zinc-500 hover:text-zinc-400'
    }`
  }

  return (
    <div className="space-y-4">
      {/* Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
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
        <button
          onClick={handleExport}
          disabled={exporting || loading || entries.length === 0}
          className="px-3 py-1.5 rounded-lg bg-zinc-800 border border-zinc-700 text-zinc-300 text-xs font-semibold hover:bg-zinc-700 disabled:opacity-40 transition-colors"
        >
          {exporting ? 'Exporting…' : 'Export CSV'}
        </button>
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
                <th className={thCls('created_at')} onClick={() => toggleSort('created_at')}>
                  When <SortIcon active={sort.key === 'created_at'} dir={sort.dir} />
                </th>
                <th className={thCls('action')} onClick={() => toggleSort('action')}>
                  Action <SortIcon active={sort.key === 'action'} dir={sort.dir} />
                </th>
                <th className={thCls('member_name')} onClick={() => toggleSort('member_name')}>
                  Member <SortIcon active={sort.key === 'member_name'} dir={sort.dir} />
                </th>
                <th className="px-4 py-3 text-left text-xs font-semibold text-zinc-500 uppercase tracking-wider">Detail</th>
                <th className={thCls('actor')} onClick={() => toggleSort('actor')}>
                  By <SortIcon active={sort.key === 'actor'} dir={sort.dir} />
                </th>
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
