import { log } from '@/lib/logging'
import { useTeamStore } from '@/stores'
import { useToast } from '@nuxt/ui/composables'
import { useUpsertTransactionMemoMutation } from '@/queries/transactionMemo.queries'

/**
 * Save the memo typed with a transaction once the wallet has returned its hash.
 * The transaction has already gone through, so a failed save never fails it: the
 * user is told the memo is missing and can add it from Accounting.
 */
export function useSaveTransactionMemo() {
  const teamStore = useTeamStore()
  const toast = useToast()
  const upsert = useUpsertTransactionMemoMutation()

  async function saveTransactionMemo(txHash: string, memo: string): Promise<void> {
    const text = memo.trim()
    const teamId = teamStore.currentTeamId
    if (!text || !teamId) return

    try {
      await upsert.mutateAsync({ body: { teamId, txHash, memo: text } })
    } catch (error) {
      log.error('Transaction memo save failed:', error)
      toast.add({
        title: 'Memo not saved',
        description: 'The transaction went through. Add its memo from Accounting › General Ledger.',
        color: 'warning'
      })
    }
  }

  return { saveTransactionMemo }
}
