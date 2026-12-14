import { describe, expect, it } from 'vitest'
import type { AccountName } from '@/utils/accounting/chartOfAccounts'
import type { JournalEntry } from '@/utils/accounting/types'
import type { JournalEntryDraft } from '@/utils/accounting/journalEntryDraft'
import { ZERO_USD_AMOUNT } from '@/utils/accounting/monetaryAmount'
import { buildAccountRegistry } from '@/utils/accounting/accountRegistry'
import { createJournalEntry } from '@/utils/accounting/journalEntry'
import { finalizeJournal } from '@/utils/accounting/__tests__/assembleAccounting'
import { usd } from './fixtures'

const accounts = buildAccountRegistry([])

function account(name: AccountName) {
  return accounts.resolve(name)
}

function monetaryEntry(overrides: Partial<JournalEntry> = {}): JournalEntry {
  return {
    id: 'operation-42:principal',
    sourceOperationId: 'operation-42',
    timestamp: 1_700_000_000,
    useCase: 'UC-BANK-03',
    memo: 'Fund payroll',
    activityAmount: usd(10),
    internal: true,
    kind: 'monetary',
    lines: [
      {
        id: 'operation-42:principal:debit',
        account: account('Cash — Payroll'),
        debit: usd(10)
      },
      {
        id: 'operation-42:principal:credit',
        account: account('Cash — Bank'),
        credit: usd(10)
      }
    ],
    ...overrides
  }
}

function hasBalancedLines(entry: JournalEntry): boolean {
  const debit = entry.lines.reduce(
    (sum, line) => sum + (line.debit ?? ZERO_USD_AMOUNT),
    ZERO_USD_AMOUNT
  )
  const credit = entry.lines.reduce(
    (sum, line) => sum + (line.credit ?? ZERO_USD_AMOUNT),
    ZERO_USD_AMOUNT
  )
  return debit === credit
}

