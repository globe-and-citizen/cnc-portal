import type { Abi, Address } from 'viem'
import { type Ref, computed, ref } from 'vue'
import {
  bankAbi,
  cashRemunerationEip712Abi,
  electionsAbi,
  expenseAccountEip712Abi,
  fixedReturnAbi,
  investorAbi,
  safeDepositRouterAbi
} from '@/artifacts/abi/generated'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { mockInvalidateQueries, mockTeamStore, useQueryClientFn } from '@/tests/mocks'

import { useFixedReturnAddress } from '@/composables/fixedReturn/reads'

interface WriteOptions {
  contractAddress: Ref<string | undefined>
  abi: Abi
  functionName: string
  config?: { invalidateContractReads?: boolean }
  onSuccess?: () => Promise<void>
}

const { register } = vi.hoisted(() => ({ register: vi.fn<(options: WriteOptions) => void>() }))
vi.mock('@/composables/contracts/useContractWritesV3', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../useContractWritesV3')>()),
  useContractWritesV3: register
}))

const fixedReturn = await vi.importActual<typeof import('../../fixedReturn/writes')>(
  '../../fixedReturn/writes'
)
const bank = await vi.importActual<typeof import('../../bank/writes')>('../../bank/writes')
const cash = await vi.importActual<typeof import('../../cashRemuneration/writes')>(
  '../../cashRemuneration/writes'
)
const expense = await vi.importActual<typeof import('../../expenseAccount/writes')>(
  '../../expenseAccount/writes'
)
const elections =
  await vi.importActual<typeof import('../../elections/writes')>('../../elections/writes')
const investor =
  await vi.importActual<typeof import('../../investor/writes')>('../../investor/writes')
const router = await vi.importActual<typeof import('../../safeDepositRouter/writes')>(
  '../../safeDepositRouter/writes'
)

const current = '0x1111111111111111111111111111111111111111'
const archived = '0x2222222222222222222222222222222222222222'
const investorAddress = '0x3333333333333333333333333333333333333333'

