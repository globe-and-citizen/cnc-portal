import * as queries from '@/queries'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import CashRemunerationMonthlyClaim from '../CashRemunerationMonthlyClaim.vue'
import TrendIndicator from '@/components/ui/TrendIndicator.vue'
import { createTestingPinia } from '@pinia/testing'
import { mockLog } from '@/tests/mocks/utils.mock'
import { ref } from 'vue'
import { shallowMount } from '@vue/test-utils'

interface MockClaims {
  data: Array<{ id: number; updatedAt: string; minutesWorked: number; wage: object }>
  total: number
}

const buildMockClaimsValue = (): MockClaims => ({
  data: [
    {
      id: 1,
      updatedAt: new Date().toISOString(),
      minutesWorked: 300,
      wage: {
        ratePerHour: [{ type: 'native', amount: 2 }]
      }
    }
  ],
  total: 1
})
const mockClaims = ref<MockClaims | null>(buildMockClaimsValue())
const mockError = ref<unknown>(null)

describe('CashRemunerationMonthlyClaim.vue', () => {
  const createComponent = () => {
    return shallowMount(CashRemunerationMonthlyClaim, {
      global: {
        plugins: [createTestingPinia({ createSpy: vi.fn })],
        stubs: {
          OverviewCard: {
            name: 'OverviewCard',
            props: ['title', 'subtitle', 'color', 'cardIcon', 'loading'],
            template: '<div><slot /></div>'
          }
        }
      }
    })
  }

  beforeEach(() => {
    vi.clearAllMocks()
    mockClaims.value = buildMockClaimsValue()
    mockError.value = null

    vi.spyOn(queries, 'useGetTeamWeeklyClaimsQuery').mockImplementation(
      () =>
        ({
          data: mockClaims,
          isLoading: ref(false),
          error: mockError
        }) as ReturnType<typeof queries.useGetTeamWeeklyClaimsQuery>
    )
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it('renders the component properly', () => {
    const wrapper = createComponent()
    expect(wrapper.exists()).toBe(true)
  })

  it('[AC-US-PAYROLL-013-06] computes the current UTC month withdrawn total for OverviewCard', () => {
    const wrapper = createComponent()
    const card = wrapper.findComponent({ name: 'OverviewCard' })

    expect(card.props('title')).toBe('$20K')
  })

  it('[AC-US-PAYROLL-013-06] excludes withdrawn claims outside the current UTC month', () => {
    const now = new Date()
    const currentMonthStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1))
    const previousMonthEnd = new Date(currentMonthStart.getTime() - 1)
    const nextMonthStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 1))
    const currentClaim = buildMockClaimsValue().data[0]

    mockClaims.value = {
      data: [
        { ...currentClaim, id: 1, updatedAt: currentMonthStart.toISOString() },
        { ...currentClaim, id: 2, updatedAt: previousMonthEnd.toISOString() },
        { ...currentClaim, id: 3, updatedAt: nextMonthStart.toISOString() }
      ],
      total: 3
    }

    const wrapper = createComponent()
    const card = wrapper.findComponent({ name: 'OverviewCard' })

    expect(card.props('title')).toBe('$20K')
  })

  it('[AC-US-PAYROLL-013-08] stops the regular rate at the weekly limit and adds overtime pay', () => {
    const updatedAt = new Date().toISOString()
    const cappedWage = {
      maximumHoursPerWeek: 25,
      ratePerHour: [{ type: 'usdc', amount: 9 }],
      overtimeRatePerHour: [{ type: 'sher', amount: 5 }]
    }
    const overtimeWage = {
      maximumHoursPerWeek: 35,
      ratePerHour: [{ type: 'sher', amount: 1 }],
      overtimeRatePerHour: [{ type: 'usdc', amount: 7 }]
    }
    mockClaims.value = {
      data: [
        { id: 1, updatedAt, minutesWorked: 27.5 * 60, wage: cappedWage },
        { id: 2, updatedAt, minutesWorked: 40 * 60, wage: overtimeWage }
      ],
      total: 2
    }

    const card = createComponent().findComponent({ name: 'OverviewCard' })

    // 25h × 9 USDC + 5h of overtime × 7 USDC; SHER has no fiat price here.
    expect(card.props('title')).toBe('$260')
  })

  it('returns empty title when weekly claims are missing', () => {
    mockClaims.value = null

    const wrapper = createComponent()
    const card = wrapper.findComponent({ name: 'OverviewCard' })

    expect(card.props('title')).toBe('')
  })

  it('handles query error state changes without crashing', async () => {
    const wrapper = createComponent()

    mockError.value = new Error('Fetch error')
    await wrapper.vm.$nextTick()

    expect(wrapper.exists()).toBe(true)
    expect(mockLog.error).toHaveBeenCalledWith(
      'Failed to fetch monthly withdrawn amount',
      expect.any(Error)
    )
  })

  it('[AC-US-PAYROLL-013-09] compares with the same days of last month', () => {
    vi.useFakeTimers({ now: new Date('2026-12-10T12:00:00Z'), toFake: ['Date'] })
    const claim = buildMockClaimsValue().data[0]
    mockClaims.value = {
      data: [
        { ...claim, id: 1, minutesWorked: 90, updatedAt: '2026-12-05T14:00:00Z' },
        { ...claim, id: 2, minutesWorked: 120, updatedAt: '2026-11-05T14:00:00Z' },
        { ...claim, id: 3, minutesWorked: 600, updatedAt: '2026-11-20T14:00:00Z' }
      ],
      total: 3
    }

    const trend = createComponent().findComponent(TrendIndicator)

    expect(trend.props()).toEqual({ change: -25, period: 'last month' })
  })

  it('[AC-US-PAYROLL-013-09] shows no trend when nothing was withdrawn last month', () => {
    expect(createComponent().findComponent(TrendIndicator).props('change')).toBeNull()
  })

  it('passes withdrawn status to weekly-claims query', () => {
    createComponent()

    expect(queries.useGetTeamWeeklyClaimsQuery).toHaveBeenCalledWith(
      expect.objectContaining({
        queryParams: expect.objectContaining({ status: 'withdrawn' })
      })
    )
  })
})
