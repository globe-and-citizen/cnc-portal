import {
  buildRawBankTransactions,
  formatBankTransactionDate,
  getBankTransactionTypeColor
} from '../bank'
import { describe, expect, it } from 'vitest'
import { formatDateTime, fromUnix } from '@/utils/format'
import type { BankEventFeed } from '@/types/contract-events/bank'
import { zeroAddress } from 'viem'

const BANK_ADDRESS = '0x1111111111111111111111111111111111111111'
const USER_A = '0x2222222222222222222222222222222222222222'
const USER_B = '0x3333333333333333333333333333333333333333'
const USDC_ADDRESS = '0xa3492d046095affe351cfac15de9b86425e235db'
const USDT_ADDRESS = '0xc5fA85B5C5f9C3A17f5A24b2B55B4516C3A4fA5B'

const buildBankEvents = (): BankEventFeed => ({
  bankDeposits: {
    items: [
      {
        id: '0xdeposithash-0',
        contractAddress: BANK_ADDRESS,
        depositor: USER_A,
        amount: '1000000000000000000',
        timestamp: 10
      }
    ]
  },
  bankTokenDeposits: {
    items: [
      {
        id: '0xtokendeposithash-0',
        contractAddress: BANK_ADDRESS,
        depositor: USER_A,
        token: USDC_ADDRESS,
        amount: '3000000',
        timestamp: 20
      }
    ]
  },
  bankTransfers: {
    items: [
      {
        id: '0xtransferhash-0',
        sender: USER_A,
        to: USER_B,
        amount: '500000',
        timestamp: 30
      }
    ]
  },
  bankTokenTransfers: {
    items: [
      {
        id: '0xtokentransferhash-0',
        sender: USER_B,
        to: USER_A,
        token: USDT_ADDRESS,
        amount: '7000000',
        timestamp: 40
      }
    ]
  },
  bankDividendDistributionTriggereds: {
    items: [
      {
        id: '0xdividendhash-0',
        contractAddress: BANK_ADDRESS,
        investor: USER_A,
        token: USDC_ADDRESS,
        totalAmount: '9000000',
        timestamp: 50
      }
    ]
  },
  bankFeePaids: {
    items: [
      {
        id: '0xfeehash1-0',
        contractAddress: BANK_ADDRESS,
        feeCollector: USER_B,
        token: USDC_ADDRESS,
        amount: '100000',
        timestamp: 60
      },
      {
        id: '0xfeehash2-0',
        contractAddress: BANK_ADDRESS,
        feeCollector: USER_A,
        token: null,
        amount: '200000',
        timestamp: 61
      }
    ]
  },
  bankOwnershipTransferreds: {
    items: [
      {
        id: '0xownershiphash-0',
        contractAddress: BANK_ADDRESS,
        previousOwner: USER_A,
        newOwner: USER_B,
        timestamp: 80
      }
    ]
  },
  bankTokenSupportAddeds: {
    items: [
      {
        id: '0xtokensupportaddedhash-0',
        contractAddress: BANK_ADDRESS,
        tokenAddress: USDC_ADDRESS,
        timestamp: 81
      }
    ]
  },
  bankTokenSupportRemoveds: {
    items: [
      {
        id: '0xtokensupportremovedhash-0',
        contractAddress: BANK_ADDRESS,
        tokenAddress: USDT_ADDRESS,
        timestamp: 82
      }
    ]
  },
  rawContractTokenTransfers: {
    items: [
      {
        id: '0xrawin-0',
        tokenAddress: USDC_ADDRESS,
        contractAddress: BANK_ADDRESS,
        direction: 'in',
        from: USER_A,
        to: BANK_ADDRESS,
        amount: '1',
        timestamp: 70
      },
      {
        id: '0xrawout-0',
        tokenAddress: USDC_ADDRESS,
        contractAddress: BANK_ADDRESS,
        direction: 'out',
        from: BANK_ADDRESS,
        to: USER_B,
        amount: '2',
        timestamp: 71
      },
      {
        id: '0xrawinternal-0',
        tokenAddress: USDC_ADDRESS,
        contractAddress: BANK_ADDRESS,
        direction: 'internal',
        from: USER_A,
        to: USER_B,
        amount: '3',
        timestamp: 72
      }
    ]
  }
})

