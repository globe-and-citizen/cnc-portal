import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  defaultValueForMode, formatAnchorLabel, formatAsOfLabel, formatRangeLabel, isValidRange,
  presetsForMode, resolveAsOfDate, resolveRange, stepAnchor, toUnixSeconds
} from '~/utils/datePicker'

const anchor = new Date(2024, 1, 15, 10)
const custom = { start: new Date(2024, 1, 2, 11), end: new Date(2024, 1, 5, 12) }
const endOfDay = (month: number, day: number) => new Date(2024, month, day, 23, 59, 59, 999)

describe('accounting reporting dates', () => {
  afterEach(() => vi.useRealTimers())

  it('uses inclusive day-end cutoffs for each single-date preset', () => {
    const dates = presetsForMode('date').map(preset => resolveAsOfDate(preset, anchor, custom.end, anchor))
    expect(dates).toEqual([endOfDay(1, 15), endOfDay(1, 29), endOfDay(2, 31), endOfDay(11, 31), endOfDay(1, 5)])
    expect(formatAsOfLabel(anchor)).toBe('As of Feb 15, 2024')
  })

  it('keeps both ends of the custom and calendar ranges', () => {
    const ranges = presetsForMode('range').map(preset => resolveRange(preset, anchor, custom, anchor))
    expect(ranges).toEqual([
      { start: new Date(0), end: endOfDay(1, 15) },
      { start: new Date(2024, 1, 1), end: endOfDay(1, 29) },
      { start: new Date(2024, 0, 1), end: endOfDay(2, 31) },
      { start: new Date(2024, 0, 1), end: endOfDay(11, 31) },
      { start: new Date(2024, 1, 2), end: endOfDay(1, 5) }
    ])
    expect(formatRangeLabel(custom)).toBe('From Feb 2, 2024 to Feb 5, 2024')
    expect(isValidRange({ start: anchor, end: anchor })).toBe(true)
    expect(isValidRange({ start: custom.end, end: custom.start })).toBe(false)
  })

  it('moves the anchor across quarter and year boundaries', () => {
    expect(formatAnchorLabel(stepAnchor(anchor, 'month', 1), 'month')).toBe('March 2024')
    expect(formatAnchorLabel(stepAnchor(anchor, 'quarter', -1), 'quarter')).toBe('Oct – Dec 2023')
    expect(formatAnchorLabel(stepAnchor(anchor, 'year', 1), 'year')).toBe('2025')
  })

  it('defaults to today or all time using the same inclusive cutoff', () => {
    vi.useFakeTimers()
    vi.setSystemTime(anchor)
    expect(defaultValueForMode('date')).toEqual(endOfDay(1, 15))
    expect(defaultValueForMode('range')).toEqual({ start: new Date(0), end: endOfDay(1, 15) })
    expect(toUnixSeconds(new Date(1999))).toBe(1)
  })
})
