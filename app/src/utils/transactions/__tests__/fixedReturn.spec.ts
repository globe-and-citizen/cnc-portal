import { buildRawFixedReturnTransactions, formatFixedReturnTransactionDate } from '../fixedReturn'
import { describe, expect, it } from 'vitest'
import type { FixedReturnEventFeed } from '@/types/contract-events/fixedReturn'
import { formatDateTime } from '@/utils/format'
import { zeroAddress } from 'viem'

const contract = '0x1111111111111111111111111111111111111111'
const lender = '0x2222222222222222222222222222222222222222'
const token = '0x3333333333333333333333333333333333333333'
const blockTime = 1700000000

function event(id: string) {
  return { id: `${id}-0`, contractAddress: contract, offerId: '2', timestamp: blockTime }
}
const feed: FixedReturnEventFeed = {
  fixedReturnLendingOfferCreateds: { items: [{ ...event('create'), token, fundingTarget: '100' }] },
  fixedReturnFundsLents: { items: [{ ...event('lend'), lender, amount: '30' }] },
  fixedReturnLenderRepaids: { items: [{ ...event('repay'), lender, amount: '32' }] },
  fixedReturnLendingOfferFundeds: { items: [event('funded')] },
  fixedReturnLendingOfferRefundables: { items: [event('refundable')] },
  fixedReturnPartialFundingAccepteds: { items: [{ ...event('partial'), totalFunded: '81' }] },
  fixedReturnPrincipalRefundeds: { items: [{ ...event('refund'), amount: '30', lender }] },
  fixedReturnRefundsDistributeds: { items: [{ ...event('refunds'), totalAmount: '87' }] },
  fixedReturnRepaymentDistributeds: { items: [{ ...event('repayments'), totalAmount: '105' }] },
  fixedReturnOwnershipTransferreds: {
    items: [{ ...event('ownership'), previousOwner: lender, newOwner: contract }]
  },
  fixedReturnTokenSupportAddeds: { items: [{ ...event('add'), tokenAddress: token }] },
  fixedReturnTokenSupportRemoveds: { items: [{ ...event('remove'), tokenAddress: token }] }
}

describe('FixedReturn transaction history', () => {
  it.each([
    ['create', 'lendingOfferCreated', contract, contract, '100', token],
    ['lend', 'fundsLent', lender, contract, '30', token],
    ['repay', 'lenderRepaid', contract, lender, '32', token],
    ['funded', 'lendingOfferFunded', contract, contract, '0', token],
    ['refundable', 'lendingOfferRefundable', contract, contract, '0', token],
    ['partial', 'partialFundingAccepted', contract, contract, '81', token],
    ['refund', 'principalRefunded', contract, lender, '30', token],
    ['refunds', 'refundsDistributed', contract, contract, '87', token],
    ['repayments', 'repaymentDistributed', contract, contract, '105', token],
    ['ownership', 'ownershipTransferred', lender, contract, '0', zeroAddress],
    ['add', 'tokenSupportAdded', contract, token, '0', token],
    ['remove', 'tokenSupportRemoved', contract, token, '0', token]
  ])(
    'preserves the payment direction and amount of %s',
    (txHash, type, from, to, amount, tokenAddress) => {
      const rows = buildRawFixedReturnTransactions(feed)
      expect(rows).toHaveLength(12)
      expect(rows.find((row) => row.type === type)).toMatchObject({
        txHash,
        type,
        from,
        to,
        amount,
        tokenAddress,
        timestamp: blockTime
      })
    }
  )
  it('shows a missing offer token as unknown and handles an empty history', () => {
    expect(buildRawFixedReturnTransactions()).toEqual([])
    const rows = buildRawFixedReturnTransactions({
      ...feed,
      fixedReturnLendingOfferCreateds: { items: [] }
    })
    expect(rows.find((row) => row.type === 'fundsLent')).toMatchObject({
      offerId: '2',
      tokenAddress: zeroAddress
    })
    expect(formatFixedReturnTransactionDate(blockTime)).toBe(
      formatDateTime(new Date(blockTime * 1000))
    )
  })
})
