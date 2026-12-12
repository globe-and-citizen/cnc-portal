import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { EMPTY_VALUE } from '@/utils/format'
import { type VueWrapper } from '@vue/test-utils'
import { log } from '@/lib/logging'
import { mockInvestorReads } from '@/tests/mocks'
import { nextTick } from 'vue'
import { useCurrencyStore } from '@/stores/currencyStore'
import { useTeamStore } from '@/stores'

import {
  INVESTOR_ADDRESS,
  SAFE_ROUTER_ADDRESS,
  USDC_ADDRESS,
  ZERO_ADDRESS,
  buildInvestorResult,
  buildSafeResult,
  createWrapper
} from './InvestorsTransaction.fixture'

type AdvancedRow = {
  txHash: string
  amount: string
  amountUSD: number
  type: string
  token: string
}

const tableData = (wrapper: VueWrapper) =>
  wrapper.findComponent({ name: 'UTable' }).props('data') as AdvancedRow[]

const {
  eventFeedState,
  capture,
  mockGetTokenPrice,
  mockInvestorSymbolData,
  mockGetContractAddressByType
} = vi.hoisted(() => {
  const eventFeedState = {
    investorResult: null as unknown as { value: unknown },
    investorError: null as unknown as { value: Error | null },
    investorLoading: null as unknown as { value: boolean },
    safeResult: null as unknown as { value: unknown },
    safeError: null as unknown as { value: Error | null },
    safeLoading: null as unknown as { value: boolean }
  }
  // Records the address ref passed to each getLogs composable.
  const capture = {
    investor: null as unknown as { value: string },
    safe: null as unknown as { value: string }
  }
  const mockGetTokenPrice = vi.fn(() => 1)
  const mockInvestorSymbolData = { value: 'SHER' }
  const mockGetContractAddressByType = vi.fn((type: string) => {
    if (type === 'InvestorV1') return INVESTOR_ADDRESS
    if (type === 'SafeDepositRouter') return SAFE_ROUTER_ADDRESS
    return null
  })
  return {
    eventFeedState,
    capture,
    mockGetTokenPrice,
    mockInvestorSymbolData,
    mockGetContractAddressByType
  }
})

vi.mock('@/composables/investor/useInvestorEventsViaLogs', async () => {
  const { ref } = await import('vue')
  eventFeedState.investorResult = ref()
  eventFeedState.investorError = ref<Error | null>(null)
  eventFeedState.investorLoading = ref(false)
  return {
    useInvestorEventsViaLogs: (addr: { value: string }) => {
      capture.investor = addr
      return {
        data: eventFeedState.investorResult,
        error: eventFeedState.investorError,
        isPending: eventFeedState.investorLoading
      }
    }
  }
})

vi.mock('@/composables/investor/useSafeDepositRouterEventsViaLogs', async () => {
  const { ref } = await import('vue')
  eventFeedState.safeResult = ref()
  eventFeedState.safeError = ref<Error | null>(null)
  eventFeedState.safeLoading = ref(false)
  return {
    useSafeDepositRouterEventsViaLogs: (addr: { value: string }) => {
      capture.safe = addr
      return {
        data: eventFeedState.safeResult,
        error: eventFeedState.safeError,
        isPending: eventFeedState.safeLoading
      }
    }
  }
})

