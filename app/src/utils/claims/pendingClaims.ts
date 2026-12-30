import type { WeeklyClaim } from '@/types/cash-remuneration'

/**
 * The claims that were signed but not yet withdrawn at a past moment, among claims
 * signed at some point. A withdrawn or disabled claim no longer changes, so its last
 * update tells when it stopped waiting. A signed claim only changes again when it is
 * re-enabled, so a later update means it was disabled for an unrecorded time.
 *
 * `null` when a claim may have been waiting but that cannot be established, because the
 * answer would be a guess.
 */
export function claimsPendingAt(claims: readonly WeeklyClaim[], at: Date): WeeklyClaim[] | null {
  const hasChangedSince = ({ updatedAt }: WeeklyClaim) => new Date(updatedAt) > at

  const notYetSettled = claims.filter(
    (claim) => claim.status === 'signed' || hasChangedSince(claim)
  )
  if (notYetSettled.some(({ signedAt }) => !signedAt)) return null

  const alreadySigned = notYetSettled.filter(({ signedAt }) => signedAt && new Date(signedAt) <= at)
  const wasReenabledSince = (claim: WeeklyClaim) =>
    claim.status === 'signed' && hasChangedSince(claim)
  return alreadySigned.some(wasReenabledSince) ? null : alreadySigned
}
