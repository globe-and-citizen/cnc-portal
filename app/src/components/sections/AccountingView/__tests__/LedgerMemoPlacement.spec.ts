import { LEDGER_COLUMNS, type LedgerColumnKey } from '@/utils/accounting/ledgerColumns'
import { describe, expect, it } from 'vitest'
import type { LedgerRow } from '@/utils/accounting/journalLedgerPresenter'
import LedgerTable from '../LedgerTable.vue'
import { renderWithProviders } from '@/tests/mocks'

const MEMO = 'Figma seats, invoice #142'

const row = (overrides: Partial<LedgerRow>): LedgerRow => ({
  isFirst: true,
  date: 'Dec 12, 2026',
  label: 'Operating expense',
  txHash: `0x${'e'.repeat(64)}`,
  activity: { kind: 'plain', text: 'withdrew $45.00 for an expense' },
  category: 'Expense',
  categoryClass: '',
  account: 'Operating Expense',
  accountMuted: false,
  accountDimmed: false,
  dr: '$45.00',
  cr: '',
  currency: 'USDC',
  quantity: '45',
  rate: '$1.00',
  ...overrides
})

const continuation = row({ isFirst: false, activity: { kind: 'plain', text: '' } })

const render = (firstRow: LedgerRow, visibleColumns?: LedgerColumnKey[]) =>
  renderWithProviders(LedgerTable, {
    props: { rows: [firstRow, continuation], total: '$45.00', visibleColumns },
    route: { params: { id: '42' } }
  })

const columnsWithout = (hidden: LedgerColumnKey) =>
  LEDGER_COLUMNS.map((column) => column.value).filter((key) => key !== hidden)

describe('General Ledger memo placement', () => {
  it('[AC-US-ACCT-011-03] shows the memo once, in the cell of the activity it explains', () => {
    const memos = render(row({ memo: MEMO })).findAll('[data-test="ledger-memo-text"]')

    expect(memos.map((memo) => memo.text())).toEqual([MEMO])
    expect(memos[0].element.closest('td')?.textContent).toContain('withdrew $45.00')
  })

  it('has no Memo column of its own', () => {
    const headers = render(row({ memo: MEMO }))
      .findAll('th')
      .map((header) => header.text())

    expect(headers).toContain('Activity')
    expect(headers).not.toContain('Memo')
  })

  it('[AC-US-ACCT-011-04] shows nothing to fill in on a transaction without a memo', () => {
    const table = render(row({}))

    expect(table.find('[data-test="ledger-memo"]').exists()).toBe(false)
    expect(table.text()).not.toContain('Add memo')
  })

  it('hides the memos when Memo is unticked in the columns', () => {
    const table = render(row({ memo: MEMO }), columnsWithout('memo'))

    expect(table.find('[data-test="ledger-memo"]').exists()).toBe(false)
    expect(table.text()).toContain('withdrew $45.00')
  })
})
