import { type Address, parseEther } from 'viem'
import { type Ref, ref, unref } from 'vue'
import { describe, expect, it, vi } from 'vitest'
import {
  mockInvalidateQueries,
  mockReadContractAction,
  mockWagmiCore,
  useQueryClientFn
} from '@/tests/mocks'
import { useAdvertisingCampaigns, useCampaignManagerSettings } from '../reads'
import {
  useCreateAdvertisingCampaign,
  useSetCampaignCostPerClick,
  useSetCampaignCostPerImpression,
  useWithdrawAdvertisingCampaign
} from '../writes'
import { adCampaignManagerAbi } from '@/artifacts/abi/generated'
import { useQuery } from '@tanstack/vue-query'

const { write } = vi.hoisted(() => ({
  write:
    vi.fn<
      (options: {
        contractAddress: Ref<Address | undefined>
        abi: unknown
        functionName: string
        onSuccess?: () => Promise<void>
      }) => void
    >()
}))
vi.mock('@/composables/contracts/useContractWritesV3', () => ({ useContractWritesV3: write }))
const manager = '0x1111111111111111111111111111111111111111'

describe('campaign manager controls', () => {
  it.each([
    ['manager-settings', useCampaignManagerSettings],
    ['list', useAdvertisingCampaigns]
  ] as const)('tracks the selected manager and explicit enablement for %s', async (kind, read) => {
    const address = ref<Address>()
    const enabled = ref(false)
    read(address, { enabled })
    const query = vi.mocked(useQuery).mock.lastCall![0] as {
      enabled: Ref<boolean>
      queryKey: unknown[]
      queryFn: () => Promise<unknown>
    }
    expect(query.enabled.value).toBe(false)
    address.value = manager
    expect(query.enabled.value).toBe(false)
    enabled.value = true
    expect(query.enabled.value).toBe(true)
    expect(query.queryKey.map(unref).slice(0, 3)).toEqual(['campaign', kind, manager])
    const client = {}
    mockWagmiCore.getPublicClient.mockReturnValue(client)
    if (kind === 'manager-settings') {
      mockReadContractAction
        .mockResolvedValueOnce(parseEther('0.5'))
        .mockResolvedValueOnce(parseEther('0.02'))
        .mockResolvedValueOnce(manager)
      expect(await query.queryFn()).toEqual({
        costPerClick: '0.5',
        costPerImpression: '0.02',
        bankAddress: manager
      })
    } else {
      mockReadContractAction.mockResolvedValueOnce(0n)
      expect(await query.queryFn()).toEqual([])
    }
    expect(mockReadContractAction).toHaveBeenCalledWith(
      client,
      expect.objectContaining({ address: manager, abi: adCampaignManagerAbi })
    )
    read(address)
    const defaultQuery = vi.mocked(useQuery).mock.lastCall![0] as { enabled: Ref<boolean> }
    expect(defaultQuery.enabled.value).toBe(true)
  })
  it.each([
    ['createAdCampaign', useCreateAdvertisingCampaign, true],
    ['requestAndApproveWithdrawal', useWithdrawAdvertisingCampaign, true],
    ['setCostPerClick', useSetCampaignCostPerClick, false],
    ['setCostPerImpression', useSetCampaignCostPerImpression, false]
  ] as const)(
    'binds %s to its manager and refreshes campaign records when needed',
    async (name, register, refreshes) => {
      mockInvalidateQueries.mockClear()
      useQueryClientFn.mockReturnValue({
        invalidateQueries: mockInvalidateQueries,
        refetchQueries: vi.fn(),
        getQueryData: vi.fn(),
        setQueryData: vi.fn(),
        removeQueries: vi.fn()
      })
      const address = ref<Address>()
      register(address)
      const [options] = write.mock.lastCall!
      expect(options.functionName).toBe(name)
      expect(options.abi).toBe(adCampaignManagerAbi)
      address.value = manager
      expect(options.contractAddress.value).toBe(manager)
      await options.onSuccess?.()
      expect(mockInvalidateQueries.mock.calls).toEqual(
        refreshes ? [[{ queryKey: ['campaign'] }]] : []
      )
    }
  )
})
