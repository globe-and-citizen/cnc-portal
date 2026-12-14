import { afterEach, describe, expect, it, vi } from 'vitest'
import * as format from '~/utils/format'
import { formatInboxDate, formatInboxDateTime } from '~/utils/format/date'
import { formatUSD } from '~/utils/currency'

describe('dashboard amounts and identifiers', () => {
  it('preserves precision, currency and units when values are available', () => {
    expect(format.formatNumber('1234.5')).toBe('1,234.5')
    expect(format.formatNumber(1.234, { minDecimals: 2, maxDecimals: 2 })).toBe('1.23')
    expect(format.formatUsd(-0.004)).toBe('$0.00')
    expect(formatUSD(1)).toBe('$1.00')
    expect(formatUSD(0.0012)).toBe('$0.0012')
    expect(format.formatToken(0.125, 'USDC', { maxDecimals: 2 })).toBe('0.13 USDC')
    expect(format.formatToken(0, 'USDC')).toBe('0 USDC')
    expect(format.formatCompact(1250000)).toBe('$1.25M')
    expect(format.formatCompact(3000, { currency: 'EUR' })).toBe('€3K')
    expect(format.formatPercent(0.05)).toBe('5.00%')
    expect(format.formatPercent(0.005, { signed: true, decimals: 1 })).toBe('+0.5%')
    expect(format.formatPercent(-0.05, { signed: true })).toBe('-5.00%')
  })

  it('distinguishes unavailable amounts from zero', () => {
    expect(formatUSD(Infinity)).toBe('—')
    expect(format.formatNumber('')).toBe('—')
    expect(format.formatToken(undefined, 'USDC')).toBe('—')
    expect(format.formatPercent(null)).toBe('—')
    expect(format.formatCompact('invalid')).toBe('—')
  })

  it('truncates only identifiers longer than the chosen display window', () => {
    expect(format.formatAddress(null)).toBe('')
    expect(format.formatAddress('0x1234')).toBe('0x1234')
    expect(format.formatAddress('0x1234567890', { lead: 4, tail: 2 })).toBe('0x12...90')
    expect(format.formatTxHash('0x1234567890abcdef')).toBe('0x1234...cdef')
  })
})

describe('dashboard timestamps', () => {
  afterEach(() => vi.useRealTimers())

  const local = new Date(2024, 1, 29, 14, 5, 32)

  it.each([
    [format.formatDate, 'Feb 29, 2024'],
    [format.formatDateTime, 'Feb 29, 2024, 14:05:32'],
    [format.formatTimeOfDay, '14:05'],
    [format.formatDateShort, 'Feb 29'],
    [format.formatDateShortTime, 'Feb 29, 14:05'],
    [format.formatWeekdayShort, 'Thu'],
    [format.formatDateWeekdayShort, 'Thu, Feb 29'],
    [format.formatMonthYear, 'February 2024'],
    [format.formatYear, '2024'],
    [format.formatQuarterRange, 'Jan – Mar 2024'],
    [format.formatDateIso, '2024-02-29'],
    [formatInboxDateTime, '29 Feb 14:05']
  ] as const)('uses the expected date style %s', (formatter, label) => {
    expect(formatter(local)).toBe(label)
    expect(formatter('invalid')).toBe('—')
  })

  it('converts block seconds and offset timestamps to UTC', () => {
    expect(format.fromUnix(1n).valueOf()).toBe(1000)
    expect(format.formatDateUtc('2024-02-29T14:05:32+02:00')).toBe('2024-02-29 12:05 UTC')
    expect(format.formatDateUtc(undefined)).toBe('—')
    expect(format.formatDate(null)).toBe('—')
    expect(format.formatDate('')).toBe('—')
    expect(formatInboxDate('invalid')).toBe('—')
    expect(formatInboxDate(local, 'invalid')).toBe('—')
  })

  it('switches relative labels at each time boundary', () => {
    vi.useFakeTimers()
    vi.setSystemTime(local)
    const ago = (seconds: number) => new Date(local.valueOf() - seconds * 1000)
    expect(format.formatDateRelative(ago(-1))).toBe('Feb 29, 2024')
    expect(format.formatDateRelative(ago(59))).toBe('just now')
    expect(format.formatDateRelative(ago(60))).toBe('1 min ago')
    expect(format.formatDateRelative(ago(3600))).toBe('1 h ago')
    expect(format.formatDateRelative(ago(86400))).toBe('1 d ago')
    expect(format.formatDateRelative(ago(7 * 86400))).toBe('Feb 22, 2024')
    expect(format.formatDateRelative(undefined)).toBe('—')
  })

  it('renders signed elapsed minutes across day boundaries', () => {
    expect(format.formatDuration(-1501)).toBe('-1 d 1 h 1 min')
    expect(format.formatDuration(60)).toBe('1 h')
    expect(format.formatDuration(0)).toBe('0 min')
    for (const invalid of [undefined, null, NaN]) expect(format.formatDuration(invalid)).toBe('—')
  })
})
