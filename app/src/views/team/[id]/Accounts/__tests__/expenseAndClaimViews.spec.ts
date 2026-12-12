import { describe, expect, it, vi } from 'vitest'
import { mockTeamStore, mockUseContractBalance } from '@/tests/mocks'
import { nextTick, toValue } from 'vue'
import ClaimHistory from '@/components/sections/ClaimHistoryView/ClaimHistory.vue'
import ClaimHistoryView from '../ClaimHistoryView.vue'
import ExpenseAccountBalance from '@/components/sections/ExpenseAccountView/ExpenseAccountBalance.vue'
import ExpenseAccountView from '../ExpenseAccountView.vue'
import ExpenseStatsSection from '@/components/sections/ExpenseAccountView/ExpenseStatsSection.vue'
import OverviewCard from '@/components/ui/OverviewCard.vue'
import WeeklyClaim from '@/components/sections/WeeklyClaimView/WeeklyClaim.vue'
import WeeklyClaimView from '../WeeklyClaimView.vue'
import { shallowMount } from '@vue/test-utils'
import { useContractBalance } from '@/composables/useContractBalance'
import { useTeamStore } from '@/stores'

const contract = '0x1111111111111111111111111111111111111111'

describe('expense and claim routes', () => {
  it('keeps the approval sections available before the team has an expense account', () => {
    mockTeamStore.getContractAddressByType.mockReturnValue('')
    const view = shallowMount(ExpenseAccountView)
    for (const name of [
      'ExpenseStatsSection',
      'MyApprovedExpenseSection',
      'ApprovedExpensesSection'
    ]) {
      expect(view.findComponent({ name }).exists()).toBe(true)
    }
    for (const name of ['TokenHoldingsSection', 'ContractOwnerCard', 'ExpenseTransactions']) {
      expect(view.findComponent({ name }).exists()).toBe(false)
    }
  })
  it('loads holdings, ownership and transactions for the deployed expense account', async () => {
    mockTeamStore.getContractAddressByType.mockReturnValue(contract)
    mockUseContractBalance.hasData.value = false
    mockUseContractBalance.isLoading.value = true
    const view = shallowMount(ExpenseAccountView)
    const holdings = view.getComponent({ name: 'TokenHoldingsSection' })
    expect(holdings.props()).toMatchObject({ rows: [], isLoading: true })
    expect(view.getComponent({ name: 'ContractOwnerCard' }).props('contractAddress')).toBe(contract)
    expect(view.getComponent({ name: 'ExpenseTransactions' }).props('expenseAddress')).toBe(
      contract
    )
    mockUseContractBalance.hasData.value = true
    mockUseContractBalance.isLoading.value = false
    await nextTick()
    expect(holdings.props('rows')).toContainEqual(
      expect.objectContaining({ name: 'USD Coin', quantity: '50' })
    )
    expect(holdings.props('isLoading')).toBe(false)
  })
  it('shows the contract address beside its treasury action, with an empty address before deployment', () => {
    mockTeamStore.getContractAddressByType.mockReturnValue(contract)
    const deployed = shallowMount(ExpenseStatsSection)
    expect(deployed.getComponent({ name: 'AddressTooltip' }).props('address')).toBe(contract)
    expect(
      deployed.getComponent({ name: 'OwnerTreasuryWithdrawAction' }).props('contractType')
    ).toBe('ExpenseAccountEIP712')
    expect(deployed.findComponent(ExpenseAccountBalance).exists()).toBe(true)
    vi.spyOn(useTeamStore(), 'getContractAddressByType').mockReturnValue(undefined)
    const missing = shallowMount(ExpenseStatsSection)
    expect(missing.getComponent({ name: 'AddressTooltip' }).props('address')).toBe('')
  })
  it('updates the expense balance from its loading state to the formatted local total', async () => {
    mockUseContractBalance.hasData.value = false
    mockUseContractBalance.isLoading.value = true
    mockTeamStore.getContractAddressByType.mockReturnValue(contract)
    const view = shallowMount(ExpenseAccountBalance)
    expect(toValue(vi.mocked(useContractBalance).mock.lastCall![0])).toBe(contract)
    const card = view.getComponent(OverviewCard)
    expect(card.props()).toMatchObject({ title: 0, subtitle: 'Total Balance', loading: true })
    mockUseContractBalance.hasData.value = true
    mockUseContractBalance.isLoading.value = false
    await nextTick()
    expect(card.props()).toMatchObject({
      title: mockUseContractBalance.total.value.local.formatted,
      loading: false
    })
  })
  it('always shows weekly claims and adds payroll history once its contract exists', () => {
    mockTeamStore.getContractAddressByType.mockReturnValue('')
    const pending = shallowMount(WeeklyClaimView)
    expect(pending.findComponent(WeeklyClaim).exists()).toBe(true)
    expect(pending.findComponent({ name: 'CashRemunerationTransactions' }).exists()).toBe(false)
    mockTeamStore.getContractAddressByType.mockReturnValue(contract)
    const deployed = shallowMount(WeeklyClaimView)
    expect(
      deployed
        .getComponent({ name: 'CashRemunerationTransactions' })
        .props('cashRemunerationAddress')
    ).toBe(contract)
    expect(shallowMount(ClaimHistoryView).findComponent(ClaimHistory).exists()).toBe(true)
  })
})
