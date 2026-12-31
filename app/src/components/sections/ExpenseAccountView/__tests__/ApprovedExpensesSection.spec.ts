import { type VueWrapper, enableAutoUnmount, flushPromises, mount } from '@vue/test-utils'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  mockExpenseAccountReads,
  mockRoute,
  mockTeamStore,
  mockToast,
  mockUseReadContract,
  mockUseSignTypedData,
  mockUserSession,
  useMutationFn,
  useReadContractFn,
  useSignTypedDataFn
} from '@/tests/mocks'
import { nextTick, ref } from 'vue'
import ApprovedExpensesSection from '../ApprovedExpensesSection.vue'
import type { BudgetLimit } from '@/types'
import { USDC_ADDRESS } from '@/constant'
import { zeroAddress } from 'viem'

// Vite auto-imports the runtime composable directly in this component.
vi.mock('../../../../../node_modules/@nuxt/ui/dist/runtime/composables/useToast.js', () => ({
  useToast: () => mockToast
}))

enableAutoUnmount(afterEach)

const account = '0x1111111111111111111111111111111111111111'
const member = '0x2222222222222222222222222222222222222222'
const budget: BudgetLimit = {
  amount: 1.25,
  customFrequency: 0,
  startDate: 10,
  endDate: 20,
  frequencyType: 2,
  tokenAddress: zeroAddress,
  approvedAddress: member
}
const sign = vi.fn()
const save = vi.fn()
const refreshOwner = vi.fn()
const storageError = ref<Error | null>(null)
const ownerError = ref<Error | null>(null)
const loadSupport = mockExpenseAccountReads.supportedTokens.refetch

const approvalForm = {
  name: 'ApproveUsersEIP712Form',
  emits: ['approveUser', 'closeModal'],
  template: '<div />'
}
const summaryForm = {
  name: 'ApproveExpenseSummaryForm',
  props: ['budgetLimit', 'loading'],
  emits: ['submit', 'close'],
  template: '<div />'
}

function mountApprovals() {
  return mount(ApprovedExpensesSection, {
    global: {
      stubs: {
        UCard: { template: '<div><slot name="header" /><slot /></div>' },
        UAlert: { props: ['description'], template: '<div role="alert">{{ description }}</div>' },
        ExpenseAccountTable: true,
        ApproveUsersEIP712Form: approvalForm,
        ApproveExpenseSummaryForm: summaryForm
      }
    }
  })
}

async function review(wrapper: VueWrapper, limit: BudgetLimit) {
  await wrapper.get('[data-test="approve-users-button"]').trigger('click')
  wrapper.getComponent(approvalForm).vm.$emit('approveUser', limit)
  await nextTick()
  return wrapper.getComponent(summaryForm)
}

