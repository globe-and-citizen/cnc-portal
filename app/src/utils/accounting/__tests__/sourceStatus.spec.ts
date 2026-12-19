import {
  accountingEventSource,
  accountingQuerySource,
  availabilityOf,
  eventPartialReason
} from '../sourceStatus'
import { describe, expect, it } from 'vitest'

describe('accounting evidence availability', () => {
  it.each(['loading', 'isLoading', 'isPending'] as const)(
    'recognizes the %s loading flag before errors',
    (flag) => {
      const source = accountingQuerySource('token-rates', 'Prices', () => true, {
        [flag]: { value: true },
        error: { value: new Error('stale error') }
      })
      expect(availabilityOf(source).state).toBe('loading')
    }
  )

  it('distinguishes missing targets, failed required reads and partial optional reads', () => {
    expect(
      availabilityOf(accountingEventSource('bank-events', 'Bank', { value: [] }, {})).state
    ).toBe('not-applicable')
    for (const fatal of [false, true]) {
      const source = accountingQuerySource(
        'bank-events',
        'Bank',
        () => true,
        { error: { value: true } },
        { fatal }
      )
      expect(availabilityOf(source)).toMatchObject({
        state: fatal ? 'failed' : 'partial',
        reason: 'Bank could not be loaded.'
      })
    }
  })

  it('counts and describes event gaps across both feeds', () => {
    expect(eventPartialReason({})).toBeUndefined()
    expect(eventPartialReason({ data: { value: undefined } })).toBeUndefined()
    const gaps = [{ address: 'bank' }]
    const timestampGaps = [{ transactionHash: null, blockNumber: 3n }]
    expect(eventPartialReason({ data: { value: { gaps, timestampGaps: [] } } })).toBe(
      '1 event evidence gap detected.'
    )
    const reason = eventPartialReason({ data: { value: { gaps, timestampGaps } } })
    expect(reason).toBe('2 event evidence gaps detected.')
    const source = accountingQuerySource(
      'bank-events',
      'Bank',
      () => true,
      {},
      { partialReason: () => reason }
    )
    expect(availabilityOf(source)).toMatchObject({ state: 'partial', reason })
  })
})
