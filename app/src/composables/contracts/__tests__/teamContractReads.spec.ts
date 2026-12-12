import { type Address, erc20Abi } from 'viem'
import { type MaybeRef, ref, unref } from 'vue'
import {
  bankAbi,
  cashRemunerationEip712Abi,
  expenseAccountEip712Abi,
  investorAbi,
  safeDepositRouterAbi
} from '@/artifacts/abi/generated'
import { describe, expect, it, vi } from 'vitest'
import { mockTeamStore } from '@/tests/mocks'
import { useReadContract } from '@wagmi/vue'

const bank = await vi.importActual<typeof import('../../bank/reads')>('../../bank/reads')
const cash = await vi.importActual<typeof import('../../cashRemuneration/reads')>(
  '../../cashRemuneration/reads'
)
const expense = await vi.importActual<typeof import('../../expenseAccount/reads')>(
  '../../expenseAccount/reads'
)
const investor =
  await vi.importActual<typeof import('../../investor/reads')>('../../investor/reads')
const router = await vi.importActual<typeof import('../../safeDepositRouter/reads')>(
  '../../safeDepositRouter/reads'
)
const token = await vi.importActual<typeof import('../../erc20/reads')>('../../erc20/reads')

const active = '0x1111111111111111111111111111111111111111'
const archived = '0x2222222222222222222222222222222222222222'

function latestRead() {
  return vi.mocked(useReadContract).mock.lastCall![0] as {
    address: MaybeRef<string | undefined>
    args?: MaybeRef<string>[]
    abi: readonly unknown[]
    functionName: string
    query: { enabled: MaybeRef<boolean>; refetchInterval?: number }
  }
}

describe('team contract reads', () => {
  const readers = [
    ['CashRemunerationEIP712', 'owner', cash.useCashRemunerationOwner, cashRemunerationEip712Abi],
    ['ExpenseAccountEIP712', 'owner', expense.useExpenseAccountOwner, expenseAccountEip712Abi],
    [
      'ExpenseAccountEIP712',
      'getSupportedTokens',
      expense.useExpenseAccountSupportedTokens,
      expenseAccountEip712Abi
    ],
    [
      'SafeDepositRouter',
      'getSafeAddress',
      router.useSafeDepositRouterSafeAddress,
      safeDepositRouterAbi
    ],
    [
      'SafeDepositRouter',
      'getMultiplier',
      router.useSafeDepositRouterMultiplier,
      safeDepositRouterAbi
    ],
    [
      'SafeDepositRouter',
      'getDepositsEnabled',
      router.useSafeDepositRouterDepositsEnabled,
      safeDepositRouterAbi
    ],
    ['SafeDepositRouter', 'owner', router.useSafeDepositRouterOwner, safeDepositRouterAbi],
    ['SafeDepositRouter', 'paused', router.useSafeDepositRouterPaused, safeDepositRouterAbi],
    ['Investor', 'name', investor.useInvestorName, investorAbi],
    ['Investor', 'symbol', investor.useInvestorSymbol, investorAbi],
    ['Investor', 'totalSupply', investor.useInvestorTotalSupply, investorAbi],
    ['Investor', 'owner', investor.useInvestorOwner, investorAbi],
    ['Investor', 'getShareholders', investor.useInvestorShareholders, investorAbi],
    ['Investor', 'getMigrationRoot', investor.useInvestorMigrationRoot, investorAbi],
    ['Investor', 'isMigrationComplete', investor.useInvestorMigrationComplete, investorAbi]
  ] as const

  it.each(readers)(
    'reads %s.%s only when the team has a valid deployment',
    (type, name, read, abi) => {
      for (const address of [undefined, 'invalid', active]) {
        mockTeamStore.getContractAddressByType.mockImplementation((requested) =>
          requested === type ? address : undefined
        )
        read()
        const query = latestRead()
        expect(query.functionName).toBe(name)
        expect(query.abi).toBe(abi)
        expect(unref(query.address)).toBe(address)
        expect(unref(query.query.enabled)).toBe(address === active)
      }
    }
  )

  it.each([
    ['owner', bank.useBankOwner],
    ['paused', bank.useBankPaused]
  ] as const)(
    'uses the selected Officer generation for Bank.%s, falling back to the current Bank',
    (name, read) => {
      const selected = ref<Address>()
      mockTeamStore.getContractAddressByType.mockImplementation((type) =>
        type === 'Bank' ? active : undefined
      )
      read(selected)
      const query = latestRead()
      expect(query.abi).toBe(bankAbi)
      expect(query.functionName).toBe(name)
      expect(unref(query.address)).toBe(active)
      selected.value = archived
      expect(unref(query.address)).toBe(archived)
      expect(unref(query.query.enabled)).toBe(true)
      selected.value = '0x0'
      expect(unref(query.query.enabled)).toBe(false)
    }
  )

  it('refreshes the Investor balance target when the connected account changes', () => {
    const account = ref<Address>('0x0')
    mockTeamStore.getInvestorAddress.mockReturnValue(active)
    investor.useInvestorBalanceOf(account)
    const query = latestRead()
    expect(query.functionName).toBe('balanceOf')
    expect(unref(query.query.enabled)).toBe(false)
    account.value = archived
    expect(unref(query.address)).toBe(active)
    expect(query.args?.map(unref)).toEqual([archived])
    expect(unref(query.query.enabled)).toBe(true)
  })

  it('uses distinct account and spender arguments for token balances and allowances', () => {
    const contract = ref<Address>('0x0')
    const account = ref<Address>(active)
    const spender = ref<Address>(archived)
    token.useErc20BalanceOf(contract, account)
    const balance = latestRead()
    token.useErc20Allowance(contract, account, spender)
    const allowance = latestRead()
    expect(unref(balance.query.enabled)).toBe(false)
    expect(unref(allowance.query.enabled)).toBe(false)
    contract.value = '0x3333333333333333333333333333333333333333'
    expect(balance.abi).toBe(erc20Abi)
    expect(balance.functionName).toBe('balanceOf')
    expect(unref(balance.address)).toBe(contract.value)
    expect(balance.args?.map(unref)).toEqual([active])
    expect(unref(balance.query.enabled)).toBe(true)
    expect(allowance.abi).toBe(erc20Abi)
    expect(allowance.functionName).toBe('allowance')
    expect(unref(allowance.address)).toBe(contract.value)
    expect(allowance.args?.map(unref)).toEqual([active, archived])
    expect(unref(allowance.query.enabled)).toBe(true)
    expect(allowance.query.refetchInterval).toBe(300000)
  })
})
