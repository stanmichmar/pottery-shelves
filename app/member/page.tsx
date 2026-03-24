import { Suspense } from 'react'
import MemberFlowClient from './MemberFlowClient'

export default function MemberPage() {
  return (
    <Suspense fallback={
      <div className="min-h-screen bg-zinc-950 flex items-center justify-center">
        <span className="text-zinc-600 text-sm">Loading…</span>
      </div>
    }>
      <MemberFlowClient />
    </Suspense>
  )
}