describe('team contract writes', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    useQueryClientFn.mockReturnValue({
      invalidateQueries: mockInvalidateQueries,
      refetchQueries: vi.fn(),
      getQueryData: vi.fn(),
      setQueryData: vi.fn(),
      removeQueries: vi.fn()
    })
  })

  it.each([
    ['createLendingOffer', fixedReturn.useFixedReturnCreateLendingOffer],
    ['lendFunds', fixedReturn.useFixedReturnLendFunds],
    ['refundLenders', fixedReturn.useFixedReturnRefundLenders],
    ['acceptPartialFunding', fixedReturn.useFixedReturnAcceptPartialFunding],
    ['addTokenSupport', fixedReturn.useFixedReturnAddTokenSupport],
    ['removeTokenSupport', fixedReturn.useFixedReturnRemoveTokenSupport]
  ] as const)('routes %s to the active FixedReturn deployment', (name, write) => {
    const deployment = ref<string>()
    vi.mocked(useFixedReturnAddress).mockReturnValueOnce(computed(() => deployment.value))
    write()
    const [options] = register.mock.lastCall!
    expect(options.functionName).toBe(name)
    expect(options.abi).toBe(fixedReturnAbi)
    expect(options.contractAddress.value).toBeUndefined()
    deployment.value = current
    expect(options.contractAddress.value).toBe(current)
  })
  it.each([
    ['Bank', 'depositToken', bank.useDepositToken, bankAbi],
    ['Bank', 'distributeNativeDividends', bank.useDistributeNativeDividends, bankAbi],
    ['Bank', 'distributeTokenDividends', bank.useDistributeTokenDividends, bankAbi],
    ['Bank', 'fundFixedReturnRepayment', bank.useFundFixedReturnRepayment, bankAbi],
    ['CashRemunerationEIP712', 'withdraw', cash.useWithdraw, cashRemunerationEip712Abi],
    ['CashRemunerationEIP712', 'enableClaim', cash.useEnableClaim, cashRemunerationEip712Abi],
    ['CashRemunerationEIP712', 'disableClaim', cash.useDisableClaim, cashRemunerationEip712Abi],
    ['Elections', 'createElection', elections.useElectionsCreateElection, electionsAbi],
    ['Investor', 'individualMint', investor.useIndividualMint, investorAbi],
    ['Investor', 'distributeMint', investor.useDistributeMint, investorAbi],
    ['SafeDepositRouter', 'enableDeposits', router.useEnableDeposits, safeDepositRouterAbi],
    ['SafeDepositRouter', 'disableDeposits', router.useDisableDeposits, safeDepositRouterAbi],
    ['SafeDepositRouter', 'renounceOwnership', router.useRenounceOwnership, safeDepositRouterAbi],
    ['SafeDepositRouter', 'transferOwnership', router.useTransferOwnership, safeDepositRouterAbi],
    ['SafeDepositRouter', 'setSafeAddress', router.useSetSafeAddress, safeDepositRouterAbi],
    ['SafeDepositRouter', 'setMultiplier', router.useSetMultiplier, safeDepositRouterAbi],
    ['SafeDepositRouter', 'addTokenSupport', router.useAddTokenSupport, safeDepositRouterAbi],
    ['SafeDepositRouter', 'removeTokenSupport', router.useRemoveTokenSupport, safeDepositRouterAbi]
  ] as const)('targets the active %s deployment for %s', (type, name, write, abi) => {
    mockTeamStore.getContractAddressByType.mockImplementation((requested) =>
      requested === type ? current : ''
    )
    write()
    const [options] = register.mock.lastCall!
    expect(options.functionName).toBe(name)
    expect(options.abi).toBe(abi)
    expect(options.contractAddress.value).toBe(current)
  })

  it.each([
    ['Bank', 'transfer', bank.useTransfer, bankAbi],
    ['Bank', 'transferToken', bank.useTransferToken, bankAbi],
    [
      'CashRemunerationEIP712',
      'ownerWithdrawAllToBank',
      cash.useOwnerWithdrawAllToBank,
      cashRemunerationEip712Abi
    ],
    [
      'ExpenseAccountEIP712',
      'ownerWithdrawAllToBank',
      expense.useOwnerWithdrawAllToBank,
      expenseAccountEip712Abi
    ],
    [
      'ExpenseAccountEIP712',
      'transfer',
      expense.useExpenseAccountTransfer,
      expenseAccountEip712Abi
    ],
    [
      'ExpenseAccountEIP712',
      'activateApproval',
      expense.useExpenseAccountActivateApproval,
      expenseAccountEip712Abi
    ],
    [
      'ExpenseAccountEIP712',
      'deactivateApproval',
      expense.useExpenseAccountDeactivateApproval,
      expenseAccountEip712Abi
    ]
  ] as const)('accepts an archived %s deployment for %s', (type, name, write, abi) => {
    mockTeamStore.getContractAddressByType.mockImplementation((requested) =>
      requested === type ? current : ''
    )
    const generation = ref<Address>()
    write(generation)
    const [options] = register.mock.lastCall!
    expect(options.functionName).toBe(name)
    expect(options.abi).toBe(abi)
    expect(options.contractAddress.value).toBe(current)
    generation.value = archived
    expect(options.contractAddress.value).toBe(archived)
  })

  it.each([
    ['grantRole', investor.useGrantInvestorRole],
    ['revokeRole', investor.useRevokeInvestorRole]
  ] as const)(
    'refreshes the permission list after %s on the current Investor contract',
    async (name, write) => {
      mockTeamStore.getContractAddressByType.mockImplementation((type) =>
        type === 'Investor' ? investorAddress : ''
      )
      write()
      const [options] = register.mock.lastCall!
      expect(options.functionName).toBe(name)
      expect(options.contractAddress.value).toBe(investorAddress)
      await options.onSuccess!()
      expect(mockInvalidateQueries).toHaveBeenCalledWith({ queryKey: ['investor-permissions'] })
    }
  )

  it('invalidates only the affected Investor reads after a share-minting deposit', async () => {
    mockTeamStore.getContractAddressByType.mockImplementation((type) =>
      type === 'SafeDepositRouter' ? current : ''
    )
    mockTeamStore.getInvestorAddress.mockReturnValue('')
    router.useDeposit()
    const [options] = register.mock.lastCall!
    expect(options.functionName).toBe('deposit')
    expect(options.contractAddress.value).toBe(current)
    await options.onSuccess!()
    expect(mockInvalidateQueries).not.toHaveBeenCalled()

    mockTeamStore.getInvestorAddress.mockReturnValue(investorAddress)
    await options.onSuccess!()
    const { predicate } = mockInvalidateQueries.mock.lastCall![0]
    expect(predicate({ queryKey: ['readContract', { address: investorAddress }] })).toBe(true)
    expect(predicate({ queryKey: ['readContract', { address: current }] })).toBe(false)
    expect(predicate({ queryKey: ['readContract'] })).toBe(false)
    expect(predicate({ queryKey: ['balance', { address: investorAddress }] })).toBe(false)
  })

  it('refreshes past elections and the affected board after publication', async () => {
    mockTeamStore.getContractAddressByType.mockImplementation((type) =>
      type === 'Elections' ? current : ''
    )
    elections.useElectionsPublishResults()
    const [options] = register.mock.lastCall!
    expect(options.functionName).toBe('publishResults')
    expect(options.contractAddress.value).toBe(current)
    await options.onSuccess!()
    expect(mockInvalidateQueries.mock.calls).toEqual([[{ queryKey: ['pastElections'] }]])
    mockTeamStore.getContractAddressByType.mockImplementation((type) =>
      type === 'BoardOfDirectors' ? archived : current
    )
    await options.onSuccess!()
    const { predicate } = mockInvalidateQueries.mock.lastCall![0]
    expect(predicate({ queryKey: ['readContract', { address: archived }] })).toBe(true)
    expect(predicate({ queryKey: ['readContract', { address: current }] })).toBe(false)
  })

  it('limits post-vote refreshes to the ballot and leaves immutable election metadata cached', async () => {
    mockTeamStore.getContractAddressByType.mockReturnValue('')
    elections.useElectionsCastVote()
    const [options] = register.mock.lastCall!
    expect(options.functionName).toBe('castVote')
    expect(options.config?.invalidateContractReads).toBe(false)
    await options.onSuccess!()
    expect(mockInvalidateQueries).not.toHaveBeenCalled()
    mockTeamStore.getContractAddressByType.mockReturnValue(current)
    await options.onSuccess!()
    const { predicate } = mockInvalidateQueries.mock.lastCall![0]
    expect(predicate({ queryKey: ['electionCandidateVoteCounts', { address: current }] })).toBe(
      true
    )
    expect(
      predicate({ queryKey: ['readContract', { address: current, functionName: 'getVoteCount' }] })
    ).toBe(true)
    expect(
      predicate({ queryKey: ['readContract', { address: current, functionName: 'getElection' }] })
    ).toBe(false)
  })
})
