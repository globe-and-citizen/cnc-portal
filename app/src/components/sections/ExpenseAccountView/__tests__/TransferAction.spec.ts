import { SUPPORTED_TOKENS, USDC_ADDRESS } from '@/constant'
import { type VueWrapper, flushPromises, mount } from '@vue/test-utils'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { estimateGas, readContract } from '@wagmi/core'
import {
  makeTokenBalance,
  mockERC20Writes,
  mockExpenseAccountWrites,
  mockTeamStore
} from '@/tests/mocks'
import { ref, toValue } from 'vue'
import type { TokenBalance } from '@/types'
import TransferAction from '../TransferAction.vue'
import { recoverTypedDataAddress } from 'viem'

const usdcConfig = SUPPORTED_TOKENS.find((token) => token.id === 'usdc')!
const defaultBalances = (): TokenBalance[] => [
  makeTokenBalance({ amount: 100 }),
  makeTokenBalance({ token: usdcConfig, amount: 100, usdPrice: 1 })
]

// `classifyError` is left un-mocked so these tests assert the message the user
// actually sees, rather than a stand-in string.
// Kept as a spy so a test can assert *what* the balance query was keyed on:
// the address arrives with the team query, so the argument has to stay a live
// source rather than a value read once during setup.
const contractBalanceState = {
  data: ref<{ balances: TokenBalance[]; total: undefined } | undefined>({
    balances: defaultBalances(),
    total: undefined
  }),
  isLoading: ref(false),
  error: ref<Error | null>(null)
}
const useContractBalanceSpy = vi.fn(() => contractBalanceState)

vi.mock('@/composables', () => ({
  useContractBalance: (address: unknown) => useContractBalanceSpy(address)
}))

const MockTransferForm = {
  name: 'TransferForm',
  template: '<div data-test="transfer-form"><slot name="fields" /></div>',
  props: ['tokens', 'loading', 'modelValue'],
  emits: ['transfer', 'closeModal']
}

type MutationOpts = {
  onSuccess?: (result: { hash: string }) => void
  onError?: (e: unknown) => void
}

const { saveTransactionMemo } = vi.hoisted(() => ({ saveTransactionMemo: vi.fn() }))

vi.mock('@/composables/accounting/useSaveTransactionMemo', () => ({
  useSaveTransactionMemo: () => ({ saveTransactionMemo })
}))

const PAYMENT_TX = `0x${'e'.repeat(64)}`

import type { BudgetLimit, ExpenseApproval } from '@/types/expense-account'

const SIGNATURE = `0x${'ab'.repeat(65)}` as const
const ZERO_ADDRESS = '0x0000000000000000000000000000000000000000'
const OWNER_ADDRESS = '0x1234567890123456789012345678901234567890'
const CURRENT_EXPENSE_ACCOUNT = '0x5555555555555555555555555555555555555555'
const NATIVE_BUDGET: BudgetLimit = {
  tokenAddress: ZERO_ADDRESS,
  approvedAddress: '0xApprovedAddress',
  amount: 1,
  frequencyType: 3,
  startDate: 1,
  endDate: 2,
  customFrequency: 0,
  signedAgainstContractAddress: CURRENT_EXPENSE_ACCOUNT,
  chainId: 1
}
const ERC20_BUDGET: BudgetLimit = {
  ...NATIVE_BUDGET,
  tokenAddress: USDC_ADDRESS,
  amount: 100
}

