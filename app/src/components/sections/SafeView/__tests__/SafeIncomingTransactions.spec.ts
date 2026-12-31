import { type VueWrapper, mount } from '@vue/test-utils'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { defineComponent, nextTick, ref } from 'vue'
import type { Address } from 'viem'
import SafeIncomingTransactions from '../SafeIncomingTransactions.vue'
import type { SafeIncomingTransfer } from '@/types'

// Mock @iconify/vue
vi.mock('@iconify/vue', () => ({
  Icon: { name: 'Icon', template: '<span></span>', props: ['icon'] }
}))

// Hoisted mock variables
const { mockUseGetSafeIncomingTransfersQuery } = vi.hoisted(() => ({
  mockUseGetSafeIncomingTransfersQuery: vi.fn()
}))

// Mock external dependencies
vi.mock('@/queries/safe.queries', () => ({
  useGetSafeIncomingTransfersQuery: mockUseGetSafeIncomingTransfersQuery
}))

vi.mock('@/utils/safe/model', () => ({
  formatSafeTransferType: vi.fn((type: string) => {
    const types = { ETHER_TRANSFER: 'POL', ERC20_TRANSFER: 'ERC20', ERC721_TRANSFER: 'NFT' }
    return types[type as keyof typeof types] || type
  }),
  formatSafeTransferAmount: vi.fn((transfer: SafeIncomingTransfer) => {
    if (transfer.type === 'ERC721_TRANSFER') return 'NFT'
    if (transfer.type === 'ERC20_TRANSFER' && transfer.tokenInfo) {
      return `${transfer.value} ${transfer.tokenInfo.symbol}`
    }
    return `${transfer.value} POL`
  })
}))

vi.mock('@/utils/dates/calendar', () => ({
  formatDateShort: vi.fn(() => 'Jan 15, 10:30 AM')
}))

// Test constants
const MOCK_DATA = {
  safeAddress: '0x1234567890123456789012345678901234567890' as Address,
  mockTransfers: [
    {
      type: 'ETHER_TRANSFER',
      from: '0x1111111111111111111111111111111111111111',
      to: '0x1234567890123456789012345678901234567890',
      value: '1000000000000000000',
      executionDate: '2024-01-15T10:30:00Z',
      transactionHash: '0xabc123def456abc123def456abc123def456abc123def456abc123def456abc1',
      tokenInfo: null
    },
    {
      type: 'ERC20_TRANSFER',
      from: '0x2222222222222222222222222222222222222222',
      to: '0x1234567890123456789012345678901234567890',
      value: '5000000',
      executionDate: '2024-01-16T11:45:00Z',
      transactionHash: '0xdef456abc123def456abc123def456abc123def456abc123def456abc123def4',
      tokenInfo: {
        symbol: 'USDC',
        name: 'USD Coin',
        decimals: 6,
        address: '0x3333333333333333333333333333333333333333'
      }
    },
    {
      type: 'ERC721_TRANSFER',
      from: '0x4444444444444444444444444444444444444444',
      to: '0x1234567890123456789012345678901234567890',
      value: '1',
      executionDate: '2024-01-17T14:20:00Z',
      transactionHash: '0x789abc123def456abc123def456abc123def456abc123def456abc123def456a',
      tokenInfo: {
        symbol: 'NFT',
        name: 'Test NFT',
        decimals: 0,
        address: '0x5555555555555555555555555555555555555555'
      }
    }
  ] as SafeIncomingTransfer[]
} as const

const TableStub = defineComponent({
  props: ['rows', 'columns', 'loading', 'showPagination', 'itemsPerPageProp', 'emptyState'],
  template: `
    <div data-test="table-component">
      <div v-for="row in rows" :key="row.transactionHash" data-test="table-row">
        <slot name="type-data" :row="row" />
        <slot name="from-data" :row="row" />
        <slot name="amount-data" :row="row" />
        <slot name="executionDate-data" :row="row" />
        <slot name="transactionHash-data" :row="row" />
      </div>
    </div>
  `
})

const AddressTooltipStub = defineComponent({
  props: ['address', 'slice', 'type'],
  template: '<div data-test="address-tooltip">{{ address }}</div>'
})

const createWrapper = (props = {}): VueWrapper =>
  mount(SafeIncomingTransactions, {
    props: { address: MOCK_DATA.safeAddress, ...props },
    global: {
      stubs: {
        TableComponent: TableStub,
        AddressTooltip: AddressTooltipStub
      }
    }
  })

const setupDefaultMocks = () => {
  mockUseGetSafeIncomingTransfersQuery.mockReturnValue({
    data: ref(MOCK_DATA.mockTransfers),
    isLoading: ref(false),
    error: ref(null)
  })
}

