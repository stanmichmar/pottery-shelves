'use client'

import { useState, useEffect } from 'react'

interface AppSettings {
  email_from: string
  audit_auto_email: boolean
  audit_recipients: string[]
  audit_auto_run: boolean
  audit_frequency: 'daily' | 'weekly' | 'monthly'
  audit_day_of_week: string
  audit_day_of_month: number
  last_audit_at: string | null
  export_auto_email: boolean
  export_recipients: string[]
  export_frequency: 'daily' | 'weekly' | 'monthly'
  export_day_of_week: string
  export_day_of_month: number
  last_export_at: string | null
}

interface AdminUser {
  id: string
  email: string
  role: string
  created_at: string
}

const DAYS_OF_WEEK = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday']

function SectionCard({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="bg-zinc-900 border border-zinc-800 rounded-2xl p-6">
      <h2 className="text-sm font-bold text-zinc-300 uppercase tracking-wider mb-5">{title}</h2>
      {children}
    </div>
  )
}

function Toggle({ checked, onChange, label, description }: {
  checked: boolean; onChange: (v: boolean) => void; label: string; description?: string
}) {
  return (
    <div className="flex items-center justify-between gap-4">
      <div>
        <div className="text-sm font-medium text-zinc-200">{label}</div>
        {description && <div className="text-xs text-zinc-500 mt-0.5">{description}</div>}
      </div>
      <button
        onClick={() => onChange(!checked)}
        className={`relative w-11 h-6 rounded-full transition-colors flex-shrink-0 ${checked ? 'bg-violet-600' : 'bg-zinc-700'}`}
      >
        <span className={`absolute top-1 left-1 w-4 h-4 bg-white rounded-full shadow transition-transform ${checked ? 'translate-x-5' : 'translate-x-0'}`} />
      </button>
    </div>
  )
}

function SaveButton({ saving, saved, onClick }: { saving: boolean; saved: boolean; onClick: () => void }) {
  return (
    <button onClick={onClick} disabled={saving}
      className="px-4 py-2 bg-violet-600 hover:bg-violet-500 disabled:opacity-40 text-white rounded-lg text-sm font-semibold transition-colors">
      {saving ? 'Saving…' : saved ? 'Saved ✓' : 'Save'}
    </button>
  )
}

