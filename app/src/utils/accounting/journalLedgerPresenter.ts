/**
 * General Ledger projection of the canonical JournalEntry feed.
 *
 * Each filter selects whole journal entries, then this presenter flattens every
 * selected entry's debit and credit lines for the shared ledger table. A fee is
 * therefore an ordinary `Transaction Fee Expense` line within its source
 * operation, never a second transaction or a special filter category.
 */
import type { Account, JournalEntry, JournalEntryLine, UsdAmount } from './types'
import { type ActivityCell, activityOf, entryLabel } from './describeEntry'
import { type ActivityDestination, activityDestinationOf } from './activityDestination'
import { type TransactionMemoTarget, ledgerMemoOf } from './transactionMemo'
import { ZERO_USD_AMOUNT, usdRateToNumber } from './monetaryAmount'
import { badgeClassOf, categoryLabelOf } from './ledgerCategory'
import { creditOf, debitOf } from './journalEntry'
import { currencySymbol, filterByPeriod, formatUnixDateTime, money, periodLabel } from './presenter'
import { formatExactNumber, formatNumber } from '@/utils/format'
import { formatUnits } from 'viem'

/** Display-ready journal line shared by the ledger, drill-downs and exporters. */
export interface LedgerRow {
  isFirst: boolean
  date: string
  /** The generic accounting-entry label (the "Transaction" column), e.g. "Wage accrual". */
  label: string
  /** Transaction hash for an on-chain entry; absent for a synthetic operation or continuation row. */
  txHash?: string
  /** The structured narration (the "Activity" column) — avatar(s) + predicate. */
  activity: ActivityCell
  /** The section the Activity links to ({@link ./activityDestination}); absent on
   *  a continuation row, and on a posting with no portal surface of its own. */
  destination?: ActivityDestination | null
  /** Member-written memo of the transaction (the "Memo" column); first row only. */
  memo?: string
  /** Where the memo can be written from Accounting; first row of an eligible entry only. */
  memoTarget?: TransactionMemoTarget
  /** Account-derived Action badge text; empty on continuation rows. */
  category: string
  categoryClass: string
  account: string
  /** Canonical concrete account identity on JournalEntry projections. */
  accountId?: string
  /** Concrete account label, including a deployment number or unresolved marker. */
  accountLabel?: string
  /** Contract address carried by the concrete journal account. */
  accountInstance?: string
  accountMuted: boolean
  accountDimmed: boolean
  dr: string
  cr: string
  /** Exact debit used by running-balance projections; formatting never becomes source data. */
  debitAmount?: UsdAmount
  /** Exact credit used by running-balance projections; formatting never becomes source data. */
  creditAmount?: UsdAmount
  /** The posting's currency (spec §2 "Devise"), e.g. `POL` / `USDC`. */
  currency: string
  /** Complete whole-token quantity for inspection and exports; never calculation input. */
  quantity: string
  /** Compact table quantity, up to six decimals with positive sub-precision values explicit. */
  quantityDisplay?: string
  quantityValue?: number | null
  rateValue?: number | null
  /** USD rate of record (spec §2 "Taux"), up to 6-dp with trailing zeros trimmed, e.g. `$0.08` / `$1`. */
  rate: string
  /** Running balance of the drilled account after this posting (see
   *  {@link ./accountLedger.withRunningBalance}); absent outside a drill-down. */
  balance?: string
}

/** A concrete account offered by the General Ledger account filter. */
interface JournalAccountFilterOption {
  value: string
  label: string
}

/** The empty activity carried by all but the first line of a journal entry. */
const NO_ACTIVITY: ActivityCell = { kind: 'plain', text: '' }
const NO_MOVEMENT = { currency: '', quantity: '', rate: '' }
/** Shown in place of a quantity or rate that cannot be computed from source evidence. */
const UNAVAILABLE = 'Unavailable'
/** Smallest quantity the compact table column renders exactly, below which it shows `<` this value. */
const MIN_DISPLAYED_QUANTITY = formatNumber(0.000001, { maxDecimals: 6 })

