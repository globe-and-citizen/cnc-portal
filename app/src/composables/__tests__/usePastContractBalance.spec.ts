import { type Ref, ref } from 'vue'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { Address } from 'viem'
import type { RawTokenBalances } from '@/lib/balances/tokenBalances'
import { mockWagmiCore } from '@/tests/mocks/wagmi.vue.mock'
import { usePastContractBalance } from '@/composables/usePastContractBalance'
import { useQueryFn } from '@/tests/mocks/composables.mock'

const ADDRESS = '0x1234567890123456789012345678901234567890' as Address
const WEEK_IN_SECONDS = 604_800

interface CapturedConfig {
  enabled: Ref<boolean>
  queryFn: () => Promise<RawTokenBalances | null>
}

describe('usePastContractBalance', () => {
  let captured: CapturedConfig
  let data: Ref<RawTokenBalances | null | undefined>

  const mockChainHeight = (height: bigint) =>
    mockWagmiCore.getPublicClient.mockReturnValue({
      getBlock: ({ blockNumber = height }: { blockNumber?: bigint } = {}) =>
        Promise.resolve({
          number: blockNumber,
          timestamp: blockNumber * 2n
        })
    })

  beforeEach(() => {
    vi.clearAllMocks()
    data = ref(undefined)
    useQueryFn.mockImplementation((config: unknown) => {
      captured = config as CapturedConfig
      return { data, error: ref(null) }
    })
    mockWagmiCore.getBalance.mockResolvedValue({ value: 5n })
    mockWagmiCore.readContract.mockResolvedValue(7n)
  })

  it('reads every token at the block mined a week ago', async () => {
    mockChainHeight(1_000_000n)
    usePastContractBalance(ADDRESS, WEEK_IN_SECONDS)

    const balances = await captured.queryFn()

    expect(balances).toMatchObject({ native: 5n, usdc: 7n })
    expect(mockWagmiCore.getBalance).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({ address: ADDRESS, blockNumber: 697_600n })
    )
    expect(mockWagmiCore.readContract).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({ blockNumber: 697_600n })
    )
  })

  it('reads nothing on a chain younger than a week', async () => {
    mockChainHeight(10n)
    usePastContractBalance(ADDRESS, WEEK_IN_SECONDS)

    expect(await captured.queryFn()).toBeNull()
    expect(mockWagmiCore.getBalance).not.toHaveBeenCalled()
  })

  it('stays disabled without an address and exposes no balance', () => {
    const balance = usePastContractBalance(undefined, WEEK_IN_SECONDS)

    expect(captured.enabled.value).toBe(false)
    expect(balance.data.value).toBeUndefined()
  })

  it('exposes the priced total once read', () => {
    const balance = usePastContractBalance(ADDRESS, WEEK_IN_SECONDS)
    data.value = { native: 0n, usdc: 0n }

    expect(balance.data.value?.total.local.value).toBe(0)
  })
})
