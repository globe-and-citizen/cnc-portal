import { ADDR, draftUsdValue, makeCtx } from './fixtures'
import { describe, expect, it } from 'vitest'
import type { WeeklyClaim } from '@/types/cash-remuneration'
import { mapPayroll } from '@/utils/accounting/mappers/payroll'

const ctx = makeCtx() // toUsd: native $2, usdc $1, sher $0.50

/** Build a minimal submitted weekly claim. */
function claim(over: Partial<WeeklyClaim> = {}): WeeklyClaim {
  return {
    id: 1,
    status: 'pending',
    weekStart: new Date(1_000_000).toISOString(),
    createdAt: new Date(1_000_000).toISOString(),
    memberAddress: ADDR.member as `0x${string}`,
    minutesWorked: 120, // 2h
    wage: { ratePerHour: [{ type: 'usdc', amount: 25 }] },
    claims: [],
    ...over
  } as WeeklyClaim
}

describe('mapPayroll accruals', () => {
  it('accrues a submitted claim: Dr Payroll Expense / Cr Wage Payable at the wage rate', () => {
    const [entry] = mapPayroll({ weeklyClaims: [claim()] }, ctx)
    expect(entry).toMatchObject({
      useCase: 'UC-CASH-02',
      debit: 'Payroll Expense',
      credit: 'Wage Payable',
      category: 'Payroll'
    })
    expect(draftUsdValue(entry)).toBe(50) // 2h × 25 USDC × $1
  })

  it('books the SHER rate as Deferred SHER Compensation against SHERS To Be Issued', () => {
    const [entry] = mapPayroll(
      {
        weeklyClaims: [
          claim({ wage: { ratePerHour: [{ type: 'sher', amount: 10 }] } } as Partial<WeeklyClaim>)
        ]
      },
      ctx
    )
    expect(entry.debit).toBe('Deferred SHER Compensation')
    expect(entry.credit).toBe('SHERS To Be Issued')
    expect(draftUsdValue(entry)).toBe(10) // 2h × 10 SHER × $0.50
  })

  it('splits a multi-token wage into one balanced posting per rate', () => {
    const entries = mapPayroll(
      {
        weeklyClaims: [
          claim({
            wage: {
              ratePerHour: [
                { type: 'usdc', amount: 25 },
                { type: 'sher', amount: 10 }
              ]
            }
          } as Partial<WeeklyClaim>)
        ]
      },
      ctx
    )
    expect(entries).toHaveLength(2)
    expect(entries.map((e) => e.debit)).toEqual(['Payroll Expense', 'Deferred SHER Compensation'])
    expect(entries.map((e) => e.credit)).toEqual(['Wage Payable', 'SHERS To Be Issued'])
  })

  it('values overtime minutes at the overtime rate (reuses the canonical wage calc)', () => {
    const [entry] = mapPayroll(
      {
        weeklyClaims: [
          claim({
            minutesWorked: 180, // 3h
            wage: {
              maximumHoursPerWeek: 2, // 2h regular, 1h overtime
              ratePerHour: [{ type: 'usdc', amount: 10 }],
              overtimeRatePerHour: [{ type: 'usdc', amount: 20 }]
            }
          } as Partial<WeeklyClaim>)
        ]
      },
      ctx
    )
    // 2h × $10 + 1h × $20 = $40 — the old flat calc would wrongly book 3h × $10 = $30.
    expect(draftUsdValue(entry)).toBe(40)
  })

  it('[AC-US-ACCT-001-13] accrues no overtime in a currency without an overtime rate', () => {
    const entries = mapPayroll(
      {
        weeklyClaims: [
          claim({
            minutesWorked: 180, // 3h
            wage: {
              maximumHoursPerWeek: 2, // 2h regular, 1h overtime
              ratePerHour: [
                { type: 'usdc', amount: 9 },
                { type: 'sher', amount: 1 }
              ],
              overtimeRatePerHour: [{ type: 'sher', amount: 5 }]
            }
          } as Partial<WeeklyClaim>)
        ]
      },
      ctx
    )

    expect(entries.map(draftUsdValue)).toEqual([18, 3.5]) // 2h × 9 USDC; (2h × 1 + 1h × 5) SHER × $0.50
  })

  it('[AC-US-ACCT-001-13] accrues a currency that only the overtime rate pays', () => {
    const entries = mapPayroll(
      {
        weeklyClaims: [
          claim({
            minutesWorked: 180, // 3h
            wage: {
              maximumHoursPerWeek: 2, // 2h regular, 1h overtime
              ratePerHour: [{ type: 'usdc', amount: 9 }],
              overtimeRatePerHour: [{ type: 'sher', amount: 5 }]
            }
          } as Partial<WeeklyClaim>)
        ]
      },
      ctx
    )

    expect(entries.map((entry) => entry.credit)).toEqual(['Wage Payable', 'SHERS To Be Issued'])
    expect(entries.map(draftUsdValue)).toEqual([18, 2.5]) // 2h × 9 USDC; 1h × 5 SHER × $0.50
  })

  it('does not accrue a disabled (cancelled) claim', () => {
    expect(mapPayroll({ weeklyClaims: [claim({ status: 'disabled' })] }, ctx)).toHaveLength(0)
  })

  it('[AC-US-ACCT-001-06] does not accrue a week still in progress (relative to now)', () => {
    const weekStart = new Date('2026-06-22T00:00:00Z') // Monday
    const midWeek = new Date('2026-06-24T00:00:00Z').getTime() // before the week closes
    expect(
      mapPayroll({ weeklyClaims: [claim({ weekStart: weekStart.toISOString() })] }, ctx, midWeek)
    ).toHaveLength(0)
  })

  it('[AC-US-ACCT-001-06] accrues once the week has ended', () => {
    const weekStart = new Date('2026-06-22T00:00:00Z') // Monday
    const afterWeek = new Date('2026-06-29T00:00:00Z').getTime() // week closed
    expect(
      mapPayroll({ weeklyClaims: [claim({ weekStart: weekStart.toISOString() })] }, ctx, afterWeek)
    ).toHaveLength(1)
  })

  it('dates the accrual at the end of the work week (noon Sunday), not submission', () => {
    const weekStart = new Date('2026-06-22T00:00:00Z') // Monday
    const created = new Date('2026-06-30T00:00:00Z') // submitted the following week
    const [entry] = mapPayroll(
      {
        weeklyClaims: [
          claim({ weekStart: weekStart.toISOString(), createdAt: created.toISOString() })
        ]
      },
      ctx
    )
    const weekEnd = new Date('2026-06-28T12:00:00Z') // Sunday noon UTC
    expect(entry.timestamp).toBe(Math.floor(weekEnd.getTime() / 1000))
    expect(entry.periodEnd).toBe(Math.floor(weekEnd.getTime() / 1000))
  })
  it('uses the submission timestamp when a legacy claim has no usable week start', () => {
    const submitted = claim({ weekStart: 'unknown', createdAt: '2025-05-01T00:00:00Z' })
    const [entry] = mapPayroll({ weeklyClaims: [submitted] }, ctx)
    expect(entry.timestamp).toBe(Date.parse(submitted.createdAt) / 1000)
    expect(entry.periodEnd).toBeUndefined()
    const [undated] = mapPayroll({ weeklyClaims: [{ ...submitted, createdAt: '' }] }, ctx)
    expect(undated.timestamp).toBe(0)
    expect(mapPayroll({ weeklyClaims: [claim({ minutesWorked: 0 })] }, ctx)).toEqual([])
  })
})
