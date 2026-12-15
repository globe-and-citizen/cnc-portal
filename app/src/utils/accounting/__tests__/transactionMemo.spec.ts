import { acceptsTransactionMemo, applyTransactionMemos, ledgerMemoOf } from '../transactionMemo'
import { describe, expect, it } from 'vitest'
import type { JournalEntry } from '../types'
import type { LedgerColumnKey } from '../ledgerColumns'
import type { TransactionMemoRecord } from '@/types/transaction-memo'
import { finalizeJournal } from './assembleAccounting'
import { generalLedgerPdfTable } from '@/lib/accounting/generalLedgerPdfTable'
import { generalLedgerSheetRows } from '@/lib/accounting/generalLedgerSheet'
import { journalLedgerRows } from '../journalLedgerPresenter'
import { makeJournalEntryDraft } from '../journalEntryDraft'

const DEPOSIT_TX = `0x${'d'.repeat(64)}`
const PAYMENT_TX = `0x${'e'.repeat(64)}`
const WITHDRAWAL_TX = `0x${'f'.repeat(64)}`
const DEPOSITOR = '0x1111111111111111111111111111111111111111'
const SPENDER = '0x2222222222222222222222222222222222222222'
const BANK = '0x3333333333333333333333333333333333333333'
const EXPENSE = '0x4444444444444444444444444444444444444444'

const usdc = { token: 'usdc' as const, rawAmount: '100000000', rate: 1 }

const deposit = makeJournalEntryDraft({
  id: `${DEPOSIT_TX}-0`,
  timestamp: 300,
  useCase: 'UC-BANK-02',
  debit: 'Cash — Bank',
  debitInstance: BANK,
  credit: 'Service Revenue',
  counterparty: DEPOSITOR,
  memo: 'Direct deposit into Bank',
  ...usdc
})

const payment = makeJournalEntryDraft({
  id: `${PAYMENT_TX}-0`,
  timestamp: 200,
  useCase: 'UC-EXP-01',
  debit: 'Operating Expense',
  credit: 'Cash — Expense',
  creditInstance: EXPENSE,
  counterparty: SPENDER,
  memo: 'Approved expense payout',
  ...usdc
})

const withdrawal = makeJournalEntryDraft({
  id: `${WITHDRAWAL_TX}-0`,
  timestamp: 100,
  useCase: 'CASH-OUT',
  debit: 'Operating Expense',
  credit: 'Cash — Bank',
  creditInstance: BANK,
  memo: 'External cash payment',
  ...usdc
})

const memoRecord = (txHash: string, memo: string): TransactionMemoRecord => ({
  id: 1,
  teamId: 1,
  txHash,
  memo,
  authorAddress: DEPOSITOR,
  createdAt: '2026-12-12T00:00:00.000Z',
  updatedAt: '2026-12-12T00:00:00.000Z'
})

const journal = (): JournalEntry[] => finalizeJournal([deposit, payment, withdrawal])
const entryOf = (entries: JournalEntry[], txHash: string) =>
  entries.find((entry) => entry.txHash === txHash)!

describe('acceptsTransactionMemo', () => {
  it('[AC-US-ACCT-011-04] accepts a Bank deposit and an Expense Account payment', () => {
    const entries = journal()
    expect(acceptsTransactionMemo(entryOf(entries, DEPOSIT_TX))).toBe(true)
    expect(acceptsTransactionMemo(entryOf(entries, PAYMENT_TX))).toBe(true)
  })

  it('refuses other operations, such as a Bank withdrawal', () => {
    expect(acceptsTransactionMemo(entryOf(journal(), WITHDRAWAL_TX))).toBe(false)
  })
})

describe('applyTransactionMemos', () => {
  it('[AC-US-ACCT-011-06] attaches a memo to the entry of its hash, whatever the case', () => {
    const annotated = applyTransactionMemos(journal(), [
      memoRecord(DEPOSIT_TX.toUpperCase().replace('0X', '0x'), '  Invoice #142  ')
    ])

    expect(entryOf(annotated, DEPOSIT_TX).transactionMemo).toBe('Invoice #142')
    expect(entryOf(annotated, PAYMENT_TX).transactionMemo).toBeUndefined()
  })

  it('[AC-US-ACCT-011-07] leaves every journal line untouched', () => {
    const books = journal()
    const annotated = applyTransactionMemos(books, [memoRecord(DEPOSIT_TX, 'Invoice #142')])
    expect(annotated.map((entry) => entry.lines)).toEqual(books.map((entry) => entry.lines))
  })

  it('returns the entries unchanged when there are no memos', () => {
    const books = journal()
    expect(applyTransactionMemos(books, undefined)).toEqual(books)
  })

  it('leaves an entry without a transaction hash, such as an accrual, without a memo', () => {
    const accrual: JournalEntry = { ...entryOf(journal(), DEPOSIT_TX), txHash: undefined }

    const [annotated] = applyTransactionMemos([accrual], [memoRecord(DEPOSIT_TX, 'Invoice #142')])

    expect(annotated).toBe(accrual)
  })

  it('ignores a memo that holds only spaces', () => {
    const annotated = applyTransactionMemos(journal(), [memoRecord(DEPOSIT_TX, '   ')])
    expect(entryOf(annotated, DEPOSIT_TX).transactionMemo).toBeUndefined()
  })
})

describe('ledgerMemoOf', () => {
  it('[AC-US-ACCT-011-04] names the sender of an eligible entry as its memo writer', () => {
    const [annotated] = applyTransactionMemos(
      [entryOf(journal(), PAYMENT_TX)],
      [memoRecord(PAYMENT_TX, 'Figma seat')]
    )
    expect(ledgerMemoOf(annotated!)).toEqual({
      memo: 'Figma seat',
      memoTarget: { txHash: PAYMENT_TX, senderAddress: SPENDER }
    })
  })

  it('shows a memo on an ineligible entry without offering to edit it', () => {
    const [annotated] = applyTransactionMemos(
      [entryOf(journal(), WITHDRAWAL_TX)],
      [memoRecord(WITHDRAWAL_TX, 'Written through the API')]
    )
    expect(ledgerMemoOf(annotated!)).toEqual({ memo: 'Written through the API' })
  })

  it('[AC-US-ACCT-011-03] puts the memo on the first ledger row of its entry only', () => {
    const annotated = applyTransactionMemos(journal(), [memoRecord(DEPOSIT_TX, 'Invoice #142')])
    const rows = journalLedgerRows([entryOf(annotated, DEPOSIT_TX)])

    expect(rows.map((row) => row.memo)).toEqual(['Invoice #142', undefined])
    expect(rows[0]!.memoTarget?.txHash).toBe(DEPOSIT_TX)
    expect(rows[1]!.memoTarget).toBeUndefined()
  })
})

describe('General Ledger memo export', () => {
  it('[AC-US-ACCT-011-05] writes the memo in the PDF and Excel Memo column', () => {
    const annotated = applyTransactionMemos(journal(), [memoRecord(DEPOSIT_TX, 'Invoice #142')])
    const books = { journal: [entryOf(annotated, DEPOSIT_TX)] }
    const columns: LedgerColumnKey[] = ['memo']

    expect(generalLedgerPdfTable(books, undefined, { columns }).body.slice(0, 2)).toEqual([
      ['Invoice #142'],
      ['']
    ])
    expect(generalLedgerSheetRows(books, undefined, { columns })[3]).toEqual(['Invoice #142'])
  })
})
