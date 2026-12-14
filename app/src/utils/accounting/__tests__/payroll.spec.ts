import { ADDR, draftUsdValue, makeCtx } from './fixtures'
import { describe, expect, it } from 'vitest'
import { mapPayroll } from '@/utils/accounting/mappers/payroll'

const ctx = makeCtx()

describe('mapPayroll settlements', () => {
  it('settles a native wage withdrawal against Wage Payable (UC-CASH-03)', () => {
    const [entry] = mapPayroll(
      {
        withdraws: [
          {
            id: 'w1',
            contractAddress: ADDR.payroll,
            withdrawer: ADDR.member,
            amount: '1000000000000000000',
            timestamp: 100
          }
        ]
      },
      ctx
    )
    expect(entry).toMatchObject({
      useCase: 'UC-CASH-03',
      debit: 'Wage Payable',
      credit: 'Cash — Payroll',
      enrichment: 'needs-off-chain-data'
    })
    expect(draftUsdValue(entry)).toBe(2)
  })

  it('books a SHER WithdrawToken as the equity leg (SHERS To Be Issued → Investor Equity)', () => {
    const [entry] = mapPayroll(
      {
        withdrawTokens: [
          {
            id: 'w2',
            contractAddress: ADDR.payroll,
            withdrawer: ADDR.member,
            tokenAddress: ADDR.sherToken,
            amount: '10000000',
            timestamp: 100
          }
        ]
      },
      ctx
    )
    expect(entry).toMatchObject({
      useCase: 'UC-CASH-03',
      debit: 'SHERS To Be Issued',
      credit: 'Investor Equity',
      token: 'sher',
      shares: 10
    })
    expect(draftUsdValue(entry)).toBe(5) // 10 SHER * $0.50
  })

  it('books a USDC WithdrawToken as a cash settlement', () => {
    const [entry] = mapPayroll(
      {
        withdrawTokens: [
          {
            id: 'w3',
            contractAddress: ADDR.payroll,
            withdrawer: ADDR.member,
            tokenAddress: ADDR.usdcToken,
            amount: '3000000',
            timestamp: 100
          }
        ]
      },
      ctx
    )
    expect(entry).toMatchObject({ debit: 'Wage Payable', credit: 'Cash — Payroll', token: 'usdc' })
  })

  it('books a deposit as internal funding from its source pocket', () => {
    const [entry] = mapPayroll(
      {
        deposits: [
          {
            id: 'dep',
            contractAddress: ADDR.payroll,
            depositor: ADDR.bank,
            amount: '1000000',
            timestamp: 100
          }
        ]
      },
      ctx
    )
    expect(entry).toMatchObject({
      useCase: 'INTERNAL',
      debit: 'Cash — Payroll',
      credit: 'Cash — Bank',
      internal: true
    })
  })

  it('drops the empty GO leg of a SHER-only claim, keeping just the share issuance', () => {
    // A claim paid only in SHER still fires a native Withdraw(employee, 0) for the
    // wage's zero-rate GO component (the contract emits per component, no >0 guard).
    // Only the SHER equity leg should survive — no phantom $0 "Wage settlement".
    const entries = mapPayroll(
      {
        withdraws: [
          {
            id: 'go-0',
            contractAddress: ADDR.payroll,
            withdrawer: ADDR.member,
            amount: '0',
            timestamp: 100
          }
        ],
        withdrawTokens: [
          {
            id: 'sher-25',
            contractAddress: ADDR.payroll,
            withdrawer: ADDR.member,
            tokenAddress: ADDR.sherToken,
            amount: '25000000',
            timestamp: 100
          }
        ]
      },
      ctx
    )
    expect(entries).toHaveLength(1)
    expect(entries[0]).toMatchObject({
      debit: 'SHERS To Be Issued',
      credit: 'Investor Equity',
      token: 'sher',
      shares: 25
    })
  })

  it('keeps a non-zero native base unit even when its source projection rounds to $0.00', () => {
    // A few wei of the 18-decimal native token still represent source evidence,
    // even though the current quantity and money displays round them to zero.
    const entries = mapPayroll(
      {
        withdraws: [
          {
            id: 'dust',
            contractAddress: ADDR.payroll,
            withdrawer: ADDR.member,
            amount: '1000000', // 1e6 wei ≈ 1e-12 native → rounds to 0 at 6 dp
            timestamp: 100
          }
        ]
      },
      ctx
    )
    expect(entries).toHaveLength(1)
    expect(entries[0]?.rawAmount).toBe('1000000')
  })

  it('books an owner sweep back to Bank as an internal move', () => {
    const [entry] = mapPayroll(
      {
        ownerTreasuryWithdrawNatives: [
          {
            id: 's1',
            contractAddress: ADDR.payroll,
            ownerAddress: ADDR.founder,
            amount: '1000000000000000000',
            timestamp: 100
          }
        ]
      },
      ctx
    )
    expect(entry).toMatchObject({
      useCase: 'INTERNAL',
      debit: 'Cash — Bank',
      credit: 'Cash — Payroll',
      internal: true
    })
  })
  it('records a token sweep to the Bank and excludes an empty token withdrawal', () => {
    const common = { contractAddress: ADDR.payroll, tokenAddress: ADDR.usdcToken, timestamp: 100 }
    const entries = mapPayroll(
      {
        withdrawTokens: [{ ...common, id: 'empty', withdrawer: ADDR.member, amount: '0' }],
        ownerTreasuryWithdrawTokens: [
          { ...common, id: 'sweep', ownerAddress: ADDR.founder, amount: '2000000' }
        ]
      },
      ctx
    )
    expect(entries).toHaveLength(1)
    expect(entries[0]).toMatchObject({
      debit: 'Cash — Bank',
      credit: 'Cash — Payroll',
      token: 'usdc',
      rawAmount: '2000000',
      internal: true
    })
  })
})
