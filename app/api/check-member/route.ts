import { NextRequest, NextResponse } from 'next/server'
import { getMemberByEmail, isActiveMember } from '@/lib/neon'

export async function POST(req: NextRequest) {
  const { email } = await req.json()
  if (!email) return NextResponse.json({ error: 'Email required.' }, { status: 400 })

  const member = await getMemberByEmail(email.trim().toLowerCase())

  if (!member) {
    return NextResponse.json({ error: 'No account found with that email. Are you a member?' }, { status: 404 })
  }
  if (!isActiveMember(member)) {
    return NextResponse.json({
      error: `Your membership is ${member.membershipStatus.toLowerCase()}. An active membership is required to claim a shelf.`,
    }, { status: 403 })
  }

  return NextResponse.json({
    name: `${member.firstName} ${member.lastName}`.trim(),
    email: member.email,
    accountId: member.accountId,
  })
}