function FrequencyPicker({ frequency, setFrequency, dayOfWeek, setDayOfWeek, dayOfMonth, setDayOfMonth }: {
  frequency: 'daily' | 'weekly' | 'monthly'
  setFrequency: (f: 'daily' | 'weekly' | 'monthly') => void
  dayOfWeek: string
  setDayOfWeek: (d: string) => void
  dayOfMonth: number
  setDayOfMonth: (d: number) => void
}) {
  return (
    <div className="space-y-3">
      <div>
        <label className="text-xs font-semibold text-zinc-500 uppercase tracking-wider block mb-2">Frequency</label>
        <div className="flex gap-2">
          {(['daily', 'weekly', 'monthly'] as const).map(f => (
            <button key={f} onClick={() => setFrequency(f)}
              className={`px-4 py-2 rounded-lg text-sm font-semibold capitalize transition-colors ${frequency === f ? 'bg-violet-600 text-white' : 'bg-zinc-800 text-zinc-400 hover:text-zinc-200'}`}>
              {f}
            </button>
          ))}
        </div>
      </div>
      {frequency === 'weekly' && (
        <div>
          <label className="text-xs font-semibold text-zinc-500 uppercase tracking-wider block mb-2">Day of Week</label>
          <div className="flex flex-wrap gap-1.5">
            {DAYS_OF_WEEK.map(d => (
              <button key={d} onClick={() => setDayOfWeek(d)}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold capitalize transition-colors ${dayOfWeek === d ? 'bg-violet-600 text-white' : 'bg-zinc-800 text-zinc-400 hover:text-zinc-200'}`}>
                {d.slice(0, 3)}
              </button>
            ))}
          </div>
        </div>
      )}
      {frequency === 'monthly' && (
        <div>
          <label className="text-xs font-semibold text-zinc-500 uppercase tracking-wider block mb-2">Day of Month</label>
          <div className="flex items-center gap-3">
            <input
              type="number" min={1} max={28} value={dayOfMonth}
              onChange={e => setDayOfMonth(Math.min(28, Math.max(1, parseInt(e.target.value) || 1)))}
              className="w-20 px-3 py-2 bg-zinc-800 border border-zinc-700 focus:border-violet-500 rounded-lg text-zinc-100 outline-none text-sm transition"
            />
            <span className="text-xs text-zinc-500">1–28 (capped to avoid month-end issues)</span>
          </div>
        </div>
      )}
    </div>
  )
}

function RecipientList({ recipients, newRecipient, setNewRecipient, onAdd, onRemove }: {
  recipients: string[]
  newRecipient: string
  setNewRecipient: (v: string) => void
  onAdd: () => void
  onRemove: (email: string) => void
}) {
  const [error, setError] = useState('')
  function handleAdd() {
    const email = newRecipient.trim().toLowerCase()
    if (!email.includes('@')) { setError('Enter a valid email address.'); return }
    if (recipients.includes(email)) { setError('Already in the list.'); return }
    setError('')
    onAdd()
  }
  return (
    <div>
      <label className="text-xs font-semibold text-zinc-500 uppercase tracking-wider block mb-2">Recipients</label>
      {recipients.length > 0 ? (
        <ul className="space-y-1.5 mb-3">
          {recipients.map(email => (
            <li key={email} className="flex items-center justify-between bg-zinc-800 rounded-lg px-3 py-2">
              <span className="text-sm text-zinc-200 font-mono">{email}</span>
              <button onClick={() => onRemove(email)} className="text-zinc-600 hover:text-rose-400 transition-colors text-xs ml-3">Remove</button>
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-xs text-zinc-600 mb-3">No recipients added yet.</p>
      )}
      <div className="flex gap-2">
        <input type="email" value={newRecipient}
          onChange={e => { setNewRecipient(e.target.value); setError('') }}
          onKeyDown={e => e.key === 'Enter' && (e.preventDefault(), handleAdd())}
          placeholder="email@example.com"
          className="flex-1 px-3 py-2 bg-zinc-800 border border-zinc-700 focus:border-violet-500 focus:ring-2 focus:ring-violet-500/20 rounded-lg text-zinc-100 placeholder-zinc-600 outline-none text-sm transition"
        />
        <button onClick={handleAdd} className="px-3 py-2 bg-zinc-700 hover:bg-zinc-600 text-zinc-300 rounded-lg text-sm font-medium transition-colors">Add</button>
      </div>
      {error && <p className="text-xs text-rose-400 mt-1.5">{error}</p>}
    </div>
  )
}

export default function SettingsView() {
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState('')

  // Email settings
  const [emailFrom, setEmailFrom] = useState('')
  const [emailFromSaving, setEmailFromSaving] = useState(false)
  const [emailFromSaved, setEmailFromSaved] = useState(false)

  // Audit settings
  const [autoEmail, setAutoEmail] = useState(false)
  const [recipients, setRecipients] = useState<string[]>([])
  const [newRecipient, setNewRecipient] = useState('')
  const [autoRun, setAutoRun] = useState(false)
  const [frequency, setFrequency] = useState<'daily' | 'weekly' | 'monthly'>('weekly')
  const [dayOfWeek, setDayOfWeek] = useState('monday')
  const [dayOfMonth, setDayOfMonth] = useState(1)
  const [auditSaving, setAuditSaving] = useState(false)
  const [auditSaved, setAuditSaved] = useState(false)
  const [lastAuditAt, setLastAuditAt] = useState<string | null>(null)

  // Export settings
  const [exportAutoEmail, setExportAutoEmail] = useState(false)
  const [exportRecipients, setExportRecipients] = useState<string[]>([])
  const [newExportRecipient, setNewExportRecipient] = useState('')
  const [exportFrequency, setExportFrequency] = useState<'daily' | 'weekly' | 'monthly'>('weekly')
  const [exportDayOfWeek, setExportDayOfWeek] = useState('monday')
  const [exportDayOfMonth, setExportDayOfMonth] = useState(1)
  const [exportSaving, setExportSaving] = useState(false)
  const [exportSaved, setExportSaved] = useState(false)
  const [lastExportAt, setLastExportAt] = useState<string | null>(null)

  // Current user
  const [currentUserRole, setCurrentUserRole] = useState<string>('user')
  const isSuperUser = currentUserRole === 'super_user'

  // Admin management
  const [admins, setAdmins] = useState<AdminUser[]>([])
  const [adminsLoading, setAdminsLoading] = useState(true)
  const [newAdminEmail, setNewAdminEmail] = useState('')
  const [newAdminPassword, setNewAdminPassword] = useState('')
  const [newAdminRole, setNewAdminRole] = useState<'user' | 'super_user'>('user')
  const [adminAdding, setAdminAdding] = useState(false)
  const [adminError, setAdminError] = useState('')
  const [deletingId, setDeletingId] = useState<string | null>(null)

  useEffect(() => {
    Promise.all([
      fetch('/api/admin/settings').then(r => r.json()),
      fetch('/api/admin/admins').then(r => r.json()),
      fetch('/api/admin/me').then(r => r.json()),
    ]).then(([s, a, me]: [(AppSettings & { error?: string }), AdminUser[], { role?: string }]) => {
      if (s.error) { setLoadError(s.error); return }
      setEmailFrom(s.email_from ?? '')
      setAutoEmail(s.audit_auto_email ?? false)
      setRecipients(Array.isArray(s.audit_recipients) ? s.audit_recipients : [])
      setAutoRun(s.audit_auto_run ?? false)
      setFrequency(s.audit_frequency ?? 'weekly')
      setDayOfWeek(s.audit_day_of_week ?? 'monday')
      setDayOfMonth(s.audit_day_of_month ?? 1)
      setLastAuditAt(s.last_audit_at ?? null)
      setExportAutoEmail(s.export_auto_email ?? false)
      setExportRecipients(Array.isArray(s.export_recipients) ? s.export_recipients : [])
      setExportFrequency(s.export_frequency ?? 'weekly')
      setExportDayOfWeek(s.export_day_of_week ?? 'monday')
      setExportDayOfMonth(s.export_day_of_month ?? 1)
      setLastExportAt(s.last_export_at ?? null)
      if (Array.isArray(a)) setAdmins(a)
      if (me?.role) setCurrentUserRole(me.role)
    }).catch(() => setLoadError('Failed to load settings.'))
      .finally(() => { setLoading(false); setAdminsLoading(false) })
  }, [])

  async function saveEmailSettings() {
    setEmailFromSaving(true); setEmailFromSaved(false)
    await fetch('/api/admin/settings', { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email_from: emailFrom }) })
    setEmailFromSaving(false); setEmailFromSaved(true)
    setTimeout(() => setEmailFromSaved(false), 3000)
  }

  async function saveAuditSettings() {
    setAuditSaving(true); setAuditSaved(false)
    await fetch('/api/admin/settings', {
      method: 'PATCH', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ audit_auto_email: autoEmail, audit_recipients: recipients, audit_auto_run: autoRun, audit_frequency: frequency, audit_day_of_week: dayOfWeek, audit_day_of_month: dayOfMonth }),
    })
    setAuditSaving(false); setAuditSaved(true)
    setTimeout(() => setAuditSaved(false), 3000)
  }

  async function saveExportSettings() {
    setExportSaving(true); setExportSaved(false)
    await fetch('/api/admin/settings', {
      method: 'PATCH', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ export_auto_email: exportAutoEmail, export_recipients: exportRecipients, export_frequency: exportFrequency, export_day_of_week: exportDayOfWeek, export_day_of_month: exportDayOfMonth }),
    })
    setExportSaving(false); setExportSaved(true)
    setTimeout(() => setExportSaved(false), 3000)
  }

  async function addAdmin(e: React.FormEvent) {
    e.preventDefault()
    setAdminAdding(true); setAdminError('')
    try {
      const res = await fetch('/api/admin/admins', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email: newAdminEmail, password: newAdminPassword, role: newAdminRole }) })
      const data = await res.json()
      if (!res.ok) { setAdminError(data.error ?? 'Failed to add admin.'); return }
      setAdmins(prev => [...prev, data])
      setNewAdminEmail(''); setNewAdminPassword(''); setNewAdminRole('user')
    } catch { setAdminError('Network error.') }
    finally { setAdminAdding(false) }
  }

  async function removeAdmin(id: string) {
    setDeletingId(id)
    try {
      const res = await fetch(`/api/admin/admins/${id}`, { method: 'DELETE' })
      if (res.ok) setAdmins(prev => prev.filter(a => a.id !== id))
    } finally { setDeletingId(null) }
  }

  if (loading) return <div className="flex items-center justify-center py-24 text-zinc-600 text-sm">Loading settings…</div>
  if (loadError) return <div className="bg-red-950/60 border border-red-800/50 text-red-300 rounded-xl px-4 py-3 text-sm">{loadError}</div>

  return (
    <div className="space-y-6 max-w-2xl">

      {/* Email Settings */}
      <SectionCard title="Email Settings">
        <div className="space-y-4">
          <div>
            <label className="text-xs font-semibold text-zinc-500 uppercase tracking-wider block mb-1.5">Sender Address</label>
            <p className="text-xs text-zinc-600 mb-2">All outgoing emails will be sent from this address.</p>
            <div className="flex gap-2">
              <input type="email" value={emailFrom} onChange={e => setEmailFrom(e.target.value)}
                placeholder="ceramics@yourstudio.org"
                className="flex-1 px-3 py-2 bg-zinc-800 border border-zinc-700 focus:border-violet-500 focus:ring-2 focus:ring-violet-500/20 rounded-lg text-zinc-100 placeholder-zinc-600 outline-none text-sm transition"
              />
              <SaveButton saving={emailFromSaving} saved={emailFromSaved} onClick={saveEmailSettings} />
            </div>
          </div>
        </div>
      </SectionCard>

      {/* Audit Settings */}
      <SectionCard title="Membership Audit">
        <div className="space-y-5">
          <Toggle checked={autoEmail} onChange={setAutoEmail} label="Email report after audit"
            description="Automatically send a CSV spreadsheet to the recipients below when an audit completes." />
          <RecipientList recipients={recipients} newRecipient={newRecipient} setNewRecipient={setNewRecipient}
            onAdd={() => { const e = newRecipient.trim().toLowerCase(); if (e && !recipients.includes(e)) { setRecipients(p => [...p, e]); setNewRecipient('') } }}
            onRemove={e => setRecipients(p => p.filter(r => r !== e))}
          />
          <div className="border-t border-zinc-800 pt-5 space-y-4">
            <Toggle checked={autoRun} onChange={setAutoRun} label="Automatically run audit"
              description="Check membership status on a schedule via Vercel Cron." />
            {autoRun && (
              <FrequencyPicker frequency={frequency} setFrequency={setFrequency}
                dayOfWeek={dayOfWeek} setDayOfWeek={setDayOfWeek}
                dayOfMonth={dayOfMonth} setDayOfMonth={setDayOfMonth} />
            )}
          </div>
          {lastAuditAt && <p className="text-xs text-zinc-600">Last audit: {new Date(lastAuditAt).toLocaleString()}</p>}
          <div className="flex justify-end pt-1">
            <SaveButton saving={auditSaving} saved={auditSaved} onClick={saveAuditSettings} />
          </div>
        </div>
      </SectionCard>

      {/* Scheduled Export */}
      <SectionCard title="Scheduled Roster Export">
        <div className="space-y-5">
          <Toggle checked={exportAutoEmail} onChange={setExportAutoEmail} label="Email roster on a schedule"
            description="Automatically email a full CSV roster to recipients below." />
          <RecipientList recipients={exportRecipients} newRecipient={newExportRecipient} setNewRecipient={setNewExportRecipient}
            onAdd={() => { const e = newExportRecipient.trim().toLowerCase(); if (e && !exportRecipients.includes(e)) { setExportRecipients(p => [...p, e]); setNewExportRecipient('') } }}
            onRemove={e => setExportRecipients(p => p.filter(r => r !== e))}
          />
          {exportAutoEmail && (
            <div className="border-t border-zinc-800 pt-5">
              <FrequencyPicker frequency={exportFrequency} setFrequency={setExportFrequency}
                dayOfWeek={exportDayOfWeek} setDayOfWeek={setExportDayOfWeek}
                dayOfMonth={exportDayOfMonth} setDayOfMonth={setExportDayOfMonth} />
            </div>
          )}
          {lastExportAt && <p className="text-xs text-zinc-600">Last export: {new Date(lastExportAt).toLocaleString()}</p>}
          <div className="flex justify-end pt-1">
            <SaveButton saving={exportSaving} saved={exportSaved} onClick={saveExportSettings} />
          </div>
        </div>
      </SectionCard>

      {/* Admin Management */}
      <SectionCard title="Admin Management">
        <div className="space-y-5">
          {adminsLoading ? (
            <p className="text-sm text-zinc-600">Loading admins…</p>
          ) : admins.length > 0 ? (
            <ul className="space-y-2">
              {admins.map(admin => (
                <li key={admin.id} className="flex items-center justify-between bg-zinc-800 rounded-xl px-4 py-3">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-medium text-zinc-100">{admin.email}</span>
                      {admin.role === 'super_user'
                        ? <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-violet-500/10 border border-violet-500/20 text-violet-400">Super User</span>
                        : <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-zinc-700 border border-zinc-600 text-zinc-400">User</span>
                      }
                    </div>
                    <div className="text-xs text-zinc-600 mt-0.5">Added {new Date(admin.created_at).toLocaleDateString()}</div>
                  </div>
                  {isSuperUser && (
                    <button onClick={() => removeAdmin(admin.id)} disabled={deletingId === admin.id}
                      className="text-xs text-zinc-600 hover:text-rose-400 disabled:opacity-40 transition-colors">
                      {deletingId === admin.id ? 'Removing…' : 'Remove'}
                    </button>
                  )}
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-zinc-600">No admin users found.</p>
          )}
          <div className="border-t border-zinc-800 pt-5">
            <p className="text-xs font-semibold text-zinc-500 uppercase tracking-wider mb-3">Add Admin</p>
            {!isSuperUser ? (
              <div className="flex items-center gap-2 bg-zinc-800/60 border border-zinc-700 rounded-xl px-4 py-3">
                <svg width="14" height="14" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2} className="text-zinc-600 shrink-0">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M16.5 10.5V6.75a4.5 4.5 0 1 0-9 0v3.75m-.75 11.25h10.5a2.25 2.25 0 0 0 2.25-2.25v-6.75a2.25 2.25 0 0 0-2.25-2.25H6.75a2.25 2.25 0 0 0-2.25 2.25v6.75a2.25 2.25 0 0 0 2.25 2.25Z" />
                </svg>
                <p className="text-xs text-zinc-500">Only Super Users can add new admins.</p>
              </div>
            ) : (
              <form onSubmit={addAdmin} className="space-y-3">
                <input type="email" required value={newAdminEmail} onChange={e => setNewAdminEmail(e.target.value)}
                  placeholder="Email address"
                  className="w-full px-3 py-2 bg-zinc-800 border border-zinc-700 focus:border-violet-500 focus:ring-2 focus:ring-violet-500/20 rounded-lg text-zinc-100 placeholder-zinc-600 outline-none text-sm transition"
                />
                <input type="password" required value={newAdminPassword} onChange={e => setNewAdminPassword(e.target.value)}
                  placeholder="Password (min 6 characters)"
                  className="w-full px-3 py-2 bg-zinc-800 border border-zinc-700 focus:border-violet-500 focus:ring-2 focus:ring-violet-500/20 rounded-lg text-zinc-100 placeholder-zinc-600 outline-none text-sm transition"
                />
                <div>
                  <label className="text-xs font-semibold text-zinc-500 uppercase tracking-wider block mb-2">Role</label>
                  <div className="flex gap-2">
                    {([['user', 'User'], ['super_user', 'Super User']] as const).map(([val, label]) => (
                      <button key={val} type="button" onClick={() => setNewAdminRole(val)}
                        className={`flex-1 py-2 rounded-lg text-sm font-semibold transition-colors ${newAdminRole === val ? 'bg-violet-600 text-white' : 'bg-zinc-800 text-zinc-400 hover:text-zinc-200'}`}>
                        {label}
                      </button>
                    ))}
                  </div>
                </div>
                {adminError && <p className="text-xs text-rose-400">{adminError}</p>}
                <button type="submit" disabled={adminAdding}
                  className="w-full py-2 bg-emerald-600 hover:bg-emerald-500 disabled:opacity-40 text-white rounded-lg text-sm font-semibold transition-colors">
                  {adminAdding ? 'Adding…' : 'Add Admin'}
                </button>
              </form>
            )}
          </div>
        </div>
      </SectionCard>

    </div>
  )
}
