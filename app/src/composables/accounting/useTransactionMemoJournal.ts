import { type ComputedRef, type MaybeRefOrGetter, computed } from 'vue'
import type { JournalEntry } from '@/utils/accounting/types'
import { applyTransactionMemos } from '@/utils/accounting/transactionMemo'
import { useGetTransactionMemosQuery } from '@/queries/transactionMemo.queries'

/**
 * The team's journal with each member-written transaction memo attached. Memos
 * never change the books, so writing one re-labels entries without reassembling them.
 */
export function useTransactionMemoJournal(
  journal: ComputedRef<JournalEntry[]>,
  teamId: MaybeRefOrGetter<string | null>
): ComputedRef<JournalEntry[]> {
  const memos = useGetTransactionMemosQuery({ queryParams: { teamId } })
  return computed(() => applyTransactionMemos(journal.value, memos.data.value))
}
