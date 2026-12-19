import { type Address, zeroHash } from 'viem'
import { MINTER_ROLE, fetchInvestorPermissions } from '@/queries/investorPermissions.queries'
import { describe, expect, it, vi } from 'vitest'
import type { ChainClient } from '@/composables/eventsViaLogs'

const investor = '0x1000000000000000000000000000000000000000' as Address
const owner = '0x2000000000000000000000000000000000000000' as Address
const knownOfficer = '0x3000000000000000000000000000000000000000' as Address
const eventMinter = '0x4000000000000000000000000000000000000000' as Address

function makeClient(options?: { rejectedEvents?: string[]; ownerReadFails?: boolean }) {
  const roles = new Map([
    [`${zeroHash}:${owner}`.toLowerCase(), true],
    [`${String(MINTER_ROLE)}:${owner}`.toLowerCase(), true],
    [`${String(MINTER_ROLE)}:${knownOfficer}`.toLowerCase(), true],
    [`${String(MINTER_ROLE)}:${eventMinter}`.toLowerCase(), true]
  ])

  return {
    readContract: vi.fn(({ functionName, args }) => {
      if (functionName === 'owner') {
        if (options?.ownerReadFails) return Promise.reject(new Error('owner unavailable'))
        return Promise.resolve(owner)
      }
      const [role, account] = args as [string, Address]
      return Promise.resolve(roles.get(`${String(role)}:${account}`.toLowerCase()) ?? false)
    }),
    getLogs: vi.fn(({ event }) => {
      if (options?.rejectedEvents?.includes(event.name))
        return Promise.reject(new Error('logs unavailable'))
      if (event.name === 'RoleGranted') return Promise.resolve([{ args: { account: eventMinter } }])
      return Promise.resolve([])
    })
  } as unknown as ChainClient
}

describe('fetchInvestorPermissions', () => {
  it('[AC-US-SHER-009-01] discovers event-only holders and verifies current roles', async () => {
    const result = await fetchInvestorPermissions(makeClient(), investor, [owner, knownOfficer])

    expect(result.evidence).toBe('complete')
    expect(result.accounts).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ address: owner, isOwner: true, isAdmin: true, isMinter: true }),
        expect.objectContaining({ address: knownOfficer, isMinter: true }),
        expect.objectContaining({ address: eventMinter, isMinter: true })
      ])
    )
  })

  it('[AC-US-SHER-009-02] marks a partial event scan instead of presenting it as complete', async () => {
    const result = await fetchInvestorPermissions(
      makeClient({ rejectedEvents: ['RoleRevoked'] }),
      investor,
      [knownOfficer]
    )

    expect(result.evidence).toBe('partial')
    expect(result.gaps).toContain('RoleRevoked history could not be scanned.')
    expect(result.accounts).toContainEqual(expect.objectContaining({ address: knownOfficer }))
  })

  it('[AC-US-SHER-009-02] keeps a verified known Officer when historical logs are unavailable', async () => {
    const result = await fetchInvestorPermissions(
      makeClient({ rejectedEvents: ['RoleGranted', 'RoleRevoked'] }),
      investor,
      [knownOfficer]
    )

    expect(result.evidence).toBe('unavailable')
    expect(result.accounts).toContainEqual(
      expect.objectContaining({ address: knownOfficer, isMinter: true })
    )
  })

  it('reports unavailable evidence when current ownership cannot be read', async () => {
    const result = await fetchInvestorPermissions(
      makeClient({ ownerReadFails: true }),
      investor,
      []
    )

    expect(result).toEqual({
      accounts: [],
      evidence: 'unavailable',
      gaps: ['Investor ownership could not be read.']
    })
  })
})
