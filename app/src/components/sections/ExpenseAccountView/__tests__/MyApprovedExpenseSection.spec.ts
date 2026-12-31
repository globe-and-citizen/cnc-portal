import { beforeEach, describe, expect, it, vi } from 'vitest'
import MyApprovedExpenseSection from '../MyApprovedExpenseSection.vue'
import { createMockQueryResponse } from '@/tests/mocks'
import { mount } from '@vue/test-utils'
import { useGetExpensesQuery } from '@/queries/expense.queries'
import { zeroAddress } from 'viem'

// mockUserSession.address — the address treated as the current user.
const CURRENT_USER = '0x0000000000000000000000000000000000000001'

const expense = (over: Record<string, unknown> = {}, data: Record<string, unknown> = {}) => ({
  id: 1,
  teamId: 1,
  userAddress: CURRENT_USER,
  signature: '0xsignature',
  status: 'enabled',
  balances: { 0: '0', 1: '5' },
  createdAt: new Date(),
  updatedAt: new Date(),
  data: {
    approvedAddress: CURRENT_USER,
    amount: 100,
    frequencyType: 0,
    customFrequency: 0,
    startDate: 1_700_000_000,
    endDate: 1_800_000_000,
    tokenAddress: zeroAddress,
    ...data
  },
  ...over
})

const TransferActionStub = {
  name: 'TransferAction',
  props: ['row'],
  template: '<div data-test="transfer-action" />'
}

const createWrapper = () =>
  mount(MyApprovedExpenseSection, {
    global: { stubs: { TransferAction: TransferActionStub } }
  })

describe('MyApprovedExpenseSection', () => {
  beforeEach(() => {
    vi.mocked(useGetExpensesQuery).mockReturnValue(createMockQueryResponse([]))
  })

  it('[AC-US-ACCOUNTS-EXP-004-07] renders a row only for the current user approvals', () => {
    vi.mocked(useGetExpensesQuery).mockReturnValue(
      createMockQueryResponse([
        expense({ signature: '0xa' }, { frequencyType: 0 }),
        expense({ signature: '0xb' }, { frequencyType: 4, customFrequency: 7 }),
        expense({ signature: '0xc', userAddress: '0xother' }, { approvedAddress: '0xother' })
      ])
    )
    const wrapper = createWrapper()
    expect(wrapper.findAll('[data-test="transfer-action"]')).toHaveLength(2)
    expect(wrapper.find('[data-test="my-expenses-empty"]').exists()).toBe(false)
  })

  it('[AC-US-ACCOUNTS-EXP-001-16] shows the memo explaining each approval', () => {
    vi.mocked(useGetExpensesQuery).mockReturnValue(
      createMockQueryResponse([
        expense({ signature: '0xa', memo: 'Figma seats for Q1' }),
        expense({ signature: '0xb', memo: null })
      ])
    )

    const memos = createWrapper().findAll('[data-test="approval-memo"]')

    expect(memos.map((memo) => memo.text())).toEqual(['Figma seats for Q1', '—'])
  })

  it('[AC-US-ACCOUNTS-EXP-004-09] shows an empty state when the user has no approvals', () => {
    expect(createWrapper().find('[data-test="my-expenses-empty"]').exists()).toBe(true)
  })

  it('[AC-US-ACCOUNTS-EXP-004-14] keeps a previous version spendable and an unknown origin unavailable', () => {
    vi.mocked(useGetExpensesQuery).mockReturnValue(
      createMockQueryResponse([
        expense({ sourceGeneration: 'previous' }),
        expense({ id: 2, signature: '0xunknown', status: 'unavailable', balances: null }),
        expense({ id: 3, signature: '0xcurrent' })
      ])
    )

    const wrapper = createWrapper()

    expect(wrapper.text()).toContain('Previous version')
    expect(wrapper.text()).toContain('unavailable')
    expect(wrapper.text()).toContain('—/100')
    expect(wrapper.findAll('[data-test="expense-unavailable"]')).toHaveLength(1)
    expect(wrapper.findAll('[data-test="transfer-action"]')).toHaveLength(2)
  })

  it('[AC-US-ACCOUNTS-EXP-004-14] warns when an old inactive record cannot block spending', () => {
    vi.mocked(useGetExpensesQuery).mockReturnValue(
      createMockQueryResponse([
        expense({ sourceGeneration: 'previous', sourceEnforcesDisabled: false })
      ])
    )

    const wrapper = createWrapper()
    expect(wrapper.text()).toContain('Disable unsupported')
    expect(wrapper.find('[data-test="transfer-action"]').exists()).toBe(true)
  })
})
