import { type VueWrapper, mount } from '@vue/test-utils'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  createMockEventFeedState,
  makeCurrencyStoreMock,
  mockLog,
  resetMockEventFeedState
} from '@/tests/mocks'
import { defineComponent, nextTick } from 'vue'
import type { Address } from 'viem'
import CreditAccountTransactions from '../CreditAccountTransactions.vue'
import TransactionHistoryTable from '@/tests/stubs/TransactionHistoryTable.vue'
import { useCurrencyStore } from '@/stores/currencyStore'

const mockCreditQuery = createMockEventFeedState()

vi.mock('@/composables/fixedReturn/useFixedReturnEventsViaLogs', () => ({
  useFixedReturnEventsViaLogs: () => mockCreditQuery
}))

const mockCurrencyStore = makeCurrencyStoreMock()
const CREDIT_ADDRESS = '0x1111111111111111111111111111111111111111' as Address

const UAlertStub = defineComponent({
  name: 'UAlert',
  props: ['title', 'description'],
  template:
    '<div v-bind="$attrs"><strong>{{ title }}</strong><span>{{ description }}</span><slot name="actions" /></div>'
})

const UCardStub = defineComponent({
  name: 'UCard',
  template: '<div><slot name="header" /><slot /><slot name="footer" /></div>'
})

const USelectStub = defineComponent({
  name: 'USelect',
  props: ['modelValue', 'items'],
  template: '<div data-test="credit-type-filter" />'
})

const DatePickerStub = defineComponent({
  name: 'DatePicker',
  props: ['modelValue', 'mode', 'storageKey'],
  template: '<div data-test="credit-date-filter" />'
})

const UBadgeStub = defineComponent({
  name: 'UBadge',
  template: '<span><slot /></span>'
})

const UserIdentityStub = defineComponent({
  name: 'UserIdentity',
  props: ['user'],
  template: '<span />'
})

const UTooltipStub = defineComponent({
  name: 'UTooltip',
  template: '<span><slot /></span>'
})

const TablePaginationStub = defineComponent({
  name: 'TablePagination',
  props: ['page', 'pageSize', 'total'],
  template: '<div />'
})

const TransactionDetailSlideoverStub = defineComponent({
  name: 'TransactionDetailSlideover',
  props: ['transaction', 'open'],
  template: '<div />'
})

const createWrapper = (roundId?: string): VueWrapper =>
  mount(CreditAccountTransactions, {
    props: { fixedReturnAddress: CREDIT_ADDRESS, roundId },
    global: {
      stubs: {
        UAlert: UAlertStub,
        UBadge: UBadgeStub,
        UCard: UCardStub,
        USelect: USelectStub,
        Select: USelectStub,
        UTable: TransactionHistoryTable,
        Table: TransactionHistoryTable,
        UTooltip: UTooltipStub,
        DatePicker: DatePickerStub,
        UserIdentity: UserIdentityStub,
        TablePagination: TablePaginationStub,
        TransactionDetailSlideover: TransactionDetailSlideoverStub
      }
    }
  })

