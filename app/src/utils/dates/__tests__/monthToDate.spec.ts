import { currentUtcMonth, isWithinRange, sameElapsedPeriodLastMonth } from '../monthToDate'
import { describe, expect, it } from 'vitest'

describe('monthToDate', () => {
  it('covers the whole current UTC month', () => {
    expect(currentUtcMonth(new Date('2026-12-30T14:00:00Z'))).toEqual({
      start: new Date('2026-12-01T00:00:00Z'),
      end: new Date('2027-01-01T00:00:00Z')
    })
  })

  it('compares with the same elapsed time last month', () => {
    expect(sameElapsedPeriodLastMonth(new Date('2026-12-10T08:00:00Z'))).toEqual({
      start: new Date('2026-11-01T00:00:00Z'),
      end: new Date('2026-11-10T08:00:00Z')
    })
  })

  it('stops at the end of a shorter last month', () => {
    expect(sameElapsedPeriodLastMonth(new Date('2026-03-31T12:00:00Z')).end).toEqual(
      new Date('2026-03-01T00:00:00Z')
    )
  })

  it('goes back to December from January', () => {
    expect(sameElapsedPeriodLastMonth(new Date('2027-01-02T00:00:00Z')).start).toEqual(
      new Date('2026-12-01T00:00:00Z')
    )
  })

  it('includes the start of a range and excludes its end', () => {
    const month = currentUtcMonth(new Date('2026-12-30T14:00:00Z'))

    expect(isWithinRange(month.start, month)).toBe(true)
    expect(isWithinRange(month.end, month)).toBe(false)
  })
})
