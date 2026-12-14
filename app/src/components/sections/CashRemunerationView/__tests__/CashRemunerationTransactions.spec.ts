import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  createMockEventFeedState,
  makeCurrencyStoreMock,
  mockTeamStore,
  resetMockEventFeedState
} from '@/tests/mocks'
import type { Address } from 'viem'
import { type VueWrapper } from '@vue/test-utils'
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
    template: '<div data-test="cash-remuneration-type-filter"></div>'
  }
}))

const mockCashRemQuery = createMockEventFeedState()
const mockCashRemAddr = { value: null as null | { value: string } }

vi.mock('@/composables/cashRemuneration/useCashRemunerationEventsViaLogs', () => ({
  useCashRemunerationEventsViaLogs: (addr: { value: string }) => {
    mockCashRemAddr.value = addr
    return mockCashRemQuery
  }
}))
const incomingTransfersQuery = createMockEventFeedState()
const incomingTargets = vi.fn()

vi.mock('@/composables/bank/useIncomingBankTokenTransfersViaLogs', () => ({
  useIncomingBankTokenTransfersViaLogs: (
    team: () => string,
    target: { value: string },
    bank: { value: string }
  ) => {
    incomingTargets(team(), target.value, bank.value)
    return incomingTransfersQuery
  }
}))

const mockCurrencyStore = makeCurrencyStoreMock()
const mockGetTokenPrice = mockCurrencyStore.getTokenPrice

import {
  CONTRACT_ADDRESS,
  USDC_ADDRESS,
  ZERO_ADDRESS,
  buildCashRemunerationQueryResult,
  buildIncomingTransfersQueryResult,
  createWrapper,
  tableColumns,
  tableData,
  tableLoading
} from './CashRemunerationTransactions.fixture'

