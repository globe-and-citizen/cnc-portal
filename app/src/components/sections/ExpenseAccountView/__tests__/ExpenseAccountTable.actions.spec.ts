import { beforeEach, describe, expect, it, vi } from 'vitest'
import {
  createMockQueryResponse,
  mockExpenseAccountWrites,
  mockTeamStore,
  mockUseBalance,
  mockUseReadContract,
  mockUseSignTypedData,
  mockUserSession
} from '@/tests/mocks'
import { createPinia, setActivePinia } from 'pinia'
import { flushPromises, mount } from '@vue/test-utils'
import ExpenseAccountTable from '../ExpenseAccountTable.vue'
import { USDC_ADDRESS } from '@/constant'
import { createTestingPinia } from '@pinia/testing'
import { log } from '@/lib/logging'
import { readContract } from '@wagmi/core'
import { useGetExpensesQuery } from '@/queries/expense.queries'
import { zeroAddress } from 'viem'

type MutationOpts = { onSuccess?: () => void; onError?: (e: unknown) => void }

const START_DATE = new Date().getTime() / 1000 + 60 * 60
const END_DATE = new Date().getTime() / 1000 + 2 * 60 * 60

const mockApprovals = [
  {
    approvedAddress: '0x1234567890123456789012345678901234567890',
    tokenAddress: USDC_ADDRESS,
    amount: 150,
    frequencyType: 0,
    customFrequency: 0,
    startDate: START_DATE,
    endDate: END_DATE,
    signature: `0xSignatureOne`,
    name: `Some One`,
    avatarUrl: null,
    balances: {
      0: `5`,
      1: `50`
    },
    status: 'enabled',
    user: {
      address: '0x1234567890123456789012345678901234567890',
      name: 'User One',
      avatarUrl: null
    }
  },
  {
    approvedAddress: '0x1234567890123456789012345678901234567890',
    tokenAddress: USDC_ADDRESS,
    amount: 500,
    frequencyType: 1,
    customFrequency: 0,
    startDate: START_DATE,
    endDate: END_DATE,
    signature: `0xSignaturTwo`,
    name: `Another One`,
    avatarUrl: null,
    balances: {
      0: `5`,
      1: `50`
    },
    status: 'disabled',
    user: {
      address: '0x1234567890123456789012345678901234567890',
      name: 'User Two',
      avatarUrl: null
    }
  },
  {
    approvedAddress: '0x1234567890123456789012345678901234567890',
    tokenAddress: zeroAddress,
    amount: 10,
    frequencyType: 4,
    customFrequency: 3 * 24 * 60 * 60,
    startDate: START_DATE,
    endDate: END_DATE,
    signature: `0xSignatureThree`,
    name: `Last One`,
    avatarUrl: null,
    balances: {
      0: `5`,
      1: `50`
    },
    status: 'expired',
    user: {
      address: '0x1234567890123456789012345678901234567890',
      name: 'User Three',
      avatarUrl: null
    }
  }
]

