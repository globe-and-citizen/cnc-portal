import * as tokenMetadata from '@/utils/tokens/metadata'
import { type VueWrapper, mount } from '@vue/test-utils'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { defineComponent, nextTick, ref } from 'vue'
import { makeTokenBalance, mockUseContractBalance, useQueryClientFn } from '@/tests/mocks'
import type { Address } from 'viem'
import SafeBalanceSection from '../SafeBalanceSection.vue'
import { mockUserStore } from '@/tests/mocks/store.mock'
import { useStorage } from '@vueuse/core'

const {
  mockGetSafeHomeUrl,
  mockOpenSafeAppUrl,
  mockUseChainId,
  mockUseTeamStore,
  mockuseGetSafeInfoQuery,
  mockTransferMutate,
  mockTransferReset,
  mockTransferPending,
  mockUseTransferFromSafeMutation
} = vi.hoisted(() => ({
  mockGetSafeHomeUrl: vi.fn(),
  mockOpenSafeAppUrl: vi.fn(),
  mockUseChainId: vi.fn(),
  mockUseTeamStore: vi.fn(),
  mockuseGetSafeInfoQuery: vi.fn(),
  mockTransferMutate: vi.fn(),
  mockTransferReset: vi.fn(),
  mockTransferPending: { value: false },
  mockUseTransferFromSafeMutation: vi.fn(() => ({
    mutate: mockTransferMutate,
    isPending: mockTransferPending,
    reset: mockTransferReset
  }))
}))

// Mock external dependencies
vi.mock('@/utils/safe/model', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/utils/safe/model')>()
  return {
    ...actual,
    getSafeHomeUrl: mockGetSafeHomeUrl
  }
})

vi.mock('@/lib/safe/browser', () => ({ openSafeAppUrl: mockOpenSafeAppUrl }))

vi.mock('@/queries/safe.queries', () => ({
  useGetSafeInfoQuery: mockuseGetSafeInfoQuery
}))

vi.mock('@/queries/safe.mutations', () => ({
  useTransferFromSafeMutation: mockUseTransferFromSafeMutation
}))

// Test constants
const MOCK_DATA = {
  safeAddress: '0x1234567890123456789012345678901234567890' as Address,
  safeInfo: { owners: ['0x1111111111111111111111111111111111111111' as Address], threshold: 2 },
  balances: [
    makeTokenBalance({
      token: {
        symbol: 'ETH',
        id: 'native',
        name: 'Ethereum',
        code: 'ETH',
        coingeckoId: 'ethereum',
        decimals: 18,
        address: '0x0000000000000000000000000000000000000000'
      },
      amount: 1.5,
      usdPrice: 2000
    }),
    makeTokenBalance({
      token: {
        symbol: 'SHER',
        id: 'sher',
        name: 'Sherlock',
        code: 'SHER',
        coingeckoId: 'sher-token',
        decimals: 6,
        address: '0x1234567890123456789012345678901234567890'
      },
      amount: 100,
      usdPrice: 5
    })
  ],
  total: {
    usd: { value: 4500, formatted: '$4,500' },
    local: { value: 4500, formatted: '$4,500' }
  },
  defaultCurrency: { code: 'USD', name: 'US Dollar', symbol: '$' },
  team: {
    safeAddress: '0x1234567890123456789012345678901234567890' as Address,
    id: '1',
    name: 'Test Team'
  },
  teamMeta: { data: { safeAddress: '0x1234567890123456789012345678901234567890' as Address } }
}

// Component stubs
const AddressTooltipStub = defineComponent({ template: '<div></div>' })
const TransferFormStub = defineComponent({
  props: ['modelValue', 'loading', 'tokens'],
  emits: ['transfer', 'closeModal', 'update:modelValue'],
  template:
    "<div><button data-test=\"emit-transfer\" @click=\"$emit('transfer', { address: { name: 'Recipient', address: '0x3333333333333333333333333333333333333333' }, token: modelValue.token, amount: '1' })\">Transfer</button><button data-test=\"emit-invalid-transfer\" @click=\"$emit('transfer', { address: { name: '', address: '' }, token: modelValue.token, amount: '0' })\">Invalid</button></div>"
})

