/**
 * Off-chain enrichment — the join that gives on-chain entries their *category*.
 *
 * The chain records *when* money moved; the portal records *what it was for*
 * (spec §3.2). This step joins the payroll and expense entries the mappers flag
 * as `needs-off-chain-data` to their portal records:
 *
 * - **Payroll** entries (UC-CASH-03) → the member's `WeeklyClaim` / `Claim` /
 *   `Wage`, attaching the `Payroll` category plus the rate, minutes and claim memo.
 * - **Expense** entries (UC-EXP-01) → the member's `Expense` budget record,
 *   attaching the `Operating` category.
 *
 * An entry with no matching portal record keeps its `needs-off-chain-data` flag so
 * the UI can surface the gap; a matched entry flips to `enriched`. Entries the
 * mappers never flagged (deposits, internal moves, dividends, …) are untouched.
 */
import { type JournalEntryDraft, draftOperationIdOf } from './journalEntryDraft'
import type { Wage, WeeklyClaim } from '@/types/cash-remuneration'
import { getAddress, isAddress } from 'viem'
import type { ExpenseResponse } from '@/types/expense-account'
import type { TokenId } from '@/constant'
import { buildClaimRatesWithOvertime } from '@/utils/wages/model'

export interface EnrichmentSources {
  weeklyClaims?: readonly WeeklyClaim[]
  expenses?: readonly ExpenseResponse[]
}

function normalize(address: string | null | undefined): string | null {
  if (!address || !isAddress(address)) return null
  return getAddress(address).toLowerCase()
}

/** Index portal records by the member address they belong to. */
function indexByAddress<T>(
  rows: readonly T[] | undefined,
  addressOf: (row: T) => string
): Map<string, T[]> {
  const index = new Map<string, T[]>()
  for (const row of rows ?? []) {
    const key = normalize(addressOf(row))
    if (!key) continue
    const list = index.get(key) ?? []
    list.push(row)
    index.set(key, list)
  }
  return index
}

/** Pick the record whose date is closest to the entry's timestamp. */
function nearest<T>(
  rows: T[] | undefined,
  entrySeconds: number,
  dateOf: (row: T) => number
): T | undefined {
  if (!rows?.length) return undefined
  const target = entrySeconds * 1000
  return rows.reduce((best, row) =>
    Math.abs(dateOf(row) - target) < Math.abs(dateOf(best) - target) ? row : best
  )
}

/**
 * What the contract actually paid for the claim, in base units, in the token a
 * withdrawal settled — the reliable key for pairing a settlement to its claim.
 * The claim is signed with one blended hourly rate, truncated to the token's
 * precision, and CashRemuneration pays `minutesWorked × hourlyRate / 60`; with
 * overtime that lands a few base units below the claim's exact total, so we
 * replay the contract's formula rather than compare against that total.
 * `null` when the claim has no rate in that token.
 */
function claimTokenPayout(claim: WeeklyClaim, token: JournalEntryDraft['token']): bigint | null {
  const rates = claim.wage?.ratePerHour
  if (!rates?.length) return null
  try {
    const signedRate = buildClaimRatesWithOvertime({
      totalMinutesWorked: claim.minutesWorked,
      maximumHoursPerWeek: claim.wage.maximumHoursPerWeek,
      ratePerHour: rates,
      overtimeRatePerHour: claim.wage.overtimeRatePerHour
    }).find((rate) => (rate.type as TokenId) === token)
    return signedRate ? (BigInt(claim.minutesWorked) * signedRate.hourlyRate) / 60n : null
  } catch {
    return null
  }
}

/** Whether the claim's contract payout in the leg's token is the amount withdrawn. */
function paysLeg(claim: WeeklyClaim, leg: JournalEntryDraft): boolean {
  const payout = claimTokenPayout(claim, leg.token)
  return payout !== null && payout > 0n && payout.toString() === leg.rawAmount
}

/** The claims that explain the most legs of a withdrawal; all of them when none explains any. */
function bestMatchingClaims(
  claims: WeeklyClaim[],
  legs: readonly JournalEntryDraft[]
): WeeklyClaim[] {
  const scored = claims.map((claim) => ({
    claim,
    paidLegs: legs.filter((leg) => paysLeg(claim, leg)).length
  }))
  const mostPaidLegs = Math.max(...scored.map(({ paidLegs }) => paidLegs))
  return scored.filter(({ paidLegs }) => paidLegs === mostPaidLegs).map(({ claim }) => claim)
}

/**
 * Take the claim that backs a payroll withdrawal out of the member's pool, so it
 * can never match a second one. Several claims often settle on the same day, so
 * date proximity alone collapses them onto the most recent one, and one currency
 * alone can be identical every week (a cash wage capped by the weekly hours). We
 * therefore compare every leg of the withdrawal with the claim's payouts, and only
 * use the nearest week to choose between equally good matches.
 */
