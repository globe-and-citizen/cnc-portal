import { BaseError, UserRejectedRequestError } from 'viem'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import {
  mockBankWrites,
  mockCashRemunerationWrites,
  mockExpenseAccountWrites,
  mockTeamStore,
  mockUserSession,
  mockWagmiCore,
  useQueryClientFn
} from '@/tests/mocks'
import { useTransfer, useTransferToken } from '@/composables/bank/writes'
import { SUPPORTED_TOKENS } from '@/constant'
import { buildCashOutPlan } from '../plan'
import { contractBalanceKeys } from '@/composables/useContractBalance'
import { useCashOutAll } from '../useCashOutAll'
import { useOwnerWithdrawAllToBank as useCashOwnerWithdrawAll } from '@/composables/cashRemuneration/writes'
import { useOwnerWithdrawAllToBank as useExpenseOwnerWithdrawAll } from '@/composables/expenseAccount/writes'

const BANK_ADDRESS = '0x1111111111111111111111111111111111111111'
const RECIPIENT = '0x00000000000000000000000000000000000000aa'
const LEGACY_BANK = '0x00000000000000000000000000000000000000b1'
const LEGACY_EXPENSE = '0x00000000000000000000000000000000000000b2'
const LEGACY_CASH_REM = '0x00000000000000000000000000000000000000b3'

const fullPlan = () => buildCashOutPlan({ cashRemuneration: 5, expense: 5, bank: 5 })

const nativeBalance = (value: bigint) => ({
  value,
  decimals: 18,
  formatted: '0',
  symbol: 'ETH'
})

