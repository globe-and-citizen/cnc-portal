import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  createMockEventFeedState,
  makeCurrencyStoreMock,
  resetMockEventFeedState
} from '@/tests/mocks'
import type { Address } from 'viem'
import { type VueWrapper } from '@vue/test-utils'
import { log } from '@/lib/logging'
import { nextTick } from 'vue'
import { useCurrencyStore } from '@/stores/currencyStore'

// Auto-imported @nuxt/ui select components bypass `config.global.stubs` because the
// Nuxt UI Vite plugin resolves them through their file path. Mocking the
// modules ensures our stubs are actually rendered so we can drive them by
// emitting `update:modelValue` and read props instead of reaching into
// `wrapper.vm`.

vi.mock('@nuxt/ui/components/Select.vue', () => ({
  default: {
    name: 'USelect',
    props: ['modelValue', 'items'],
    emits: ['update:modelValue'],
    template: '<div data-test="bank-type-filter"></div>'
  }
}))

const mockBankQuery = createMockEventFeedState()
const mockBankAddr = { value: null as null | { value: string } }

vi.mock('@/composables/bank/useBankEventsViaLogs', () => ({
  useBankEventsViaLogs: (addr: { value: string }) => {
    mockBankAddr.value = addr
    return mockBankQuery
  }
}))
const mockCurrencyStore = makeCurrencyStoreMock()
const mockGetTokenPrice = mockCurrencyStore.getTokenPrice

import {
  BANK_ADDRESS,
  USDC_ADDRESS,
  ZERO_ADDRESS,
  buildBankQueryResult,
  createWrapper,
  tableColumns,
  tableData,
  tableLoading
} from './BankTransactions.fixture'

