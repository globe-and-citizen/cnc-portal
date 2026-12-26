import { BaseError, UserRejectedRequestError } from 'viem'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { flushPromises, mount } from '@vue/test-utils'
import {
  makeTokenBalance,
  mockBodAddAction,
  mockBodIsBodAction,
  mockCashRemunerationReads,
  mockCashRemunerationWrites,
  mockExpenseAccountReads,
  mockExpenseAccountWrites,
  mockTeamStore,
  mockUseChainId,
  mockUseContractBalance,
  mockUserSession,
  useQueryClientFn
} from '@/tests/mocks'
import OwnerTreasuryWithdrawAction from '../OwnerTreasuryWithdrawAction.vue'

const OWNER_ADDRESS = '0x00000000000000000000000000000000000000aa'
const NON_OWNER_ADDRESS = '0x00000000000000000000000000000000000000bb'
const CASH_ADDRESS = '0x6666666666666666666666666666666666666666'
const EXPENSE_ADDRESS = '0x5555555555555555555555555555555555555555'
const BUTTON = '[data-test="owner-withdraw-button"]'
const CONFIRM = '[data-test="owner-withdraw-modal-confirm-button"]'
const WARNING = '[data-test="owner-withdraw-modal-warning"]'
const OBLIGATION_WARNING = '[data-test="outstanding-obligation-warning"]'

const makeBalance = (amount: number) => makeTokenBalance({ amount, usdPrice: 1 })

const createWrapper = (
  contractType: 'CashRemunerationEIP712' | 'ExpenseAccountEIP712' = 'CashRemunerationEIP712'
) =>
  mount(OwnerTreasuryWithdrawAction, {
    props: { contractType },
    global: { stubs: { teleport: true } }
  })

const openModal = async (wrapper: ReturnType<typeof createWrapper>) => {
  await wrapper.get(BUTTON).trigger('click')
}

const submit = async (
  contractType: 'CashRemunerationEIP712' | 'ExpenseAccountEIP712' = 'CashRemunerationEIP712'
) => {
  const wrapper = createWrapper(contractType)
  await openModal(wrapper)
  await wrapper.get(CONFIRM).trigger('click')
  await flushPromises()
  return wrapper
}

const simulateCashThrow = (error: unknown) => {
  mockCashRemunerationWrites.ownerWithdrawAllToBank.mutateAsync.mockRejectedValueOnce(error)
}

