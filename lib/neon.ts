// Neon CRM API v2
// Docs: https://developer.neoncrm.com/api-v2/

const BASE = 'https://api.neoncrm.com/v2'

function headers() {
  const creds = Buffer.from(
    `${process.env.NEON_ORG_ID}:${process.env.NEON_API_KEY}`
  ).toString('base64')
  return {
    Authorization: `Basic ${creds}`,
    'Content-Type': 'application/json',
  }
}

export interface NeonMember {
  accountId: string
  firstName: string
  lastName: string
  email: string
  membershipStatus: string   // 'Active' | 'Inactive' | 'Lapsed' etc.
  membershipExpiration: string | null
}

/**
 * Look up a member by email. Returns null if not found or API fails.
 */
export async function getMemberByEmail(email: string): Promise<NeonMember | null> {
  // Demo/test bypass — returns a fake active member without hitting Neon
  if (process.env.TEST_MEMBER_EMAIL && email.trim().toLowerCase() === process.env.TEST_MEMBER_EMAIL.toLowerCase()) {
    return {
      accountId: 'test-account',
      firstName: 'Test',
      lastName: 'Member',
      email: email.trim().toLowerCase(),
      membershipStatus: 'Active',
      membershipExpiration: null,
    }
  }

  try {
    const res = await fetch(
      `${BASE}/accounts/search`,
      {
        method: 'POST',
        headers: headers(),
        body: JSON.stringify({
          searchFields: [{ field: 'Email', operator: 'EQUAL', value: email }],
          outputFields: ['Account ID', 'First Name', 'Last Name', 'Email 1', 'Membership Status', 'Membership Expiration Date'],
          pagination: { currentPage: 0, pageSize: 1 },
        }),
      }
    )
    if (!res.ok) return null
    const json = await res.json()
    const account = json.searchResults?.[0]
    if (!account) return null

    return {
      accountId:           String(account['Account ID'] ?? ''),
      firstName:           String(account['First Name'] ?? ''),
      lastName:            String(account['Last Name'] ?? ''),
      email:               String(account['Email 1'] ?? email),
      membershipStatus:    String(account['Membership Status'] ?? ''),
      membershipExpiration: account['Membership Expiration Date'] ?? null,
    }
  } catch {
    return null
  }
}

export function isActiveMember(member: NeonMember | null): boolean {
  return member?.membershipStatus === 'Active'
}
