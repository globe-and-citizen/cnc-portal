import { type VueWrapper, mount } from '@vue/test-utils'
import InvestorsTransactions from '../InvestorsTransactions.vue'
import TransactionHistoryTable from '@/tests/stubs/TransactionHistoryTable.vue'
import { defineComponent } from 'vue'

export const USDC_ADDRESS = '0xa3492d046095affe351cfac15de9b86425e235db'
export const INVESTOR_ADDRESS = '0x1111111111111111111111111111111111111111'
export const SAFE_ROUTER_ADDRESS = '0x2222222222222222222222222222222222222222'
export const ZERO_ADDRESS = '0x0000000000000000000000000000000000000000'

const UCardStub = defineComponent({
  name: 'UCard',
  template: '<div><slot name="header" /><slot /><slot name="footer" /></div>'
})

const USelectStub = defineComponent({
  name: 'USelect',
  props: {
    modelValue: { type: String, required: false },
    items: { type: Array, required: false }
  },
  emits: ['update:modelValue'],
  template: '<div data-test="investor-type-filter"></div>'
})

const DatePickerStub = defineComponent({
  name: 'DatePicker',
  props: {
    modelValue: { type: Object, required: false },
    mode: { type: String, required: false },
    storageKey: { type: String, required: false }
  },
  emits: ['update:modelValue'],
  template: '<div data-test="investor-date-filter"></div>'
})

const AddressTooltipStub = defineComponent({
  name: 'AddressTooltip',
  template: '<div />'
})

const UBadgeStub = defineComponent({
  name: 'UBadge',
  template: '<span><slot /></span>'
})

export const buildInvestorResult = () => ({
  investorMints: {
    items: [
      {
        id: '0xminttx-0',
        contractAddress: INVESTOR_ADDRESS,
        shareholder: '0x3333333333333333333333333333333333333333',
        amount: '1000000',
        timestamp: 1_700_000_000
      }
    ]
  },
  investorDividendDistributeds: { items: [] },
  investorDividendPaids: { items: [] },
  investorDividendPaymentFaileds: { items: [] }
})

export const buildSafeResult = () => ({
  safeDeposits: {
    items: [
      {
        id: '0xsafedeposit-0',
        contractAddress: SAFE_ROUTER_ADDRESS,
        depositor: '0x4444444444444444444444444444444444444444',
        token: USDC_ADDRESS,
        tokenAmount: '5000000',
        sherAmount: '0',
        timestamp: 1_700_000_100
      }
    ]
  },
  safeDepositsEnableds: { items: [] },
  safeDepositsDisableds: { items: [] },
  safeAddressUpdateds: { items: [] },
  safeMultiplierUpdateds: {
    items: [
      {
        id: '0xmultiplier-0',
        contractAddress: SAFE_ROUTER_ADDRESS,
        oldMultiplier: '1000000',
        newMultiplier: '1500000',
        timestamp: 1_700_000_200
      }
    ]
  }
})

export const createWrapper = (): VueWrapper =>
  mount(InvestorsTransactions, {
    global: {
      stubs: {
        UCard: UCardStub,
        'u-card': UCardStub,
        TablePagination: true,
        TransactionDetailSlideover: true,
        UTable: TransactionHistoryTable,
        Table: TransactionHistoryTable,
        'u-table': TransactionHistoryTable,
        USelect: USelectStub,
        'u-select': USelectStub,
        UBadge: UBadgeStub,
        'u-badge': UBadgeStub,
        UserIdentity: true,
        AddressTooltip: AddressTooltipStub,
        'address-tool-tip': AddressTooltipStub,
        DatePicker: DatePickerStub,
        'date-picker': DatePickerStub
      }
    }
  })
