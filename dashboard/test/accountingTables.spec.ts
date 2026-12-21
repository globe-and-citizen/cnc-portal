import { getCoreRowModel, getExpandedRowModel, useVueTable, type ColumnDef } from '@tanstack/vue-table'
import { defineComponent, h, reactive, type PropType } from 'vue'
import { mount } from '@vue/test-utils'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import AccountingIncomeStatement from '~/components/accounting/AccountingIncomeStatement.vue'
import AccountingPositions from '~/components/accounting/AccountingPositions.vue'
import AccountingLedger from '~/components/accounting/AccountingLedger.vue'
import type { LedgerEntry } from '~/utils/accounting'

// Keep the real TanStack grouping/expansion model while rendering only the table slots under test.
const Table = defineComponent({
  props: {
    data: { type: Array as PropType<object[]>, required: true },
    columns: { type: Array as PropType<ColumnDef<object>[]>, required: true },
    grouping: Array as PropType<string[]>,
    groupingOptions: Object,
    meta: Object
  },
  setup(props, { slots }) {
    const table = useVueTable({
      get data() {
        return props.data
      },
      get columns() {
        return props.columns
      },
      initialState: { grouping: props.grouping ?? [] },
      getCoreRowModel: getCoreRowModel(),
      getExpandedRowModel: getExpandedRowModel(),
      ...props.groupingOptions
    })
    return () =>
      h(
        'table',
        table.getRowModel().rows.length
          ? table.getRowModel().rows.map(row =>
              h(
                'tr',
                { class: props.meta?.class?.tr?.(row) },
                row.getVisibleCells().map(cell => h('td', slots[`${cell.column.id}-cell`]?.({ row })))
              )
            )
          : h('caption', slots.empty?.())
      )
  }
})

const surface = { template: '<div><slot /></div>' }
const global = {
  stubs: {
    UTable: Table,
    UPageCard: surface,
    UBadge: surface,
    UIcon: true,
    USeparator: true,
    UButton: { props: ['label'], template: '<button>{{label}}<slot/></button>' },
    UInput: {
      props: ['modelValue'],
      emits: ['update:modelValue'],
      template:
        '<div><input :value="modelValue" @input="$emit(\'update:modelValue\', $event.target.value)"><slot name="trailing"/></div>'
    },
    UPopover: { template: '<div><slot/><slot name="content"/></div>' },
    UPagination: true,
    USelect: true,
    DatePicker: true,
    AccountingCounterparty: true
  }
}

beforeEach(() => {
  const route = reactive({ query: {} })
  vi.stubGlobal('useRoute', () => route)
  vi.stubGlobal('useRouter', () => ({
    replace: (next: typeof route) => {
      route.query = next.query
    }
  }))
  sessionStorage.clear()
})

