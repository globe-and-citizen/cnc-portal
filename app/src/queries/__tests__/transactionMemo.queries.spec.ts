import { beforeEach, describe, expect, it, vi } from 'vitest'
import {
  smartUseMutation,
  useMutationFn,
  useQueryClientFn,
  useQueryFn
} from '@/tests/mocks/composables.mock'
import {
  transactionMemoKeys,
  useDeleteTransactionMemoMutation,
  useGetTransactionMemosQuery,
  useUpsertTransactionMemoMutation
} from '../transactionMemo.queries'
import type { TransactionMemoRecord } from '@/types/transaction-memo'
import apiClient from '@/lib/axios'
import { ref } from 'vue'

const TX = `0x${'d'.repeat(64)}`
const ENDPOINT = 'accounting/transaction-memo'

const memoRecord: TransactionMemoRecord = {
  id: 1,
  teamId: 7,
  txHash: TX,
  memo: 'Invoice #142',
  authorAddress: '0x2222222222222222222222222222222222222222',
  createdAt: '2026-12-12T00:00:00.000Z',
  updatedAt: '2026-12-12T00:00:00.000Z'
}

type CapturedQueryOptions = {
  queryKey: { value: unknown }
  enabled: () => boolean
  queryFn: () => Promise<TransactionMemoRecord[]>
}

const lastQueryOptions = () => useQueryFn.mock.calls.at(-1)?.[0] as unknown as CapturedQueryOptions

let invalidateQueries: ReturnType<typeof vi.fn>

beforeEach(() => {
  vi.clearAllMocks()
  useMutationFn.mockImplementation(smartUseMutation)
  invalidateQueries = vi.fn().mockResolvedValue(undefined)
  useQueryClientFn.mockReturnValue({
    invalidateQueries,
    getQueryData: vi.fn(),
    setQueryData: vi.fn(),
    removeQueries: vi.fn()
  })
})

describe('transactionMemoKeys', () => {
  it('scopes the memo list key to a team', () => {
    expect(transactionMemoKeys.list('7')).toEqual(['transaction-memos', 'list', { teamId: '7' }])
  })

  it('nests every list key under the base key invalidated by writes', () => {
    expect(transactionMemoKeys.lists().slice(0, 1)).toEqual(transactionMemoKeys.all)
    expect(transactionMemoKeys.list(null).slice(0, 2)).toEqual(transactionMemoKeys.lists())
  })
})

describe('useGetTransactionMemosQuery', () => {
  it('fetches the memos of the selected team', async () => {
    vi.mocked(apiClient.get).mockResolvedValue({ data: [memoRecord] })

    useGetTransactionMemosQuery({ queryParams: { teamId: '7' } })
    const options = lastQueryOptions()
    const memos = await options.queryFn()

    expect(options.queryKey.value).toEqual(transactionMemoKeys.list('7'))
    expect(options.enabled()).toBe(true)
    expect(apiClient.get).toHaveBeenCalledWith(ENDPOINT, { params: { teamId: '7' } })
    expect(memos).toEqual([memoRecord])
  })

  it('stays idle while no team is selected', () => {
    useGetTransactionMemosQuery({ queryParams: { teamId: null } })

    expect(lastQueryOptions().enabled()).toBe(false)
  })

  it('follows the selected team when it changes', () => {
    const teamId = ref<string | null>(null)
    useGetTransactionMemosQuery({ queryParams: { teamId } })
    const options = lastQueryOptions()

    teamId.value = '9'

    expect(options.enabled()).toBe(true)
    expect(options.queryKey.value).toEqual(transactionMemoKeys.list('9'))
  })
})

describe('useUpsertTransactionMemoMutation', () => {
  it('writes the memo and refreshes every memo list', async () => {
    vi.mocked(apiClient.put).mockResolvedValue({ data: memoRecord })
    const body = { teamId: 7, txHash: TX, memo: 'Invoice #142' }

    const saved = await useUpsertTransactionMemoMutation().mutateAsync({ body })

    expect(apiClient.put).toHaveBeenCalledWith(ENDPOINT, body, undefined)
    expect(invalidateQueries).toHaveBeenCalledWith({ queryKey: transactionMemoKeys.all })
    expect(saved).toEqual(memoRecord)
  })
})

describe('useDeleteTransactionMemoMutation', () => {
  it('removes the memo of the transaction and refreshes every memo list', async () => {
    vi.mocked(apiClient.delete).mockResolvedValue({ data: { success: true } })

    await useDeleteTransactionMemoMutation().mutateAsync({ queryParams: { teamId: 7, txHash: TX } })

    expect(apiClient.delete).toHaveBeenCalledWith(
      ENDPOINT,
      expect.objectContaining({ params: { teamId: 7, txHash: TX } })
    )
    expect(invalidateQueries).toHaveBeenCalledWith({ queryKey: transactionMemoKeys.all })
  })
})
