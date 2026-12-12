import { describe, expect, it } from 'vitest'
import { buildLedger, type LedgerEntry } from '~/utils/accounting'
import { buildSummarySnapshot } from '~/utils/summaryAsOf'
import { buildSummaryHeadline, buildSummaryStats } from '~/utils/summaryStats'
import { matchesAccountingSearch } from '~/utils/accountingSearch'
import { computeRealizedTrades } from '~/utils/incomeStatement'

const { summary } = buildLedger({ proxyWallet: 'wallet', activities: [], positions: [], transfers: [], realizedTrades: [] })
const entry = (category: LedgerEntry['category'], cashFlow: number, timestamp = 1): LedgerEntry => ({
  category, timestamp, id: category, description: category, amount: Math.abs(cashFlow), cashFlow, source: 'polymarket'
})

describe('historical accounting summaries', () => {
  it('returns live market values at or after the reporting clock', () => {
    const inputs = { summary, ledgerEntries: [], realizedTrades: [] }
    expect(buildSummarySnapshot(inputs).summary).toBe(summary)
    expect(buildSummarySnapshot({ ...inputs, asOf: 100, now: 100 })).toEqual({ summary, asOf: 100, isCurrent: true })
  })

  it('replays only entries and disposals at or before the cutoff', () => {
    const realizedTrades = computeRealizedTrades([
      { timestamp: 1, type: 'TRADE', side: 'BUY', asset: 'asset', size: 10, price: 1, usdcSize: 10 },
      { timestamp: 2, type: 'TRADE', side: 'SELL', asset: 'asset', size: 4, price: 2, usdcSize: 8 },
      { timestamp: 3, type: 'TRADE', side: 'SELL', asset: 'asset', size: 1, price: 2, usdcSize: 2 }
    ], [])
    const ledgerEntries = [
      entry('DEPOSIT', 100), entry('WITHDRAWAL', -5), entry('SPLIT', -3),
      { ...entry('TRADE_BUY', -10.5), quantity: 10, unitPrice: 1 },
      { ...entry('TRADE_SELL', 8, 2), quantity: 4, unitPrice: 2 },
      entry('MAKER_REBATE', 1), entry('SETTLEMENT_ADJUSTMENT', -2), entry('DEPOSIT', 500, 3)
    ]
    const snapshot = buildSummarySnapshot({ summary, ledgerEntries, realizedTrades, asOf: 2, now: 4 })
    expect(snapshot.isCurrent).toBe(false)
    expect(snapshot.summary).toMatchObject({
      totalDeposits: 100, totalWithdrawals: 5, netDeposits: 95, currentCashBalance: 88.5,
      totalRewards: 1, totalFees: 0.5, feeTransactionCount: 1, tradeCount: 2,
      realizedPnl: 4, openContractsAtCost: 9, openPositionsValue: 9, totalPortfolioValue: 97.5,
      settlementAdjustments: -2, settlementAdjustmentCount: 1, reconciliationGap: 0
    })
  })

  it('shows historical holdings at cost and reserves live P&L indicators for today', () => {
    const values = { ...summary, openPositionsValue: 12, openContractsAtCost: 8, polymarketPnl: 4,
      unrealizedPnl: 4, tradeCount: 1, feeTransactionCount: 1 }
    const cards = (current: boolean) => Object.fromEntries(
      buildSummaryStats(values, current).flat().map(card => [card.label, card])
    )
    expect(cards(true)['Open positions value'].value).toBe('$12.00')
    expect(cards(false)['Open positions value'].value).toBe('$8.00')
    expect(cards(false)['Unrealized P&L'].value).toBe('—')
    expect(cards(true)['Trading volume'].hint).toBe('1 trade')
    expect(buildSummaryHeadline(values, true).fees.hint).toBe('1 transaction')
    expect(buildSummaryHeadline(summary, false)).toMatchObject({ polymarketPnl: { value: '—' }, fees: { hint: '0 transactions' } })
    expect(buildSummaryStats(summary, false).flat().find(card => card.label === 'Trading volume')?.hint).toBe('0 trades')
  })

  it('matches populated text or numeric columns in an accounting search', () => {
    expect(matchesAccountingSearch('   ')).toBe(true)
    expect(matchesAccountingSearch(' fEE ', null, 'Trading Fees')).toBe(true)
    expect(matchesAccountingSearch('23', undefined, 1234)).toBe(true)
    expect(matchesAccountingSearch('99', 'Trading Fees', 1234)).toBe(false)
  })
})
