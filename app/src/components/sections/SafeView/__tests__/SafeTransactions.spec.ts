import { type VueWrapper, mount } from '@vue/test-utils'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { defineComponent, nextTick, ref } from 'vue'
import { makeTransaction, ownerAddress, safeAddress } from './safeTransactionFixture'
import { mockToast, mockUserSession } from '@/tests/mocks/store.mock'
import type { SafeTransaction } from '@/types/safe'
import SafeTransactions from '../SafeTransactions.vue'

const {
  mockUseGetSafeTransactionsQuery,
  mockUseGetSafeInfoQuery,
  mockApproveMutate,
  mockExecuteMutate,
  mockApprovePending,
  mockExecutePending
} = vi.hoisted(() => ({
  mockUseGetSafeTransactionsQuery: vi.fn(),
  mockUseGetSafeInfoQuery: vi.fn(),
  mockApproveMutate: vi.fn(),
  mockExecuteMutate: vi.fn(),
  mockApprovePending: { value: false, __v_isRef: true },
  mockExecutePending: { value: false, __v_isRef: true }
}))

vi.mock('@nuxt/ui/composables/useToast', () => ({ useToast: () => mockToast }))

vi.mock('@/queries/safe.queries', () => ({
  useGetSafeTransactionsQuery: mockUseGetSafeTransactionsQuery,
  useGetSafeInfoQuery: mockUseGetSafeInfoQuery
}))

vi.mock('@/queries/safe.mutations', () => ({
  useApproveTransactionMutation: () => ({
    mutate: mockApproveMutate,
    isPending: mockApprovePending
  }),
  useExecuteTransactionMutation: () => ({
    mutate: mockExecuteMutate,
    isPending: mockExecutePending
  })
}))

const MobileListStub = defineComponent({
  props: {
    transactions: { type: Array, required: true },
    actionsDisabled: { type: Boolean, required: false }
  },
  emits: ['view', 'approve', 'execute'],
  template: `<div data-test="mobile-list-stub">
    <button data-test="approve-transaction" @click="$emit('approve', transactions[0].transaction)">Approve</button>
    <button data-test="execute-transaction" @click="$emit('execute', transactions[0].transaction)">Execute</button>
  </div>`
})

const WarningStub = defineComponent({
  props: {
    modelValue: { type: Boolean, required: true },
    action: { type: String, required: true }
  },
  emits: ['confirm', 'update:modelValue'],
  template: `<div data-test="warning-stub">
    <button data-test="confirm-warning" @click="$emit('confirm')">Confirm</button>
    <button data-test="cancel-warning" @click="$emit('update:modelValue', false)">Cancel</button>
  </div>`
})