/** A deterministic label index for concrete accounts, matching Trial Balance numbering. */
function accountLabels(entries: readonly JournalEntry[]): Map<string, string> {
  const firstSeen = new Map<string, { account: Account; timestamp: number }>()
  for (const entry of entries) {
    for (const line of entry.lines) {
      const known = firstSeen.get(line.account.id)
      if (!known || entry.timestamp < known.timestamp)
        firstSeen.set(line.account.id, { account: line.account, timestamp: entry.timestamp })
    }
  }

  const byFamily = new Map<string, Array<{ account: Account; timestamp: number }>>()
  for (const item of firstSeen.values()) {
    const bucket = byFamily.get(item.account.family.id)
    if (bucket) bucket.push(item)
    else byFamily.set(item.account.family.id, [item])
  }

  const labels = new Map<string, string>()
  for (const bucket of byFamily.values()) {
    const resolved = bucket
      .filter((item) => item.account.resolution === 'resolved')
      .sort((a, b) => a.timestamp - b.timestamp || a.account.id.localeCompare(b.account.id))
    const split = resolved.length > 1
    for (const [number, item] of resolved.entries()) {
      labels.set(
        item.account.id,
        split && number > 0 ? `${item.account.family.name} ${number + 1}` : item.account.family.name
      )
    }
    for (const item of bucket.filter((item) => item.account.resolution === 'unresolved')) {
      labels.set(item.account.id, `${item.account.family.name} (unresolved)`)
    }
  }
  return labels
}

/** Concrete accounts a set of journal entries touches, in their display order. */
export function journalLedgerAccounts(
  entries: readonly JournalEntry[]
): JournalAccountFilterOption[] {
  const labels = accountLabels(entries)
  return [...labels]
    .map(([value, label]) => ({ value, label }))
    .sort((a, b) => a.label.localeCompare(b.label) || a.value.localeCompare(b.value))
}

/** Keep complete JournalEntry records that touch any selected concrete account. */
export function filterJournalLedgerByAccount(
  entries: readonly JournalEntry[],
  accounts: readonly string[]
): JournalEntry[] {
  const wanted = new Set(accounts)
  return entries.filter((entry) => entry.lines.some((line) => wanted.has(line.account.id)))
}

/** Currency symbols present on individual journal lines. */
export function journalLedgerCurrencies(entries: readonly JournalEntry[]): string[] {
  const currencies = new Set<string>()
  for (const entry of entries) {
    for (const line of entry.lines) {
      if (line.movement) currencies.add(currencySymbol(line.movement.token, line.movement.asset))
    }
  }
  return [...currencies].sort()
}

/** Keep complete JournalEntry records containing at least one selected-currency line. */
export function filterJournalLedgerByCurrency(
  entries: readonly JournalEntry[],
  currencies: readonly string[]
): JournalEntry[] {
  const wanted = new Set(currencies)
  return entries.filter((entry) =>
    entry.lines.some(
      (line) =>
        line.movement && wanted.has(currencySymbol(line.movement.token, line.movement.asset))
    )
  )
}

/** Journal entries in the reporting period, most recent first. */
export function filterJournalLedgerEntries(
  entries: readonly JournalEntry[],
  from?: Date | null,
  to?: Date | null
): JournalEntry[] {
  return filterByPeriod(entries, from, to)
    .slice()
    .sort((a, b) => b.timestamp - a.timestamp || b.id.localeCompare(a.id))
}

/** The Devise / Quantité / Taux columns of one journal line's token movement. */
function movementOf(
  line: JournalEntryLine
): Pick<
  LedgerRow,
  'currency' | 'quantity' | 'quantityDisplay' | 'rate' | 'quantityValue' | 'rateValue'
> {
  if (!line.movement) return NO_MOVEMENT
  const quantity =
    line.movement.decimals === null
      ? null
      : formatUnits(line.movement.rawAmount, line.movement.decimals)
  const roundedQuantity =
    quantity === null ? UNAVAILABLE : formatNumber(quantity, { maxDecimals: 6 })
  return {
    currency: currencySymbol(line.movement.token, line.movement.asset),
    quantityValue: quantity === null ? null : Number(quantity),
    rateValue: line.movement.rate === 0n ? null : usdRateToNumber(line.movement.rate),
    quantity: quantity === null ? UNAVAILABLE : formatExactNumber(quantity),
    quantityDisplay:
      line.movement.rawAmount > 0n && roundedQuantity === '0'
        ? `<${MIN_DISPLAYED_QUANTITY}`
        : roundedQuantity,
    rate:
      line.movement.rate === 0n
        ? UNAVAILABLE
        : `$${formatNumber(usdRateToNumber(line.movement.rate), { maxDecimals: 6 })}`
  }
}

/**
 * Make an internal-transfer narration name the same concrete accounts as its
 * journal rows. The finalized lines establish both direction and authoritative
 * deployment identity.
 */
