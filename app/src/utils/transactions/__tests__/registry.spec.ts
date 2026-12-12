import { describe, expect, it } from 'vitest'
import {
  getTransactionCounterparty,
  getTransactionTypeColor,
  getTransactionTypeLabel
} from '../registry'

describe('transaction history labels', () => {
  it.each([
    ['deposit', 'From', 'sender'],
    ['withdraw', 'To', 'recipient'],
    ['dividendDistributed', 'Shareholders', null],
    ['refundsDistributed', 'Lenders', null],
    ['repaymentDistributed', 'Lenders', null],
    ['wageClaimEnabled', '—', null]
  ] as const)('identifies the counterparty for %s', (type, label, address) => {
    expect(getTransactionCounterparty({ type, from: 'sender', to: 'recipient' })).toEqual({
      label,
      address
    })
  })

  it('distinguishes failed payments and names an unrecognised event using its words', () => {
    expect(getTransactionTypeColor('dividendPaymentFailed')).toBe('error')
    expect(getTransactionTypeLabel('dividendPaymentFailed')).toBe('Payment failed')
    expect(getTransactionTypeLabel('customEvent')).toBe('Custom Event')
  })
})
