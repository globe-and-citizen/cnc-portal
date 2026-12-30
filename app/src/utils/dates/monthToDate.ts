/** A period that includes its start and excludes its end. */
export interface TimeRange {
  start: Date
  end: Date
}

export function isWithinRange(date: Date, { start, end }: TimeRange): boolean {
  return date >= start && date < end
}

/** The whole UTC calendar month containing `now`. */
export function currentUtcMonth(now: Date): TimeRange {
  return {
    start: new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1)),
    end: new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 1))
  }
}

/**
 * The part of last month as long as the current month has been running, so a month
 * in progress is never compared with a complete one. Stops where last month ends.
 */
export function sameElapsedPeriodLastMonth(now: Date): TimeRange {
  const { start: monthStart } = currentUtcMonth(now)
  const start = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 1, 1))
  const elapsed = now.getTime() - monthStart.getTime()
  return { start, end: new Date(Math.min(start.getTime() + elapsed, monthStart.getTime())) }
}
