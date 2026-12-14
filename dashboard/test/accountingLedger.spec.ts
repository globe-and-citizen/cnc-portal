import { describe, expect, it } from 'vitest'
import type { PolygonTokenTransfer } from '~/api/polygonscan'
import type { PolymarketActivity } from '~/types/polymarket'
import { buildLedger } from '~/utils/accounting'

function transfer(hash: string, overrides: Partial<PolygonTokenTransfer> = {}): PolygonTokenTransfer {
  return {
    hash,
    from: 'exchange',
    to: 'wallet',
    timeStamp: '',
    blockNumber: '1',
    contractAddress: 'usdc',
    tokenName: 'USD Coin',
    tokenSymbol: 'USDC',
    tokenDecimal: '6',
    value: '1000000',
    ...overrides
  }
}

describe('wallet accounting ledger', () => {
  it('separates cash rewards and redeems from cash-neutral activities and values partial position data', () => {
    const activities: PolymarketActivity[] = [
      { type: 'REWARD', usdcSize: 3 },
      { type: 'MAKER_REBATE', usdcSize: 2 },
      { type: 'REFERRAL_REWARD', usdcSize: 1 },
      { type: 'REDEEM', usdcSize: 7 },
      { type: 'CONVERSION', usdcSize: 4 },
      {}
    ]
    const { entries, summary } = buildLedger({
      proxyWallet: 'wallet', activities, transfers: [], positions: [{ realizedPnl: 5 }, {}]
    })
    expect(entries.map(({ category, cashFlow }) => [category, cashFlow])).toEqual([
      ['REWARD', 3], ['MAKER_REBATE', 2], ['REFERRAL_REWARD', 1], ['REDEEM', 7], ['CONVERSION', 0], ['OTHER', 0]
    ])
    expect(entries.at(-1)).toMatchObject({ id: 'pm-row-5-5', description: 'Polymarket activity', timestamp: 0 })
    expect(summary).toMatchObject({ totalRewards: 6, realizedPnl: 5, positionsRealizedPnl: 5, openPositionsValue: 0, unrealizedPnl: 0 })
  })

  it('reconciles multiple fills and stablecoin legs by hash using the latest timestamp and first available title', () => {
    const activities: PolymarketActivity[] = [
      { type: 'REDEEM', transactionHash: 'ABC' },
      { type: 'REDEEM', transactionHash: 'abc', timestamp: 3, title: 'Resolved market', usdcSize: 1 },
      { type: 'REWARD', transactionHash: 'bonus', usdcSize: 2 }
    ]
    const transfers = [
      transfer('abc'), transfer('ABC', { timeStamp: '4', value: '3000000' }), transfer('bonus'),
      transfer('abc', { from: 'wallet' }), transfer('ABC', { to: 'third-party' }),
      transfer('bonus', { tokenSymbol: 'ETH' })
    ]
    const { entries, summary } = buildLedger({ proxyWallet: ' Wallet ', activities, positions: [], transfers })
    const adjusted = entries.filter(entry => entry.category === 'SETTLEMENT_ADJUSTMENT')
    expect(adjusted).toHaveLength(2)
    expect(adjusted[0]).toMatchObject({ amount: 3, cashFlow: 3, description: 'Settlement adjustment — Resolved market', timestamp: 4 })
    expect(adjusted[1]).toMatchObject({ amount: 1, cashFlow: -1, description: 'Settlement adjustment', timestamp: 0 })
    expect(summary).toMatchObject({ currentCashBalance: 5, totalDeposits: 0, settlementAdjustmentCount: 2, settlementAdjustments: 2 })
  })

  it('counts a fill at the quoted price in trading volume without charging a fee', () => {
    const { summary } = buildLedger({
      proxyWallet: 'wallet', positions: [], transfers: [],
      activities: [{ type: 'TRADE', side: 'BUY', size: 4, price: 0.5, usdcSize: 2 }]
    })
    expect(summary).toMatchObject({ tradingVolume: 2, tradeCount: 1, totalFees: 0, feeTransactionCount: 0, openContractsAtCost: 2 })
  })

  it('uses stablecoin precision for incomplete transfer records and ignores zero amounts', () => {
    const { entries, summary } = buildLedger({
      proxyWallet: 'wallet', activities: [], positions: [],
      transfers: [transfer('fund', { tokenDecimal: '', value: '2500000' }), transfer('empty', { value: '' })]
    })
    expect(entries).toHaveLength(1)
    expect(entries[0]).toMatchObject({ category: 'DEPOSIT', timestamp: 0, amount: 2.5, cashFlow: 2.5 })
    expect(summary.currentCashBalance).toBe(2.5)
  })
})
