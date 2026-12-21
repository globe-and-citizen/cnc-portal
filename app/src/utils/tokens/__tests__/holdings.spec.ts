import { describe, expect, it } from 'vitest'
import { makeTokenBalance, mockUseContractBalance } from '@/tests/mocks'
import { tokenHoldingIcon, tokenHoldingRows } from '../holdings'
import EthereumIcon from '@/assets/Ethereum.png'
import MaticIcon from '@/assets/matic-logo.png'
import USDCIcon from '@/assets/usdc.png'

describe('holdings table', () => {
  it.each([
    ['USDC', USDCIcon],
    ['USDCe', USDCIcon],
    ['ETH', EthereumIcon],
    ['POL', MaticIcon],
    ['TEST', null]
  ] as const)('selects the display icon for %s', (symbol, expected) => {
    expect(tokenHoldingIcon(symbol)).toBe(expected)
  })

  it('shows no rows before balances arrive and preserves the raw fractional quantity afterwards', () => {
    expect(tokenHoldingRows()).toEqual([])
    const entry = makeTokenBalance({
      token: { name: 'Example', symbol: 'TEST', decimals: 6 },
      raw: 1234567n,
      amount: 1.234567,
      localPrice: 2
    })
    expect(
      tokenHoldingRows({ balances: [entry], total: mockUseContractBalance.total.value })
    ).toMatchObject([
      {
        rank: 1,
        name: 'Example',
        icon: null,
        quantity: '1.234567',
        amount: 1.234567,
        price: 2,
        balance: entry.value.local.value
      }
    ])
  })
})