describe('OwnerTreasuryWithdrawAction', () => {
  const invalidateQueries = vi.fn()

  beforeEach(() => {
    setActivePinia(createPinia())
    vi.clearAllMocks()
    vi.mocked(useQueryClientFn).mockReturnValue({
      invalidateQueries,
      getQueryData: vi.fn(),
      setQueryData: vi.fn(),
      removeQueries: vi.fn()
    })
    mockUseChainId.value = 11155111
    mockUserSession.address = OWNER_ADDRESS.toLowerCase()
    mockCashRemunerationReads.owner.data.value = OWNER_ADDRESS
    mockExpenseAccountReads.owner.data.value = OWNER_ADDRESS
    mockBodIsBodAction.isBodAction.value = false
    mockBodAddAction.isSuccess.value = false
    mockCashRemunerationWrites.ownerWithdrawAllToBank.mutateAsync.mockResolvedValue({
      hash: '0xhash'
    })
    mockExpenseAccountWrites.ownerWithdrawAllToBank.mutateAsync.mockResolvedValue({
      hash: '0xhash'
    })
    mockTeamStore.getContractAddressByType = vi.fn((type) => {
      if (type === 'CashRemunerationEIP712') return CASH_ADDRESS
      if (type === 'ExpenseAccountEIP712') return EXPENSE_ADDRESS
      return '0x1111111111111111111111111111111111111111'
    })
    mockUseContractBalance.balances.value = [makeBalance(3)]
  })

  it('applies visibility and balance rules before any withdrawal', () => {
    mockUserSession.address = NON_OWNER_ADDRESS
    mockCashRemunerationReads.owner.data.value = '0x00000000000000000000000000000000000000cc'
    expect(createWrapper().find(BUTTON).exists()).toBe(false)

    mockUserSession.address = ''
    mockCashRemunerationReads.owner.data.value = OWNER_ADDRESS
    expect(createWrapper().find(BUTTON).exists()).toBe(false)

    mockUserSession.address = OWNER_ADDRESS.toLowerCase()
    mockUseContractBalance.balances.value = [makeBalance(0)]
    expect(createWrapper().get(BUTTON).attributes('disabled')).toBeDefined()

    mockUseContractBalance.balances.value = [makeBalance(3)]
    expect(createWrapper().get(BUTTON).attributes('disabled')).toBeUndefined()
  })

  it('does not treat a non-string owner as an address', () => {
    mockCashRemunerationReads.owner.data.value = {
      toString: () => OWNER_ADDRESS
    } as unknown as string
    expect(createWrapper().find(BUTTON).exists()).toBe(false)
  })

  it('opens and closes the modal through the UModal v-model', async () => {
    const wrapper = createWrapper()
    await openModal(wrapper)
    expect(wrapper.find(CONFIRM).exists()).toBe(true)
    await wrapper.findComponent({ name: 'UModal' }).vm.$emit('update:open', false)
    await flushPromises()
    expect(wrapper.find(CONFIRM).exists()).toBe(false)
  })

  it('[AC-US-PAYROLL-014-06] warns that signed claims may remain unfunded', async () => {
    const wrapper = createWrapper('CashRemunerationEIP712')
    await openModal(wrapper)
    expect(wrapper.get(OBLIGATION_WARNING).text()).toContain('signed payroll claims')
    expect(wrapper.get(OBLIGATION_WARNING).text()).toContain('other token balances may remain')
  })

  it('[AC-US-ACCOUNTS-EXP-006-06] warns that spending approvals may remain unfunded', async () => {
    const wrapper = createWrapper('ExpenseAccountEIP712')
    await openModal(wrapper)
    expect(wrapper.get(OBLIGATION_WARNING).text()).toContain('spending approvals')
    expect(wrapper.get(OBLIGATION_WARNING).text()).toContain('other token balances may remain')
  })

  it('closes the modal when a BOD action is added', async () => {
    mockBodIsBodAction.isBodAction.value = true
    const wrapper = createWrapper()
    await openModal(wrapper)
    mockBodAddAction.isSuccess.value = true
    await flushPromises()
    expect(wrapper.find(CONFIRM).exists()).toBe(false)
  })

  it('does not submit without a resolved contract address', async () => {
    mockTeamStore.getContractAddressByType = vi.fn(() => undefined as unknown as string)
    await submit()
    expect(mockCashRemunerationWrites.ownerWithdrawAllToBank.mutateAsync).not.toHaveBeenCalled()
  })

  it('refreshes balances and closes the modal after a successful cash withdrawal', async () => {
    const wrapper = await submit()

    expect(mockCashRemunerationWrites.ownerWithdrawAllToBank.mutateAsync).toHaveBeenCalledWith({
      args: []
    })
    expect(invalidateQueries).toHaveBeenCalled()
    expect(wrapper.find(CONFIRM).exists()).toBe(false)
  })

  it('uses the expense account writer for direct expense withdrawals', async () => {
    await submit('ExpenseAccountEIP712')
    expect(mockExpenseAccountWrites.ownerWithdrawAllToBank.mutateAsync).toHaveBeenCalledWith({
      args: []
    })
    expect(mockCashRemunerationWrites.ownerWithdrawAllToBank.mutateAsync).not.toHaveBeenCalled()
  })

  it('[AC-US-ACCOUNTS-EXP-006-03] routes ExpenseAccountEIP712 withdrawals through BOD action creation', async () => {
    mockBodIsBodAction.isBodAction.value = true
    mockUserSession.address = NON_OWNER_ADDRESS

    await submit('ExpenseAccountEIP712')

    expect(mockBodAddAction.mutate).toHaveBeenCalledWith(
      expect.objectContaining({
        targetAddress: EXPENSE_ADDRESS,
        userAddress: NON_OWNER_ADDRESS,
        description: expect.stringContaining('Owner Treasury Withdraw All to Bank'),
        data: expect.any(String)
      }),
      expect.objectContaining({ onError: expect.any(Function) })
    )
    expect(mockExpenseAccountWrites.ownerWithdrawAllToBank.mutateAsync).not.toHaveBeenCalled()
  })

  it('[AC-US-PAYROLL-014-03] routes CashRemunerationEIP712 withdrawals through BOD action creation', async () => {
    mockBodIsBodAction.isBodAction.value = true
    mockUserSession.address = NON_OWNER_ADDRESS

    await submit('CashRemunerationEIP712')

    expect(mockBodAddAction.mutate).toHaveBeenCalledWith(
      expect.objectContaining({
        targetAddress: CASH_ADDRESS,
        userAddress: NON_OWNER_ADDRESS,
        description: expect.stringContaining('Owner Treasury Withdraw All to Bank'),
        data: expect.any(String)
      }),
      expect.objectContaining({ onError: expect.any(Function) })
    )
    expect(mockCashRemunerationWrites.ownerWithdrawAllToBank.mutateAsync).not.toHaveBeenCalled()
  })

  it('shows an inline warning when the wallet rejects the request', async () => {
    const rejection = new BaseError('rejected', {
      cause: new UserRejectedRequestError(new Error('rejected'))
    })
    simulateCashThrow(rejection)
    const wrapper = await submit()
    expect(wrapper.find(WARNING).text()).toContain('Owner rejected the request.')
  })

  it('keeps a failed Board treasury request open with an inline error', async () => {
    mockBodIsBodAction.isBodAction.value = true
    mockUserSession.address = NON_OWNER_ADDRESS
    mockBodAddAction.mutate.mockImplementationOnce((_variables, options) => {
      options?.onError?.(new Error('Board preparation unavailable'))
    })
    const wrapper = await submit()
    expect(wrapper.get(WARNING).text()).toContain('Board preparation unavailable')
    expect(wrapper.find(CONFIRM).exists()).toBe(true)
    expect(mockCashRemunerationWrites.ownerWithdrawAllToBank.mutateAsync).not.toHaveBeenCalled()
  })

  it('keeps the inline warning hidden for unexpected thrown errors', async () => {
    simulateCashThrow(new Error('RPC node unavailable'))
    const wrapper = await submit()
    expect(wrapper.find(WARNING).exists()).toBe(false)
  })
})
