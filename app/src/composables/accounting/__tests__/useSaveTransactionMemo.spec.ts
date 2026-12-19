import { beforeEach, describe, expect, it, vi } from 'vitest'
import { mockTeamData, mockTeamStore, mockToast } from '@/tests/mocks'
import { useSaveTransactionMemo } from '../useSaveTransactionMemo'

const { mutateAsync } = vi.hoisted(() => ({ mutateAsync: vi.fn() }))

vi.mock('@/queries/transactionMemo.queries', () => ({
  useUpsertTransactionMemoMutation: () => ({ mutateAsync })
}))

const TX = `0x${'d'.repeat(64)}`

beforeEach(() => {
  vi.clearAllMocks()
  mutateAsync.mockResolvedValue({})
  mockTeamStore.currentTeamId = mockTeamData.id
})

describe('useSaveTransactionMemo', () => {
  it('[AC-US-ACCT-011-01] saves the trimmed memo against the transaction hash', async () => {
    const { saveTransactionMemo } = useSaveTransactionMemo()

    await saveTransactionMemo(TX, '  Invoice #142  ')

    expect(mutateAsync).toHaveBeenCalledWith({
      body: { teamId: mockTeamData.id, txHash: TX, memo: 'Invoice #142' }
    })
  })

  it('saves nothing when the memo is left empty', async () => {
    const { saveTransactionMemo } = useSaveTransactionMemo()

    await saveTransactionMemo(TX, '   ')

    expect(mutateAsync).not.toHaveBeenCalled()
  })

  it('saves nothing while no team is selected', async () => {
    mockTeamStore.currentTeamId = null
    const { saveTransactionMemo } = useSaveTransactionMemo()

    await saveTransactionMemo(TX, 'Invoice #142')

    expect(mutateAsync).not.toHaveBeenCalled()
  })

  it('[AC-US-ACCT-011-09] warns without failing when the memo cannot be saved', async () => {
    mutateAsync.mockRejectedValueOnce(new Error('network'))
    const { saveTransactionMemo } = useSaveTransactionMemo()

    await expect(saveTransactionMemo(TX, 'Invoice #142')).resolves.toBeUndefined()

    expect(mockToast.add).toHaveBeenCalledWith(
      expect.objectContaining({ title: 'Memo not saved', color: 'warning' })
    )
  })
})
