import { createMutationHook, createQueryHook, queryPresets } from './queryFactory'
import type { MaybeRefOrGetter } from 'vue'
import type { TransactionMemoRecord } from '@/types/transaction-memo'
import { toValue } from 'vue'

/** Longest memo the API accepts for one transaction. */
export const MEMO_MAX_LENGTH = 500

export const transactionMemoKeys = {
  all: ['transaction-memos'] as const,
  lists: () => [...transactionMemoKeys.all, 'list'] as const,
  list: (teamId: string | null) => [...transactionMemoKeys.lists(), { teamId }] as const
}

export interface GetTransactionMemosParams {
  queryParams: {
    teamId: MaybeRefOrGetter<string | null>
  }
}

/** Fetch every memo written on a team's transactions. */
export const useGetTransactionMemosQuery = createQueryHook<
  TransactionMemoRecord[],
  GetTransactionMemosParams
>({
  endpoint: 'accounting/transaction-memo',
  queryKey: (params) => transactionMemoKeys.list(toValue(params.queryParams.teamId)),
  enabled: (params) => !!toValue(params.queryParams.teamId),
  options: queryPresets.moderate
})

export interface UpsertTransactionMemoParams {
  body: {
    teamId: string | number
    txHash: string
    memo: string
  }
}

/** Write the memo of one transaction, as its sender or the team owner. */
export const useUpsertTransactionMemoMutation = createMutationHook<
  TransactionMemoRecord,
  UpsertTransactionMemoParams
>({
  method: 'PUT',
  endpoint: 'accounting/transaction-memo',
  invalidateKeys: [transactionMemoKeys.all]
})

export interface DeleteTransactionMemoParams {
  queryParams: {
    teamId: string | number
    txHash: string
  }
}

/** Remove the memo of one transaction. */
export const useDeleteTransactionMemoMutation = createMutationHook<
  { success: boolean },
  DeleteTransactionMemoParams
>({
  method: 'DELETE',
  endpoint: 'accounting/transaction-memo',
  invalidateKeys: [transactionMemoKeys.all]
})