describe('useCashOutAll', () => {
  const invalidateQueries = vi.fn().mockResolvedValue(undefined)

  beforeEach(() => {
    vi.clearAllMocks()
    invalidateQueries.mockClear()
    useQueryClientFn.mockReturnValue({
      invalidateQueries,
      getQueryData: vi.fn(),
      setQueryData: vi.fn(),
      removeQueries: vi.fn()
    })
    mockUserSession.address = RECIPIENT
    mockTeamStore.getContractAddressByType = vi.fn((type) =>
      type === 'Bank' ? BANK_ADDRESS : '0x2222222222222222222222222222222222222222'
    )
    mockCashRemunerationWrites.ownerWithdrawAllToBank.mutateAsync.mockResolvedValue(undefined)
    mockExpenseAccountWrites.ownerWithdrawAllToBank.mutateAsync.mockResolvedValue(undefined)
    mockBankWrites.transfer.mutateAsync.mockResolvedValue(undefined)
    mockBankWrites.transferToken.mutateAsync.mockResolvedValue(undefined)
    mockWagmiCore.getBalance.mockResolvedValue(nativeBalance(5n))
    mockWagmiCore.readContract.mockImplementation(
      (_config: unknown, parameters: { functionName?: string }) =>
        Promise.resolve(
          parameters.functionName === 'getSupportedTokens'
            ? SUPPORTED_TOKENS.filter((token) => token.id !== 'native')
                .slice(0, 2)
                .map((token) => token.address)
            : 1000n
        )
    )
  })

  it('[AC-US-ACCOUNTS-BANK-004-01] consolidates the source accounts before draining the Bank', async () => {
    const flow = useCashOutAll()
    await flow.start(fullPlan())

    expect(flow.steps.value.map((s) => s.status)).toEqual(['success', 'success', 'success'])
    expect(flow.isComplete.value).toBe(true)
    expect(flow.hasFailed.value).toBe(false)
    expect(mockCashRemunerationWrites.ownerWithdrawAllToBank.mutateAsync).toHaveBeenCalledWith({
      args: []
    })
    expect(mockExpenseAccountWrites.ownerWithdrawAllToBank.mutateAsync).toHaveBeenCalledWith({
      args: []
    })
    expect(invalidateQueries).toHaveBeenCalledTimes(1)
  })

  it('refreshes only contract balance and contract-read queries after a successful run', async () => {
    const flow = useCashOutAll()
    await flow.start(fullPlan())

    const filter = invalidateQueries.mock.calls[0]?.[0] as {
      predicate: (query: { queryKey: readonly unknown[] }) => boolean
    }

    expect(filter.predicate({ queryKey: contractBalanceKeys.all })).toBe(true)
    expect(filter.predicate({ queryKey: ['readContract', BANK_ADDRESS] })).toBe(true)
    expect(filter.predicate({ queryKey: ['unrelated-query'] })).toBe(false)
  })

  it('[AC-US-ACCOUNTS-BANK-004-01] forwards every held Bank asset to the connected owner', async () => {
    const flow = useCashOutAll()
    await flow.start(fullPlan())

    expect(mockBankWrites.transfer.mutateAsync).toHaveBeenCalledWith({ args: [RECIPIENT, 5n] })
    // Two supported ERC-20 tokens (USDC, USDCe), each with a positive balance.
    expect(mockBankWrites.transferToken.mutateAsync).toHaveBeenCalledTimes(2)
    expect(mockBankWrites.transferToken.mutateAsync).toHaveBeenCalledWith({
      args: [expect.any(String), RECIPIENT, 1000n]
    })
  })

  it('[AC-US-ACCOUNTS-BANK-004-04] skips Bank assets that have a zero balance', async () => {
    mockWagmiCore.getBalance.mockResolvedValue(nativeBalance(0n))
    mockWagmiCore.readContract.mockImplementation(
      (_config: unknown, parameters: { functionName?: string }) =>
        Promise.resolve(
          parameters.functionName === 'getSupportedTokens'
            ? SUPPORTED_TOKENS.filter((token) => token.id !== 'native')
                .slice(0, 2)
                .map((token) => token.address)
            : 0n
        )
    )

    const flow = useCashOutAll()
    await flow.start(fullPlan())

    expect(mockBankWrites.transfer.mutateAsync).not.toHaveBeenCalled()
    expect(mockBankWrites.transferToken.mutateAsync).not.toHaveBeenCalled()
    expect(flow.isComplete.value).toBe(true)
  })

  it('[AC-US-ACCOUNTS-BANK-004-06] stops on a failing step, marks it failed and leaves the rest pending', async () => {
    mockExpenseAccountWrites.ownerWithdrawAllToBank.mutateAsync.mockRejectedValueOnce(
      new Error('RPC node unavailable')
    )

    const flow = useCashOutAll()
    await flow.start(fullPlan())

    expect(flow.steps.value.map((s) => s.status)).toEqual(['success', 'failed', 'pending'])
    expect(flow.steps.value[1].error).toContain('RPC node unavailable')
    expect(mockBankWrites.transfer.mutateAsync).not.toHaveBeenCalled()
    expect(invalidateQueries).not.toHaveBeenCalled()
  })

  it('[AC-US-ACCOUNTS-BANK-004-07] shows a friendly message when the wallet rejects the request', async () => {
    mockCashRemunerationWrites.ownerWithdrawAllToBank.mutateAsync.mockRejectedValueOnce(
      new BaseError('rejected', { cause: new UserRejectedRequestError(new Error('rejected')) })
    )

    const flow = useCashOutAll()
    await flow.start(fullPlan())

    expect(flow.steps.value[0].status).toBe('failed')
    expect(flow.steps.value[0].error).toBe('You rejected the request.')
  })

  it('resumes from the failed step on retry and completes', async () => {
    mockExpenseAccountWrites.ownerWithdrawAllToBank.mutateAsync
      .mockRejectedValueOnce(new Error('RPC node unavailable'))
      .mockResolvedValueOnce(undefined)

    const flow = useCashOutAll()
    await flow.start(fullPlan())
    expect(flow.hasFailed.value).toBe(true)

    await flow.retry()

    expect(flow.steps.value.map((s) => s.status)).toEqual(['success', 'success', 'success'])
    expect(flow.isComplete.value).toBe(true)
    // Cash step is not re-run on retry — only expense (1 fail + 1 success) and bank.
    expect(mockCashRemunerationWrites.ownerWithdrawAllToBank.mutateAsync).toHaveBeenCalledTimes(1)
    expect(mockExpenseAccountWrites.ownerWithdrawAllToBank.mutateAsync).toHaveBeenCalledTimes(2)
  })

  it('[AC-US-ACCOUNTS-BANK-004-08] does nothing for an empty plan', async () => {
    const flow = useCashOutAll()
    await flow.start([])

    expect(flow.steps.value).toEqual([])
    expect(flow.isComplete.value).toBe(false)
    expect(invalidateQueries).not.toHaveBeenCalled()
  })

  it('reset clears the run state', async () => {
    const flow = useCashOutAll()
    await flow.start(fullPlan())
    flow.reset()

    expect(flow.steps.value).toEqual([])
    expect(flow.isRunning.value).toBe(false)

    await flow.start(fullPlan())

    expect(flow.isComplete.value).toBe(true)
  })

  describe('with an explicit generation and recipient', () => {
    const legacyFlow = () =>
      useCashOutAll({
        sources: {
          bank: LEGACY_BANK,
          expense: LEGACY_EXPENSE,
          cashRemuneration: LEGACY_CASH_REM
        },
        to: BANK_ADDRESS
      })

    it('points every contract write at the supplied generation', () => {
      legacyFlow()

      const addressOf = (mock: { mock: { calls: unknown[][] } }) => mock.mock.calls[0][0]
      expect(addressOf(vi.mocked(useCashOwnerWithdrawAll))).toBe(LEGACY_CASH_REM)
      expect(addressOf(vi.mocked(useExpenseOwnerWithdrawAll))).toBe(LEGACY_EXPENSE)
      // Bank writes resolve the address through a computed, so assert its value.
      expect(vi.mocked(useTransfer).mock.calls[0][0]).toHaveProperty('value', LEGACY_BANK)
      expect(vi.mocked(useTransferToken).mock.calls[0][0]).toHaveProperty('value', LEGACY_BANK)
    })

    it('[AC-US-ACCOUNTS-BANK-004-02] forwards a historic Bank generation to the current Bank', async () => {
      await legacyFlow().start(fullPlan())

      expect(mockWagmiCore.getBalance).toHaveBeenCalledWith(expect.anything(), {
        address: LEGACY_BANK
      })
      expect(mockWagmiCore.readContract).toHaveBeenCalledWith(
        expect.anything(),
        expect.objectContaining({ functionName: 'balanceOf', args: [LEGACY_BANK] })
      )
      expect(mockBankWrites.transfer.mutateAsync).toHaveBeenCalledWith({
        args: [BANK_ADDRESS, 5n]
      })
      expect(mockBankWrites.transferToken.mutateAsync).toHaveBeenCalledWith({
        args: [expect.any(String), BANK_ADDRESS, 1000n]
      })
    })

    it('never touches the current generation or the connected wallet', async () => {
      await legacyFlow().start(fullPlan())

      expect(mockWagmiCore.getBalance).not.toHaveBeenCalledWith(expect.anything(), {
        address: BANK_ADDRESS
      })
      expect(mockBankWrites.transfer.mutateAsync).not.toHaveBeenCalledWith({
        args: [RECIPIENT, 5n]
      })
    })
  })
})
