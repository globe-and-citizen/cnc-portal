import { afterEach, describe, expect, it, vi } from 'vitest'
import { buildTables, exportTablesPdf } from '../pdf'
import type { Address } from 'viem'
import type { CncAccounting } from '@/utils/accounting/assemble'
import { LEDGER_COLUMN_WIDTHS } from '@/utils/accounting/ledgerColumns'
import { USDC_ADDRESS } from '@/constant'
import { assembleAccounting } from '@/utils/accounting/__tests__/assembleAccounting'
import { formatTxHash } from '@/utils/format'
import { periodLabel } from '@/utils/accounting/presenter'

const BANK = '0x1111111111111111111111111111111111111111'
const CLIENT = '0x7777777777777777777777777777777777777777'
const TX_HASH = `0x${'a'.repeat(64)}`

/** A tiny live book: one $100 client deposit into the Bank → Service Revenue 100. */
function sampleBooks(): CncAccounting {
  return assembleAccounting({
    contracts: [{ type: 'Bank', address: BANK as Address, deployer: BANK as Address, admins: [] }],
    bankEvents: {
      bankDeposits: { items: [] },
      bankTokenDeposits: {
        items: [
          {
            id: `${TX_HASH}-0`,
            contractAddress: BANK,
            depositor: CLIENT,
            token: USDC_ADDRESS,
            amount: '100000000',
            timestamp: 100
          }
        ]
      },
      bankTransfers: { items: [] },
      bankTokenTransfers: { items: [] },
      bankDividendDistributionTriggereds: { items: [] },
      bankFeePaids: { items: [] },
      bankOwnershipTransferreds: { items: [] },
      rawContractTokenTransfers: { items: [] }
    }
  })
}

describe('buildTables (complete report selection)', () => {
  const tables = buildTables(sampleBooks(), [
    { key: 'income' },
    { key: 'balance' },
    { key: 'trial' },
    { key: 'ledger' }
  ])
  const byTitle = (title: string) => tables.find((t) => t.title === title)!

  it('produces one table per tab except the Summary', () => {
    expect(tables.map((t) => t.title)).toEqual([
      'Income Statement',
      'Balance Sheet',
      'Trial Balance',
      'General Ledger'
    ])
  })

  it('keeps formatted currency strings for display', () => {
    const income = byTitle('Income Statement').body
    const revenueRow = income.find((r) => r[0] === 'Total revenue')!
    expect(revenueRow[1]).toBe('$100.00')

    const balance = byTitle('Balance Sheet').body
    expect(balance.find((r) => r[0] === 'Cash — Bank')![2]).toBe('$100.00')
    expect(balance.find((r) => r[0] === 'Earnings to date calculation')).toBeTruthy()
    expect(balance.find((r) => r[0] === 'Service Revenue')![2]).toBe('$100.00')
    expect(balance.find((r) => r[0] === 'Earnings to date')![2]).toBe('$100.00')
  })

  it('right-aligns the amount columns', () => {
    expect(byTitle('Income Statement').align).toEqual(['left', 'right'])
    // date · action · transaction · hash · activity · memo · account · currency, then
    // the right-aligned figures: quantity · rate · debit · credit.
    expect(byTitle('General Ledger').align).toEqual([
      'left',
      'left',
      'left',
      'left',
      'left',
      'left',
      'left',
      'left',
      'right',
      'right',
      'right',
      'right'
    ])
  })

  it('trial balance total row carries equal debit and credit', () => {
    const total = byTitle('Trial Balance').body.find((r) => r[0] === 'Total')!
    expect(total[2]).toBe(total[3])
  })

  it('general ledger has a column header, one row per journal line, and a total', () => {
    const ledger = byTitle('General Ledger')
    expect(ledger.head).toEqual([
      'Date',
      'Action',
      'Transaction',
      'Tx hash',
      'Activity',
      'Memo',
      'Account',
      'Currency',
      'Quantity',
      'Rate',
      'Debit',
      'Credit'
    ])
    // the deposit posts two legs (debit Bank / credit Service Revenue) + a total row
    expect(ledger.body.length).toBe(3)
    const totalRow = ledger.body.at(-1)!
    expect(totalRow[2]).toBe('Total movements')
    expect(totalRow[10]).toBe('$100.00') // Debit total
    expect(totalRow[11]).toBe('$100.00') // Credit total
    expect(ledger.body[0]![3]).toBe(formatTxHash(TX_HASH))
  })

  it('renders the Activity column via the supplied name resolver', () => {
    const named = buildTables(
      sampleBooks(),
      [{ key: 'income' }, { key: 'balance' }, { key: 'trial' }, { key: 'ledger' }],
      () => 'Acme Client'
    )
    const ledger = named.find((t) => t.title === 'General Ledger')!
    // the deposit is an `actor` activity: "<name> paid $100.00 for services"
    const activity = String(ledger.body[0][4])
    expect(activity).toContain('Acme Client')
    expect(activity).toContain('for services')
  })
})