describe('Spending approvals', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    sign.mockResolvedValue('0xabc')
    save.mockResolvedValue(undefined)
    storageError.value = null
    ownerError.value = null
    mockUseSignTypedData.error.value = null
    mockTeamStore.getContractAddressByType.mockReturnValue(account)
    mockUseReadContract.data.value = mockUserSession.address
    const read = { ...mockUseReadContract, error: ownerError, refetch: refreshOwner }
    useReadContractFn.mockReturnValue(read as ReturnType<typeof useReadContractFn>)
    useSignTypedDataFn.mockReturnValue({ ...mockUseSignTypedData, signTypedDataAsync: sign })
    useMutationFn.mockReturnValue({
      ...useMutationFn(),
      error: storageError,
      mutateAsync: save
    } as ReturnType<typeof useMutationFn>)
  })

  it('keeps approvals disabled for another wallet and for an archived team', () => {
    mockUseReadContract.data.value = member
    expect(
      mountApprovals().get('[data-test="approve-users-button"]').attributes('disabled')
    ).toBeDefined()
    mockUseReadContract.data.value = mockUserSession.address
    mockTeamStore.currentTeamMeta.data = { ...mockTeamStore.currentTeamMeta.data, isArchived: true }
    expect(
      mountApprovals().get('[data-test="approve-users-button"]').attributes('disabled')
    ).toBeDefined()
  })

  it.each([
    { token: zeroAddress, units: 1250000000000000000n },
    { token: USDC_ADDRESS, units: 1250000n }
  ])('signs and saves the reviewed amount in the units of $token', async ({ token, units }) => {
    mockRoute.params.id = '9'
    const limit = { ...budget, tokenAddress: token }
    loadSupport.mockResolvedValue({ data: [null, USDC_ADDRESS], isError: false })
    const wrapper = mountApprovals()
    const summary = await review(wrapper, limit)
    expect(summary.props('budgetLimit')).toEqual(limit)
    summary.vm.$emit('submit', limit)
    await flushPromises()
    if (token === zeroAddress) expect(loadSupport).not.toHaveBeenCalled()
    else expect(loadSupport).toHaveBeenCalledOnce()
    expect(sign).toHaveBeenCalledWith(
      expect.objectContaining({
        primaryType: 'BudgetLimit',
        message: { ...limit, amount: units, customFrequency: 0n, startDate: 10n, endDate: 20n },
        domain: { name: 'CNCExpenseAccount', version: '1', chainId: 1, verifyingContract: account }
      })
    )
    expect(save).toHaveBeenCalledWith({
      body: {
        data: limit,
        signature: '0xabc',
        signedAgainstContractAddress: account,
        chainId: 1,
        teamId: '9'
      }
    })
    expect(refreshOwner).toHaveBeenCalledOnce()
    expect(wrapper.findComponent(summaryForm).exists()).toBe(false)
    expect(mockToast.add).toHaveBeenCalledWith({
      title: 'User approved successfully',
      color: 'success'
    })
  })

  it.each([
    { data: [], isError: false },
    { data: undefined, isError: false },
    { data: [USDC_ADDRESS], isError: true }
  ])('prevents signing when current token support cannot be confirmed', async (support) => {
    loadSupport.mockResolvedValue(support)
    const wrapper = mountApprovals()
    const limit = { ...budget, tokenAddress: USDC_ADDRESS }
    const summary = await review(wrapper, limit)
    summary.vm.$emit('submit', limit)
    await flushPromises()
    expect(wrapper.text()).toContain('This token is no longer supported by the Expense Account')
    expect(sign).not.toHaveBeenCalled()
    expect(save).not.toHaveBeenCalled()
  })

  it('shows an invalid amount error while preserving the form for correction', async () => {
    const wrapper = mountApprovals()
    const invalid = { ...budget, amount: Number.NaN }
    const summary = await review(wrapper, invalid)
    summary.vm.$emit('submit', invalid)
    await flushPromises()
    expect(wrapper.text()).toContain('The selected token or amount is not available')
    expect(save).not.toHaveBeenCalled()
    summary.vm.$emit('close')
    await nextTick()
    expect(wrapper.findComponent(summaryForm).exists()).toBe(false)
    wrapper.getComponent(approvalForm).vm.$emit('closeModal')
    await nextTick()
    expect(wrapper.findComponent(approvalForm).exists()).toBe(false)
  })

  it('dismisses the review or the entire approval form with the modal close control', async () => {
    const wrapper = mountApprovals()
    await review(wrapper, budget)
    const closeButtons = wrapper.findAll('[data-test="close-wage-modal-button"]')
    await closeButtons[1].trigger('click')
    expect(wrapper.findComponent(summaryForm).exists()).toBe(false)
    expect(wrapper.findComponent(approvalForm).exists()).toBe(true)
    await closeButtons[0].trigger('click')
    expect(wrapper.findComponent(approvalForm).exists()).toBe(false)
    expect(sign).not.toHaveBeenCalled()
  })

  it('surfaces signing and persistence failures in the review dialog', async () => {
    const wrapper = mountApprovals()
    await review(wrapper, budget)
    mockUseSignTypedData.error.value = new Error('Signature rejected')
    await nextTick()
    expect(wrapper.text()).toContain('Error signing expense data')
    storageError.value = new Error('Approval could not be saved')
    await nextTick()
    expect(wrapper.text()).toContain('Approval could not be saved')
    expect(mockToast.add).not.toHaveBeenCalledWith(expect.objectContaining({ color: 'success' }))
  })

  it('explains a failed ownership read and preserves the contract error reason', async () => {
    mountApprovals()
    ownerError.value = new Error('Failed read')
    await nextTick()
    expect(mockToast.add).toHaveBeenCalledWith({
      title: 'Error Getting Contract Owner',
      color: 'error'
    })
    ownerError.value = Object.assign(new Error('Failed read'), {
      reason: 'Owner query unavailable'
    })
    await nextTick()
    expect(mockToast.add).toHaveBeenCalledWith({ title: 'Owner query unavailable', color: 'error' })
  })
})
