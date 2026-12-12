import { describe, expect, it } from 'vitest'
import {
  getInitialTokenSupportSummary,
  getTransactionSummary,
  getUniqueSummary,
  parseBigIntOrZero
} from '../history'
import { zeroAddress } from 'viem'

describe('transaction event summaries', () => {
  it('preserves exact ledger integers and uses zero for an invalid amount', () => {
    expect(parseBigIntOrZero('9007199254740993')).toBe(9007199254740993n)
    expect(parseBigIntOrZero('pending')).toBe(0n)
  })
  it.each([
    ['deposit', 'From Alice', 'Deposited 5 USDC', 'Deposit'],
    ['tokenDeposit', 'From Alice', 'Token deposit · 5 USDC', 'Token deposit'],
    ['transfer', 'Native — to Bob', 'Transfer · 5 USDC', 'Transfer'],
    ['tokenTransfer', 'USDC — to Bob', 'Token transfer · 5 USDC', 'Token transfer'],
    ['withdraw', 'Withdrawal to Bob', 'Withdrawal · 5 USDC', 'Withdrawal'],
    ['withdrawToken', 'Token withdrawal to Bob', 'Token withdrawal · 5 USDC', 'Token withdrawal'],
    [
      'ownerTreasuryWithdrawNative',
      'Treasury withdrawal to Bob',
      'Treasury withdrawal · 5 USDC',
      'Treasury withdrawal'
    ],
    [
      'ownerTreasuryWithdrawToken',
      'Treasury token withdrawal to Bob',
      'Treasury token withdrawal · 5 USDC',
      'Treasury token withdrawal'
    ],
    ['feePaid', 'Fee to Bob', 'Fee · 5 USDC', 'Fee paid'],
    ['rawTokenIn', 'From Alice', 'Received 5 USDC', 'Token received'],
    ['rawTokenOut', 'Sent to Bob', 'Sent 5 USDC', 'Token sent'],
    ['fundsLent', 'Lent by Alice', 'Lent 5 USDC', 'Funds lent'],
    ['lenderRepaid', 'Repaid to Bob', 'Repaid 5 USDC', 'Lender repaid'],
    ['principalRefunded', 'Refunded to Bob', 'Refunded 5 USDC', 'Principal refunded']
  ])(
    'prioritizes known parties and falls back to amount or status for %s',
    (type, named, priced, fallback) => {
      const tx = { type, amount: '5', token: 'USDC' }
      expect(getTransactionSummary(tx, { fromName: 'Alice', toName: 'Bob' })).toBe(named)
      expect(getTransactionSummary(tx)).toBe(priced)
      expect(getTransactionSummary({ ...tx, token: '-' })).toBe(fallback)
    }
  )
  it.each([
    ['mint', 'Minted 5 USDC', 'Shares minted'],
    ['safeDeposit', 'Safe deposit · 5 USDC', 'Safe deposit'],
    ['rawTokenInternal', 'Internal · 5 USDC', 'Internal transfer'],
    ['dividendDistribution', 'Dividend triggered · 5 USDC', 'Dividend triggered'],
    ['dividendDistributed', 'Distributed 5 USDC', 'Dividend distributed'],
    ['dividendPaid', 'Paid 5 USDC', 'Dividend paid'],
    ['dividendPaymentFailed', 'Payment failed · 5 USDC', 'Payment failed'],
    ['lendingOfferCreated', 'Round opened · target 5 USDC', 'Round opened'],
    ['partialFundingAccepted', 'Partial funding accepted · 5 USDC', 'Partial funding accepted'],
    ['refundsDistributed', 'Refunds distributed · 5 USDC', 'Refunds distributed'],
    ['repaymentDistributed', 'Repayment distributed · 5 USDC', 'Repayment distributed'],
    ['safeMultiplierUpdated', 'Multiplier → 5USDC', 'Multiplier updated']
  ])('shows the available amount in %s', (type, positive, empty) => {
    expect(getTransactionSummary({ type, amount: 5, token: 'USDC' })).toBe(positive)
    expect(getTransactionSummary({ type, amount: 0, token: 'USDC' })).toBe(empty)
  })
  it('labels credit round transitions and suppresses redundant summaries', () => {
    expect(getTransactionSummary({ type: 'lendingOfferFunded', amount: 0, token: '-' })).toBe(
      'Round fully funded'
    )
    expect(getTransactionSummary({ type: 'lendingOfferRefundable', amount: 0, token: '-' })).toBe(
      'Round marked refundable'
    )
    expect(getUniqueSummary({ type: 'unknown', amount: 0, token: '-' })).toBeNull()
    expect(getUniqueSummary({ type: 'transfer', amount: 0, token: '-' })).toBeNull()
    expect(getUniqueSummary({ type: 'fundsLent', amount: 8, token: 'USDC' })).toBe('Lent 8 USDC')
  })
  it('counts supported tokens only for the initial ownership transfer', () => {
    const a = { type: 'ownershipTransferred', from: zeroAddress }
    const child = { type: 'tokenSupportAdded' }
    expect(getInitialTokenSupportSummary(a)).toBe('')
    expect(getInitialTokenSupportSummary({ ...a, type: 'deposit', subRows: [child] })).toBe('')
    expect(getInitialTokenSupportSummary({ ...a, from: '0x1', subRows: [child] })).toBe('')
    expect(getInitialTokenSupportSummary({ ...a, subRows: [{ type: 'feePaid' }, child] })).toBe(
      '1 token supported'
    )
    expect(getInitialTokenSupportSummary({ ...a, subRows: [child, child] })).toBe(
      '2 tokens supported'
    )
  })
})
