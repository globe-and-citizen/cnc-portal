import type { WeeklyClaim } from '@/types/cash-remuneration'

/**
 * The claims that were signed but not yet withdrawn at a past moment. A withdrawn or
 * disabled claim no longer changes, so its last update tells when it stopped waiting.
 *
 * `null` when that cannot be established, because the answer would be a guess: a claim
 * was signed again, re-enabled or sent back to pending since then, or a claim that may
 * have been waiting has no known signature date.
 */
export function claimsPendingAt(claims: readonly WeeklyClaim[], at: Date): WeeklyClaim[] | null {
  if (claims.some(({ approvalResetAt }) => approvalResetAt && new Date(approvalResetAt) > at)) {
    return null
  }

  const notYetSettled = claims.filter(
    ({ status, updatedAt }) =>
      status === 'signed' || (status !== 'pending' && new Date(updatedAt) > at)
  )
  if (notYetSettled.some(({ signedAt }) => !signedAt)) return null
  return notYetSettled.filter(({ signedAt }) => signedAt && new Date(signedAt) <= at)
}