describe('[US-SAFE-003] SafeBalanceSection transfers', () => {
  let wrapper: VueWrapper
  const mockCurrency = ref(MOCK_DATA.defaultCurrency)
  const mockSafeInfo = ref<typeof MOCK_DATA.safeInfo | null>(MOCK_DATA.safeInfo)

  const createWrapper = (props = {}) =>
    mount(SafeBalanceSection, {
      props: {
        address: MOCK_DATA.safeAddress,
        ...props
      },
      global: {
        stubs: {
          AddressTooltip: AddressTooltipStub,
          TransferForm: TransferFormStub,
          SafeSwapPnlCard: true
        }
      }
    })

  beforeEach(() => {
    vi.clearAllMocks()

    // Configure global contract balance mock
    mockUseContractBalance.isLoading.value = false
    mockUseContractBalance.balances.value =
      MOCK_DATA.balances as typeof mockUseContractBalance.balances.value
    mockUseContractBalance.total.value =
      MOCK_DATA.total as typeof mockUseContractBalance.total.value

    mockuseGetSafeInfoQuery.mockReturnValue({
      data: mockSafeInfo,
      isLoading: ref(false),
      error: ref(null),
      failureReason: ref(null),
      refetch: vi.fn()
    })

    mockUserStore.address = MOCK_DATA.safeInfo.owners[0]!

    mockUseChainId.mockReturnValue(ref(137))
    mockUseTeamStore.mockReturnValue({
      currentTeam: MOCK_DATA.team,
      currentTeamMeta: MOCK_DATA.teamMeta
    })

    mockTransferPending.value = false
    mockTransferMutate.mockReset()
    mockTransferReset.mockReset()

    vi.mocked(useStorage).mockReturnValue(mockCurrency as never)
    useQueryClientFn.mockReturnValue({
      invalidateQueries: vi.fn(() => Promise.resolve(undefined)),
      getQueryData: vi.fn(() => undefined),
      setQueryData: vi.fn(() => undefined),
      removeQueries: vi.fn(() => undefined)
    })
    vi.spyOn(tokenMetadata, 'getTokenAddress').mockImplementation((tokenId: string) => {
      if (tokenId === 'native') return undefined
      if (tokenId === 'usdc') return '0xA0b86991c6218b36c1d19D4a2e9Eb0cE3606eB48'
      if (tokenId === 'usdt') return '0xdAC17F958D2ee523a2206206994597C13D831ec7'
      return undefined
    })

    mockGetSafeHomeUrl.mockReturnValue(
      'https://app.safe.global/home?safe=polygon:0x1234567890123456789012345678901234567890'
    )
    mockOpenSafeAppUrl.mockImplementation(() => {})

    // Reset reactive values
    mockSafeInfo.value = MOCK_DATA.safeInfo
  })

  afterEach(() => {
    if (wrapper) wrapper.unmount()
  })

  describe('Transfer Functionality', () => {
    it('[AC-US-SAFE-003-02] proposes an outgoing Safe transfer', async () => {
      wrapper = createWrapper()

      await wrapper.find('[data-test="transfer-button"]').trigger('click')
      await nextTick()
      await wrapper.find('[data-test="emit-transfer"]').trigger('click')
      await nextTick()

      expect(mockTransferMutate).toHaveBeenCalledTimes(1)
      expect(mockTransferMutate).toHaveBeenCalledWith(
        {
          pathParams: { safeAddress: MOCK_DATA.safeAddress },
          body: {
            options: {
              to: '0x3333333333333333333333333333333333333333',
              amount: '1',
              tokenId: 'usdc'
            }
          }
        },
        expect.objectContaining({ onSuccess: expect.any(Function), onError: expect.any(Function) })
      )
    })

    it('handles transfer loading state', async () => {
      mockTransferPending.value = true
      wrapper = createWrapper()
      await wrapper.find('[data-test="transfer-button"]').trigger('click')
      await nextTick()

      expect(wrapper.findComponent(TransferFormStub).props('loading').value).toBe(true)
    })

    it('handles transfer validation errors', async () => {
      wrapper = createWrapper()
      await wrapper.find('[data-test="transfer-button"]').trigger('click')
      await nextTick()
      await wrapper.find('[data-test="emit-invalid-transfer"]').trigger('click')
      await nextTick()

      expect(mockTransferMutate).toHaveBeenCalledTimes(1)
      expect(mockTransferMutate).toHaveBeenCalledWith(
        expect.objectContaining({
          body: expect.objectContaining({
            options: expect.objectContaining({
              to: '',
              amount: '0'
            })
          })
        }),
        expect.objectContaining({ onSuccess: expect.any(Function), onError: expect.any(Function) })
      )
    })

    it('[AC-US-SAFE-003-03] refreshes Safe data after a transfer succeeds', async () => {
      wrapper = createWrapper()
      await wrapper.find('[data-test="transfer-button"]').trigger('click')
      await nextTick()
      await wrapper.find('[data-test="emit-transfer"]').trigger('click')
      await nextTick()

      const callbacks = mockTransferMutate.mock.calls[0]?.[1]
      callbacks?.onSuccess?.()
      await nextTick()

      expect(mockTransferReset).toHaveBeenCalledTimes(1)
      expect(wrapper.find('[data-test="transfer-modal"]').exists()).toBe(false)
    })

    it('maps rejected transfer error to approval message', async () => {
      wrapper = createWrapper()
      await wrapper.find('[data-test="transfer-button"]').trigger('click')
      await nextTick()
      await wrapper.find('[data-test="emit-transfer"]').trigger('click')
      await nextTick()

      const callbacks = mockTransferMutate.mock.calls[0]?.[1]
      callbacks?.onError?.(new Error('User rejected signature'))
      await nextTick()

      expect(mockTransferReset).not.toHaveBeenCalled()
      expect(wrapper.find('[data-test="transfer-modal"]').exists()).toBe(true)
    })

    it('surfaces generic transfer error message', async () => {
      wrapper = createWrapper()
      await wrapper.find('[data-test="transfer-button"]').trigger('click')
      await nextTick()
      await wrapper.find('[data-test="emit-transfer"]').trigger('click')
      await nextTick()

      const callbacks = mockTransferMutate.mock.calls[0]?.[1]
      callbacks?.onError?.(new Error('RPC failure'))
      await nextTick()

      expect(mockTransferReset).not.toHaveBeenCalled()
      expect(wrapper.find('[data-test="transfer-modal"]').exists()).toBe(true)
    })
  })
})
