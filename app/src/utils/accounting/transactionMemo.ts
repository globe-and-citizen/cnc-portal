/**
 * Member-written transaction memos at the JournalEntry boundary. A memo is a note:
 * it rides on the entry for display and export and never touches a journal line.
 */
import type { JournalEntry } from './types'
import type { TransactionMemoRecord } from '@/types/transaction-memo'
import type { UseCase } from './journalEntryDraft'

/** Bank deposits and Expense Account payments: the operations a member annotates. */
const MEMO_USE_CASES: ReadonlySet<UseCase> = new Set<UseCase>(['UC-BANK-02', 'UC-EXP-01'])

/** The transaction whose memo can be written from a ledger row, and by whom. */
export interface TransactionMemoTarget {
  txHash: string
  memo?: string
  /** The member who sent the transaction: the depositor or the Expense Account spender. */
  senderAddress?: string
}

/** Whether a memo can be written on this entry from Accounting. */
export function acceptsTransactionMemo(entry: JournalEntry): boolean {
  return Boolean(entry.txHash) && MEMO_USE_CASES.has(entry.useCase)
}

/** The memo an entry shows in the ledger and, when it accepts one, where to write it. */
export function ledgerMemoOf(entry: JournalEntry): {
  memo?: string
  memoTarget?: TransactionMemoTarget
} {
  const memo = entry.transactionMemo?.text
  const memoField = memo ? { memo } : {}
  if (!acceptsTransactionMemo(entry)) return memoField
  return {
    ...memoField,
    memoTarget: {
      txHash: entry.txHash!,
      ...memoField,
      ...(entry.counterparty ? { senderAddress: entry.counterparty } : {})
    }
  }
}

/** Attach each persisted memo to the journal entries of its transaction hash. */
export function applyTransactionMemos(
  journal: readonly JournalEntry[],
  records: readonly TransactionMemoRecord[] | null | undefined
): JournalEntry[] {
  const byHash = new Map((records ?? []).map((record) => [record.txHash.toLowerCase(), record]))

  return journal.map((entry) => {
    const record = entry.txHash ? byHash.get(entry.txHash.toLowerCase()) : undefined
    const text = record?.memo.trim()
    if (!record || !text) return entry
    return {
      ...entry,
      transactionMemo: {
        text,
        ...(record.authorAddress ? { authorAddress: record.authorAddress } : {})
      }
    }
  })
}
