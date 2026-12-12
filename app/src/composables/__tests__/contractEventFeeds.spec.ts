import { describe, expect, it, vi } from 'vitest'
import type { EventsViaLogsOptions } from '../eventsViaLogs'
import { useCashRemunerationEventsViaLogs } from '../cashRemuneration/useCashRemunerationEventsViaLogs'
import { useExpenseEventsViaLogs } from '../expense/useExpenseEventsViaLogs'
import { useFixedReturnEventsViaLogs } from '../fixedReturn/useFixedReturnEventsViaLogs'
import { useInvestorEventsViaLogs } from '../investor/useInvestorEventsViaLogs'
import { useSafeDepositRouterEventsViaLogs } from '../investor/useSafeDepositRouterEventsViaLogs'

import { useVestingEventsViaLogs } from '../vesting/useVestingEventsViaLogs'

const { scan } = vi.hoisted(() => ({ scan: vi.fn() }))
vi.mock('@/composables/eventsViaLogs', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../eventsViaLogs')>()),
  useContractEventsViaLogs: scan
}))

const contract = '0x1111111111111111111111111111111111111111'
const alice = '0x2222222222222222222222222222222222222222'
const bob = '0x3333333333333333333333333333333333333333'
const token = '0x4444444444444444444444444444444444444444'
const hash = '0x1234'
const timestamp = 1710000000
const args = {
  addressWhoChanged: alice,
  amount: 19n,
  index: 7n,
  member: bob,
  depositor: alice,
  disabledBy: bob,
  distributor: bob,
  enabledBy: alice,
  fundingTarget: 999n,
  interestRateBps: 125n,
  lender: alice,
  newAddress: bob,
  newMultiplier: 7n,
  newOfficerAddress: bob,
  newOwner: bob,
  newSafe: bob,
  offerId: 3n,
  oldAddress: alice,
  oldMultiplier: 5n,
  oldSafe: alice,
  ownerAddress: bob,
  previousOwner: alice,
  reason: 'transfer failed',
  shareholder: alice,
  shareholderCount: 45n,
  sherAmount: 600n,
  signatureHash: '0xabcd',
  to: bob,
  token,
  tokenAddress: token,
  tokenAmount: 300n,
  tokenSymbol: 'USDC',
  totalAmount: 9999n,
  totalFunded: 321n,
  withdrawer: alice
}
type Feed = Record<string, { items: unknown[] }>
type Case = readonly [eventName: string, collection: string, fields: Record<string, unknown>]
type FeedReader = (address: string) => unknown

function fold(reader: FeedReader, eventName: string, transactionHash: string | null = hash) {
  reader(contract)
  const options: EventsViaLogsOptions<Feed> = scan.mock.lastCall![0]
  const out = options.empty()
  const id = `${transactionHash}-0`
  options.mapEvent({
    out,
    id,
    timestamp,
    contract,
    args,
    eventName,
    log: { eventName, args, address: contract, blockNumber: 7n, transactionHash, logIndex: 0 }
  })
  return { out, options, id }
}

function testFeed(queryKey: string, reader: FeedReader, cases: Case[]) {
  describe(queryKey, () => {
    it.each(cases)('maps %s into %s', (eventName, collection, fields) => {
      const { out, options, id } = fold(reader, eventName)
      expect(options.queryKey).toBe(queryKey)
      expect(options.contractAddress).toBe(contract)
      expect(options.eventAbi).toContainEqual(
        expect.objectContaining({ type: 'event', name: eventName })
      )
      expect(out[collection]?.items).toEqual([
        { id, timestamp, contractAddress: contract, ...fields }
      ])
      expect(Object.values(out).flatMap(({ items }) => items)).toHaveLength(1)
      expect(options.empty()[collection]?.items).toEqual([])
    })
    it('keeps the feed empty for an unrelated event', () => {
      const { out } = fold(reader, 'UnrelatedEvent')
      expect(Object.values(out).every(({ items }) => items.length === 0)).toBe(true)
    })
  })
}

testFeed('investor-events-logs', useInvestorEventsViaLogs, [
  ['Minted', 'investorMints', { shareholder: alice, amount: '19' }],
  [
    'DividendDistributed',
    'investorDividendDistributeds',
    { distributor: bob, token, totalAmount: '9999', shareholderCount: '45' }
  ],
  ['DividendPaid', 'investorDividendPaids', { shareholder: alice, token, amount: '19' }],
  [
    'DividendPaymentFailed',
    'investorDividendPaymentFaileds',
    { shareholder: alice, token, amount: '19', reason: 'transfer failed' }
  ]
])

testFeed('safe-deposit-router-events-logs', useSafeDepositRouterEventsViaLogs, [
  [
    'Deposited',
    'safeDeposits',
    { depositor: alice, token, tokenAmount: '300', sherAmount: '600', txHash: hash }
  ],
  ['DepositsEnabled', 'safeDepositsEnableds', { enabledBy: alice }],
  ['DepositsDisabled', 'safeDepositsDisableds', { disabledBy: bob }],
  ['SafeAddressUpdated', 'safeAddressUpdateds', { oldSafe: alice, newSafe: bob }],
  ['MultiplierUpdated', 'safeMultiplierUpdateds', { oldMultiplier: '5', newMultiplier: '7' }]
])

it('preserves a deposit with an unavailable transaction hash', () => {
  const { out, id } = fold(useSafeDepositRouterEventsViaLogs, 'Deposited', null)
  expect(out.safeDeposits?.items).toEqual([
    {
      id,
      timestamp,
      contractAddress: contract,
      depositor: alice,
      token,
      tokenAmount: '300',
      sherAmount: '600'
    }
  ])
})