function takePayrollClaim(
  pool: WeeklyClaim[] | undefined,
  legs: readonly JournalEntryDraft[]
): WeeklyClaim | undefined {
  const [firstLeg] = legs
  if (!pool?.length || !firstLeg) return undefined
  const chosen = nearest(bestMatchingClaims(pool, legs), firstLeg.timestamp, (claim) =>
    new Date(claim.weekStart).getTime()
  )
  if (chosen) pool.splice(pool.indexOf(chosen), 1)
  return chosen
}

/** Identifies the withdrawal a payroll entry is a leg of; `null` for any other entry. */
function settlementKeyOf(entry: JournalEntryDraft): string | null {
  if (entry.enrichment !== 'needs-off-chain-data' || entry.useCase !== 'UC-CASH-03') return null
  const member = normalize(entry.counterparty)
  return member && `${draftOperationIdOf(entry)}|${member}`
}

/**
 * Pair every payroll withdrawal with the claim it settled. One withdrawal settles
 * one claim even when it pays several tokens, so its legs are matched together.
 */
function pairSettlementsWithClaims(
  entries: readonly JournalEntryDraft[],
  weeklyClaims: readonly WeeklyClaim[] | undefined
): Map<string, WeeklyClaim | undefined> {
  const claimsByMember = indexByAddress(weeklyClaims, (claim) => claim.memberAddress)
  const legsBySettlement = new Map<string, JournalEntryDraft[]>()
  for (const entry of entries) {
    const key = settlementKeyOf(entry)
    if (!key) continue
    legsBySettlement.set(key, [...(legsBySettlement.get(key) ?? []), entry])
  }

  const claimsBySettlement = new Map<string, WeeklyClaim | undefined>()
  for (const [key, legs] of legsBySettlement) {
    const member = normalize(legs[0]?.counterparty)
    const pool = member ? claimsByMember.get(member) : undefined
    claimsBySettlement.set(key, takePayrollClaim(pool, legs))
  }
  return claimsBySettlement
}

/** Human label for a wage rate, e.g. "12 usdc/h". */
function rateLabel(wage: Wage | undefined): string | null {
  const rate = wage?.ratePerHour?.[0]
  return rate ? `${rate.amount} ${rate.type}/h` : null
}

function enrichPayroll(
  entry: JournalEntryDraft,
  claim: WeeklyClaim | undefined
): JournalEntryDraft {
  if (!claim) return { ...entry, enrichment: 'needs-off-chain-data' }
  const parts = [
    rateLabel(claim.wage),
    `${claim.minutesWorked} min`,
    ...(claim.claims ?? []).map((line) => line.memo).filter(Boolean)
  ].filter(Boolean)
  return {
    ...entry,
    category: 'Payroll',
    minutesWorked: claim.minutesWorked,
    enrichment: 'enriched',
    memo: parts.length ? `${entry.memo} — ${parts.join('; ')}` : entry.memo
  }
}

function enrichExpense(
  entry: JournalEntryDraft,
  expense: ExpenseResponse | undefined
): JournalEntryDraft {
  if (!expense) return { ...entry, enrichment: 'needs-off-chain-data' }
  return {
    ...entry,
    category: 'Operating',
    enrichment: 'enriched',
    memo: `${entry.memo} — expense #${expense.id}`
  }
}

/**
 * Enrich the flagged payroll/expense entries against the portal records. Returns a
 * new array; entries that need no off-chain data pass through unchanged. When a
 * `tokenIdOf` resolver is supplied, expense candidates are narrowed to budgets in
 * the entry's own token before picking the nearest by date — a same-member budget
 * in another token can't be the payout's backing record.
 */
export function enrichEntries(
  entries: readonly JournalEntryDraft[],
  sources: EnrichmentSources,
  tokenIdOf?: (tokenAddress: string | null | undefined) => TokenId
): JournalEntryDraft[] {
  const claimsBySettlement = pairSettlementsWithClaims(entries, sources.weeklyClaims)
  const expensesByUser = indexByAddress(sources.expenses, (expense) => expense.userAddress)

  return entries.map((entry) => {
    if (entry.enrichment !== 'needs-off-chain-data') return entry
    const settlement = settlementKeyOf(entry)
    if (settlement) return enrichPayroll(entry, claimsBySettlement.get(settlement))

    const member = normalize(entry.counterparty)
    if (!member) return entry
    if (entry.useCase === 'UC-EXP-01') {
      const candidates = expensesByUser.get(member)
      const sameToken = tokenIdOf
        ? candidates?.filter((candidate) => tokenIdOf(candidate.data?.tokenAddress) === entry.token)
        : candidates
      const expense = nearest(
        sameToken?.length ? sameToken : candidates,
        entry.timestamp,
        (candidate) => new Date(candidate.createdAt).getTime()
      )
      return enrichExpense(entry, expense)
    }
    return entry
  })
}