describe('buildTables (section selection)', () => {
  it('builds only the requested sections, in the given order', () => {
    const tables = buildTables(sampleBooks(), [{ key: 'ledger' }, { key: 'summary' }])
    expect(tables.map((t) => t.title)).toEqual(['General Ledger', 'Summary'])
  })

  it('exposes a Summary section (absent from the classic tabs)', () => {
    const [summary] = buildTables(sampleBooks(), [{ key: 'summary' }])
    expect(summary.title).toBe('Summary')
    // The live roll-up cards surface as metric rows.
    expect(summary.body.some((r) => r[0] === 'Net income')).toBe(true)
    expect(summary.body.some((r) => r[0] === 'Books balanced')).toBe(true)
  })

  it('restricts the ledger to the requested columns, in canonical order', () => {
    const [ledger] = buildTables(sampleBooks(), [
      { key: 'ledger', columns: ['cr', 'date', 'account'] }
    ])
    // Canonical order is Date, Account, Credit — not the toggle order.
    expect(ledger.head).toEqual(['Date', 'Account', 'Credit'])
    expect(ledger.align).toEqual(['left', 'left', 'right'])
    expect(ledger.body[0]).toHaveLength(3)
  })

  it('honours a concrete-account filter and retains every journal line', () => {
    const books = sampleBooks()
    const accountId = books.journal[0]!.lines[0]!.account.id
    const [ledger] = buildTables(books, [{ key: 'ledger', journalAccounts: [accountId] }])
    expect(ledger.body).toHaveLength(3)
    expect(ledger.body[0]![6]).toBe('Cash — Bank')
    expect(ledger.body[1]![6]).toBe('Service Revenue')
    expect(ledger.body.at(-1)![10]).toBe('$100.00')
  })

  it('names the reporting period in the ledger heading', () => {
    const [ledger] = buildTables(sampleBooks(), [
      { key: 'ledger', from: new Date('2026-01-01'), to: new Date('2026-02-01') }
    ])
    expect(ledger.title).toContain('General Ledger')
    expect(ledger.title).toContain('Jan 1, 2026')
  })

  it('keeps a plain "General Ledger" heading for the whole book', () => {
    const [ledger] = buildTables(sampleBooks(), [{ key: 'ledger' }])
    expect(ledger.title).toBe('General Ledger')
  })

  it('drills a single account, heading and total scoped to it (issue #2249)', () => {
    const books = sampleBooks()
    const accountId = books.journal[0]!.lines[0]!.account.id
    const [ledger] = buildTables(books, [
      {
        key: 'ledger',
        journalAccounts: [accountId],
        journalAccountLabel: 'Cash — Bank',
        journalAccountMovements: { debit: '$100.00', credit: '$0.00' }
      }
    ])
    expect(ledger.title).toBe('General Ledger — Cash — Bank')
    // The $100 deposit debits Cash — Bank; nothing credits it.
    expect(ledger.body.at(-1)!.filter((c) => String(c).startsWith('$'))).toEqual([
      '$100.00',
      '$0.00'
    ])
  })

  it('drills an aggregate line with its label and supplied total (Earnings to date)', () => {
    const [ledger] = buildTables(sampleBooks(), [
      {
        key: 'ledger',
        journalAccounts: [sampleBooks().journal[0]!.lines[1]!.account.id],
        journalAccountLabel: 'Earnings to date',
        journalAccountMovements: { debit: '$100.00', credit: '$100.00' }
      }
    ])
    expect(ledger.title).toBe('General Ledger — Earnings to date')
    expect(ledger.body.at(-1)!.some((c) => c === '$100.00')).toBe(true)
  })

  it('stamps the reporting period / "as of" date on the statement headings', () => {
    const [income] = buildTables(sampleBooks(), [
      { key: 'income', from: new Date('2026-01-01'), to: new Date('2026-02-01') }
    ])
    expect(income.title).toContain('Income Statement')
    expect(income.title).toContain('Jan 1, 2026')

    const [balance] = buildTables(sampleBooks(), [{ key: 'balance', asOf: new Date('2026-07-08') }])
    expect(balance.title).toBe('Balance Sheet — As of Jul 8, 2026')

    const [trial] = buildTables(sampleBooks(), [{ key: 'trial', asOf: new Date('2026-07-08') }])
    expect(trial.title).toBe('Trial Balance — As of Jul 8, 2026')
  })

  it('keeps plain statement headings for the whole book (no dates)', () => {
    const tables = buildTables(sampleBooks(), [
      { key: 'income' },
      { key: 'balance' },
      { key: 'trial' }
    ])
    expect(tables.map((t) => t.title)).toEqual([
      'Income Statement',
      'Balance Sheet',
      'Trial Balance'
    ])
  })
})

