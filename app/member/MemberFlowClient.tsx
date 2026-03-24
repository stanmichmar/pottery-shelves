'use client'

import { useSearchParams } from 'next/navigation'
import MemberFlow from './MemberFlow'

export default function MemberFlowClient() {
  const params = useSearchParams()
  return (
    <MemberFlow
      email={params.get('email') ?? ''}
      name={params.get('name') ?? ''}
      accountId={params.get('accountId') ?? ''}
    />
  )
}
