import { type Address, type Hex, zeroAddress } from 'viem'
import { type Ref, ref } from 'vue'
import { describe, expect, it, vi } from 'vitest'
import { mockTeamStore, mockWagmiCore } from '@/tests/mocks'
import { MINTER_ROLE } from '@/queries/investorPermissions.queries'
import { investorAbi } from '@/artifacts/abi/generated'
import { useQuery } from '@tanstack/vue-query'
import { useReadContract } from '@wagmi/vue'

const { useInvestorPermissions, useInvestorHasRole } =
  await vi.importActual<typeof import('../permissions')>('../permissions')
const investor = '0x1111111111111111111111111111111111111111'
const owner = '0x2222222222222222222222222222222222222222'
const officer = '0x3333333333333333333333333333333333333333'

function permissionQuery() {
  return vi.mocked(useQuery).mock.lastCall![0] as {
    queryKey: Ref<unknown[]>
    enabled: Ref<boolean>
    queryFn: () => Promise<unknown>
  }
}

describe('Investor permissions', () => {
  it('deduplicates the owner and Officer identities and reads current permissions for the team', async () => {
    mockTeamStore.getContractAddressByType.mockReturnValue(investor)
    mockTeamStore.currentTeamMeta.data = {
      ...mockTeamStore.currentTeamMeta.data,
      ownerAddress: owner,
      members: [],
      teamContracts: []
    }
    const officers = ref([
      { address: officer as Address, isCurrent: true },
      { address: owner as Address, isCurrent: false }
    ])
    const readContract = vi.fn(({ functionName, args }) =>
      Promise.resolve(
        functionName === 'owner' ? owner : args[0] === MINTER_ROLE && args[1] === officer
      )
    )
    mockWagmiCore.getPublicClient.mockReturnValue({
      readContract,
      getLogs: vi.fn().mockResolvedValue([])
    })
    useInvestorPermissions(officers)
    const query = permissionQuery()
    expect(query.queryKey.value).toEqual([
      'investor-permissions',
      { address: investor, accounts: [owner, officer] }
    ])
    expect(query.enabled.value).toBe(true)
    expect(await query.queryFn()).toEqual({
      accounts: [
        { address: owner, isOwner: true, isAdmin: false, isMinter: false },
        { address: officer, isOwner: false, isAdmin: false, isMinter: true }
      ],
      evidence: 'complete',
      gaps: []
    })
    officers.value = []
    expect(query.queryKey.value).toEqual([
      'investor-permissions',
      { address: investor, accounts: [owner] }
    ])
  })
  it('discloses unavailable evidence for a missing client or a missing deployment', async () => {
    mockTeamStore.getContractAddressByType.mockReturnValue(investor)
    mockWagmiCore.getPublicClient.mockReturnValue(undefined)
    useInvestorPermissions()
    const missingClient = permissionQuery()
    const unavailable = {
      accounts: [],
      evidence: 'unavailable',
      gaps: ['The configured chain client is unavailable.']
    }
    expect(await missingClient.queryFn()).toEqual(unavailable)
    mockTeamStore.getContractAddressByType.mockReturnValue('')
    mockTeamStore.currentTeamMeta.data = {
      ...mockTeamStore.currentTeamMeta.data,
      ownerAddress: 'invalid',
      members: [],
      teamContracts: []
    }
    useInvestorPermissions()
    const missingAddress = permissionQuery()
    expect(missingAddress.enabled.value).toBe(false)
    expect(await missingAddress.queryFn()).toEqual(unavailable)
    expect(missingAddress.queryKey.value).toEqual([
      'investor-permissions',
      { address: '', accounts: [] }
    ])
  })
  it('uses a direct role read and enables it only for valid current addresses', () => {
    const account = ref<Address>()
    const role = ref<Hex>(MINTER_ROLE)
    const deployment = ref('')
    mockTeamStore.getInvestorAddress.mockImplementation(() => deployment.value)
    useInvestorHasRole(role, account)
    const options = vi.mocked(useReadContract).mock.lastCall![0] as {
      args: Ref<string>[]
      abi: readonly unknown[]
      functionName: string
      query: { enabled: Ref<boolean> }
    }
    expect(options.functionName).toBe('hasRole')
    expect(options.abi).toBe(investorAbi)
    expect(options.args.map((arg) => arg.value)).toEqual([MINTER_ROLE, zeroAddress])
    expect(options.query.enabled.value).toBe(false)
    deployment.value = 'invalid'
    account.value = owner
    expect(options.query.enabled.value).toBe(false)
    deployment.value = investor
    account.value = undefined
    expect(options.query.enabled.value).toBe(false)
    account.value = '0xbad'
    expect(options.query.enabled.value).toBe(false)
    account.value = officer
    role.value = '0x0123'
    expect(options.query.enabled.value).toBe(true)
    expect(options.args.map((arg) => arg.value)).toEqual(['0x0123', officer])
  })
})
