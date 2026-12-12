import { mount } from '@vue/test-utils'
import { describe, expect, it } from 'vitest'
import { buildLedger, type LedgerEntry } from '~/utils/accounting'
import { computeAccountingIdentities } from '~/utils/accountingIdentities'
import { buildBalanceSheet } from '~/utils/balanceSheet'
import { buildGeneralLedger } from '~/utils/generalLedger'
import { buildMergedLedger, mergedLedgerToCsv } from '~/utils/mergedLedger'
import type { RealizedTrade } from '~/utils/incomeStatement'
import AccountingIdentitiesCard from '~/components/accounting/AccountingIdentitiesCard.vue'
import AccountingTrialBalance from '~/components/accounting/AccountingTrialBalance.vue'

const deposit: LedgerEntry = {
  id: 'deposit',
  timestamp: 1,
  category: 'DEPOSIT',
  description: 'Deposit',
  amount: 10,
  cashFlow: 10,
  source: 'polygonscan',
  counterparty: 'sender',
  txHash: 'transfer'
}
const sale: RealizedTrade = {
  kind: 'SELL',
  timestamp: 2,
  market: 'Market "A"',
  asset: 'A',
  outcome: 'Yes',
  fee: 0,
  proceeds: 3,
  costBasis: 2,
  realizedPnl: 1
}
const loss: RealizedTrade = {
  ...sale,
  asset: undefined,
  timestamp: 3,
  kind: 'RESOLUTION_LOSS',
  proceeds: 0,
  realizedPnl: -2
}
const statement = { ledgerEntries: [deposit], realizedTrades: [], positions: [] }
const generalLedger = buildGeneralLedger(statement)
const balanceSheet = buildBalanceSheet(statement)
const { summary } = buildLedger({
  proxyWallet: 'wallet',
  activities: [],
  transfers: [],
  realizedTrades: [],
  positions: []
})
const surface = { template: '<div><slot /></div>' }
const global = { stubs: { UPageCard: surface, UBadge: surface, UTooltip: surface, UIcon: true } }

