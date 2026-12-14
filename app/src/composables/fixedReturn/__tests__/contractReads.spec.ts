import { type Address, zeroAddress } from 'viem'
import { type Ref, ref, unref } from 'vue'
import { describe, expect, it, vi } from 'vitest'
import { mockTeamStore, mockWagmiCore } from '@/tests/mocks'
import { fixedReturnAbi } from '@/artifacts/abi/generated'
import { useQuery } from '@tanstack/vue-query'
import { useReadContract } from '@wagmi/vue'
import { useTeamStore } from '@/stores'

const reads = await vi.importActual<typeof import('../reads')>('../reads')
const contract = '0x1111111111111111111111111111111111111111'
const lender = '0x2222222222222222222222222222222222222222'
function latestRead() {
  return vi.mocked(useReadContract).mock.lastCall![0] as {
    abi: unknown
    functionName: string
    args?: Ref<unknown>[]
    query: { enabled: Ref<boolean> }
  }
}
function deploy() {
  const address = ref('')
  mockTeamStore.getContractAddressByType.mockImplementation((type) =>
    type === 'FixedReturn' ? address.value : ''
  )
  return address
}

describe('FixedReturn reads against the selected deployment', () => {
  it.each([
    ['owner', reads.useFixedReturnOwner],
    ['version', reads.useFixedReturnVersion],
    ['getTotalOfferings', reads.useFixedReturnTotalOfferings],
    ['getSupportedTokens', reads.useFixedReturnGetSupportedTokens]
  ] as const)('reads %s after the contract address resolves', (name, read) => {
    const address = deploy()
    read()
    const options = latestRead()
    expect(options.abi).toBe(fixedReturnAbi)
    expect(options.functionName).toBe(name)
    expect(options.query.enabled.value).toBe(false)
    address.value = 'invalid'
    expect(options.query.enabled.value).toBe(false)
    address.value = contract
    expect(options.query.enabled.value).toBe(true)
  })
  it.each([
    ['getLendingOffer', reads.useFixedReturnGetLendingOffer],
    ['getOfferLenders', reads.useFixedReturnGetOfferLenders]
  ] as const)('tracks the offer id for %s', (name, read) => {
    const address = deploy()
    const offerId = ref(1n)
    read(offerId)
    const options = latestRead()
    expect(options.query.enabled.value).toBe(false)
    address.value = contract
    offerId.value = 2n
    expect(options.functionName).toBe(name)
    expect(options.args?.map(unref)).toEqual([2n])
    expect(options.query.enabled.value).toBe(true)
  })
  it.each([
    ['totalEntitlementOf', reads.useFixedReturnTotalEntitlementOf],
    ['getLenderAllocation', reads.useFixedReturnLenderAllocation],
    ['getLenderDeposits', reads.useFixedReturnLenderDeposits],
    ['getHasDeposited', reads.useFixedReturnHasDeposited]
  ] as const)('requires a valid lender and contract for %s', (name, read) => {
    const address = deploy()
    const account = ref<Address>('0xbad')
    read(7n, account)
    const options = latestRead()
    expect(options.functionName).toBe(name)
    expect(options.query.enabled.value).toBe(false)
    address.value = contract
    expect(options.query.enabled.value).toBe(false)
    account.value = lender
    expect(options.query.enabled.value).toBe(true)
    expect(options.args?.map(unref)).toEqual([7n, lender])
  })
  it('checks token support only once both the token and contract addresses are available', () => {
    const address = deploy()
    const token = ref<Address>('0xbad')
    reads.useFixedReturnIsTokenSupported(token)
    const options = latestRead()
    expect(options.functionName).toBe('isTokenSupported')
    expect(options.query.enabled.value).toBe(false)
    address.value = contract
    expect(options.query.enabled.value).toBe(false)
    token.value = lender
    expect(options.query.enabled.value).toBe(true)
    expect(options.args?.map(unref)).toEqual([lender])
  })
  it('avoids contract reads when an offer, its lenders and wallet positions lack a deployment', async () => {
    vi.spyOn(useTeamStore(), 'getContractAddressByType').mockReturnValue(undefined)
    for (const read of [
      () => reads.useFixedReturnAllOffers(),
      () => reads.useFixedReturnOfferLenders('4', zeroAddress),
      () => reads.useFixedReturnMyLenderPositions()
    ]) {
      read()
      const query = vi.mocked(useQuery).mock.lastCall![0] as {
        queryKey: Ref<unknown[]>
        enabled: Ref<boolean>
        queryFn: () => Promise<unknown>
      }
      expect(query.enabled.value).toBe(false)
      expect(query.queryKey.value.at(-1)).toMatchObject({ address: null })
      expect(await query.queryFn()).toEqual(
        query.queryKey.value.includes('myLenderPositions') ? new Map() : []
      )
    }
    expect(mockWagmiCore.readContract).not.toHaveBeenCalled()
  })
})

describe('FixedReturn token decimals', () => {
  it('uses six decimals for an unregistered token in both the offer and its lender amounts', async () => {
    mockTeamStore.getContractAddressByType.mockReturnValue(contract)
    reads.useFixedReturnAllOffers()
    const offers = vi.mocked(useQuery).mock.lastCall![0] as unknown as {
      queryFn: () => Promise<unknown>
    }
    mockWagmiCore.readContract
      .mockResolvedValueOnce(1n)
      .mockResolvedValueOnce({ token: lender })
      .mockResolvedValueOnce([lender])
    expect(await offers.queryFn()).toEqual([
      { offerId: 1, offer: { token: lender }, lenderAddresses: [lender], decimals: 6 }
    ])
    reads.useFixedReturnOfferLenders(1, lender)
    const deposits = vi.mocked(useQuery).mock.lastCall![0] as unknown as {
      queryFn: () => Promise<unknown>
    }
    mockWagmiCore.readContract
      .mockResolvedValueOnce([lender])
      .mockResolvedValueOnce(2500000n)
      .mockResolvedValueOnce(3000000n)
    expect(await deposits.queryFn()).toEqual([{ address: lender, principal: 2.5, expected: 3 }])
  })
})