afterEach(() => {
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

describe('accounting tables', () => {
  it('sorts positions by value and filters by a case-insensitive outcome', async () => {
    const wrapper = mount(AccountingPositions, {
      global,
      props: { isLoading: false, hasAddress: false, positions: [] }
    })
    expect(wrapper.text()).toContain('Enter a wallet address')
    await wrapper.setProps({ hasAddress: true })
    expect(wrapper.text()).toContain('No positions found')
    await wrapper.setProps({
      positions: [
        { title: 'Rain', outcome: 'No', size: 2, slug: 'rain', percentPnl: -5, cashPnl: -1, currentValue: 3 },
        {
          title: 'Sun',
          outcome: 'Yes',
          size: 5,
          eventSlug: 'sun',
          icon: '/sun.png',
          curPrice: 0.6,
          avgPrice: 0.4,
          currentValue: 5
        },
        { title: 'Wind' }
      ]
    })
    expect(wrapper.findAll('tr').map(row => row.find('td').text())).toEqual(['Sun', 'Rain', 'Wind'])
    expect(wrapper.text()).toContain('(-5.0%)')
    expect(wrapper.get('a').attributes('href')).toMatch(/\/event\/sun$/)
    await wrapper.get('input').setValue(' no ')
    expect(wrapper.findAll('tr')).toHaveLength(1)
    expect(wrapper.text()).toContain('Rain')
    await wrapper.get('[aria-label="Clear search"]').trigger('click')
    expect(wrapper.findAll('tr')).toHaveLength(3)
    wrapper.unmount()
  })

  it('groups buy and sell proceeds by market and reveals the component trades on expansion', async () => {
    const wrapper = mount(AccountingIncomeStatement, {
      global,
      props: {
        hasAddress: true,
        isLoading: false,
        walletAddress: 'wallet',
        positions: [],
        activities: [
          { type: 'TRADE', side: 'BUY', title: 'Rain', outcome: 'Yes', timestamp: 10, size: 5, usdcSize: 2 },
          { type: 'TRADE', side: 'SELL', title: 'Rain', outcome: 'Yes', timestamp: 11, size: 2, usdcSize: 1.5 },
          { type: 'SPLIT', title: 'Sun', outcome: 'No', size: 2, timestamp: 9, usdcSize: 2 },
          { type: 'MERGE', title: 'Wind', asset: 'wind', timestamp: 5, size: 3, usdcSize: 3 },
          { type: 'REDEEM', title: 'Wind', asset: 'wind', timestamp: 6, size: 1, usdcSize: 1 },
          { type: 'REWARD', timestamp: 1, usdcSize: 1 }
        ]
      }
    })
    expect(wrapper.text()).toContain('3 positions')
    const rain = wrapper.findAll('tr').find(row => row.text().includes('Rain'))!
    expect(rain.text()).toContain('Invested $2.00 · Returned $1.50')
    expect(rain.text()).toContain('5 / 2')
    await rain.get('button').trigger('click')
    expect(wrapper.findAll('tr')).toHaveLength(5)
    await wrapper.get('input').setValue('No')
    expect(wrapper.findAll('tr')).toHaveLength(1)
    expect(wrapper.get('tr').text()).toContain('Sun')
    await wrapper.get('input').setValue('missing')
    expect(wrapper.text()).toContain('No trades in this period.')
    wrapper.unmount()
  })

  it('filters entire journal activities, toggles columns and exports the selected rows', async () => {
    const deposit: LedgerEntry = {
      id: 'deposit',
      category: 'DEPOSIT',
      timestamp: 1,
      description: 'Funding',
      amount: 5,
      cashFlow: 5,
      source: 'polygonscan',
      txHash: 'deposit-hash',
      counterparty: 'owner'
    }
    const wrapper = mount(AccountingLedger, {
      global,
      props: {
        entries: [
          deposit,
          {
            ...deposit,
            id: 'buy',
            category: 'TRADE_BUY',
            description: 'Rain',
            marketSlug: 'rain',
            outcome: 'Yes',
            quantity: 1,
            unitPrice: 0.5,
            timestamp: 2,
            amount: 0.5,
            cashFlow: -0.5,
            source: 'polymarket'
          }
        ],
        realizedTrades: [],
        isLoading: false,
        hasAddress: true,
        walletAddress: 'wallet'
      }
    })
    expect(wrapper.text()).toContain('2 activities · 4 journal lines')
    await wrapper.get('input').setValue('Funding')
    expect(wrapper.text()).toContain('1 activities · 2 journal lines')
    expect(wrapper.findAll('tr')).toHaveLength(2)
    const button = (label: string) => wrapper.findAll('button').find(item => item.text() === label)!
    await button('Debit').trigger('click')
    const create = vi.fn(() => 'blob:fixture')
    const revoke = vi.fn()
    vi.stubGlobal(
      'URL',
      class extends URL {
        static createObjectURL = create
        static revokeObjectURL = revoke
      }
    )
    const download = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (
      this: HTMLAnchorElement
    ) {
      expect(this.download).toBe('polymarket-ledger-wallet.csv')
    })
    await button('Export CSV').trigger('click')
    expect(download).toHaveBeenCalledOnce()
    expect(create).toHaveBeenCalledWith(expect.any(Blob))
    expect(revoke).toHaveBeenCalledWith('blob:fixture')
    await wrapper.getComponent({ name: 'AccountingCategoryFilter' }).get('button[type="button"]').trigger('click')
    expect(wrapper.text()).toContain('0 activities')
    wrapper.unmount()
  })
})