describe('[US-ACCOUNTS-SAFE-005] SafeIncomingTransactions', () => {
  let wrapper: VueWrapper

  beforeEach(() => {
    vi.clearAllMocks()
    setupDefaultMocks()
  })

  afterEach(() => {
    if (wrapper) wrapper.unmount()
  })

  describe('Transfer Type Display', () => {
    it('[AC-US-ACCOUNTS-SAFE-002-02] exposes native, ERC-20, and ERC-721 incoming transfers', () => {
      const testCases = [
        { data: [MOCK_DATA.mockTransfers[0]], expectedType: 'ETHER_TRANSFER' },
        { data: [MOCK_DATA.mockTransfers[1]], expectedType: 'ERC20_TRANSFER' },
        { data: [MOCK_DATA.mockTransfers[2]], expectedType: 'ERC721_TRANSFER' }
      ]

      testCases.forEach(({ data, expectedType }) => {
        mockUseGetSafeIncomingTransfersQuery.mockReturnValue({
          data: ref(data),
          isLoading: ref(false),
          error: ref(null)
        })
        wrapper = createWrapper()
        expect(
          wrapper.find('[data-test="transfer-type-badge"]').attributes('data-transfer-type')
        ).toBe(expectedType)
        wrapper.unmount()
      })
    })

    it('shows token symbol for ERC20 transfers only', () => {
      mockUseGetSafeIncomingTransfersQuery.mockReturnValue({
        data: ref([MOCK_DATA.mockTransfers[1]]),
        isLoading: ref(false),
        error: ref(null)
      })
      wrapper = createWrapper()
      const tokenSymbol = wrapper.find('[data-test="safe-deposit-token-symbol"]')
      expect(tokenSymbol.exists()).toBe(true)
      expect(tokenSymbol.text()).toBe('USDC')
    })
  })

  describe('Query Integration', () => {
    it('calls query with correct parameters', () => {
      wrapper = createWrapper()
      expect(mockUseGetSafeIncomingTransfersQuery).toHaveBeenCalledWith({
        pathParams: { safeAddress: expect.any(Object) },
        queryParams: { limit: 50 }
      })
    })

    it('updates when safe address prop changes', async () => {
      wrapper = createWrapper()
      const newAddress = '0x9999999999999999999999999999999999999999' as Address
      await wrapper.setProps({ address: newAddress })
      await nextTick()
      const props = wrapper.props() as { address?: Address }
      expect(props.address).toBe(newAddress)
    })
  })

  describe('Edge Cases', () => {
    it('handles transfers with missing tokenInfo', () => {
      mockUseGetSafeIncomingTransfersQuery.mockReturnValue({
        data: ref([{ ...MOCK_DATA.mockTransfers[0], tokenInfo: null }]),
        isLoading: ref(false),
        error: ref(null)
      })
      wrapper = createWrapper()
      expect(wrapper.find('[data-test="safe-deposit-token-symbol"]').exists()).toBe(false)
    })
  })

  describe('Component Stability', () => {
    it('unmounts without throwing', () => {
      wrapper = createWrapper()
      expect(() => wrapper.unmount()).not.toThrow()
    })
  })
  it('distinguishes initial loading, an empty history and retryable errors before showing NFTs', async () => {
    const loading = ref(true)
    const error = ref<Error | null>(null)
    const data = ref<Record<string, unknown>[]>([])
    const retry = vi.fn()
    mockUseGetSafeIncomingTransfersQuery.mockReturnValue({
      data,
      isLoading: loading,
      error,
      refetch: retry
    })
    wrapper = createWrapper()
    const input = mockUseGetSafeIncomingTransfersQuery.mock.lastCall![0]
    expect(input.pathParams.safeAddress.value).toBe(MOCK_DATA.safeAddress)
    expect(input.queryParams.limit).toBe(50)
    expect(wrapper.get('[data-test="safe-deposits-loading"]').text()).toContain('Loading deposits')
    loading.value = false
    await nextTick()
    expect(wrapper.get('[data-test="safe-deposits-empty"]').text()).toContain('No deposits yet')
    error.value = new Error('Unavailable')
    await nextTick()
    await wrapper.get('[data-test="retry-safe-deposits-button"]').trigger('click')
    expect(retry).toHaveBeenCalledOnce()
    error.value = null
    data.value = [{ ...MOCK_DATA.mockTransfers[0], type: 'ERC721_TRANSFER' }]
    await nextTick()
    expect(wrapper.get('[data-transfer-type="ERC721_TRANSFER"]').text()).toContain('NFT')
  })
})