describe('periodLabel', () => {
  it('reads "All time" with no bounds', () => {
    expect(periodLabel(null, null)).toBe('All time')
  })

  it('formats a bounded range', () => {
    const label = periodLabel(new Date('2026-01-01'), new Date('2026-02-01'))
    expect(label).toContain('Jan 1, 2026')
    expect(label).toContain('Feb 1, 2026')
    expect(label).toContain('–')
  })
})

const saveMock = vi.fn()
const autoTableMock = vi.fn()
const addPageMock = vi.fn()

vi.mock('jspdf', () => {
  class FakeDoc {
    lastAutoTable = { finalY: 0 }
    internal = { pageSize: { getWidth: () => 842, getHeight: () => 595 } }
    GState = class {}
    save = saveMock
    addPage = addPageMock
    setFont() {}
    setFontSize() {}
    setTextColor() {}
    setGState() {}
    saveGraphicsState() {}
    restoreGraphicsState() {}
    text() {}
  }
  return { jsPDF: FakeDoc }
})

vi.mock('jspdf-autotable', () => ({ default: autoTableMock }))

describe('exportTablesPdf (complete report selection)', () => {
  afterEach(() => {
    saveMock.mockClear()
    autoTableMock.mockClear()
    addPageMock.mockClear()
  })

  it('renders one table per section and downloads the PDF', async () => {
    const tables = buildTables(sampleBooks(), [
      { key: 'income' },
      { key: 'balance' },
      { key: 'trial' },
      { key: 'ledger' }
    ])
    await exportTablesPdf(tables, { filename: 'cnc-accounting.pdf' })

    // Income Statement, Balance Sheet, Trial Balance, General Ledger.
    expect(autoTableMock).toHaveBeenCalledTimes(4)
    expect(saveMock).toHaveBeenCalledWith('cnc-accounting.pdf')
    // Flowing layout: no forced page breaks.
    expect(addPageMock).not.toHaveBeenCalled()

    // Sober header fill and zebra stripes are wired on every table.
    const opts = autoTableMock.mock.calls[0][1]
    expect(opts.headStyles.fillColor).toEqual([71, 85, 105])
    expect(opts.alternateRowStyles.fillColor).toEqual([241, 245, 249])
  })
})

describe('exportTablesPdf', () => {
  afterEach(() => {
    saveMock.mockClear()
    autoTableMock.mockClear()
    addPageMock.mockClear()
  })

  it('downloads under the given filename', async () => {
    const tables = buildTables(sampleBooks(), [{ key: 'income' }])
    await exportTablesPdf(tables, { filename: 'income-statement.pdf' })
    expect(saveMock).toHaveBeenCalledWith('income-statement.pdf')
  })

  it('splits the page width across the ledger columns in the screen proportions', async () => {
    const tables = buildTables(sampleBooks(), [{ key: 'ledger', columns: ['date', 'activity'] }])
    await exportTablesPdf(tables, { filename: 'ledger.pdf' })

    const { columnStyles } = autoTableMock.mock.calls[0][1]
    const [date, activity] = [columnStyles[0].cellWidth, columnStyles[1].cellWidth]
    // A4 landscape (842pt) minus the 40pt margins on each side.
    expect(date + activity).toBeCloseTo(762)
    expect(activity / date).toBeCloseTo(LEDGER_COLUMN_WIDTHS.activity / LEDGER_COLUMN_WIDTHS.date)
  })

  it('starts each section on a fresh page when pageBreak is set', async () => {
    const tables = buildTables(sampleBooks(), [
      { key: 'summary' },
      { key: 'income' },
      { key: 'ledger' }
    ])
    await exportTablesPdf(tables, { filename: 'report.pdf', pageBreak: true })
    // One break before every section after the first.
    expect(addPageMock).toHaveBeenCalledTimes(2)
    expect(autoTableMock).toHaveBeenCalledTimes(3)
  })
})
