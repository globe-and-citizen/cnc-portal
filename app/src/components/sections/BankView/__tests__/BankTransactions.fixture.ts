import { type VueWrapper, mount } from '@vue/test-utils'
import type { Address } from 'viem'
import BankTransactions from '../BankTransactions.vue'

import TransactionHistoryTable from '@/tests/stubs/TransactionHistoryTable.vue'
import { defineComponent } from 'vue'

export type BankRow = {
  type: string
  txHash: string
  amount: string | number
  amountLocal: number
  token: string
  subRows?: BankRow[]
}
type Column = { header: string }

export const tableData = (wrapper: VueWrapper) =>
  wrapper.findComponent({ name: 'UTable' }).props('data') as BankRow[]
export const tableColumns = (wrapper: VueWrapper) =>
  wrapper.findComponent({ name: 'UTable' }).props('columns') as Column[]
export const tableLoading = (wrapper: VueWrapper) =>
  wrapper.findComponent({ name: 'UTable' }).props('loading') as boolean

const UCardStub = defineComponent({
  name: 'UCard',
  template: '<div><slot name="header" /><slot /><slot name="footer" /></div>'
})

const UAlertStub = defineComponent({
  name: 'UAlert',
  props: ['title', 'description'],
  template:
    '<div v-bind="$attrs"><strong>{{ title }}</strong><span>{{ description }}</span><slot name="actions" /></div>'
})

const USelectStub = defineComponent({
  name: 'USelect',
  props: {
    modelValue: { type: String, required: false },
    items: { type: Array, required: false }
  },
  emits: ['update:modelValue'],
  template: '<div data-test="type-filter"></div>'
})

const DatePickerStub = defineComponent({
  name: 'DatePicker',
  props: {
    modelValue: { type: Object, required: false },
    mode: { type: String, required: false },
    storageKey: { type: String, required: false }
  },
  emits: ['update:modelValue'],
  template: '<div data-test="date-filter"></div>'
})

const AddressTooltipStub = defineComponent({
  name: 'AddressTooltip',
  template: '<div />'
})

const UBadgeStub = defineComponent({
  name: 'UBadge',
  template: '<span><slot /></span>'
})

const UserIdentityStub = defineComponent({
  name: 'UserIdentity',
  props: {
    user: { type: Object, required: false }
  },
  template: '<span data-test="bank-user">{{ user?.name }}</span>'
})

export const BANK_ADDRESS = '0x1111111111111111111111111111111111111111' as Address
export const USDC_ADDRESS = '0xa3492d046095affe351cfac15de9b86425e235db'
export const ZERO_ADDRESS = '0x0000000000000000000000000000000000000000'

export const buildBankQueryResult = () => ({
  bankDeposits: {
    items: [
      {
        id: '0xdeposithash-0',
        contractAddress: BANK_ADDRESS,
        depositor: '0x2222222222222222222222222222222222222222',
        amount: '1000000000000000000',
        timestamp: 1_700_000_000
      }
    ]
  },
  bankTokenDeposits: {
    items: [
      {
        id: '0xdeposithash-1',
        depositor: '0x2222222222222222222222222222222222222222',
        contractAddress: BANK_ADDRESS,
        token: USDC_ADDRESS,
        amount: '1000000',
        timestamp: 1_699_999_999
      }
    ]
  },
  bankTransfers: {
    items: [
      {
        id: '0xtransferhash-0',
        sender: '0x3333333333333333333333333333333333333333',
        to: '0x4444444444444444444444444444444444444444',
        amount: '5000000',
        timestamp: 1_700_000_100
      }
    ]
  },
  bankTokenTransfers: { items: [] },
  bankDividendDistributionTriggereds: { items: [] },
  bankFeePaids: { items: [] },
  bankOwnershipTransferreds: { items: [] },
  bankTokenSupportAddeds: { items: [] },
  bankTokenSupportRemoveds: { items: [] },
  rawContractTokenTransfers: { items: [] }
})

export const createWrapper = (bankAddress: Address = BANK_ADDRESS): VueWrapper =>
  mount(BankTransactions, {
    props: {
      bankAddress
    },
    global: {
      stubs: {
        UCard: UCardStub,
        UAlert: UAlertStub,
        TablePagination: true,
        TransactionDetailSlideover: true,
        UTable: TransactionHistoryTable,
        Table: TransactionHistoryTable,
        USelect: USelectStub,
        UBadge: UBadgeStub,
        AddressTooltip: AddressTooltipStub,
        DatePicker: DatePickerStub,
        UserIdentity: UserIdentityStub
      }
    }
  })

export const buildBankEventsWithZeroChild = () => ({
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
})
