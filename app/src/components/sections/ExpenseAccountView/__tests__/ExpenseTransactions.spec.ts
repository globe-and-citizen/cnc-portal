import {
  AddressTooltipStub,
  DatePickerStub,
  EXPENSE_ADDRESS,
  TablePaginationStub,
  UBadgeStub,
  UCardStub,
  USDC_ADDRESS,
  USelectStub,
  UserIdentityStub,
  ZERO_ADDRESS,
  buildExpenseQueryResult,
  buildFallbackExpenseQueryResult,
  buildGroupedExpenseQueryResult,
  buildGroupedZeroChildExpenseQueryResult,
  buildIncomingTransfersQueryResult,
  buildPaginatedExpenseQueryResult
} from './ExpenseTransactions.test-utils'
import { type VueWrapper, mount } from '@vue/test-utils'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  createMockEventFeedState,
  makeCurrencyStoreMock,
  mockTeamStore,
  resetMockEventFeedState
} from '@/tests/mocks'
import type { Address } from 'viem'
import ExpenseTransactions from '../ExpenseTransactions.vue'
import TransactionHistoryTable from '@/tests/stubs/TransactionHistoryTable.vue'
import { log } from '@/lib/logging'
import { nextTick } from 'vue'
import { useCurrencyStore } from '@/stores/currencyStore'

const mockExpenseQuery = createMockEventFeedState()
const mockExpenseAddr = { value: null as null | { value: string } }

