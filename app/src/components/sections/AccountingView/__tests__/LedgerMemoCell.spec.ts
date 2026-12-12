import { beforeEach, describe, expect, it, vi } from 'vitest'
import { mockTeamData, mockToast, mockUserStore, renderWithProviders } from '@/tests/mocks'
import LedgerMemoCell from '../LedgerMemoCell.vue'
import type { TransactionMemoTarget } from '@/utils/accounting/transactionMemo'
import { flushPromises } from '@vue/test-utils'

const state = vi.hoisted(() => ({
  upsert: vi.fn(),
  remove: vi.fn()
}))

vi.mock('@/queries/transactionMemo.queries', async (importOriginal) => {
  const { ref } = await vi.importActual<typeof import('vue')>('vue')
  const actual = await importOriginal<typeof import('@/queries/transactionMemo.queries')>()
  return {
    ...actual,
    useUpsertTransactionMemoMutation: () => ({ mutate: state.upsert, isPending: ref(false) }),
    useDeleteTransactionMemoMutation: () => ({ mutate: state.remove, isPending: ref(false) })
  }
})

const TX = `0x${'d'.repeat(64)}`
const SENDER = '0x2222222222222222222222222222222222222222'
const OTHER_MEMBER = '0x3333333333333333333333333333333333333333'

const target = (memo?: string): TransactionMemoTarget => ({
  txHash: TX,
  senderAddress: SENDER,
  ...(memo ? { memo } : {})
})

const render = (props: { memo?: string; target?: TransactionMemoTarget }) =>
  renderWithProviders(LedgerMemoCell, { props })

beforeEach(() => {
  vi.clearAllMocks()
  mockUserStore.address = SENDER
})

describe('LedgerMemoCell', () => {
  it('[AC-US-ACCT-011-08] shows another member a read-only memo', () => {
    mockUserStore.address = OTHER_MEMBER
    const cell = render({ memo: 'Invoice #142', target: target('Invoice #142') })

    expect(cell.get('[data-test="ledger-memo-text"]').text()).toBe('Invoice #142')
    expect(cell.find('[data-test="ledger-memo-edit"]').exists()).toBe(false)
  })

  it('[AC-US-ACCT-011-08] shows another member nothing when there is no memo', () => {
    mockUserStore.address = OTHER_MEMBER
    const cell = render({ target: target() })
    expect(cell.text()).toBe('')
  })

  it('[AC-US-ACCT-011-04] offers the sender to add a memo', () => {
    const cell = render({ target: target() })
    expect(cell.find('[data-test="ledger-memo-add"]').exists()).toBe(true)
  })

  it('[AC-US-ACCT-011-04] offers the owner to edit any memo', () => {
    mockUserStore.address = mockTeamData.ownerAddress!
    const cell = render({ memo: 'Invoice #142', target: target('Invoice #142') })
    expect(cell.find('[data-test="ledger-memo-edit"]').exists()).toBe(true)
  })

  it('[AC-US-ACCT-011-04] saves the trimmed memo against the transaction hash', async () => {
    const cell = render({ memo: 'Invoice #142', target: target('Invoice #142') })
    await cell.get('[data-test="ledger-memo-edit"]').trigger('click')
    await flushPromises()
    await cell.get('textarea[data-test="ledger-memo-input"]').setValue('  Invoice #143  ')
    await cell.get('[data-test="ledger-memo-save"]').trigger('click')

    expect(state.upsert).toHaveBeenCalledWith(
      { body: { teamId: mockTeamData.id, txHash: TX, memo: 'Invoice #143' } },
      expect.any(Object)
    )
  })

  it('[AC-US-ACCT-011-04] removes the memo of the transaction', async () => {
    const cell = render({ memo: 'Invoice #142', target: target('Invoice #142') })
    await cell.get('[data-test="ledger-memo-edit"]').trigger('click')
    await flushPromises()
    await cell.get('[data-test="ledger-memo-remove"]').trigger('click')

    expect(state.remove).toHaveBeenCalledWith(
      { queryParams: { teamId: mockTeamData.id, txHash: TX } },
      expect.any(Object)
    )
  })

  it('reports a memo that could not be saved', async () => {
    state.upsert.mockImplementationOnce((_params, { onError }) => onError())
    const cell = render({ memo: 'Invoice #142', target: target('Invoice #142') })
    await cell.get('[data-test="ledger-memo-edit"]').trigger('click')
    await flushPromises()
    await cell.get('[data-test="ledger-memo-save"]').trigger('click')

    expect(mockToast.add).toHaveBeenCalledWith({
      title: 'Could not save the memo',
      color: 'error'
    })
  })
})
