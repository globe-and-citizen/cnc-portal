import type { Address } from 'viem'
import type { BytesLike } from 'ethers'
import type { TokenOption } from '@/types'

// export interface BudgetLimit {
//   approvedAddress: string
//   budgetData: BudgetData[]
//   expiry: number
//   tokenAddress: string
// }

export interface BudgetLimit {
  amount: bigint | number
  frequencyType: number
  customFrequency: bigint | number
  startDate: number
  endDate: number
  tokenAddress: Address
  approvedAddress: Address
  signedAgainstContractAddress?: Address
  chainId?: number
}

export interface ExpenseData {
  data: BudgetLimit
  signature: BytesLike
}

export interface BudgetData {
  budgetType: number
  value: number
}

export interface ManyExpenseResponse {
  approvedAddress: string
  tokenAddress: string
  budgetData: BudgetData[]
  expiry: number
  signature: `0x${string}`
  name: string
  avatarUrl: string | null
}

export interface ManyExpenseWithBalances {
  approvedAddress: string
  tokenAddress: string
  budgetData: BudgetData[]
  expiry: number
  signature: `0x${string}`
  name: string
  avatarUrl: string | null
  balances: {
    0: string
    1: string
    2?: boolean
  }
  status?: 'disabled' | 'enabled' | 'expired'
}

export interface ExpenseResponse {
  balances: {
    0: string
    1: string
  } | null
  status: string
  sourceGeneration: 'current' | 'previous' | 'unknown'
  sourceEnforcesDisabled?: boolean | null
  deactivationRecordedButUnenforced?: boolean
  teamId: number
  id: number
  userAddress: string
  signature: string
  data: BudgetLimit
  /** Why the owner granted the approval; never shown in Accounting */
  memo?: string | null
  createdAt: Date
  updatedAt: Date
}

/** Fields consumed when spending an approval; historical read metadata may be absent. */
export type ExpenseApproval = Pick<ExpenseResponse, 'signature' | 'data' | 'status'> &
  Partial<Pick<ExpenseResponse, 'balances' | 'sourceGeneration' | 'sourceEnforcesDisabled'>>

export interface TransferData {
  address: {
    name: string
    address: string
  }
  token: TokenOption
  amount: string
}