testFeed('expense-events-logs', useExpenseEventsViaLogs, [
  ['Deposited', 'expenseDeposits', { depositor: alice, amount: '19' }],
  ['TokenDeposited', 'expenseTokenDeposits', { depositor: alice, token, amount: '19' }],
  ['Transfer', 'expenseTransfers', { withdrawer: alice, to: bob, amount: '19' }],
  ['TokenTransfer', 'expenseTokenTransfers', { withdrawer: alice, to: bob, token, amount: '19' }],
  ['ApprovalActivated', 'expenseApprovals', { signatureHash: '0xabcd', activated: true }],
  ['ApprovalDeactivated', 'expenseApprovals', { signatureHash: '0xabcd', activated: false }],
  [
    'OwnerTreasuryWithdrawNative',
    'expenseOwnerTreasuryWithdrawNatives',
    { ownerAddress: bob, amount: '19' }
  ],
  [
    'OwnerTreasuryWithdrawToken',
    'expenseOwnerTreasuryWithdrawTokens',
    { ownerAddress: bob, token, amount: '19' }
  ],
  ['TokenSupportAdded', 'expenseTokenSupportAddeds', { tokenAddress: token }],
  ['TokenSupportRemoved', 'expenseTokenSupportRemoveds', { tokenAddress: token }],
  [
    'TokenAddressChanged',
    'expenseTokenAddressChangeds',
    { addressWhoChanged: alice, tokenSymbol: 'USDC', oldAddress: alice, newAddress: bob }
  ],
  ['OwnershipTransferred', 'expenseOwnershipTransferreds', { previousOwner: alice, newOwner: bob }]
])

testFeed('cash-remuneration-events-logs', useCashRemunerationEventsViaLogs, [
  ['Deposited', 'cashRemunerationDeposits', { depositor: alice, amount: '19' }],
  ['Withdraw', 'cashRemunerationWithdraws', { withdrawer: alice, amount: '19' }],
  [
    'WithdrawToken',
    'cashRemunerationWithdrawTokens',
    { withdrawer: alice, tokenAddress: token, amount: '19' }
  ],
  ['WageClaimEnabled', 'cashRemunerationWageClaims', { signatureHash: '0xabcd', enabled: true }],
  ['WageClaimDisabled', 'cashRemunerationWageClaims', { signatureHash: '0xabcd', enabled: false }],
  [
    'OwnerTreasuryWithdrawNative',
    'cashRemunerationOwnerTreasuryWithdrawNatives',
    { ownerAddress: bob, amount: '19' }
  ],
  [
    'OwnerTreasuryWithdrawToken',
    'cashRemunerationOwnerTreasuryWithdrawTokens',
    { ownerAddress: bob, tokenAddress: token, amount: '19' }
  ],
  ['OfficerAddressUpdated', 'cashRemunerationOfficerUpdateds', { newOfficerAddress: bob }],
  ['TokenSupportAdded', 'cashRemunerationTokenSupportAddeds', { tokenAddress: token }],
  ['TokenSupportRemoved', 'cashRemunerationTokenSupportRemoveds', { tokenAddress: token }],
  [
    'OwnershipTransferred',
    'cashRemunerationOwnershipTransferreds',
    { previousOwner: alice, newOwner: bob }
  ]
])

testFeed('fixed-return-events-logs', useFixedReturnEventsViaLogs, [
  [
    'LendingOfferCreated',
    'fixedReturnLendingOfferCreateds',
    { offerId: '3', token, fundingTarget: '999', interestRateBps: '125' }
  ],
  ['FundsLent', 'fixedReturnFundsLents', { offerId: '3', lender: alice, amount: '19' }],
  ['LenderRepaid', 'fixedReturnLenderRepaids', { offerId: '3', lender: alice, amount: '19' }],
  ['LendingOfferFunded', 'fixedReturnLendingOfferFundeds', { offerId: '3' }],
  ['LendingOfferRefundable', 'fixedReturnLendingOfferRefundables', { offerId: '3' }],
  [
    'PartialFundingAccepted',
    'fixedReturnPartialFundingAccepteds',
    { offerId: '3', totalFunded: '321' }
  ],
  [
    'PrincipalRefunded',
    'fixedReturnPrincipalRefundeds',
    { offerId: '3', lender: alice, amount: '19' }
  ],
  ['RefundsDistributed', 'fixedReturnRefundsDistributeds', { offerId: '3', totalAmount: '9999' }],
  [
    'RepaymentDistributed',
    'fixedReturnRepaymentDistributeds',
    { offerId: '3', totalAmount: '9999' }
  ],
  [
    'OwnershipTransferred',
    'fixedReturnOwnershipTransferreds',
    { previousOwner: alice, newOwner: bob }
  ],
  ['TokenSupportAdded', 'fixedReturnTokenSupportAddeds', { tokenAddress: token }],
  ['TokenSupportRemoved', 'fixedReturnTokenSupportRemoveds', { tokenAddress: token }]
])

testFeed('vesting-events-logs', useVestingEventsViaLogs, [
  ['VestingCreated', 'vestingCreateds', { member: bob, scheduleIndex: '7', amount: '19' }],
  ['TokensReleased', 'vestingTokensReleaseds', { member: bob, scheduleIndex: '7', amount: '19' }],
  ['VestingStopped', 'vestingStoppeds', { member: bob, scheduleIndex: '7' }]
])