describe('bankTransactionUtil', () => {
  it('builds and sorts bank transactions from all event sections', () => {
    const transactions = buildRawBankTransactions(buildBankEvents())
    const byType = new Map(transactions.map((row) => [row.type, row]))

    expect(transactions[0]?.txHash).toBe('0xtokensupportremovedhash')
    expect(transactions.map((row) => row.type)).toEqual(
      expect.arrayContaining([
        'deposit',
        'tokenDeposit',
        'transfer',
        'tokenTransfer',
        'dividendDistribution',
        'feePaid',
        'rawTokenIn',
        'rawTokenOut',
        'rawTokenInternal',
        'ownershipTransferred',
        'tokenSupportAdded',
        'tokenSupportRemoved'
      ])
    )
    expect(byType.get('deposit')?.tokenAddress).toBe(zeroAddress)
    expect(byType.get('tokenDeposit')?.tokenAddress).toBe(USDC_ADDRESS)
    expect(byType.get('tokenTransfer')?.tokenAddress).toBe(USDT_ADDRESS)
    expect(byType.get('dividendDistribution')?.to).toBe(USER_A)
    expect(
      transactions.filter((row) => row.type === 'feePaid').map((row) => row.tokenAddress)
    ).toEqual(expect.arrayContaining([USDC_ADDRESS, zeroAddress]))
    expect(byType.get('ownershipTransferred')).toMatchObject({
      from: USER_A,
      to: USER_B,
      amount: '0'
    })
    expect(byType.get('tokenSupportAdded')).toMatchObject({
      to: USDC_ADDRESS,
      tokenAddress: USDC_ADDRESS,
      amount: '0'
    })
    expect(byType.get('tokenSupportRemoved')).toMatchObject({
      to: USDT_ADDRESS,
      tokenAddress: USDT_ADDRESS,
      amount: '0'
    })
  })

  it('[AC-US-ACCOUNTS-BANK-003-06] keeps direct transfers once and removes event-backed duplicates', () => {
    const events = buildBankEvents()
    // A raw incoming transfer sharing a tx + token with the tokenDeposit above
    // is the same movement — it must not surface a second time.
    events.rawContractTokenTransfers.items.push({
      id: '0xtokendeposithash-1',
      tokenAddress: USDC_ADDRESS,
      contractAddress: BANK_ADDRESS,
      direction: 'in',
      from: USER_A,
      to: BANK_ADDRESS,
      amount: '3000000',
      timestamp: 20
    })
    // A raw incoming transfer with no matching Bank event (e.g. a credit funding
    // sweep) must be kept.
    events.rawContractTokenTransfers.items.push({
      id: '0xcreditsweep-0',
      tokenAddress: USDC_ADDRESS,
      contractAddress: BANK_ADDRESS,
      direction: 'in',
      from: USER_B,
      to: BANK_ADDRESS,
      amount: '4000000',
      timestamp: 90
    })

    const transactions = buildRawBankTransactions(events)
    const rawIns = transactions.filter((row) => row.type === 'rawTokenIn')

    expect(rawIns.some((row) => row.txHash === '0xtokendeposithash')).toBe(false)
    expect(rawIns.some((row) => row.txHash === '0xcreditsweep')).toBe(true)
  })

  it('returns an empty array when query data is undefined', () => {
    expect(buildRawBankTransactions()).toEqual([])
    expect(buildRawBankTransactions(null)).toEqual([])
  })

  it('formats bank transaction dates from unix timestamps', () => {
    expect(formatBankTransactionDate(0)).toBe(formatDateTime(fromUnix(0)))
  })

  it('maps transaction type to badge colors', () => {
    expect(getBankTransactionTypeColor('TokenDeposit')).toBe('success')
    expect(getBankTransactionTypeColor('tokenTransfer')).toBe('info')
    expect(getBankTransactionTypeColor('rawTokenOut')).toBe('info')
    expect(getBankTransactionTypeColor('dividendDistribution')).toBe('warning')
    expect(getBankTransactionTypeColor('feePaid')).toBe('error')
    expect(getBankTransactionTypeColor('ownerChanged')).toBe('neutral')
  })
})