describe('CashRemunerationTransactions', () => {
  let wrapper: VueWrapper

  beforeEach(() => {
    vi.clearAllMocks()
    vi.mocked(useCurrencyStore).mockReturnValue(
      mockCurrencyStore as unknown as ReturnType<typeof useCurrencyStore>
    )
    resetMockEventFeedState(mockCashRemQuery, buildCashRemunerationQueryResult())
    resetMockEventFeedState(incomingTransfersQuery, buildIncomingTransfersQueryResult())
    mockCurrencyStore.supportedTokens = [
      { id: 'native', symbol: 'ETH', address: ZERO_ADDRESS },
      { id: 'usdc', symbol: 'USDC', address: USDC_ADDRESS }
    ]
    mockGetTokenPrice.mockReturnValue(1)
  })

  afterEach(() => {
    if (wrapper) wrapper.unmount()
  })

  it('opens the detail for the selected cash-remuneration transaction and closes it on request', async () => {
    wrapper = createWrapper()
    expect(incomingTargets).toHaveBeenCalledWith(
      mockTeamStore.currentTeamId,
      CONTRACT_ADDRESS,
      mockTeamStore.getContractAddressByType('Bank')
    )
    const row = wrapper.get('tr[data-tx="0xbankfundinghash"]')
    expect(row.get('[data-column="date"]').text()).not.toBe('')
    await row.get('[data-test="cash-remuneration-transaction-detail-button"]').trigger('click')
    const details = wrapper.getComponent({ name: 'TransactionDetailSlideover' })
    expect(details.props('transaction')).toMatchObject({ txHash: '0xbankfundinghash' })
    expect(details.props('open')).toBe(true)
    details.vm.$emit('update:open', false)
    await nextTick()
    expect(details.props('open')).toBe(false)
  })

  it('synchronizes the cash-remuneration pagination controls with the table', async () => {
    wrapper = createWrapper()
    const pagination = wrapper.getComponent({ name: 'TablePagination' })
    pagination.vm.$emit('update:pageSize', 50)
    await nextTick()
    expect(pagination.props('pageSize')).toBe(50)
    pagination.vm.$emit('update:page', 1)
    await nextTick()
    expect(pagination.props('page')).toBe(1)
  })

  it('[AC-US-PAYROLL-013-03] maps native deposits, token deposits, and withdrawals to table rows', () => {
    wrapper = createWrapper()

    const data = tableData(wrapper)
    const columns = tableColumns(wrapper)

    expect(data).toHaveLength(3)
    expect(data.map((row) => row.type)).toEqual(
      expect.arrayContaining(['deposit', 'tokenDeposit', 'withdraw'])
    )
    expect(columns.some((column) => column.header === 'Value (USD)')).toBe(true)
  })

  it('passes loading state to UTable', () => {
    incomingTransfersQuery.isPending.value = true

    wrapper = createWrapper()
    expect(tableLoading(wrapper)).toBe(true)
  })

  it('shows a partial warning when one history feed has a gap', () => {
    mockCashRemQuery.data.value!.gaps = [
      { address: CONTRACT_ADDRESS, error: new Error('RPC scan failed') }
    ]

    wrapper = createWrapper()

    expect(
      wrapper.get('[data-test="cash-remuneration-transaction-history-status"]').text()
    ).toContain('Transaction history is incomplete')
  })

  it('retries both feeds from the history warning', async () => {
    mockCashRemQuery.data.value!.gaps = [
      { address: CONTRACT_ADDRESS, error: new Error('RPC scan failed') }
    ]

    wrapper = createWrapper()
    await wrapper
      .get('[data-test="cash-remuneration-transaction-history-status-retry"]')
      .trigger('click')

    expect(mockCashRemQuery.refetch).toHaveBeenCalledTimes(1)
    expect(incomingTransfersQuery.refetch).toHaveBeenCalledTimes(1)
  })

  // Covers: AC-US-PAYROLL-013-04
  it('[AC-US-PAYROLL-013-04] filters displayed rows by selected type', async () => {
    wrapper = createWrapper()

    wrapper.getComponent({ name: 'USelect' }).vm.$emit('update:modelValue', 'deposit')
    await nextTick()

    const data = tableData(wrapper)
    expect(data).toHaveLength(1)
    expect(data[0]?.type).toBe('deposit')
  })

  // Covers: AC-US-PAYROLL-013-04
  it('[AC-US-PAYROLL-013-04] filters displayed rows by date range', async () => {
    wrapper = createWrapper()

    expect(
      wrapper.find('[data-test="cash-remuneration-transaction-history-date-select"]').exists()
    ).toBe(true)
    const picker = wrapper.getComponent({ name: 'DatePicker' })
    expect(picker.props('mode')).toBe('range')
    expect(picker.props('storageKey')).toBe(
      'transaction-history-range-cash-remuneration-transaction-history'
    )
    picker.vm.$emit('update:modelValue', {
      start: new Date('2020-01-01T00:00:00Z'),
      end: new Date('2020-01-01T23:59:59Z')
    })
    await nextTick()

    expect(tableData(wrapper)).toHaveLength(0)
  })

  it('passes an empty address to the event feed when the contract address is empty', () => {
    wrapper = createWrapper('' as Address)

    expect(mockCashRemAddr.value?.value).toBe('')
  })

  it('maps ownership transfer events with a zero amount', () => {
    mockCashRemQuery.data.value!.events = {
      ...buildCashRemunerationQueryResult(),
      cashRemunerationOwnershipTransferreds: {
        items: [
          {
            id: '0xownershiphash-0',
            contractAddress: CONTRACT_ADDRESS,
            previousOwner: '0x5555555555555555555555555555555555555555',
            newOwner: '0x6666666666666666666666666666666666666666',
            timestamp: 1_700_000_200
          }
        ]
      }
    }

    wrapper = createWrapper()
    const data = tableData(wrapper)
    const ownershipRowIndex = data.findIndex((row) => row.type === 'ownershipTransferred')
    const ownershipRow = data[ownershipRowIndex]

    expect(ownershipRow).toBeDefined()
    expect(ownershipRow?.amount).toBe('0')
    expect(wrapper.findAll('tr[data-depth="0"]')[ownershipRowIndex]?.text()).toContain('→')
  })

  it('handles token resolution fallback and invalid amounts', () => {
    mockCurrencyStore.supportedTokens = []
    mockGetTokenPrice.mockImplementation((tokenId: string) => (tokenId === 'native' ? 3 : 0))
    mockCashRemQuery.data.value!.events = {
      cashRemunerationDeposits: {
        items: [
          {
            id: '0xnativedeposit-0',
            contractAddress: CONTRACT_ADDRESS,
            depositor: '0x2222222222222222222222222222222222222222',
            amount: '1000000000000000000',
            timestamp: 1_700_000_500
          }
        ]
      },
      cashRemunerationWithdraws: { items: [] },
      cashRemunerationWithdrawTokens: {
        items: [
          {
            id: '0xunknowntx-0',
            contractAddress: CONTRACT_ADDRESS,
            withdrawer: '0x4444444444444444444444444444444444444444',
            tokenAddress: '0x9999999999999999999999999999999999999999',
            amount: 'not-a-number',
            timestamp: 1_700_000_600
          }
        ]
      },
      cashRemunerationWageClaims: { items: [] },
      cashRemunerationOwnerTreasuryWithdrawNatives: { items: [] },
      cashRemunerationOwnerTreasuryWithdrawTokens: { items: [] },
      cashRemunerationOfficerUpdateds: { items: [] },
      cashRemunerationTokenSupportAddeds: { items: [] },
      cashRemunerationTokenSupportRemoveds: { items: [] }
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

  it('renders grouped child rows and aggregated parent values', async () => {
    mockCashRemQuery.data.value!.events = {
      cashRemunerationDeposits: {
        items: [
          {
            id: '0xsharedhash-0',
            contractAddress: CONTRACT_ADDRESS,
            depositor: '0x2222222222222222222222222222222222222222',
            amount: '1000000000000000000',
            timestamp: 1_700_000_700
          }
        ]
      },
      cashRemunerationWithdraws: { items: [] },
      cashRemunerationWithdrawTokens: {
        items: [
          {
            id: '0xsharedhash-1',
            contractAddress: CONTRACT_ADDRESS,
            withdrawer: '0x3333333333333333333333333333333333333333',
            tokenAddress: USDC_ADDRESS,
            amount: '500000',
            timestamp: 1_700_000_701
          }
        ]
      },
      cashRemunerationWageClaims: { items: [] },
      cashRemunerationOwnerTreasuryWithdrawNatives: { items: [] },
      cashRemunerationOwnerTreasuryWithdrawTokens: { items: [] },
      cashRemunerationOfficerUpdateds: { items: [] },
      cashRemunerationTokenSupportAddeds: { items: [] },
      cashRemunerationTokenSupportRemoveds: { items: [] }
    }
    incomingTransfersQuery.data.value = undefined

    wrapper = createWrapper()

    expect(wrapper.find('tr[data-depth="0"]').text()).toContain('Token withdrawal')
    expect(wrapper.find('tr[data-depth="0"]').text()).toContain('USDC')
    await wrapper.get('[data-test="cash-remuneration-transaction-expand-button"]').trigger('click')
    expect(wrapper.find('tr[data-depth="1"]').text()).toContain('Token withdrawal')
  })

  it('renders counterparty and value fallbacks for grouped zero-value metadata events', async () => {
    const claim = {
      contractAddress: CONTRACT_ADDRESS,
      timestamp: 1700000800,
      signatureHash: '0x01'
    }
    mockCashRemQuery.data.value!.events = {
      cashRemunerationWageClaims: {
        items: [
          { ...claim, id: '0xwageclaimhash-0', enabled: true },
          { ...claim, id: '0xwageclaimhash-1', enabled: false }
        ]
      }
    }
    incomingTransfersQuery.data.value = undefined

    wrapper = createWrapper()

    const renderedRow = wrapper.find('tr[data-depth="0"]')
    await renderedRow.get('[aria-label="Expand transaction events"]').trigger('click')
    expect(wrapper.get('tr[data-depth="1"] [data-column="value"]').text()).toBe('—')
    expect(renderedRow.text()).toContain('Wage claim enabled')
    expect(renderedRow.text()).toContain('—')
  })
})