describe('CreditAccountTransactions', () => {
  let wrapper: VueWrapper

  beforeEach(() => {
    vi.clearAllMocks()
    vi.mocked(useCurrencyStore).mockReturnValue(
      mockCurrencyStore as unknown as ReturnType<typeof useCurrencyStore>
    )
    resetMockEventFeedState(mockCreditQuery, {
      fixedReturnLendingOfferCreateds: { items: [] },
      fixedReturnFundsLents: { items: [] },
      fixedReturnLenderRepaids: { items: [] },
      fixedReturnLendingOfferFundeds: { items: [] },
      fixedReturnLendingOfferRefundables: { items: [] },
      fixedReturnPartialFundingAccepteds: { items: [] },
      fixedReturnPrincipalRefundeds: { items: [] },
      fixedReturnRefundsDistributeds: { items: [] },
      fixedReturnRepaymentDistributeds: { items: [] },
      fixedReturnOwnershipTransferreds: { items: [] },
      fixedReturnTokenSupportAddeds: { items: [] },
      fixedReturnTokenSupportRemoveds: { items: [] }
    })
  })

  afterEach(() => {
    wrapper?.unmount()
  })

  function populateHistory() {
    const member = '0x2222222222222222222222222222222222222222'
    const zero = '0x0000000000000000000000000000000000000000'
    const row = { contractAddress: CREDIT_ADDRESS, timestamp: 1700000000, offerId: '2' }
    const event = (id: string) => ({ ...row, id })
    mockCreditQuery.data.value!.events = {
      fixedReturnLendingOfferCreateds: {
        items: [
          { ...event('0xoffer-0'), token: zero, fundingTarget: '5000000000000000000' },
          { ...event('0xerc-0'), offerId: '3', token: member, fundingTarget: '4000000' }
        ]
      },
      fixedReturnFundsLents: {
        items: [{ ...event('0xshares-0'), lender: member, amount: '2000000000000000000' }]
      },
      fixedReturnPrincipalRefundeds: {
        items: [{ ...event('0xshares-1'), lender: member, amount: '1000000000000000000' }]
      },
      fixedReturnLendingOfferFundeds: {
        items: [{ ...event('0xother-0'), offerId: '3' }, event('0xshares-2')]
      },
      fixedReturnOwnershipTransferreds: {
        items: [{ ...event('0xinit-0'), previousOwner: zero, newOwner: member }]
      },
      fixedReturnTokenSupportAddeds: { items: [{ ...event('0xinit-1'), tokenAddress: zero }] }
    }
  }

  it('expands principal and support events and opens the selected credit transaction', async () => {
    populateHistory()
    wrapper = createWrapper()
    expect(wrapper.text()).toContain('Credit Account Transactions')
    const init = wrapper.get('tr[data-tx="0xinit"]')
    expect(init.get('[data-column="type"]').text()).toContain('1 token supported')
    expect(init.get('[data-column="value"]').text()).toBe('—')
    await init.get('[aria-label="Expand transaction events"]').trigger('click')
    expect(wrapper.get('tr[data-depth="1"] [data-column="value"]').text()).toBe('—')
    await init.get('[aria-label="Collapse transaction events"]').trigger('click')
    const shares = wrapper.get('tr[data-tx="0xshares"]')
    expect(shares.text()).toContain('3 events')
    expect(shares.get('[data-column="date"]').text()).not.toBe('')
    await shares.get('[aria-label="Expand transaction events"]').trigger('click')
    const child = wrapper
      .findAll('tr[data-depth="1"]')
      .find((row) => row.text().includes('Principal refunded'))!
    expect(wrapper.get('tr[data-tx="0xerc"] [data-column="value"]').text()).toContain('ERC20')
    expect(child.get('[data-column="type"]').text()).toContain('Principal refunded')
    expect(child.get('[data-column="value"]').text()).toContain('1')
    expect(child.get('[data-column="counterparty"]').text()).toBe('—')
    await shares.get('[data-test="credit-transaction-detail-button"]').trigger('click')
    const details = wrapper.getComponent(TransactionDetailSlideoverStub)
    expect(details.props()).toMatchObject({
      open: true,
      transaction: { txHash: '0xshares', offerId: '2' }
    })
    details.vm.$emit('update:open', false)
    await nextTick()
    expect(details.props('open')).toBe(false)
  })

  it('scopes history by round, event type and date and synchronizes page size', async () => {
    populateHistory()
    wrapper = createWrapper('2')
    expect(wrapper.text()).toContain('Round Transactions')
    expect(wrapper.find('tr[data-tx="0xother"]').exists()).toBe(false)
    expect(wrapper.find('tr[data-tx="0xinit"]').exists()).toBe(false)
    wrapper.getComponent(USelectStub).vm.$emit('update:modelValue', 'fundsLent')
    await nextTick()
    expect(wrapper.findAll('tr[data-depth="0"]')).toHaveLength(1)
    wrapper
      .getComponent(DatePickerStub)
      .vm.$emit('update:modelValue', { start: new Date('2020-01-01'), end: new Date('2020-01-02') })
    await nextTick()
    expect(wrapper.find('tr[data-tx="0xshares"]').exists()).toBe(false)
    const pager = wrapper.getComponent(TablePaginationStub)
    pager.vm.$emit('update:pageSize', 50)
    await nextTick()
    expect(pager.props('pageSize')).toBe(50)
    pager.vm.$emit('update:page', 1)
    await nextTick()
    expect(pager.props('page')).toBe(1)
  })

  it('shows an unavailable-history warning when the feed has no usable data', () => {
    mockCreditQuery.data.value = undefined
    mockCreditQuery.error.value = new Error('RPC unavailable')

    wrapper = createWrapper()

    expect(wrapper.get('[data-test="credit-transaction-history-status"]').text()).toContain(
      'Transaction history unavailable'
    )
  })

  it('logs a feed error after mounting and preserves the rows when the feed recovers', async () => {
    populateHistory()
    wrapper = createWrapper()
    const error = new Error('Feed interrupted')
    mockCreditQuery.error.value = error
    await nextTick()
    expect(mockLog.error).toHaveBeenCalledWith(
      'RPC log credit account transaction query error:',
      error
    )
    mockCreditQuery.error.value = null
    await nextTick()
    expect(wrapper.find('tr[data-tx="0xshares"]').exists()).toBe(true)
  })

  it('retries the feed from the unavailable-history warning', async () => {
    mockCreditQuery.data.value = undefined
    mockCreditQuery.error.value = new Error('RPC unavailable')

    wrapper = createWrapper()
    await wrapper.get('[data-test="credit-transaction-history-status-retry"]').trigger('click')

    expect(mockCreditQuery.refetch).toHaveBeenCalledTimes(1)
  })
})
