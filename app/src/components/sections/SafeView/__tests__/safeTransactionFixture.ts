import type { Address } from 'viem'
import type { SafeTransaction } from '@/types/safe'

export const safeAddress = '0x2222222222222222222222222222222222222222' as Address
export const ownerAddress = '0x1111111111111111111111111111111111111111' as Address

export const makeTransaction = (overrides: Partial<SafeTransaction> = {}): SafeTransaction => ({
  safe: safeAddress,
  to: '0x3333333333333333333333333333333333333333',
  value: '0',
  operation: 0,
  safeTxGas: '0',
  baseGas: '0',
  gasPrice: '0',
  gasToken: '0x0000000000000000000000000000000000000000',
  nonce: 4,
  executionDate: null,
  submissionDate: '2026-08-24T10:00:00Z',
  modified: '2026-08-24T10:00:00Z',
  blockNumber: null,
  transactionHash: null,
  safeTxHash: '0xfirst',
  executor: null,
  isExecuted: false,
  isSuccessful: null,
  confirmationsRequired: 2,
  confirmations: [],
  ...overrides
})
