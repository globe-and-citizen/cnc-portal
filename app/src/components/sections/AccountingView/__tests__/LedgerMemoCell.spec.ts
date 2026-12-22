import { beforeEach, describe, expect, it, vi } from 'vitest'
import {
  mockTeamData,
  mockTeamStore,
  mockToast,
  mockUserSession,
  renderWithProviders
} from '@/tests/mocks'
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

type MemoCell = ReturnType<typeof render>
type MutationCallbacks = { onSuccess: () => void; onError: () => void }

const setEditorOpen = async (cell: MemoCell, isOpen: boolean) => {
  cell.findComponent({ name: 'UPopover' }).vm.$emit('update:open', isOpen)
  await flushPromises()
}

const isEditorOpen = (cell: MemoCell) =>
  cell.get('[data-test="u-popover"]').attributes('data-open') === 'true'

const memoInput = (cell: MemoCell) => cell.get('textarea[data-test="ledger-memo-input"]')

beforeEach(() => {
  vi.clearAllMocks()
  mockUserSession.address = SENDER
})

describe('LedgerMemoCell', () => {
  it('[AC-US-ACCT-011-08] shows another member a read-only memo', () => {
    mockUserSession.address = OTHER_MEMBER
    const cell = render({ memo: 'Invoice #142', target: target('Invoice #142') })

    expect(cell.get('[data-test="ledger-memo-text"]').text()).toBe('Invoice #142')
    expect(cell.find('[data-test="ledger-memo-edit"]').exists()).toBe(false)
  })

  it('[AC-US-ACCT-011-08] shows another member nothing when there is no memo', () => {
    mockUserSession.address = OTHER_MEMBER
    const cell = render({ target: target() })
    expect(cell.text()).toBe('')
  })

  it('[AC-US-ACCT-011-04] offers the sender to add a memo', () => {
    const cell = render({ target: target() })
    expect(cell.find('[data-test="ledger-memo-add"]').exists()).toBe(true)
  })

  it('[AC-US-ACCT-011-04] offers the owner to edit any memo', () => {
    mockUserSession.address = mockTeamData.ownerAddress!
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

  it('shows a memo without a known sender read-only to a member', () => {
    mockUserSession.address = OTHER_MEMBER
    const cell = render({ memo: 'Invoice #142', target: { txHash: TX } })

    expect(cell.get('[data-test="ledger-memo-text"]').text()).toBe('Invoice #142')
  })

  it('shows nothing for an entry that takes no memo', () => {
    const cell = render({})
    expect(cell.text()).toBe('')
  })

  it('discards an unsaved edit when the editor is reopened', async () => {
    const cell = render({ memo: 'Invoice #142', target: target('Invoice #142') })
    await setEditorOpen(cell, true)
    await memoInput(cell).setValue('Draft never saved')
    await setEditorOpen(cell, false)

    await setEditorOpen(cell, true)

    expect((memoInput(cell).element as HTMLTextAreaElement).value).toBe('Invoice #142')
  })

  it('reopens an empty editor after an unsaved new memo', async () => {
    const cell = render({ target: target() })
    await setEditorOpen(cell, true)
    await memoInput(cell).setValue('Draft never saved')
    await setEditorOpen(cell, false)

    await setEditorOpen(cell, true)

    expect((memoInput(cell).element as HTMLTextAreaElement).value).toBe('')
  })

  it('counts the characters typed against the memo limit', async () => {
    const cell = render({ target: target() })
    await memoInput(cell).setValue('Figma')

    expect(cell.text()).toContain('5 / 500')
  })

  it('keeps Save disabled while the memo is blank', async () => {
    const cell = render({ target: target() })
    await memoInput(cell).setValue('   ')

    expect(cell.get('[data-test="ledger-memo-save"]').attributes('disabled')).toBeDefined()
  })

  it('closes the editor and confirms once the memo is saved', async () => {
    state.upsert.mockImplementationOnce((_params, { onSuccess }: MutationCallbacks) => onSuccess())
    const cell = render({ memo: 'Invoice #142', target: target('Invoice #142') })
    await setEditorOpen(cell, true)

    await cell.get('[data-test="ledger-memo-save"]').trigger('click')
    await flushPromises()

    expect(isEditorOpen(cell)).toBe(false)
    expect(mockToast.add).toHaveBeenCalledWith({ title: 'Memo saved', color: 'success' })
  })

  it('closes the editor and confirms once the memo is removed', async () => {
    state.remove.mockImplementationOnce((_params, { onSuccess }: MutationCallbacks) => onSuccess())
    const cell = render({ memo: 'Invoice #142', target: target('Invoice #142') })
    await setEditorOpen(cell, true)

    await cell.get('[data-test="ledger-memo-remove"]').trigger('click')
    await flushPromises()

    expect(isEditorOpen(cell)).toBe(false)
    expect(mockToast.add).toHaveBeenCalledWith({ title: 'Memo removed', color: 'success' })
  })

  it('reports a memo that could not be removed and keeps the editor open', async () => {
    state.remove.mockImplementationOnce((_params, { onError }: MutationCallbacks) => onError())
    const cell = render({ memo: 'Invoice #142', target: target('Invoice #142') })
    await setEditorOpen(cell, true)

    await cell.get('[data-test="ledger-memo-remove"]').trigger('click')
    await flushPromises()

    expect(isEditorOpen(cell)).toBe(true)
    expect(mockToast.add).toHaveBeenCalledWith({
      title: 'Could not remove the memo',
      color: 'error'
    })
  })

  it('saves nothing while no team is selected', async () => {
    mockTeamStore.currentTeamId = null
    const cell = render({ memo: 'Invoice #142', target: target('Invoice #142') })

    await cell.get('[data-test="ledger-memo-save"]').trigger('click')

    expect(state.upsert).not.toHaveBeenCalled()
  })

  it('removes nothing while no team is selected', async () => {
    mockTeamStore.currentTeamId = null
    const cell = render({ memo: 'Invoice #142', target: target('Invoice #142') })

    await cell.get('[data-test="ledger-memo-remove"]').trigger('click')

    expect(state.remove).not.toHaveBeenCalled()
  })
})
