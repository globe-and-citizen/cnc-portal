/**
 * Member-written transaction memos at the JournalEntry boundary. A memo is a note:
 * it rides on the entry for display and export and never touches a journal line.
 */
import type { JournalEntry } from './types'
import type { TransactionMemoRecord } from '@/types/transaction-memo'

/** Attach each persisted memo to the journal entries of its transaction hash. */
export function applyTransactionMemos(
  journal: readonly JournalEntry[],
  records: readonly TransactionMemoRecord[] | null | undefined
): JournalEntry[] {
  const byHash = new Map((records ?? []).map((record) => [record.txHash.toLowerCase(), record]))

  return journal.map((entry) => {
    const record = entry.txHash ? byHash.get(entry.txHash.toLowerCase()) : undefined
    const transactionMemo = record?.memo.trim()
    return transactionMemo ? { ...entry, transactionMemo } : entry
  })
}
