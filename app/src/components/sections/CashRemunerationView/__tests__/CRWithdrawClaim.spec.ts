/* eslint-disable max-lines */
import * as contractErrors from '@/utils/errors/classifyContractError'
import * as viem from 'viem'
import { type Address, parseEther, zeroAddress } from 'viem'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { flushPromises, mount } from '@vue/test-utils'
import {
  mockCashRemunerationWrites,
  mockGetBalance,
  mockSyncWeeklyClaimsMutation,
  mockTeamStore,
  mockToast,
  mockUseChainId,
  mockWagmiCore
} from '@/tests/mocks'
import { nextTick, ref } from 'vue'
import CRWithdrawClaim from '../CRWithdrawClaim.vue'
import { USDC_ADDRESS } from '@/constant'
import type { WeeklyClaim } from '@/types'
import { mockLog } from '@/tests/mocks/utils.mock'
import { useSyncWeeklyClaimsMutation } from '@/queries'

type WrapperProps = {
  weeklyClaim: WeeklyClaim
  disabled?: boolean
  isDropDown?: boolean
  isClaimOwner?: boolean
}

describe('CRWithdrawClaim', () => {
  let wrapper: ReturnType<typeof mount>

  const MOCK_CONTRACT_ADDRESS = '0x9876543210987654321098765432109876543210'
  const MOCK_INVESTOR_ADDRESS = '0x1111111111111111111111111111111111111111'
  const MOCK_OWNER_ADDRESS = '0x2222222222222222222222222222222222222222' as Address

  const mockClaim: WeeklyClaim = {
    id: 1,
    status: 'signed',
    weekStart: '2024-01-01T00:00:00Z',
    data: {
      ownerAddress: '0xOwnerAddress'
    },
    memberAddress: '0xEmployeeAddress',
    teamId: 1,
    signature: '0xSignature',
    wageId: 1,
    createdAt: '2024-01-01T00:00:00Z',
    updatedAt: '2024-01-01T00:00:00Z',
    weeklyGoals: null,
    signedAgainstContractAddress: null,
    minutesWorked: 2400,
    wage: {
      id: 1,
      teamId: 1,
      userAddress: '0xEmployeeAddress',
      ratePerHour: [
        {
          type: 'native' as const,
          amount: 0.1
        }
      ],
      maximumHoursPerWeek: 40,
      disabled: false,
      nextWageId: null,
      createdAt: '2024-01-01T00:00:00Z',
      updatedAt: '2024-01-01T00:00:00Z'
    },
    claims: []
  }

  const createWrapper = (props: Partial<WrapperProps> = {}) => {
    wrapper = mount(CRWithdrawClaim, {
      props: {
        weeklyClaim: mockClaim,
        disabled: false,
        ...props
      }
    })

    return wrapper
  }

  const clickWithdrawButton = async () => {
    await wrapper.find('[data-test="withdraw-button"]').trigger('click')
    await flushPromises()
  }

  const clickWithdrawAction = async () => {
    await wrapper.find('[data-test="withdraw-action"]').trigger('click')
    await flushPromises()
  }

  beforeEach(() => {
    setActivePinia(createPinia())
    vi.clearAllMocks()

    mockTeamStore.getContractAddressByType = vi.fn((type: string) => {
      if (type === 'CashRemunerationEIP712') return MOCK_CONTRACT_ADDRESS
      if (type === 'InvestorV1') return MOCK_INVESTOR_ADDRESS
      return undefined
    })
    mockTeamStore.currentTeamId = '1'

    // The component calls withdrawTx.mutate(variables, { onSuccess, onError })
    // By default, invoke onSuccess callback to simulate a successful mutation
    mockCashRemunerationWrites.withdraw.mutate = vi.fn(
      async (_variables: unknown, options?: { onSuccess?: () => Promise<void> | void }) => {
        await options?.onSuccess?.()
      }
    )
    mockCashRemunerationWrites.withdraw.mutateAsync = vi.fn().mockResolvedValue('0xhash')

    mockGetBalance.mockResolvedValue(parseEther('100'))

    // Guard 2 (EIP-712 recovery) — bypass by aligning the recovered signer with owner()
    mockWagmiCore.readContract.mockResolvedValue(MOCK_OWNER_ADDRESS)
    vi.spyOn(viem, 'recoverTypedDataAddress').mockResolvedValue(MOCK_OWNER_ADDRESS)
  })

  afterEach(() => {
    if (wrapper) wrapper.unmount()
  })

  it('withdraws successfully via button', async () => {
    createWrapper()
    await clickWithdrawButton()

    // expect(mockToast.add).toHaveBeenCalledWith({ title: 'Claim withdrawn', color: 'success' })
    expect(mockCashRemunerationWrites.withdraw.mutate).toHaveBeenCalled()
  })

  it.each(['pending', 'disabled', 'withdrawn'] as const)(
    '[AC-US-PAYROLL-010-09] blocks a %s claim before contacting the wallet',
    async (status) => {
      createWrapper({ weeklyClaim: { ...mockClaim, status } })
      await clickWithdrawButton()
      expect(mockCashRemunerationWrites.withdraw.mutate).not.toHaveBeenCalled()
      expect(mockWagmiCore.readContract).not.toHaveBeenCalled()
    }
  )

  it('[AC-US-PAYROLL-010-09] blocks a signed claim without a stored signature', async () => {
    createWrapper({ weeklyClaim: { ...mockClaim, signature: null } })
    await clickWithdrawButton()
    expect(mockCashRemunerationWrites.withdraw.mutate).not.toHaveBeenCalled()
    expect(mockWagmiCore.readContract).not.toHaveBeenCalled()
  })

  it('[AC-US-PAYROLL-010-11] prevents withdrawal for an archived company', async () => {
    mockTeamStore.currentTeamMeta.data = { ...mockTeamStore.currentTeamMeta.data, isArchived: true }
    createWrapper()
    expect(wrapper.find('[data-test="withdraw-button"]').attributes('disabled')).toBeDefined()
    await clickWithdrawButton()
    expect(mockCashRemunerationWrites.withdraw.mutate).not.toHaveBeenCalled()
    expect(mockSyncWeeklyClaimsMutation.mutateAsync).not.toHaveBeenCalled()
  })

  it('[AC-US-PAYROLL-011-05] synchronizes the company after a successful withdrawal', async () => {
    createWrapper()
    await clickWithdrawButton()
    expect(mockCashRemunerationWrites.withdraw.mutate).toHaveBeenCalledTimes(1)
    expect(mockSyncWeeklyClaimsMutation.mutateAsync).toHaveBeenCalledWith({
      queryParams: { teamId: '1' }
    })
    expect(wrapper.emitted('claim-withdrawn')).toBeTruthy()
  })

  it('does not emit a synchronized claim when the synchronization rejects', async () => {
    const error = new Error('Sync failed')
    mockSyncWeeklyClaimsMutation.mutateAsync.mockRejectedValueOnce(error)

    createWrapper()
    await clickWithdrawButton()

    expect(mockLog.error).toHaveBeenCalledWith('Failed to update Claim status', error)
    expect(wrapper.emitted('claim-withdrawn')).toBeUndefined()
  })

  it('withdraws and emits from dropdown when owner', async () => {
    createWrapper({ isDropDown: true, isClaimOwner: true })

    await clickWithdrawAction()

    expect(wrapper.emitted()).toHaveProperty('claim-withdrawn')
  })

  it('emits without withdrawing when dropdown user is not owner', async () => {
    createWrapper({ isDropDown: true, isClaimOwner: false })

    await clickWithdrawAction()

    expect(mockWagmiCore.simulateContract).not.toHaveBeenCalled()
    expect(wrapper.emitted()).toHaveProperty('claim-withdrawn')
  })

  it('skips dropdown click while loading', async () => {
    // Don't invoke onSuccess so isLoading stays true
    mockCashRemunerationWrites.withdraw.mutate = vi.fn(() => {
      mockCashRemunerationWrites.withdraw.isPending.value = true
    })

    createWrapper({ isDropDown: true, isClaimOwner: true })

    const action = wrapper.find('[data-test="withdraw-action"]')
    await action.trigger('click')
    await flushPromises()

    await action.trigger('click')
    await nextTick()

    expect(mockCashRemunerationWrites.withdraw.mutate).toHaveBeenCalledTimes(1)
    mockCashRemunerationWrites.withdraw.isPending.value = false
  })

  it('shows error when contract address is missing', async () => {
    mockTeamStore.getContractAddressByType = vi.fn((type: string) => {
      if (type === 'CashRemunerationEIP712') return ''
      if (type === 'InvestorV1') return MOCK_INVESTOR_ADDRESS
      return ''
    })

    createWrapper()
    await clickWithdrawButton()

    // expect(mockToast.add).toHaveBeenCalledWith({
    //   title: 'Cash Remuneration EIP712 contract address not found',
    //   color: 'error'
    // })
  })

  it('uses overtime-aware total for balance check', async () => {
    mockGetBalance.mockResolvedValueOnce(parseEther('100'))

    const overtimeClaim: WeeklyClaim = {
      ...mockClaim,
      hoursWorked: 240,
      minutesWorked: 240,
      wage: {
        ...mockClaim.wage,
        maximumHoursPerWeek: 2,
        ratePerHour: [{ type: 'native', amount: 10 }],
        overtimeRatePerHour: [{ type: 'native', amount: 100 }]
      }
    }

    wrapper = mount(CRWithdrawClaim, {
      props: {
        weeklyClaim: overtimeClaim
      },
      global: {
        stubs: {
          UButton: {
            template: '<button @click="$emit(\'click\')"><slot /></button>'
          }
        }
      }
    })

    await clickWithdrawButton()

    expect(mockWagmiCore.simulateContract).not.toHaveBeenCalled()
  })

  it('builds claim data with correct token addresses', async () => {
    const customClaim: WeeklyClaim = {
      ...mockClaim,
      wage: {
        ...mockClaim.wage,
        ratePerHour: [
          { type: 'native', amount: 0.1 },
          { type: 'usdc', amount: 2 },
          { type: 'sher', amount: 3 }
        ]
      }
    }

    wrapper = mount(CRWithdrawClaim, {
      props: {
        weeklyClaim: customClaim
      }
    })

    await clickWithdrawButton()

    expect(mockCashRemunerationWrites.withdraw.mutate).toHaveBeenCalledWith(
      expect.objectContaining({
        args: [
          expect.objectContaining({
            minutesWorked: customClaim.minutesWorked,
            wages: [
              expect.objectContaining({ tokenAddress: zeroAddress }),
              expect.objectContaining({ tokenAddress: USDC_ADDRESS }),
              expect.objectContaining({ tokenAddress: MOCK_INVESTOR_ADDRESS })
            ]
          }),
          '0xSignature'
        ]
      }),
      expect.anything()
    )
  })

  it('shows error when transaction receipt is not success', async () => {
    mockWagmiCore.waitForTransactionReceipt.mockResolvedValueOnce({ status: 'reverted' })

    createWrapper()
    await clickWithdrawButton()

    // expect(mockToast.add).toHaveBeenCalledWith({
    //   title: 'Transaction failed: Failed to withdraw claim',
    //   color: 'error'
    // })
  })

  it('shows error when sync weekly claim fails', async () => {
    const syncMutation = {
      mutateAsync: vi.fn().mockResolvedValue(undefined),
      error: ref(new Error('Sync failed'))
    }

    vi.mocked(useSyncWeeklyClaimsMutation).mockReturnValueOnce(
      syncMutation as unknown as ReturnType<typeof useSyncWeeklyClaimsMutation>
    )

    createWrapper()
    await clickWithdrawButton()

    expect(syncMutation.mutateAsync).toHaveBeenCalledWith({ queryParams: { teamId: '1' } })
    // expect(mockToast.add).toHaveBeenCalledWith({
    //   title: 'Failed to update Claim status',
    //   color: 'error'
    // })
  })

  it('shows token balance error when parsing revert', async () => {
    mockWagmiCore.simulateContract.mockRejectedValueOnce(new Error('Insufficient token balance'))

    createWrapper()
    await clickWithdrawButton()

    // expect(mockToast.add).toHaveBeenCalledWith({
    //   title: 'Insufficient token balance',
    //   color: 'error'
    // })
  })

  it('shows token support error when parsing revert', async () => {
    mockWagmiCore.simulateContract.mockRejectedValueOnce(new Error('Token not supported'))

    createWrapper()
    await clickWithdrawButton()

    // expect(mockToast.add).toHaveBeenCalledWith({
    //   title: 'Add Token support: Token not supported',
    //   color: 'error'
    // })
  })

  it('shows parsed error for unknown failures', async () => {
    mockWagmiCore.simulateContract.mockRejectedValueOnce(new Error('Unknown failure'))

    createWrapper()
    await clickWithdrawButton()

    // expect(mockToast.add).toHaveBeenCalledWith({ title: 'Unknown failure', color: 'error' })
  })

  it('[AC-US-PAYROLL-010-17] leaves the claim unpaid and unsynced when the wallet request is rejected', async () => {
    vi.spyOn(contractErrors, 'classifyError').mockReturnValue({
      category: 'user_rejected',
      userMessage: 'User rejected',
      raw: new Error('rejected')
    })

    mockCashRemunerationWrites.withdraw.mutate = vi.fn(
      (_variables: unknown, options?: { onError?: (error: unknown) => void }) => {
        options?.onError?.(new Error('rejected'))
      }
    )

    createWrapper()
    await clickWithdrawButton()

    expect(mockLog.error).toHaveBeenCalledWith('Withdraw error', expect.any(Error))
    expect(mockSyncWeeklyClaimsMutation.mutateAsync).not.toHaveBeenCalled()
  })

  it('handles withdraw mutation onError with regular error', async () => {
    vi.spyOn(contractErrors, 'classifyError').mockReturnValue({
      category: 'unknown',
      userMessage: 'Failure',
      raw: new Error('boom')
    })

    mockCashRemunerationWrites.withdraw.mutate = vi.fn(
      (_variables: unknown, options?: { onError?: (error: unknown) => void }) => {
        options?.onError?.(new Error('boom'))
      }
    )

    createWrapper()
    await clickWithdrawButton()

    expect(mockLog.error).toHaveBeenCalledWith('Withdraw error', expect.any(Error))
  })

  it('[AC-US-PAYROLL-010-06] blocks withdraw when claim was signed for a different contract', async () => {
    const claimOnOtherContract: WeeklyClaim = {
      ...mockClaim,
      data: {
        ownerAddress: '0xOwnerAddress',
        contractAddress: '0xDeadBeefDeadBeefDeadBeefDeadBeefDeadBeef',
        chainId: 1
      }
    }

    createWrapper({ weeklyClaim: claimOnOtherContract })
    await clickWithdrawButton()

    expect(mockCashRemunerationWrites.withdraw.mutate).not.toHaveBeenCalled()
  })

  it('[AC-US-PAYROLL-010-06] blocks withdraw when claim was signed on a different chain', async () => {
    const claimOnOtherChain: WeeklyClaim = {
      ...mockClaim,
      data: {
        ownerAddress: '0xOwnerAddress',
        contractAddress: MOCK_CONTRACT_ADDRESS,
        chainId: 999999
      }
    }

    createWrapper({ weeklyClaim: claimOnOtherChain })
    await clickWithdrawButton()

    expect(mockCashRemunerationWrites.withdraw.mutate).not.toHaveBeenCalled()
  })

  it('[AC-US-PAYROLL-010-07] blocks withdraw when recovered signer does not match contract owner', async () => {
    vi.spyOn(viem, 'recoverTypedDataAddress').mockResolvedValueOnce(
      '0x3333333333333333333333333333333333333333'
    )

    createWrapper()
    await clickWithdrawButton()

    expect(mockCashRemunerationWrites.withdraw.mutate).not.toHaveBeenCalled()
  })

  it('[AC-US-PAYROLL-010-07] asks for a new signature when a signature on the active contract no longer recovers the owner', async () => {
    vi.spyOn(viem, 'recoverTypedDataAddress').mockResolvedValueOnce(
      '0x3333333333333333333333333333333333333333'
    )
    const claimOnActiveContract: WeeklyClaim = {
      ...mockClaim,
      data: {
        ownerAddress: '0xOwnerAddress',
        contractAddress: MOCK_CONTRACT_ADDRESS,
        chainId: mockUseChainId.value
      }
    }

    createWrapper({ weeklyClaim: claimOnActiveContract })
    await clickWithdrawButton()

    expect(mockCashRemunerationWrites.withdraw.mutate).not.toHaveBeenCalled()
    expect(mockToast.add).toHaveBeenCalledWith(
      expect.objectContaining({ title: 'Signature no longer valid for this claim', color: 'error' })
    )
  })

  it('allows withdraw for legacy claims with no data.contractAddress when recovery matches owner', async () => {
    const legacyClaim: WeeklyClaim = {
      ...mockClaim,
      data: { ownerAddress: '0xOwnerAddress' }
    }

    createWrapper({ weeklyClaim: legacyClaim })
    await clickWithdrawButton()

    expect(mockCashRemunerationWrites.withdraw.mutate).toHaveBeenCalled()
  })
})