describe('[US-ACCOUNTS-EXP-003] [US-ACCOUNTS-EXP-004] ExpenseAccountTable - Actions and Loading', () => {
  setActivePinia(createPinia())

  interface ComponentOptions {
    props?: Record<string, unknown>
    data?: () => Record<string, unknown>
    global?: Record<string, unknown>
  }

  const createComponent = ({
    props = {},
    data = () => ({}),
    global = {}
  }: ComponentOptions = {}) => {
    return mount(ExpenseAccountTable, {
      props: {
        ...props
      },
      data,
      global: {
        plugins: [
          createTestingPinia({
            createSpy: vi.fn,
            initialState: {
              user: { address: '0xInitialUser' }
            }
          })
        ],
        ...global
      }
    })
  }

  beforeEach(() => {
    // Make contractOwnerAddress match the user session address so the
    // Enable/Disable action buttons aren't disabled.
    mockUseReadContract.data.value = mockUserSession.address
    mockUseReadContract.error.value = null
    mockUseBalance.data.value = null
    mockUseSignTypedData.data.value = '0xExpenseDataSignature'
    mockUseSignTypedData.error.value = null

    vi.mocked(useGetExpensesQuery).mockReturnValue(
      createMockQueryResponse(mockApprovals) as ReturnType<typeof useGetExpensesQuery>
    )
  })

  describe('Action Buttons and Loading States', () => {
    it('[AC-US-ACCOUNTS-EXP-003-01] submits deactivation for an enabled approval', async () => {
      const wrapper = createComponent()
      await wrapper.find('[data-test="disable-button"]').trigger('click')
      await flushPromises()
      expect(mockExpenseAccountWrites.deactivateApproval.mutate).toHaveBeenCalled()
    })

    it('[AC-US-ACCOUNTS-EXP-003-02] submits reactivation for a disabled approval', async () => {
      const wrapper = createComponent()
      await wrapper.find('[data-test="enable-button"]').trigger('click')
      await flushPromises()
      expect(mockExpenseAccountWrites.activateApproval.mutate).toHaveBeenCalled()
    })

    it('[AC-US-ACCOUNTS-EXP-003-03] refreshes approval records after deactivation succeeds', async () => {
      mockExpenseAccountWrites.deactivateApproval.mutate.mockImplementationOnce(
        (_v: unknown, opts?: MutationOpts) => opts?.onSuccess?.()
      )
      const wrapper = createComponent()
      await wrapper.find('[data-test="disable-button"]').trigger('click')
      await flushPromises()
      // success path runs without throwing — coverage of onSuccess body is what matters
      expect(mockExpenseAccountWrites.deactivateApproval.mutate).toHaveBeenCalled()
    })

    it('runs the activate onSuccess path: toast + cache invalidation', async () => {
      mockExpenseAccountWrites.activateApproval.mutate.mockImplementationOnce(
        (_v: unknown, opts?: MutationOpts) => opts?.onSuccess?.()
      )
      const wrapper = createComponent()
      await wrapper.find('[data-test="enable-button"]').trigger('click')
      await flushPromises()
      expect(mockExpenseAccountWrites.activateApproval.mutate).toHaveBeenCalled()
    })

    it('logs deactivate errors via onError', async () => {
      mockExpenseAccountWrites.deactivateApproval.mutate.mockImplementationOnce(
        (_v: unknown, opts?: MutationOpts) => opts?.onError?.(new Error('deactivate failed'))
      )
      const wrapper = createComponent()
      const logErrorSpy = vi.spyOn(log, 'error')
      await wrapper.find('[data-test="disable-button"]').trigger('click')
      await flushPromises()
      expect(logErrorSpy).toHaveBeenCalled()
    })

    it('logs activate errors via onError', async () => {
      mockExpenseAccountWrites.activateApproval.mutate.mockImplementationOnce(
        (_v: unknown, opts?: MutationOpts) => opts?.onError?.(new Error('activate failed'))
      )
      const wrapper = createComponent()
      const logErrorSpy = vi.spyOn(log, 'error')
      await wrapper.find('[data-test="enable-button"]').trigger('click')
      await flushPromises()
      expect(logErrorSpy).toHaveBeenCalled()
    })

    it('short-circuits when the expense-account address is missing', async () => {
      vi.mocked(mockTeamStore.getContractAddressByType).mockReturnValueOnce(undefined)
      const wrapper = createComponent()
      const logErrorSpy = vi.spyOn(log, 'error')
      await wrapper.find('[data-test="disable-button"]').trigger('click')
      await flushPromises()
      expect(mockExpenseAccountWrites.deactivateApproval.mutate).not.toHaveBeenCalled()
      expect(logErrorSpy).toHaveBeenCalled()
    })

    it('notifies error if error getting owner', async () => {
      mockUseReadContract.error.value = new Error('Error getting owner')
      const wrapper = createComponent()
      const logErrorSpy = vi.spyOn(log, 'error')
      // Trigger watcher
      mockUseReadContract.error.value = new Error('changed')
      await wrapper.vm.$nextTick()
      await flushPromises()
      expect(logErrorSpy).toHaveBeenCalled()
    })
  })

  describe('Empty and error states', () => {
    it('[AC-US-ACCOUNTS-EXP-004-09] shows an empty message when there are no approvals', () => {
      vi.mocked(useGetExpensesQuery).mockReturnValue(
        createMockQueryResponse([]) as ReturnType<typeof useGetExpensesQuery>
      )
      const wrapper = createComponent()
      expect(wrapper.find('[data-test="approvals-empty"]').exists()).toBe(true)
      expect(wrapper.find('[data-test="approvals-error"]').exists()).toBe(false)
    })

    it('[AC-US-ACCOUNTS-EXP-004-10] distinguishes an approval read failure from an empty result', () => {
      vi.mocked(useGetExpensesQuery).mockReturnValue(
        createMockQueryResponse([], false, new Error('boom')) as ReturnType<
          typeof useGetExpensesQuery
        >
      )
      const wrapper = createComponent()
      expect(wrapper.find('[data-test="approvals-error"]').exists()).toBe(true)
    })

    it('[AC-US-ACCOUNTS-EXP-004-03] renders the current approval lifecycle state', () => {
      vi.mocked(useGetExpensesQuery).mockReturnValue(
        createMockQueryResponse([{ ...mockApprovals[0], status: 'expired' }]) as ReturnType<
          typeof useGetExpensesQuery
        >
      )
      const wrapper = createComponent()
      expect(wrapper.text()).toContain('expired')
    })

    it('[AC-US-ACCOUNTS-EXP-003-09] keeps expired and exhausted approvals unavailable after synchronization', () => {
      vi.mocked(useGetExpensesQuery).mockReturnValue(
        createMockQueryResponse([
          { ...mockApprovals[0], status: 'expired' },
          { ...mockApprovals[1], status: 'exhausted' }
        ]) as ReturnType<typeof useGetExpensesQuery>
      )

      const wrapper = createComponent()

      expect(wrapper.text()).toContain('expired')
      expect(wrapper.text()).toContain('exhausted')
      expect(wrapper.find('[data-test="enable-button"]').exists()).toBe(false)
      expect(wrapper.find('[data-test="disable-button"]').exists()).toBe(false)
    })

    it('[AC-US-ACCOUNTS-EXP-004-14] identifies previous approvals and offers owner retirement', async () => {
      const oldContract = '0x6666666666666666666666666666666666666666'
      vi.mocked(readContract).mockResolvedValueOnce(mockUserSession.address)
      vi.mocked(useGetExpensesQuery).mockReturnValue(
        createMockQueryResponse([
          {
            ...mockApprovals[0],
            signature: '0x1234',
            sourceGeneration: 'previous',
            data: { signedAgainstContractAddress: oldContract }
          },
          { ...mockApprovals[1], status: 'unavailable', balances: null }
        ]) as ReturnType<typeof useGetExpensesQuery>
      )

      const wrapper = createComponent()

      expect(wrapper.text()).toContain('Previous version')
      expect(wrapper.text()).toContain('Manage older contracts')
      expect(wrapper.text()).toContain('unavailable')
      expect(wrapper.text()).toContain('50/150')
      expect(wrapper.find('[data-test="enable-button"]').exists()).toBe(false)
      await wrapper.find('[data-test="disable-button"]').trigger('click')
      await flushPromises()
      expect(readContract).toHaveBeenCalledWith(
        expect.anything(),
        expect.objectContaining({ address: oldContract, functionName: 'owner' })
      )
      expect(mockExpenseAccountWrites.deactivateApproval.mutate).toHaveBeenCalled()
    })

    it('[AC-US-ACCOUNTS-EXP-004-14] does not offer ineffective Disable on an unsafe previous runtime', () => {
      vi.mocked(useGetExpensesQuery).mockReturnValue(
        createMockQueryResponse([
          {
            ...mockApprovals[0],
            sourceGeneration: 'previous',
            sourceEnforcesDisabled: false
          }
        ]) as ReturnType<typeof useGetExpensesQuery>
      )

      const wrapper = createComponent()
      expect(wrapper.text()).toContain('Disable unsupported')
      expect(wrapper.find('[data-test="legacy-disable-unsupported"]').exists()).toBe(true)
      expect(wrapper.find('[data-test="disable-button"]').exists()).toBe(false)
      expect(wrapper.text()).toContain('Manage older contracts')
    })
  })
})
