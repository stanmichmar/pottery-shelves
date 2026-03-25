'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { createBrowserClient } from '@supabase/ssr'

type Role = 'member' | 'admin'

export default function LoginPage() {
  const router = useRouter()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [role, setRole] = useState<Role>('member')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')

  const supabase = createBrowserClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
  )

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    setLoading(true)
    setError('')

    if (role === 'admin') {
      const { error: authError } = await supabase.auth.signInWithPassword({ email, password })
      if (authError) { setError(authError.message); setLoading(false); return }
      router.push('/admin')
      router.refresh()
    } else {
      const res = await fetch('/api/check-member', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: email.trim().toLowerCase() }),
      })
      const data = await res.json()
      if (!res.ok) { setError(data.error); setLoading(false); return }
      const params = new URLSearchParams({
        email: data.email,
        name: data.name,
        accountId: data.accountId ?? '',
      })
      router.push(`/member?${params.toString()}`)
    }
  }

  return (
    <div className="min-h-screen bg-zinc-950 flex items-center justify-center p-5">
      <div className="w-full max-w-sm">

        {/* Logo */}
        <div className="text-center mb-8">
          <img src="/ceramics_wordmark.svg" alt="Asmbly Ceramics" className="h-12 w-auto mx-auto" />
        </div>

        <div className="bg-zinc-900 border border-zinc-800 rounded-2xl p-7 shadow-2xl">

          {/* Role toggle */}
          <div className="flex gap-1 bg-zinc-800 rounded-xl p-1 mb-6">
            {(['member', 'admin'] as Role[]).map(r => (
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
                className="w-full px-4 py-3 bg-zinc-800 border border-zinc-700 focus:border-[#b24a9a] focus:ring-2 focus:ring-[#b24a9a]/20 rounded-xl text-zinc-100 placeholder-zinc-600 outline-none text-sm transition"
              />
            </div>

            {role === 'admin' && (
              <div className="flex flex-col gap-1.5">
                <label className="text-xs font-semibold text-zinc-500 uppercase tracking-wider">Password</label>
                <input
                  type="password"
                  required={role === 'admin'}
                  value={password}
                  onChange={e => setPassword(e.target.value)}
                  placeholder="••••••••"
                  className="w-full px-4 py-3 bg-zinc-800 border border-zinc-700 focus:border-[#b24a9a] focus:ring-2 focus:ring-[#b24a9a]/20 rounded-xl text-zinc-100 placeholder-zinc-600 outline-none text-sm transition"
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
              className="w-full py-3 rounded-xl bg-[#b24a9a] hover:bg-[#c45aab] active:bg-[#9a3f86] disabled:opacity-40 text-white font-semibold text-sm transition-colors mt-1"
            >
              {loading
                ? (role === 'member' ? 'Checking membership…' : 'Signing in…')
                : 'Continue'}
            </button>
          </form>
        </div>

      </div>
    </div>
  )
}
