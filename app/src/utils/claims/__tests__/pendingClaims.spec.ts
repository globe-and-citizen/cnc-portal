import { describe, expect, it } from 'vitest'
import type { WeeklyClaim } from '@/types/cash-remuneration'
import { claimsPendingAt } from '../pendingClaims'

const AT = new Date('2026-12-23T00:00:00Z')
const BEFORE = '2026-12-20T00:00:00Z'
const AFTER = '2026-12-26T00:00:00Z'

const claimOf = (
  status: WeeklyClaim['status'],
  signedAt: string | null,
  updatedAt: string
): WeeklyClaim => ({ status, signedAt, updatedAt }) as WeeklyClaim

describe('claimsPendingAt', () => {
  it('keeps a claim signed before the moment and still waiting', () => {
    const claim = claimOf('signed', BEFORE, BEFORE)
    expect(claimsPendingAt([claim], AT)).toEqual([claim])
  })

  it('leaves out a claim signed after the moment', () => {
    expect(claimsPendingAt([claimOf('signed', AFTER, AFTER)], AT)).toEqual([])
  })

  it.each(['withdrawn', 'disabled'] as const)(
    'keeps a claim %s only after the moment',
    (status) => {
      const claim = claimOf(status, BEFORE, AFTER)
      expect(claimsPendingAt([claim, claimOf(status, BEFORE, BEFORE)], AT)).toEqual([claim])
    }
  )

  it('ignores an unknown signature date on a claim already settled by then', () => {
    expect(claimsPendingAt([claimOf('withdrawn', null, BEFORE)], AT)).toEqual([])
  })

  it.each(['signed', 'withdrawn', 'disabled', 'pending'] as const)(
    'is unknown when a claim now %s had its approval reset after the moment',
    (status) => {
      const claim = { ...claimOf(status, AFTER, AFTER), approvalResetAt: AFTER }
      expect(claimsPendingAt([claim], AT)).toBeNull()
    }
  )

  it('keeps a claim whose approval was reset before the moment', () => {
    const claim = { ...claimOf('signed', BEFORE, BEFORE), approvalResetAt: BEFORE }
    expect(claimsPendingAt([claim], AT)).toEqual([claim])
  })

  it('ignores a claim that was never signed', () => {
    expect(claimsPendingAt([claimOf('pending', null, AFTER)], AT)).toEqual([])
  })

  it('is unknown when a claim that may have been waiting has no signature date', () => {
    expect(claimsPendingAt([claimOf('withdrawn', null, AFTER)], AT)).toBeNull()
  })
})
