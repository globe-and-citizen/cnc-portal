import type {
  BudgetLimit,
  ExpenseApproval,
  ExpenseResponse,
  TokenBalance,
  TokenOption,
  TransferData
} from '@/types'
import type { TokenId } from '@/constant'
import { parseUnits } from 'viem'
import { productExpenseToken } from './tokenPolicy'

/**
 * EIP-712 struct definition of a budget limit. Must stay byte-for-byte in step
 * with `BudgetLimit` in `ExpenseAccountEIP712.sol` — the field order is part of
 * the type hash, so reordering here silently breaks signature recovery.
 */
export const budgetLimitTypes = {
  BudgetLimit: [
    { name: 'amount', type: 'uint256' },
    { name: 'frequencyType', type: 'uint8' },
    { name: 'customFrequency', type: 'uint256' },
    { name: 'startDate', type: 'uint256' },
    { name: 'endDate', type: 'uint256' },
    { name: 'tokenAddress', type: 'address' },
    { name: 'approvedAddress', type: 'address' }
  ]
} as const

/** A budget limit in the selected product token's actual smallest units. */
export const buildContractBudgetLimit = (budgetLimit: BudgetLimit) => {
  const token = productExpenseToken(budgetLimit.tokenAddress)
  if (!token) throw new Error('Unsupported Expense Account token')

  return {
    amount: parseUnits(String(budgetLimit.amount), token.decimals),
    frequencyType: Number(budgetLimit.frequencyType),
    customFrequency: BigInt(Number(budgetLimit.customFrequency)),
    startDate: BigInt(Number(budgetLimit.startDate)),
    endDate: BigInt(Number(budgetLimit.endDate)),
    tokenAddress: budgetLimit.tokenAddress,
    approvedAddress: budgetLimit.approvedAddress
  }
}

// Frequency types mapping
export const frequencyTypes = [
  { value: 0, label: 'One Time' },
  { value: 1, label: 'Daily' },
  { value: 2, label: 'Weekly' },
  { value: 3, label: 'Monthly' },
  { value: 4, label: 'Custom' }
]

export const getFrequencyType = (frequencyType: number) => {
  const frequency = frequencyTypes.find((f) => f.value === frequencyType)
  return frequency ? frequency.label : 'Unknown'
}

export const getCustomFrequency = (customFrequency: number) => {
  if (customFrequency <= 0) return 'N/A'
  const days = Math.floor(customFrequency / (24 * 60 * 60))
  return `${days} day(s)`
}

export const getCurrentUserExpenses = (expenses: ExpenseResponse[], userAddress: string) => {
  if (!expenses || !userAddress || !Array.isArray(expenses)) return []
  return expenses.filter((expense) => expense.data.approvedAddress === userAddress)
}

export const getTokens = (
  expenses: Pick<ExpenseApproval, 'signature' | 'data' | 'balances'>[],
  signature: string,
  balances: TokenBalance[]
): TokenOption[] => {
  const expense = expenses.find((item) => item.signature === signature)
  if (!expense) return []

  const tokenAddress = expense.data.tokenAddress
  const token = productExpenseToken(tokenAddress ?? '')
  if (!token) return []
  const tokenId = token.id
  const holding = findToken(tokenId, balances)
  const balance = holding?.amount

  const spendableBalance = getRemainingExpenseBalance(expense, balance ?? 0)

  return holding && !isNaN(Number(balance))
    ? [
        {
          symbol: token.symbol,
          balance: Number(balance),
          spendableBalance: spendableBalance,
          tokenId,
          price: holding.price.local.value,
          code: holding.token.code
        }
      ]
    : []
}

const findToken = (tokenId: TokenId, balances: TokenBalance[]) => {
  return balances.find((balance) => balance.token.id === tokenId)
}

/**
 * Calculate remaining spendable balance for an expense.
 *
 * The cap is whichever runs out first: the budget the owner approved, or what
 * the contract actually holds — an ERC-20 transfer pays from the contract's own
 * balance, so a funded budget on an empty contract is not spendable.
 *
 * @param expense The expense row data
 * @param contractBalance Contract holdings of the expense's token
 * @returns The remaining balance that can be spent, never negative
 */
const getRemainingExpenseBalance = (
  expense: Pick<ExpenseApproval, 'data' | 'balances'>,
  contractBalance: number
): number => {
  // Both are 0 on a never-used expense, and `balances` is absent on rows the
  // backend short-circuits. Truthiness checks here read those as "no budget"
  // and collapse the whole approval to 0 — coerce instead.
  const maxAmount = Number(expense.data?.amount ?? 0)
  const amountTransferred = Number(expense.balances?.[1] ?? 0)

  const remainingBudget =
    Number.isFinite(maxAmount) && Number.isFinite(amountTransferred)
      ? Math.max(maxAmount - amountTransferred, 0)
      : 0

  return Math.min(contractBalance, remainingBudget)
}

/** An empty Spend form: no recipient, no amount, USDC selected. */
export const createDefaultTransferData = (): TransferData => ({
  address: { name: '', address: '' },
  token: {
    symbol: '',
    balance: 0,
    tokenId: 'usdc' as TokenId,
    price: 0,
    code: 'USD',
    spendableBalance: 0
  },
  amount: '0'
})