describe('InvestorsTransactions advanced', () => {
  let wrapper: VueWrapper

  beforeEach(() => {
    vi.clearAllMocks()
    eventFeedState.investorResult.value = {
      events: buildInvestorResult(),
      gaps: [],
      timestampGaps: []
    }
    eventFeedState.investorError.value = null
    eventFeedState.investorLoading.value = false
    eventFeedState.safeResult.value = { events: buildSafeResult(), gaps: [], timestampGaps: [] }
    eventFeedState.safeError.value = null
    eventFeedState.safeLoading.value = false
    mockGetTokenPrice.mockReturnValue(1)
    mockInvestorSymbolData.value = 'SHER'
    mockInvestorReads.symbol.data.value = 'SHER'
    mockGetContractAddressByType.mockImplementation((type: string) => {
      if (type === 'InvestorV1') return INVESTOR_ADDRESS
      if (type === 'SafeDepositRouter') return SAFE_ROUTER_ADDRESS
      return null
    })
    vi.mocked(useTeamStore).mockReturnValue({
      currentTeamMeta: { data: undefined },
      getContractAddressByType: mockGetContractAddressByType,
      getInvestorAddress: () =>
        mockGetContractAddressByType('Investor') || mockGetContractAddressByType('InvestorV1')
    } as never)
    vi.mocked(useCurrencyStore).mockReturnValue({
      localCurrency: { code: 'USD' },
      supportedTokens: [{ id: 'usdc', symbol: 'USDC', address: USDC_ADDRESS }],
      getTokenPrice: mockGetTokenPrice
    } as never)
  })

  afterEach(() => {
    if (wrapper) wrapper.unmount()
  })

  it('shows dividends as a share of the group, reports individual failures, and distinguishes a Safe configuration change', async () => {
    const base = { contractAddress: INVESTOR_ADDRESS, token: USDC_ADDRESS, timestamp: 1700000001 }
    const shareholder = buildInvestorResult().investorMints.items[0]!.shareholder
    eventFeedState.investorResult.value = {
      events: {
        ...buildInvestorResult(),
        investorDividendDistributeds: {
          items: [
            {
              ...base,
              id: '0xdividend-0',
              distributor: SAFE_ROUTER_ADDRESS,
              totalAmount: '10000000',
              shareholderCount: '2'
            }
          ]
        },
        investorDividendPaids: {
          items: [{ ...base, id: '0xdividend-1', shareholder, amount: '2500000' }]
        },
        investorDividendPaymentFaileds: {
          items: [
            {
              ...base,
              id: '0xdividend-2',
              shareholder,
              amount: '7500000',
              reason: 'Token transfer failed'
            }
          ]
        }
      }
    }
    eventFeedState.safeResult.value = {
      events: {
        ...buildSafeResult(),
        safeAddressUpdateds: {
          items: [{ ...base, id: '0xchange-0', oldSafe: shareholder, newSafe: SAFE_ROUTER_ADDRESS }]
        }
      }
    }
    wrapper = createWrapper()
    const parent = wrapper.get('tr[data-tx="0xdividend"]')
    expect(parent.get('[data-column="counterparty"]').text()).toBe('—')
    await parent.get('[aria-label="Expand transaction events"]').trigger('click')
    const children = wrapper.findAll('tr[data-depth="1"]')
    expect(children[0]?.get('[data-column="value"]').text()).toMatch(/25(\.00)?%/)
    expect(children[1]?.get('[data-column="type"]').text()).toContain('Token transfer failed')
    expect(children[1]?.get('[data-column="value"]').text()).toMatch(/75(\.00)?%/)
    const change = wrapper.get('tr[data-tx="0xchange"]')
    expect(change.get('[data-column="value"]').text()).toBe('—')
    expect(change.get('[data-column="type"]').text()).toContain('→')
    const pager = wrapper.getComponent({ name: 'TablePagination' })
    pager.vm.$emit('update:pageSize', 50)
    await nextTick()
    expect(pager.props('pageSize')).toBe(50)
    pager.vm.$emit('update:page', 1)
    await nextTick()
    expect(pager.props('page')).toBe(1)
  })

  it('uses fallback defaults when addresses are missing', () => {
    mockGetContractAddressByType.mockReturnValue(null)
    wrapper = createWrapper()
    // The getLogs composables receive the address computeds, which fall back to
    // '' when no contract is deployed (the composable then stays disabled).
    expect(capture.investor.value).toBe('')
    expect(capture.safe.value).toBe('')
  })

  it('preserves a genuine zero USD quote without assuming a stablecoin price', () => {
    mockGetTokenPrice.mockReturnValue(0)
    eventFeedState.safeResult.value = {
      events: {
        safeDeposits: {
          items: [
            {
              id: '0xusdcdeposit-0',
              contractAddress: SAFE_ROUTER_ADDRESS,
              depositor: '0x4444444444444444444444444444444444444444',
              token: USDC_ADDRESS,
              tokenAmount: '5000000',
              sherAmount: '0',
              timestamp: 1_700_000_300
            },
            {
              id: '0xnativedeposit-0',
              contractAddress: SAFE_ROUTER_ADDRESS,
              depositor: '0x5555555555555555555555555555555555555555',
              token: ZERO_ADDRESS,
              tokenAmount: 'not-a-number',
              sherAmount: '0',
              timestamp: 1_700_000_400
            }
          ]
        },
        safeDepositsEnableds: { items: [] },
        safeDepositsDisableds: { items: [] },
        safeAddressUpdateds: { items: [] },
        safeMultiplierUpdateds: { items: [] }
      },
      gaps: [],
      timestampGaps: []
    }
    wrapper = createWrapper()
    const data = tableData(wrapper)
    const usdcRow = data.find((row) => row.txHash === '0xusdcdeposit')
    const nativeRow = data.find((row) => row.txHash === '0xnativedeposit')
    expect(usdcRow?.amountUSD).toBe(0)
    expect(nativeRow?.amount).toBe('0')
    expect(nativeRow?.amountUSD).toBe(0)
  })

  it('[AC-US-SHER-003-08] presents an invalid Investor symbol as unavailable', () => {
    mockInvestorSymbolData.value = { unexpected: true } as unknown as string
    mockInvestorReads.symbol.data.value = { unexpected: true } as unknown as string
    wrapper = createWrapper()
    expect(tableData(wrapper).find((row) => row.type === 'mint')?.token).toBe(EMPTY_VALUE)
  })

  it('[AC-US-SHER-003-07] reports activity errors without replacing known rows', async () => {
    const logErrorSpy = vi.spyOn(log, 'error')
    wrapper = createWrapper()
    const investorQueryError = new Error('investor query failed')
    eventFeedState.investorError.value = investorQueryError
    await nextTick()
    expect(tableData(wrapper).some((row) => row.type === 'mint')).toBe(true)
    expect(logErrorSpy).toHaveBeenCalledWith(
      'RPC log investor transaction query error:',
      investorQueryError
    )

    const safeQueryError = new Error('safe router query failed')
    eventFeedState.safeError.value = safeQueryError
    await nextTick()
    expect(tableData(wrapper).some((row) => row.type === 'safeDeposit')).toBe(true)
    expect(logErrorSpy).toHaveBeenCalledWith(
      'RPC log safe deposit router transaction query error:',
      safeQueryError
    )

    eventFeedState.investorError.value = null
    eventFeedState.safeError.value = null
    await nextTick()
    eventFeedState.investorError.value = new Error('investor query failed')
    eventFeedState.safeError.value = new Error('safe router query failed')
    await nextTick()
    expect(
      logErrorSpy.mock.calls.filter(
        ([message]) => message === 'RPC log investor transaction query error:'
      )
    ).toHaveLength(3)
    expect(
      logErrorSpy.mock.calls.filter(
        ([message]) => message === 'RPC log safe deposit router transaction query error:'
      )
    ).toHaveLength(2)
  })
})
