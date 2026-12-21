import {
  buildRawTransactions,
  extractTxHashFromId,
  mapIncomingTransfersToTokenDeposits
} from '../raw'
import { describe, expect, it } from 'vitest'

describe('raw transaction history', () => {
  it('combines available feeds newest first without reordering any source', () => {
    const transfers = [{ timestamp: 1 }, { timestamp: 3 }]
    expect(buildRawTransactions([undefined, transfers, null, [{ timestamp: 2 }]])).toEqual([
      { timestamp: 3 },
      { timestamp: 2 },
      { timestamp: 1 }
    ])
    expect(transfers).toEqual([{ timestamp: 1 }, { timestamp: 3 }])
  })

  it('maps a token deposit to its transaction without losing counterparties or raw quantity', () => {
    expect(mapIncomingTransfersToTokenDeposits(undefined)).toEqual([])
    expect(extractTxHashFromId('0xcafe')).toBe('0xcafe')
    expect(
      mapIncomingTransfersToTokenDeposits([
        {
          id: '0xcafe-2',
          timestamp: 15,
          contractAddress: 'sender',
          to: 'receiver',
          token: 'token',
          amount: '999999999999999999'
        }
      ])
    ).toEqual([
      {
        txHash: '0xcafe',
        timestamp: 15,
        from: 'sender',
        to: 'receiver',
        tokenAddress: 'token',
        amount: '999999999999999999',
        type: 'tokenDeposit'
      }
    ])
  })
})