describe('TransferAction.vue', () => {
  const transfer = mockExpenseAccountWrites.transfer
  const approve = mockERC20Writes.approve

  const createComponent = (data: BudgetLimit = ERC20_BUDGET) =>
    mount(TransferAction, {
      global: {
        stubs: { TransferForm: MockTransferForm, teleport: true }
      },
      props: {
        row: {
          status: 'enabled',
          signature: SIGNATURE,
          data,
          balances: { 0: '0', 1: '0' }
        } satisfies ExpenseApproval
      }
    })

  // Open the modal (click Spend) and submit the TransferForm with the given
  // recipient/amount via the same `transfer` event the real form emits.
  const submitTransfer = async (
    wrapper: VueWrapper,
    { to = '0xRecipient', amount = '1' }: { to?: string; amount?: string } = {}
  ) => {
    await wrapper.find('[data-test="transfer-button"]').trigger('click')
    await flushPromises()
    const form = wrapper.findComponent({ name: 'TransferForm' })
    expect(form.exists()).toBe(true)
    await form.vm.$emit('transfer', { address: { address: to }, amount })
    await flushPromises()
  }

  it('rejects a malformed signature before owner verification or transfer', async () => {
    const wrapper = createComponent()
    await wrapper.setProps({ row: { status: 'enabled', signature: 'not-hex', data: ERC20_BUDGET } })
    await submitTransfer(wrapper)
    expect(wrapper.text()).toContain('Failed to verify expense approval signature')
    expect(recoverTypedDataAddress).not.toHaveBeenCalled()
    expect(transfer.mutate).not.toHaveBeenCalled()
  })

  beforeEach(() => {
    setActivePinia(createPinia())
    vi.clearAllMocks()
    contractBalanceState.data.value = { balances: defaultBalances(), total: undefined }
    contractBalanceState.isLoading.value = false
    contractBalanceState.error.value = null
    vi.mocked(estimateGas).mockResolvedValue(21000n)
    vi.mocked(recoverTypedDataAddress).mockResolvedValue(OWNER_ADDRESS)
  })

  describe('contract balance', () => {
    const openModal = async (wrapper: VueWrapper) => {
      await wrapper.find('[data-test="transfer-button"]').trigger('click')
      await flushPromises()
    }

    it('[AC-US-ACCOUNTS-EXP-004-14] keys the balance query on the signed source contract', () => {
      mockTeamStore.getContractAddressByType = vi.fn(() => CURRENT_EXPENSE_ACCOUNT)
      createComponent({
        ...ERC20_BUDGET,
        signedAgainstContractAddress: '0x6666666666666666666666666666666666666666'
      })

      const [addressSource] = useContractBalanceSpy.mock.calls[0]
      expect(toValue(addressSource)).toBe('0x6666666666666666666666666666666666666666')
    })

    it('explains itself while the balance is still loading', async () => {
      contractBalanceState.data.value = { balances: [], total: undefined }
      contractBalanceState.isLoading.value = true

      const wrapper = createComponent()
      await openModal(wrapper)

      expect(wrapper.find('[data-test="balance-loading"]').exists()).toBe(true)
      expect(wrapper.find('[data-test="transfer-form"]').exists()).toBe(false)
    })

    it('[AC-US-ACCOUNTS-EXP-002-12] reports a failed balance read instead of an empty dialog', async () => {
      contractBalanceState.data.value = { balances: [], total: undefined }
      contractBalanceState.error.value = new Error('rpc down')

      const wrapper = createComponent()
      await openModal(wrapper)

      expect(wrapper.find('[data-test="balance-error"]').exists()).toBe(true)
      expect(wrapper.find('[data-test="transfer-form"]').exists()).toBe(false)
    })

    it('labels the spendable balance with the expense token symbol', async () => {
      // The symbol used to come from the empty form model, so the dialog opened
      // on a bare, unitless number.
      const wrapper = createComponent()
      await openModal(wrapper)

      expect(wrapper.findComponent({ name: 'UModal' }).props('description')).toBe(
        'Spendable balance: 100 USDC'
      )
    })

    it('omits the balance label entirely when there is no token to describe', async () => {
      contractBalanceState.data.value = { balances: [], total: undefined }
      contractBalanceState.isLoading.value = true

      const wrapper = createComponent()
      await openModal(wrapper)

      expect(wrapper.findComponent({ name: 'UModal' }).props('description')).toBeUndefined()
    })
  })

  // `ExpenseAccountEIP712.transfer` spends the contract's own token balance, so
  // the member's allowance is irrelevant: no allowance read, no approval.
  it('transfers ERC20 without reading an allowance or requesting an approval', async () => {
    vi.mocked(readContract).mockResolvedValueOnce(OWNER_ADDRESS)

    const wrapper = createComponent()
    await submitTransfer(wrapper, { to: '0xRecipient', amount: '1' })

    expect(approve.mutate).not.toHaveBeenCalled()
    // The only on-chain read is the owner lookup used to verify the signature.
    expect(readContract).toHaveBeenCalledTimes(1)
    expect(transfer.mutate).toHaveBeenCalledWith(
      { args: ['0xRecipient', BigInt(1e6), expect.anything(), SIGNATURE] },
      expect.anything()
    )
  })

  it('shows transfer error in the alert', async () => {
    vi.mocked(readContract).mockResolvedValueOnce(OWNER_ADDRESS)
    transfer.mutate.mockImplementationOnce((_v: unknown, opts?: MutationOpts) => {
      opts?.onError?.(new Error('transfer failed'))
    })

    const wrapper = createComponent()
    await submitTransfer(wrapper)

    expect(wrapper.text()).toContain('transfer failed')
  })

  it('estimates gas then transfers a native deposit', async () => {
    vi.mocked(readContract).mockResolvedValueOnce(OWNER_ADDRESS)
    const wrapper = createComponent(NATIVE_BUDGET)
    await submitTransfer(wrapper)

    expect(estimateGas).toHaveBeenCalled()
    expect(transfer.mutate).toHaveBeenCalled()
  })

  it('closes the modal when the transfer mutation resolves', async () => {
    vi.mocked(readContract).mockResolvedValueOnce(OWNER_ADDRESS)
    transfer.mutate.mockImplementationOnce((_v: unknown, opts?: MutationOpts) =>
      opts?.onSuccess?.({ hash: PAYMENT_TX })
    )

    const wrapper = createComponent()
    await submitTransfer(wrapper)

    expect(wrapper.find('[data-test="transfer-form"]').exists()).toBe(false)
  })

  it('[AC-US-ACCT-011-02] saves the typed memo against the payment transaction', async () => {
    vi.mocked(readContract).mockResolvedValueOnce(OWNER_ADDRESS)
    transfer.mutate.mockImplementationOnce((_v: unknown, opts?: MutationOpts) =>
      opts?.onSuccess?.({ hash: PAYMENT_TX })
    )
    const wrapper = createComponent()
    await wrapper.find('[data-test="transfer-button"]').trigger('click')
    await flushPromises()
    await wrapper.get('textarea[data-test="memo-input"]').setValue('Figma seat')

    await submitTransfer(wrapper)

    expect(saveTransactionMemo).toHaveBeenCalledWith(PAYMENT_TX, 'Figma seat')
  })

  it('starts the next payment with an empty memo once the dialog is closed', async () => {
    const wrapper = createComponent()
    await wrapper.find('[data-test="transfer-button"]').trigger('click')
    await flushPromises()
    await wrapper.get('textarea[data-test="memo-input"]').setValue('Figma seat')

    await wrapper.findComponent({ name: 'TransferForm' }).vm.$emit('closeModal')
    await flushPromises()
    expect(wrapper.find('[data-test="transfer-form"]').exists()).toBe(false)
    await wrapper.find('[data-test="transfer-button"]').trigger('click')
    await flushPromises()

    const memoInput = wrapper.get('textarea[data-test="memo-input"]')
    expect((memoInput.element as HTMLTextAreaElement).value).toBe('')
  })

  it('shows the classified error when estimateGas rejects on native transfer', async () => {
    vi.mocked(readContract).mockResolvedValueOnce(OWNER_ADDRESS)
    vi.mocked(estimateGas).mockRejectedValueOnce(new Error('insufficient funds'))
    const wrapper = createComponent(NATIVE_BUDGET)
    await submitTransfer(wrapper)

    expect(transfer.mutate).not.toHaveBeenCalled()
    expect(wrapper.text()).toContain('insufficient funds')
  })

  it('surfaces a verification failure when the owner lookup rejects', async () => {
    vi.mocked(readContract).mockRejectedValueOnce(new Error('rpc error'))
    const wrapper = createComponent()
    await submitTransfer(wrapper)

    expect(transfer.mutate).not.toHaveBeenCalled()
    expect(approve.mutate).not.toHaveBeenCalled()
    expect(wrapper.text()).toContain('Failed to verify expense approval signature')
  })

  it('[AC-US-ACCOUNTS-EXP-002-05] rejects a signature that is not owned by the source contract', async () => {
    vi.mocked(readContract).mockResolvedValueOnce(OWNER_ADDRESS)
    vi.mocked(recoverTypedDataAddress).mockResolvedValueOnce(
      '0x6666666666666666666666666666666666666666'
    )
    const wrapper = createComponent({
      ...ERC20_BUDGET,
      signedAgainstContractAddress: '0x6666666666666666666666666666666666666666'
    })
    await submitTransfer(wrapper)

    expect(readContract).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({
        address: '0x6666666666666666666666666666666666666666'
      })
    )
    expect(transfer.mutate).not.toHaveBeenCalled()
    expect(wrapper.text()).toContain('Signature issued for a different ExpenseAccount contract')
  })
})