describe('[US-ACCOUNTS-SAFE-005] [US-ACCOUNTS-SAFE-006] SafeTransactions', () => {
  let wrapper: VueWrapper | undefined
  const transactions = ref<SafeTransaction[]>([])

  const createWrapper = () =>
    mount(SafeTransactions, {
      props: { address: safeAddress },
      global: {
        stubs: {
          SafeTransactionMobileList: MobileListStub,
          SafeTransactionsWarning: WarningStub,
          SafeTransactionStatusFilter: true,
          SafeTransactionFeedback: true,
          SafeTransactionDetailsModal: true,
          SafeTransactionActions: true,
          SafeTransactionsTable: true,
          TablePagination: true,
          AddressTooltip: true,
          UTable: true
        }
      }
    })

  beforeEach(() => {
    vi.clearAllMocks()
    mockUserSession.address = ownerAddress
    transactions.value = [makeTransaction()]
    mockUseGetSafeTransactionsQuery.mockReturnValue({
      data: transactions,
      isLoading: ref(false),
      error: ref(null),
      refetch: vi.fn()
    })
    mockUseGetSafeInfoQuery.mockReturnValue({
      data: ref({ owners: [ownerAddress], threshold: 2, nonce: 3 })
    })
    mockApprovePending.value = false
    mockExecutePending.value = false
  })

  afterEach(() => wrapper?.unmount())

  it('passes precomputed transaction rows to the mobile list', () => {
    wrapper = createWrapper()

    const mobileListProps = wrapper.findComponent(MobileListStub).props()
    expect(mobileListProps.transactions).toHaveLength(1)
    expect(mobileListProps).not.toHaveProperty('getState')
    expect(mobileListProps).not.toHaveProperty('getPermissions')
    expect(mobileListProps).not.toHaveProperty('isTransactionLoading')
  })

  it('[AC-US-ACCOUNTS-SAFE-006-08] requires confirmation before a threshold-reaching approval', async () => {
    transactions.value = [
      makeTransaction({
        confirmations: [
          {
            owner: ownerAddress,
            submissionDate: '2026-08-24T10:00:00Z',
            transactionHash: null,
            signature: '0xsignature',
            signatureType: 'ETH_SIGN'
          }
        ]
      }),
      makeTransaction({ safeTxHash: '0xsecond', nonce: 5 })
    ]
    wrapper = createWrapper()

    await wrapper.get('[data-test="approve-transaction"]').trigger('click')

    expect(mockApproveMutate).not.toHaveBeenCalled()
    expect(wrapper.get('[data-test="conflict-warning-modal"]').exists()).toBe(true)

    await wrapper.get('[data-test="confirm-warning"]').trigger('click')

    expect(mockApproveMutate).toHaveBeenCalledWith(
      {
        pathParams: { safeAddress, safeTxHash: '0xfirst' },
        queryParams: { chainId: expect.any(Number) }
      },
      expect.objectContaining({
        onSuccess: expect.any(Function),
        onError: expect.any(Function),
        onSettled: expect.any(Function)
      })
    )
  })

  it('executes directly when no conflict warning is required', async () => {
    wrapper = createWrapper()

    await wrapper.get('[data-test="execute-transaction"]').trigger('click')
    await nextTick()

    expect(mockExecuteMutate).toHaveBeenCalledWith(
      expect.objectContaining({
        pathParams: { safeAddress, safeTxHash: '0xfirst' },
        body: { transactionData: transactions.value[0] }
      }),
      expect.objectContaining({ onSettled: expect.any(Function) })
    )
    expect(wrapper.find('[data-test="conflict-warning-modal"]').exists()).toBe(false)
  })

  it('cancels a pending conflict action without sending a mutation', async () => {
    transactions.value = [
      makeTransaction({
        confirmations: [
          {
            owner: ownerAddress,
            submissionDate: '2026-08-24T10:00:00Z',
            transactionHash: null,
            signature: '0xsignature',
            signatureType: 'ETH_SIGN'
          }
        ]
      }),
      makeTransaction({ safeTxHash: '0xsecond', nonce: 5 })
    ]
    wrapper = createWrapper()

    await wrapper.get('[data-test="approve-transaction"]').trigger('click')
    await wrapper.get('[data-test="cancel-warning"]').trigger('click')

    expect(mockApproveMutate).not.toHaveBeenCalled()
    expect(wrapper.find('[data-test="conflict-warning-modal"]').exists()).toBe(false)
  })
  it('filters completed history, opens the chosen row and clears an empty filter', async () => {
    const completed = makeTransaction({ nonce: 2, isExecuted: true, safeTxHash: '0xdone' })
    transactions.value = [makeTransaction(), completed]
    wrapper = mount(SafeTransactions, {
      props: { address: safeAddress },
      global: {
        stubs: {
          SafeTransactionDetailsModal: true,
          SafeTransactionsWarning: true,
          AddressTooltip: true
        }
      }
    })
    await wrapper.get('[data-test="safe-transaction-filter-executed"]').trigger('click')
    expect(wrapper.findAll('[data-test="safe-transaction-mobile-card"]')).toHaveLength(1)
    await wrapper.get('[data-test="view-details-button"]').trigger('click')
    const details = wrapper.getComponent({ name: 'SafeTransactionDetailsModal' })
    expect(details.props()).toMatchObject({
      modelValue: true,
      transaction: completed,
      state: { state: 'executed' }
    })
    details.vm.$emit('update:modelValue', false)
    await nextTick()
    expect(details.props()).toMatchObject({ modelValue: false, transaction: null })
    await wrapper.get('[data-test="safe-transaction-filter-ready"]').trigger('click')
    expect(wrapper.text()).toContain('No matching transactions')
    await wrapper.get('[data-test="clear-safe-transaction-filter"]').trigger('click')
    expect(wrapper.findAll('[data-test="safe-transaction-mobile-card"]')).toHaveLength(2)
    transactions.value = []
    await nextTick()
    expect(wrapper.text()).toContain('No Safe transactions yet')
  })

  it.each([
    {
      action: 'approve',
      mutation: mockApproveMutate,
      success: 'Transaction approved successfully'
    },
    { action: 'execute', mutation: mockExecuteMutate, success: 'Transaction executed successfully' }
  ])(
    'reports the $action outcome and records completion',
    async ({ action, mutation, success }) => {
      wrapper = createWrapper()
      const click = () => wrapper!.get(`[data-test="${action}-transaction"]`).trigger('click')
      await click()
      const callbacks = mutation.mock.lastCall![1]
      callbacks.onSuccess()
      expect(mockToast.add).toHaveBeenCalledWith(
        expect.objectContaining({ description: success, color: 'success' })
      )
      callbacks.onSettled()
      await click()
      const retry = mutation.mock.lastCall![1]
      retry.onError(new Error('User rejected request'))
      expect(mockToast.add).toHaveBeenCalledWith(
        expect.objectContaining({ description: 'Transaction rejected', color: 'error' })
      )
      retry.onSettled()
      expect(mutation).toHaveBeenCalledTimes(2)
    }
  )

  it('paginates the approval queue and returns to the available rows when the list shrinks', async () => {
    transactions.value = Array.from({ length: 25 }, (_, index) =>
      makeTransaction({
        nonce: index + 4,
        safeTxHash: `0x${index + 1}`
      })
    )
    wrapper = createWrapper()
    const pagination = wrapper.getComponent({ name: 'TablePagination' })
    expect(pagination.props()).toMatchObject({ total: 25, page: 1, pageSize: 20 })
    pagination.vm.$emit('update:pageSize', 10)
    await nextTick()
    pagination.vm.$emit('update:page', 3)
    await nextTick()
    expect(wrapper.getComponent(MobileListStub).props('transactions')).toHaveLength(5)
    transactions.value = transactions.value.slice(0, 2)
    await nextTick()
    expect(wrapper.getComponent(MobileListStub).props('transactions')).toHaveLength(2)
  })

  it('waits for confirmation before executing when another proposal remains in the queue', async () => {
    transactions.value = [makeTransaction(), makeTransaction({ safeTxHash: '0xsecond', nonce: 5 })]
    wrapper = createWrapper()
    expect(mockUseGetSafeInfoQuery.mock.lastCall![0].pathParams.safeAddress.value).toBe(safeAddress)
    expect(mockUseGetSafeTransactionsQuery.mock.lastCall![0].pathParams.safeAddress.value).toBe(
      safeAddress
    )
    await wrapper.get('[data-test="execute-transaction"]').trigger('click')
    expect(mockExecuteMutate).not.toHaveBeenCalled()
    await wrapper.get('[data-test="confirm-warning"]').trigger('click')
    expect(mockExecuteMutate.mock.lastCall![0].pathParams.safeTxHash).toBe('0xfirst')
  })

  it('keeps a missing Safe policy read-only and lets the user retry a failed queue read', async () => {
    const error = ref<Error | null>(null)
    const retry = vi.fn()
    mockUseGetSafeInfoQuery.mockReturnValue({ data: ref(undefined) })
    mockUseGetSafeTransactionsQuery.mockReturnValue({
      data: ref(undefined),
      isLoading: ref(false),
      error,
      refetch: retry
    })
    wrapper = mount(SafeTransactions, {
      props: { address: safeAddress },
      global: { stubs: { SafeTransactionDetailsModal: true } }
    })
    expect(wrapper.text()).toContain('No transactions need action')
    error.value = new Error('Offline')
    await nextTick()
    await wrapper.get('[data-test="retry-safe-transactions-button"]').trigger('click')
    expect(retry).toHaveBeenCalledOnce()
    error.value = null
    await nextTick()
    expect(wrapper.text()).toContain('No transactions need action')
  })
})