describe('BankTransactions', () => {
  let wrapper: VueWrapper

  beforeEach(() => {
    vi.clearAllMocks()
    vi.mocked(useCurrencyStore).mockReturnValue(
      mockCurrencyStore as unknown as ReturnType<typeof useCurrencyStore>
    )
    resetMockEventFeedState(mockBankQuery, buildBankQueryResult())
    mockCurrencyStore.supportedTokens = [
      { id: 'native', symbol: 'ETH', address: ZERO_ADDRESS },
      { id: 'usdc', symbol: 'USDC', address: USDC_ADDRESS }
    ]
    mockGetTokenPrice.mockReturnValue(1)
  })

  afterEach(() => {
    if (wrapper) wrapper.unmount()
  })

  it('opens the detail for the selected bank transaction and closes it on request', async () => {
    wrapper = createWrapper()
    const row = wrapper.get('tr[data-tx="0xdeposithash"]')
    await row.get('[aria-label="Expand transaction events"]').trigger('click')
    expect(wrapper.get('tr[data-depth="1"] [data-column="value"]').text()).toContain('USDC')
    expect(row.get('[data-column="date"]').text()).not.toBe('')
    await row.get('[data-test="bank-transaction-detail-button"]').trigger('click')
    const details = wrapper.getComponent({ name: 'TransactionDetailSlideover' })
    expect(details.props('transaction')).toMatchObject({ txHash: '0xdeposithash' })
    expect(details.props('open')).toBe(true)
    details.vm.$emit('update:open', false)
    await nextTick()
    expect(details.props('open')).toBe(false)
    const pagination = wrapper.getComponent({ name: 'TablePagination' })
    pagination.vm.$emit('update:pageSize', 50)
    await nextTick()
    expect(pagination.props('pageSize')).toBe(50)
    pagination.vm.$emit('update:page', 1)
    await nextTick()
    expect(pagination.props('page')).toBe(1)
  })

  it('[AC-US-BANK-003-02] maps Bank activity into the transaction table', () => {
    wrapper = createWrapper()

    const data = tableData(wrapper)
    const columns = tableColumns(wrapper)

    expect(data).toHaveLength(2)
    expect(data.map((row) => row.type)).toEqual(expect.arrayContaining(['deposit', 'transfer']))
    expect(columns.some((column) => column.header === 'Value (USD)')).toBe(true)
  })

  it('passes loading state to UTable', () => {
    mockBankQuery.isPending.value = true

    wrapper = createWrapper()
    expect(tableLoading(wrapper)).toBe(true)
  })

  it('[AC-US-BANK-003-08] distinguishes an incomplete history from a confirmed empty history', () => {
    mockBankQuery.data.value!.gaps = [
      { address: BANK_ADDRESS, error: new Error('RPC scan failed') }
    ]

    wrapper = createWrapper()

    expect(wrapper.get('[data-test="bank-transaction-history-status"]').text()).toContain(
      'Transaction history is incomplete'
    )
    expect(tableData(wrapper)).toHaveLength(2)
  })

  it('retries an incomplete history from its warning', async () => {
    mockBankQuery.data.value!.gaps = [
      { address: BANK_ADDRESS, error: new Error('RPC scan failed') }
    ]

    wrapper = createWrapper()
    await wrapper.get('[data-test="bank-transaction-history-status-retry"]').trigger('click')

    expect(mockBankQuery.refetch).toHaveBeenCalledTimes(1)
  })

  // Covers: AC-US-BANK-003-03
  it('[AC-US-BANK-003-03] filters displayed rows by selected type', async () => {
    wrapper = createWrapper()

    wrapper.getComponent({ name: 'USelect' }).vm.$emit('update:modelValue', 'deposit')
    await nextTick()

    const data = tableData(wrapper)
    expect(data).toHaveLength(1)
    expect(data[0]?.type).toBe('deposit')
  })

  // Covers: AC-US-BANK-003-03
  it('[AC-US-BANK-003-03] filters displayed rows by date range', async () => {
    wrapper = createWrapper()

    expect(wrapper.find('[data-test="bank-transaction-history-date-select"]').exists()).toBe(true)
    const picker = wrapper.getComponent({ name: 'DatePicker' })
    expect(picker.props('mode')).toBe('range')
    expect(picker.props('storageKey')).toBe('transaction-history-range-bank-transaction-history')
    picker.vm.$emit('update:modelValue', {
      start: new Date('2020-01-01T00:00:00Z'),
      end: new Date('2020-01-01T23:59:59Z')
    })
    await nextTick()

    expect(tableData(wrapper)).toHaveLength(0)
  })

  it('passes an empty address to the events composable when bank address is empty', () => {
    wrapper = createWrapper('' as Address)
    // The getLogs composable receives the lower-cased address; empty stays '' and
    // the composable keeps itself disabled.
    expect(mockBankAddr.value?.value).toBe('')
  })

  it('handles token resolution fallback and invalid amounts', () => {
    mockCurrencyStore.supportedTokens = []
    mockGetTokenPrice.mockImplementation((tokenId: string) => (tokenId === 'native' ? 3 : 0))
    mockBankQuery.data.value!.events = {
      ...buildBankQueryResult(),
      bankDeposits: {
        items: [
          {
            ...buildBankQueryResult().bankDeposits.items[0]!,
            id: '0xnativedeposit-0',
            timestamp: 1_700_000_500
          }
        ]
      },
      bankTokenDeposits: { items: [] },
      bankTransfers: { items: [] },
      bankTokenTransfers: {
        items: [
          {
            id: '0xunknowntx-0',
            sender: '0x3333333333333333333333333333333333333333',
            to: '0x4444444444444444444444444444444444444444',
            token: '0x9999999999999999999999999999999999999999',
            amount: 'not-a-number',
            timestamp: 1_700_000_600
          }
        ]
      }
    }

    wrapper = createWrapper()
    const data = tableData(wrapper)

    const nativeRow = data.find((row) => row.txHash === '0xnativedeposit')
    const unknownRow = data.find((row) => row.txHash === '0xunknowntx')

    expect(nativeRow?.amountLocal).toBe(3)
    expect(unknownRow?.amount).toBe('0')
    expect(unknownRow?.amountLocal).toBeNull()
    expect(unknownRow?.token).toBe('ERC20')
  })

  it('renders child value fallback for grouped zero-value events', async () => {
    mockBankQuery.data.value!.events = {
      ...buildBankQueryResult(),
      bankDeposits: {
        items: [
          {
            ...buildBankQueryResult().bankDeposits.items[0]!,
            id: '0xsharedzerohash-0',
            timestamp: 1_700_000_500
          }
        ]
      },
      bankTokenDeposits: {
        items: [
          {
            ...buildBankQueryResult().bankTokenDeposits.items[0]!,
            id: '0xsharedzerohash-1',
            depositor: BANK_ADDRESS,
            amount: '0',
            timestamp: 1_700_000_499
          }
        ]
      },
      bankTransfers: { items: [] }
    }

    wrapper = createWrapper()

    await wrapper.get('[data-test="bank-transaction-expand-button"]').trigger('click')
    expect(wrapper.get('tr[data-depth="1"] [data-column="value"]').text()).toBe('—')
  })

  it('maps token support and ownership transfer events with a — value', () => {
    mockBankQuery.data.value!.events = {
      ...buildBankQueryResult(),
      bankDeposits: { items: [] },
      bankTransfers: { items: [] },
      bankOwnershipTransferreds: {
        items: [
          {
            id: '0xownershiphash-0',
            contractAddress: BANK_ADDRESS,
            previousOwner: '0x5555555555555555555555555555555555555555',
            newOwner: '0x6666666666666666666666666666666666666666',
            timestamp: 1_700_000_200
          }
        ]
      },
      bankTokenSupportAddeds: {
        items: [
          {
            id: '0xtokensupportaddedhash-0',
            contractAddress: BANK_ADDRESS,
            tokenAddress: USDC_ADDRESS,
            timestamp: 1_700_000_300
          }
        ]
      },
      bankTokenSupportRemoveds: {
        items: [
          {
            id: '0xtokensupportremovedhash-0',
            contractAddress: BANK_ADDRESS,
            tokenAddress: USDC_ADDRESS,
            timestamp: 1_700_000_400
          }
        ]
      }
    }

    wrapper = createWrapper()
    const data = tableData(wrapper)

    const newEventTypes = ['ownershipTransferred', 'tokenSupportAdded', 'tokenSupportRemoved']
    expect(data.map((row) => row.type)).toEqual(expect.arrayContaining(newEventTypes))
    data
      .filter((row) => newEventTypes.includes(row.type))
      .forEach((row) => expect(row.amount).toBe('0'))
    expect(wrapper.findAll('tr[data-depth="0"]')[0]?.text()).toContain('—')

    const ownershipRowIndex = data.findIndex((row) => row.type === 'ownershipTransferred')
    const ownershipRow = wrapper.findAll('tr[data-depth="0"]')[ownershipRowIndex]
    expect(ownershipRow?.text()).toContain('→')
  })

  it('shows the initial token support count for the deployment ownership transfer', () => {
    mockBankQuery.data.value!.events = {
      ...buildBankQueryResult(),
      bankDeposits: { items: [] },
      bankTransfers: { items: [] },
      bankOwnershipTransferreds: {
        items: [
          {
            id: '0xinithash-0',
            contractAddress: BANK_ADDRESS,
            previousOwner: ZERO_ADDRESS,
            newOwner: '0x6666666666666666666666666666666666666666',
            timestamp: 1_700_000_900
          }
        ]
      },
      bankTokenSupportAddeds: {
        items: [
          {
            id: '0xinithash-1',
            contractAddress: BANK_ADDRESS,
            tokenAddress: USDC_ADDRESS,
            timestamp: 1_700_000_900
          },
          {
            id: '0xinithash-2',
            contractAddress: BANK_ADDRESS,
            tokenAddress: ZERO_ADDRESS,
            timestamp: 1_700_000_900
          }
        ]
      }
    }

    wrapper = createWrapper()
    const data = tableData(wrapper)

    const ownershipRowIndex = data.findIndex((row) => row.type === 'ownershipTransferred')
    const ownershipRow = wrapper.findAll('tr[data-depth="0"]')[ownershipRowIndex]

    expect(ownershipRow?.text()).toContain('2 tokens supported')
  })

  it('logs query errors', async () => {
    const logErrorSpy = vi.spyOn(log, 'error')
    wrapper = createWrapper()

    const error = new Error('bank query failed')
    mockBankQuery.error.value = error
    await nextTick()

    expect(logErrorSpy).toHaveBeenCalledWith('RPC log bank transaction query error:', error)

    mockBankQuery.error.value = null
    await nextTick()

    expect(logErrorSpy).toHaveBeenCalledTimes(1)
  })
})