describe('JournalEntry', () => {
  it('models a source operation as one multi-line JournalEntry', () => {
    const entry = createJournalEntry(
      monetaryEntry({
        lines: [
          { id: 'operation-42:destination', account: account('Cash — Payroll'), debit: usd(10) },
          {
            id: 'operation-42:fee',
            account: account('Transaction Fee Expense'),
            debit: usd(0.05)
          },
          { id: 'operation-42:bank', account: account('Cash — Bank'), credit: usd(10.05) }
        ]
      })
    )

    expect(entry.id).toBe('operation-42:principal')
    expect(entry.sourceOperationId).toBe('operation-42')
    expect(entry.lines).toHaveLength(3)
    expect(hasBalancedLines(entry)).toBe(true)
  })

  it('accepts a compound entry with one credit and several debit lines', () => {
    const compound = createJournalEntry(
      monetaryEntry({
        lines: [
          { id: 'operation-42:cash', account: account('Cash — Expense'), debit: usd(10) },
          {
            id: 'operation-42:fee',
            account: account('Transaction Fee Expense'),
            debit: usd(0.05)
          },
          { id: 'operation-42:bank', account: account('Cash — Bank'), credit: usd(10.05) }
        ]
      })
    )

    expect(compound.lines).toHaveLength(3)
    expect(hasBalancedLines(compound)).toBe(true)
  })

  it('represents a memo-only entry explicitly without monetary lines', () => {
    const memo = createJournalEntry(
      monetaryEntry({
        id: 'operation-99:memo',
        sourceOperationId: 'operation-99',
        useCase: 'DEFAULT-D',
        memo: 'Direct SHER mint',
        activityAmount: ZERO_USD_AMOUNT,
        internal: false,
        kind: 'memo',
        lines: []
      })
    )

    expect(memo.kind).toBe('memo')
    expect(memo.lines).toEqual([])
    expect(hasBalancedLines(memo)).toBe(true)
  })

  it('rejects a memo entry that contains a monetary line', () => {
    expect(() =>
      createJournalEntry(
        monetaryEntry({
          kind: 'memo',
          lines: [{ id: 'operation-42:memo', account: account('Cash — Bank'), debit: usd(10) }]
        })
      )
    ).toThrow('memo entries cannot contain monetary lines')
  })

  it('rejects an unbalanced entry before a projection can consume it', () => {
    expect(() =>
      createJournalEntry(
        monetaryEntry({
          lines: [
            { id: 'operation-42:debit', account: account('Cash — Payroll'), debit: usd(10) },
            { id: 'operation-42:credit', account: account('Cash — Bank'), credit: usd(9.99) }
          ]
        })
      )
    ).toThrow('debit and credit totals must balance')
  })

  it('rejects a monetary entry that has no credit line', () => {
    expect(() =>
      createJournalEntry(
        monetaryEntry({
          lines: [{ id: 'operation-42:debit', account: account('Cash — Payroll'), debit: usd(10) }]
        })
      )
    ).toThrow('monetary entries require at least one debit and one credit line')
  })

  it('rejects a monetary line without a canonical account identity', () => {
    expect(() =>
      createJournalEntry(
        monetaryEntry({
          lines: [
            {
              id: 'operation-42:debit',
              account: { ...account('Cash — Payroll'), id: '' },
              debit: usd(10)
            },
            { id: 'operation-42:credit', account: account('Cash — Bank'), credit: usd(10) }
          ]
        })
      )
    ).toThrow('account id is required')
  })

  it('rejects a monetary source posting without a rate of record', () => {
    const posting: JournalEntryDraft = {
      id: 'unstamped-bank-event',
      timestamp: 1_700_000_000,
      useCase: 'UC-BANK-02',
      debit: 'Cash — Bank',
      credit: 'Service Revenue',
      token: 'usdc',
      rawAmount: '100000000',
      internal: false,
      memo: 'Client payment',
      enrichment: 'not-applicable'
    }

    expect(() => finalizeJournal([posting])).toThrow(
      'Journal entry draft "unstamped-bank-event" requires a rate before finalization'
    )
  })

  it('adapts a consolidated posting with deterministic source, line and account identities', () => {
    const posting: JournalEntryDraft = {
      id: 'bank-event-7',
      timestamp: 1_700_000_001,
      useCase: 'UC-BANK-02',
      debit: 'Cash — Bank',
      credit: 'Service Revenue',
      token: 'usdc',
      rawAmount: '100000000',
      rate: 1,
      internal: false,
      memo: 'Client payment',
      enrichment: 'not-applicable'
    }

    expect(finalizeJournal([posting])).toMatchObject([
      {
        id: 'bank-event-7',
        sourceOperationId: 'bank-event-7',
        kind: 'monetary',
        lines: [
          {
            id: 'bank-event-7:debit',
            account: {
              id: 'cash-bank:unresolved',
              family: { id: 'cash-bank', name: 'Cash — Bank' },
              resolution: 'unresolved'
            },
            debit: usd(100)
          },
          {
            id: 'bank-event-7:credit',
            account: {
              id: 'service-revenue',
              family: { id: 'service-revenue', name: 'Service Revenue' },
              resolution: 'resolved'
            },
            credit: usd(100)
          }
        ]
      }
    ])
  })
})

describe('journal integrity at construction', () => {
  it.each([
    [{ id: ' ' }, 'entry id is required'],
    [{ sourceOperationId: '' }, 'source operation id is required'],
    [{ timestamp: NaN }, 'timestamp must be finite'],
    [{ kind: 'memo' as const }, 'memo entries cannot contain monetary lines'],
    [{ lines: [] }, 'monetary entries require journal lines']
  ] satisfies [Partial<JournalEntry>, string][])(
    'rejects a malformed journal header or line set',
    (overrides, reason) => {
      expect(() => createJournalEntry({ ...monetaryEntry(), ...overrides })).toThrow(reason)
    }
  )

  it('rejects missing line and account identifiers before projecting a balance', () => {
    const entry = monetaryEntry()
    const [debit, credit] = entry.lines
    const incomplete = structuredClone(debit!.account)
    incomplete.id = ''
    // External journal data can contain a family identifier outside the canonical type.
    Object.assign(incomplete.family, { id: '' })
    const invalid: JournalEntry = {
      ...entry,
      lines: [{ id: '', debit: usd(10), account: incomplete }, credit!]
    }
    expect(() => createJournalEntry(invalid)).toThrow(
      /line id is required.*account id is required.*account family is required/
    )
  })

  it('rejects contradictory resolution and negative debit amounts', () => {
    const entry = monetaryEntry()
    const [debit, credit] = entry.lines
    const contradictory = {
      ...debit!.account,
      resolution: 'unresolved' as const,
      contractAddress: '0x1111111111111111111111111111111111111111' as const
    }
    const invalid = {
      ...entry,
      lines: [{ id: debit!.id, account: contradictory, debit: -1n }, credit!]
    }
    expect(() => createJournalEntry(invalid)).toThrow(
      /cannot be unresolved and include a contract address.*amount must be non-negative/
    )
  })
})