describe('accounting reconciliation', () => {
  it('reports the largest share overshoot per asset independently of cash gaps', async () => {
    const inputs = {
      summary: { ...summary, currentCashBalance: 10, totalDeposits: 10 },
      balanceSheet,
      generalLedger,
      transfers: [],
      realizedTrades: [sale],
      isAsOfToday: false
    }
    const identities = computeAccountingIdentities({
      ...inputs,
      activities: [
        { type: 'REWARD' },
        { type: 'SPLIT', asset: 'A', size: 1 },
        { type: 'TRADE', side: 'BUY', asset: 'A', size: 2 },
        { type: 'TRADE', side: 'SELL', asset: 'A', size: 2 },
        { type: 'MERGE', asset: 'A', size: 1 },
        { type: 'REDEEM', asset: 'B', size: 4 },
        { type: 'CONVERSION', asset: 'C' }
      ]
    })
    expect(identities).toHaveLength(8)
    expect(identities.find(row => row.id === 'CASH_ONCHAIN')).toMatchObject({ holds: true, gap: 0 })
    expect(identities.find(row => row.id === 'LOT_CAP')).toMatchObject({ holds: false, gap: 4 })
    expect(identities.find(row => row.id === 'SUMMARY_INCOME')).toMatchObject({ holds: false, gap: -1 })
    const wrapper = mount(AccountingIdentitiesCard, { props: { identities, hasAddress: false }, global })
    expect(wrapper.text()).toBe('')
    await wrapper.setProps({ hasAddress: true })
    expect(wrapper.text()).toContain('Reconciliation gap')
    expect(wrapper.text()).toContain('4.0000 shares')
    await wrapper.setProps({
      identities: computeAccountingIdentities({ ...inputs, realizedTrades: [], activities: [], isAsOfToday: true })
    })
    expect(wrapper.text()).toContain('Books reconciled')
    expect(wrapper.text()).toContain('0 shares')
    wrapper.unmount()
  })

  it('shows six-decimal trial balances and flags an unbalanced ledger', async () => {
    const wrapper = mount(AccountingTrialBalance, { props: { ledger: generalLedger }, global })
    expect(wrapper.text()).toContain('$10.000000')
    expect(wrapper.text()).toContain('Owner Capital')
    expect(wrapper.text()).toContain('Debits equal credits')
    await wrapper.setProps({ ledger: { ...generalLedger, balanced: false, totalCredit: 8 } })
    expect(wrapper.text()).toContain('Debits and credits differ')
    wrapper.unmount()
  })

  it('joins sales to their disposal lines and exports a quoted row per journal line', () => {
    const saleEntry: LedgerEntry = {
      ...deposit,
      id: 'sale',
      source: 'polymarket',
      timestamp: 2,
      category: 'TRADE_SELL',
      description: sale.market,
      quantity: 1,
      unitPrice: 3,
      amount: 3,
      cashFlow: 3
    }
    const rows = buildMergedLedger({ entries: [deposit, saleEntry], realizedTrades: [loss, sale] })
    expect(rows[0]?.entry.description).toContain('Lost at resolution')
    expect(
      rows.filter(row => row.entry.id === 'sale').map(row => [row.account, row.debit, row.credit])
    ).toEqual([
      ['Cash', 3, 0],
      ['Open Contracts', 0, 2],
      ['Trading Gains', 0, 1]
    ])
    const csv = mergedLedgerToCsv(rows)
    expect(csv.split('\n')).toHaveLength(rows.length + 1)
    expect(csv).toContain('"Market ""A"""')
    expect(csv).toContain('"Cash","3.000000",""')
    expect(csv).toContain('"Open Contracts","","2.000000"')
  })

  it.each([
    ['WITHDRAWAL', ['Owner Capital', 'Cash']],
    ['SPLIT', ['Open Contracts', 'Cash']],
    ['TRADE_BUY', ['Open Contracts', 'Cash']],
    ['MAKER_REBATE', ['Cash', 'Rewards Income']],
    ['REFERRAL_REWARD', ['Cash', 'Rewards Income']],
    ['REWARD', ['Cash', 'Rewards Income']],
    ['CONVERSION', ['']],
    ['REDEEM', ['']],
    ['MERGE', ['']]
  ] as const)('keeps the journal lines or placeholder for %s', (category, accounts) => {
    const rows = buildMergedLedger({ entries: [{ ...deposit, category }], realizedTrades: [] })
    expect(rows.map(row => row.account)).toEqual(accounts)
    expect(rows.filter(row => row.isFirst)).toHaveLength(1)
  })
  it('books trading fees, losses and both directions of a settlement adjustment inside a reporting period', () => {
    const line = (
      category: LedgerEntry['category'],
      id: string,
      amount: number,
      cashFlow: number
    ): LedgerEntry => ({ ...deposit, category, id, timestamp: 2, amount, cashFlow })
    const purchase = { ...line('TRADE_BUY', 'buy', 6.25, -6.25), quantity: 2, unitPrice: 3 }
    const negative = line('SETTLEMENT_ADJUSTMENT', 'negative', 1, -1)
    const positive = line('SETTLEMENT_ADJUSTMENT', 'positive', 2, 2)
    const reward = line('REWARD', 'reward', 10, 10)
    const withdrawal = line('WITHDRAWAL', 'draw', 2, -2)
    const redemption = {
      ...sale,
      kind: 'REDEEM' as const,
      proceeds: 0.25,
      fee: 0.25,
      costBasis: 1,
      realizedPnl: -0.75
    }
    const ledger = buildGeneralLedger({
      ledgerEntries: [deposit, purchase, negative, positive, reward, withdrawal, line('OTHER', 'ignore', 0, 0)],
      realizedTrades: [redemption, { ...loss, timestamp: 4 }],
      periodStart: 2,
      asOf: 3
    })
    expect(ledger.balanced).toBe(true)
    const postings = (id: string) =>
      ledger.entries.find(row => row.id === id)?.lines.map(l => [l.account, l.debit, l.credit])
    expect(postings('gl-buy')).toEqual([
      ['Open Contracts', 6, 0],
      ['Trading Fees', 0.25, 0],
      ['Cash', 0, 6.25]
    ])
    expect(postings('gl-negative')).toEqual([
      ['Settlement Adjustments', 1, 0],
      ['Cash', 0, 1]
    ])
    expect(postings('gl-positive')).toEqual([
      ['Cash', 2, 0],
      ['Settlement Adjustments', 0, 2]
    ])
    expect(postings('gl-rt-A-2-REDEEM')).toEqual([
      ['Trading Fees', 0.25, 0],
      ['Trading Losses', 0.75, 0],
      ['Open Contracts', 0, 1]
    ])
    expect(ledger.entries).toHaveLength(6)
    const sheet = buildBalanceSheet({
      ledgerEntries: [deposit, purchase, positive, negative, reward, withdrawal, { ...deposit, timestamp: 4 }],
      realizedTrades: [redemption, { ...loss, timestamp: 4 }],
      asOf: 3,
      positions: [{ asset: 'A', currentValue: 8, cashPnl: 3 }, { asset: 'B' }]
    })
    expect(sheet).toMatchObject({
      ownerCapital: 8,
      settlementAdjustments: 1,
      rewards: 10,
      disposedCost: 1,
      tradingFees: 0.25,
      asOf: 3,
      openContractsMarketValue: 8,
      unrealizedPnl: 3
    })
  })
})