function activityOfJournalEntry(
  entry: JournalEntry,
  labels: ReadonlyMap<string, string>
): ActivityCell {
  const activity = activityOf(entry)
  if (activity.kind !== 'transfer') return activity

  const labelOf = (side: 'debit' | 'credit', familyName: string): string => {
    const line = entry.lines.find(
      (candidate) =>
        candidate.account.family.name === familyName &&
        (side === 'debit'
          ? debitOf(candidate) > ZERO_USD_AMOUNT
          : creditOf(candidate) > ZERO_USD_AMOUNT)
    )
    return line ? (labels.get(line.account.id) ?? line.account.family.name) : familyName
  }

  return {
    ...activity,
    from: labelOf('credit', activity.from),
    to: labelOf('debit', activity.to)
  }
}

/**
 * A swap's lines in reading order: its Safe Market Value Adjustment sits right above its
 * Swap P&L, the figure it explains.
 */
function displayOrderOf(lines: readonly JournalEntryLine[]): readonly JournalEntryLine[] {
  const isAdjustment = (line: JournalEntryLine) =>
    line.account.family.name === 'Safe Market Value Adjustment'
  const adjustment = lines.find(isAdjustment)
  const others = lines.filter((line) => !isAdjustment(line))
  const pnlPosition = others.findIndex((line) => line.account.family.name === 'Swap P&L')
  if (!adjustment || pnlPosition < 0) return lines
  return [...others.slice(0, pnlPosition), adjustment, ...others.slice(pnlPosition)]
}

/** Flatten whole JournalEntry records into the rows consumed by LedgerTable. */
export function journalLedgerRows(
  entries: readonly JournalEntry[],
  labelEntries: readonly JournalEntry[] = entries
): LedgerRow[] {
  const labels = accountLabels(labelEntries)
  const rows: LedgerRow[] = []
  for (const entry of entries) {
    displayOrderOf(entry.lines).forEach((line, index) => {
      const isFirst = index === 0
      const accountLabel = labels.get(line.account.id) ?? line.account.family.name
      rows.push({
        isFirst,
        date: isFirst ? formatUnixDateTime(entry.timestamp) : '',
        label: isFirst ? entryLabel(entry) : '',
        ...(isFirst && entry.txHash ? { txHash: entry.txHash } : {}),
        activity: isFirst ? activityOfJournalEntry(entry, labels) : NO_ACTIVITY,
        ...(isFirst ? { destination: activityDestinationOf(entry), ...ledgerMemoOf(entry) } : {}),
        category: isFirst ? categoryLabelOf(entry) : '',
        categoryClass: isFirst ? badgeClassOf(entry) : '',
        account: line.account.family.name,
        accountId: line.account.id,
        ...(accountLabel !== line.account.family.name ? { accountLabel } : {}),
        ...(line.account.contractAddress ? { accountInstance: line.account.contractAddress } : {}),
        accountMuted: creditOf(line) > ZERO_USD_AMOUNT,
        accountDimmed: false,
        dr: debitOf(line) > ZERO_USD_AMOUNT ? money(debitOf(line)) : '',
        cr: creditOf(line) > ZERO_USD_AMOUNT ? money(creditOf(line)) : '',
        debitAmount: debitOf(line),
        creditAmount: creditOf(line),
        ...movementOf(line)
      })
    })
  }
  return rows
}

/** Sum every selected journal debit line, the General Ledger's gross movement total. */
export function journalLedgerTotal(entries: readonly JournalEntry[]): string {
  return money(
    entries.reduce(
      (sum, entry) =>
        sum + entry.lines.reduce((lineSum, line) => lineSum + debitOf(line), ZERO_USD_AMOUNT),
      ZERO_USD_AMOUNT
    )
  )
}

/** General Ledger view for the selected period, concrete accounts and currencies. */
export function presentJournalLedger(
  entries: readonly JournalEntry[],
  from?: Date | null,
  to?: Date | null,
  currencies?: readonly string[] | null,
  accounts?: readonly string[] | null
): { rows: LedgerRow[]; total: string; entryCount: number } {
  const period = filterJournalLedgerEntries(entries, from, to)
  const accountScoped = accounts ? filterJournalLedgerByAccount(period, accounts) : period
  const shown = currencies
    ? filterJournalLedgerByCurrency(accountScoped, currencies)
    : accountScoped
  return {
    rows: journalLedgerRows(shown, entries),
    total: journalLedgerTotal(shown),
    entryCount: shown.length
  }
}

/** General Ledger heading for the selected reporting period. */
export function journalLedgerExportTitle(from?: Date | null, to?: Date | null): string {
  return from || to ? `General Ledger — ${periodLabel(from, to)}` : 'General Ledger'
}