vi.mock('@/composables/expense/useExpenseEventsViaLogs', () => ({
  useExpenseEventsViaLogs: (addr: { value: string }) => {
    mockExpenseAddr.value = addr
    return mockExpenseQuery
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

const createWrapper = (expenseAddress: Address = EXPENSE_ADDRESS): VueWrapper =>
  mount(ExpenseTransactions, {
    props: { expenseAddress },
    global: {
      stubs: {
        TransactionDetailSlideover: true,
        UCard: UCardStub,
        Card: UCardStub,
        UTable: TransactionHistoryTable,
        Table: TransactionHistoryTable,
        USelect: USelectStub,
        Select: USelectStub,
        UBadge: UBadgeStub,
        Badge: UBadgeStub,
        AddressTooltip: AddressTooltipStub,
        DatePicker: DatePickerStub,
        UserIdentity: UserIdentityStub,
        TablePagination: TablePaginationStub,
        'u-card': UCardStub,
        'u-table': TransactionHistoryTable,
        'u-select': USelectStub,
        'u-badge': UBadgeStub,
        'user-component': UserIdentityStub,
        'table-pagination': TablePaginationStub
      }
    }
  })

const getTableRows = (wrapper: VueWrapper) => wrapper.findAll('tr[data-depth="0"]')
const findRowByTxHash = (wrapper: VueWrapper, txHash: string) =>
  wrapper.get(`tr[data-depth="0"][data-tx="${txHash}"]`)

describe('ExpenseTransactions', () => {
  let wrapper: VueWrapper

  beforeEach(() => {
    vi.clearAllMocks()
    vi.mocked(useCurrencyStore).mockReturnValue(
      mockCurrencyStore as unknown as ReturnType<typeof useCurrencyStore>
    )
    resetMockEventFeedState(mockExpenseQuery, buildExpenseQueryResult())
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

  it('opens the detail for the selected expense transaction and closes it on request', async () => {
    mockExpenseQuery.data.value!.events = buildGroupedExpenseQueryResult()
    incomingTransfersQuery.data.value = undefined
    wrapper = createWrapper()
    expect(incomingTargets).toHaveBeenCalledWith(
      mockTeamStore.currentTeamId,
      EXPENSE_ADDRESS,
      mockTeamStore.getContractAddressByType('Bank')
    )
    const row = wrapper.get('tr[data-tx="0xsharedhash"]')
    expect(row.get('[data-column="date"]').text()).not.toBe('')
    await row.get('[data-test="expense-transaction-detail-button"]').trigger('click')
    const details = wrapper.getComponent({ name: 'TransactionDetailSlideover' })
    expect(details.props('transaction')).toMatchObject({ txHash: '0xsharedhash' })
    expect(details.props('open')).toBe(true)
    details.vm.$emit('update:open', false)
    await nextTick()
    expect(details.props('open')).toBe(false)
  })

  it('filters the visible rows down to native deposits', async () => {
    wrapper = createWrapper()
    const filter = wrapper.getComponent({ name: 'USelect' })
    filter.vm.$emit('update:modelValue', 'deposit')
    await nextTick()
    expect(getTableRows(wrapper)).toHaveLength(1)
    expect(getTableRows(wrapper)[0]?.get('[data-column="type"]').text()).toContain('Deposit')
  })

  it('[AC-US-ACCOUNTS-EXP-004-04] maps Expense activity into the transaction table', () => {
    wrapper = createWrapper()

    const rows = getTableRows(wrapper)
    const rowTypes = rows.map((row) => row.get('[data-column="type"]').text())
    const headers = wrapper.findAll('th').map((header) => header.text())

    expect(rows).toHaveLength(3)
    expect(rowTypes).toEqual(
      expect.arrayContaining([
        expect.stringContaining('Deposit'),
        expect.stringContaining('Token deposit'),
        expect.stringContaining('Transfer')
      ])
    )
    expect(headers[headers.length - 2]).toBe('Value (USD)')
  })

  it('passes loading state to UTable', () => {
    incomingTransfersQuery.isPending.value = true
    wrapper = createWrapper()

    expect(wrapper.get('table').attributes('aria-busy')).toBe('true')
  })

  it('renders selected type filter control', () => {
    wrapper = createWrapper()
    expect(
      wrapper.find('[data-test="type-filter"]').exists() ||
        wrapper.find('[data-test="expense-transaction-history-type-filter"]').exists()
    ).toBe(true)
  })

  it('groups multiple events sharing the same tx hash as sub-rows', async () => {
    mockExpenseQuery.data.value!.events = buildGroupedExpenseQueryResult()
    incomingTransfersQuery.data.value = undefined
    wrapper = createWrapper()

    const rows = getTableRows(wrapper)
    const groupedRow = findRowByTxHash(wrapper, '0xsharedhash')
    const singleRow = findRowByTxHash(wrapper, '0xsinglehash')

    expect(rows).toHaveLength(2)

    expect(groupedRow.text()).toContain('2 events')
    expect(singleRow.find('[aria-label="Expand transaction events"]').exists()).toBe(false)
    await groupedRow.get('[aria-label="Expand transaction events"]').trigger('click')
    expect(wrapper.findAll('tr[data-depth="1"]')).toHaveLength(1)
    await groupedRow.get('[aria-label="Collapse transaction events"]').trigger('click')
    expect(wrapper.find('tr[data-depth="1"]').exists()).toBe(false)
  })

  it('renders grouped zero-value child events with value fallback', async () => {
    mockExpenseQuery.data.value!.events = buildGroupedZeroChildExpenseQueryResult()
    incomingTransfersQuery.data.value = undefined
    wrapper = createWrapper()
    await wrapper.get('[data-test="expense-transaction-expand-button"]').trigger('click')
    const children = wrapper.findAll('tr[data-depth="1"]')
    expect(children).toHaveLength(2)
    expect(children.every((row) => row.get('[data-column="value"]').text() === '—')).toBe(true)
    expect(children[1]?.getComponent({ name: 'TransactionChildRow' }).props('otherAddress')).toBe(
      '0x4444444444444444444444444444444444444444'
    )
  })

  it('filters displayed rows by date range', async () => {
    wrapper = createWrapper()

    expect(wrapper.find('[data-test="expense-transaction-history-date-select"]').exists()).toBe(
      true
    )
    const picker = wrapper.getComponent({ name: 'DatePicker' })
    expect(picker.props('mode')).toBe('range')
    expect(picker.props('storageKey')).toBe('transaction-history-range-expense-transaction-history')
    await wrapper.find('[data-test="date-filter-set-2020"]').trigger('click')
    await nextTick()

    expect(getTableRows(wrapper)).toHaveLength(0)
  })

  it('changes page via table footer pagination controls', async () => {
    mockExpenseQuery.data.value!.events = buildPaginatedExpenseQueryResult(25)
    incomingTransfersQuery.data.value = undefined
    wrapper = createWrapper()

    expect(getTableRows(wrapper)).toHaveLength(20)
    expect(wrapper.find('[data-test="footer-page"]').text()).toBe('1')

    await wrapper.find('[data-test="footer-next-page"]').trigger('click')
    await nextTick()

    expect(wrapper.find('[data-test="footer-page"]').text()).toBe('2')
    expect(getTableRows(wrapper)).toHaveLength(5)
  })

  it('anchors the current first row when page size changes', async () => {
    mockExpenseQuery.data.value!.events = buildPaginatedExpenseQueryResult(25)
    incomingTransfersQuery.data.value = undefined
    wrapper = createWrapper()

    await wrapper.find('[data-test="footer-next-page"]').trigger('click')
    await nextTick()
    expect(wrapper.find('[data-test="footer-page"]').text()).toBe('2')

    await wrapper.find('[data-test="footer-page-size-50"]').trigger('click')
    await nextTick()

    expect(wrapper.find('[data-test="footer-page"]').text()).toBe('1')
    expect(wrapper.find('[data-test="footer-page-size"]').text()).toBe('50')
    expect(getTableRows(wrapper)).toHaveLength(25)
  })

  it('passes an empty address to the event feed when the expense address is empty', () => {
    wrapper = createWrapper('')
    expect(mockExpenseAddr.value?.value).toBe('')
  })

  it('maps ownership transfer events with a — value', () => {
    mockExpenseQuery.data.value!.events = {
      ...buildExpenseQueryResult(),
      expenseOwnershipTransferreds: {
        items: [
          {
            id: '0xownershiphash-0',
            contractAddress: EXPENSE_ADDRESS,
            previousOwner: '0x5555555555555555555555555555555555555555',
            newOwner: '0x6666666666666666666666666666666666666666',
            timestamp: 1_700_000_200
          }
        ]
      }
    }
    incomingTransfersQuery.data.value = undefined
    wrapper = createWrapper()

    const row = findRowByTxHash(wrapper, '0xownershiphash')

    expect(row.get('[data-column="type"]').text()).toContain('Ownership transferred')
    expect(row.get('[data-column="type"]').text()).toContain('→')
    expect(row.get('[data-column="value"]').text()).toBe('—')
  })

  it('handles token resolution fallback and invalid amounts', () => {
    mockCurrencyStore.supportedTokens = []
    mockGetTokenPrice.mockImplementation((tokenId: string) => (tokenId === 'native' ? 3 : 0))
    mockExpenseQuery.data.value!.events = buildFallbackExpenseQueryResult()

    wrapper = createWrapper()

    const rows = wrapper.getComponent(TransactionHistoryTable).props('data')
    expect(rows).toContainEqual(
      expect.objectContaining({ txHash: '0xnativedeposit', amountLocal: 3 })
    )
    expect(rows).toContainEqual(
      expect.objectContaining({
        txHash: '0xunknowntx',
        amount: '0',
        amountLocal: null,
        token: 'ERC20'
      })
    )
  })

  it('logs query errors', async () => {
    const logErrorSpy = vi.spyOn(log, 'error')
    wrapper = createWrapper()

    const error = new Error('expense query failed')
    mockExpenseQuery.error.value = error
    await nextTick()
    expect(logErrorSpy).toHaveBeenCalledWith('RPC log expense transaction query error:', error)

    mockExpenseQuery.error.value = null
    incomingTransfersQuery.error.value = error
    await nextTick()
    expect(logErrorSpy).toHaveBeenCalledTimes(2)
    incomingTransfersQuery.error.value = null
    await nextTick()
    expect(logErrorSpy).toHaveBeenCalledTimes(2)
  })

  it('[AC-US-ACCOUNTS-EXP-004-09] shows an empty state when there are no transactions', () => {
    mockExpenseQuery.data.value = undefined
    incomingTransfersQuery.data.value = undefined
    wrapper = createWrapper()
    expect(wrapper.find('[data-test="expense-transactions-empty"]').exists()).toBe(true)
    expect(wrapper.find('[data-test="expense-transactions-error"]').exists()).toBe(false)
  })

  it('[AC-US-ACCOUNTS-EXP-004-11] shows an error state when a transaction query fails', () => {
    mockExpenseQuery.data.value = undefined
    incomingTransfersQuery.data.value = undefined
    mockExpenseQuery.error.value = new Error('expense query failed')
    wrapper = createWrapper()
    expect(wrapper.find('[data-test="expense-transactions-error"]').exists()).toBe(true)
  })
})
