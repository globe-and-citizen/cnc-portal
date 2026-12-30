import type { WeeklyClaim } from '@/types/cash-remuneration'

/**
 * The claims that were signed but not yet withdrawn at a past moment, among claims
 * signed at some point. A withdrawn or disabled claim no longer changes, so its last
 * update tells when it stopped waiting. `null` when a claim that may have been waiting
 * has no known signature date, because the answer would be a guess.
 */
export function claimsPendingAt(claims: readonly WeeklyClaim[], at: Date): WeeklyClaim[] | null {
  const notYetSettled = claims.filter(
    ({ status, updatedAt }) => status === 'signed' || new Date(updatedAt) > at
  )
  if (notYetSettled.some(({ signedAt }) => !signedAt)) return null
  return notYetSettled.filter(({ signedAt }) => signedAt && new Date(signedAt) <= at)
}
