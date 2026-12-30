import * as queries from '@/queries'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { ref, toValue } from 'vue'
import CashRemunerationPendingClaim from '../CashRemunerationPendingClaim.vue'
import OverviewCard from '@/components/ui/OverviewCard.vue'
import TrendIndicator from '@/components/ui/TrendIndicator.vue'
import { createTestingPinia } from '@pinia/testing'
import { mockLog } from '@/tests/mocks/utils.mock'
import { mockTeamStore } from '@/tests/mocks'
import { shallowMount } from '@vue/test-utils'

interface MockClaims {
  data: Array<{ id: number; minutesWorked: number; wage: object }>
  total: number
}

const buildMockClaimsValue = (): MockClaims => ({
  data: [
    {
      id: 1,
      minutesWorked: 600,
      wage: {
        ratePerHour: [{ type: 'native', amount: 1 }]
      }
    }
  ],
  total: 1
})
const mockClaims = ref<MockClaims | null>(buildMockClaimsValue())
const mockError = ref<unknown>(null)

describe('CashRemunerationPendingClaim', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mockTeamStore.currentTeamId = '1'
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

  const createComponent = () => {
    return shallowMount(CashRemunerationPendingClaim, {
      global: {
        plugins: [createTestingPinia({ createSpy: vi.fn })],
        stubs: { OverviewCard: { ...OverviewCard, template: '<div><slot /></div>' } }
      }
    })
  }

  it('renders the pending claim summary', () => {
    const wrapper = createComponent()
    expect(wrapper.exists()).toBeTruthy()
  })

  it('[AC-US-PAYROLL-013-02] computes and passes total pending amount to OverviewCard', () => {
    const wrapper = createComponent()
    const card = wrapper.findComponent(OverviewCard)

    // 600 minutes = 10 hours * (1 native * local price 2000) = 20000 => $20K
    expect(card.props('title')).toBe('$20K')
  })

  it('[AC-US-PAYROLL-013-08] stops the regular rate at the weekly limit', () => {
    mockClaims.value = {
      data: [
        {
          id: 1,
          minutesWorked: 30 * 60,
          wage: {
            maximumHoursPerWeek: 25,
            ratePerHour: [{ type: 'usdc', amount: 9 }],
            overtimeRatePerHour: [{ type: 'sher', amount: 5 }]
          }
        }
      ],
      total: 1
    }

    const card = createComponent().findComponent(OverviewCard)

    expect(card.props('title')).toBe('$225')
  })

  it('returns an empty title when weekly claims are missing', () => {
    mockClaims.value = null

    const wrapper = createComponent()
    const card = wrapper.findComponent(OverviewCard)

    expect(card.props('title')).toBe('')
  })

  describe('trend', () => {
    const daysAgo = (days: number) => new Date(Date.now() - days * 86_400_000).toISOString()
    const wage = { ratePerHour: [{ type: 'usdc', amount: 1 }] }
    const mockClaimsByStatus = (claims: { status: string }[]) =>
      vi.spyOn(queries, 'useGetTeamWeeklyClaimsQuery').mockImplementation(
        ({ queryParams }) =>
          ({
            data: ref({
              data: claims.filter(
                ({ status }) => !queryParams.status || status === toValue(queryParams.status)
              ),
              total: 0
            }),
            isLoading: ref(false),
            error: ref(null)
          }) as unknown as ReturnType<typeof queries.useGetTeamWeeklyClaimsQuery>
      )
    const claimOf = (status: string, minutesWorked: number, signed: number, updated: number) => ({
      status,
      minutesWorked,
      wage,
      signedAt: daysAgo(signed),
      updatedAt: daysAgo(updated)
    })

    it('[AC-US-PAYROLL-013-09] compares with what was waiting a week ago', () => {
      mockClaimsByStatus([
        claimOf('signed', 600, 10, 10),
        claimOf('signed', 900, 2, 2),
        claimOf('withdrawn', 600, 12, 3)
      ])

      const trend = createComponent().findComponent(TrendIndicator)

      expect(trend.props()).toEqual({ change: 25, period: 'last week' })
    })

    it('[AC-US-PAYROLL-013-09] shows no trend when a signature date is unknown', () => {
      mockClaimsByStatus([
        claimOf('signed', 600, 10, 10),
        { ...claimOf('withdrawn', 600, 12, 3), signedAt: null }
      ])

      expect(createComponent().findComponent(TrendIndicator).props('change')).toBeNull()
    })
  })

  it('passes subtitle to OverviewCard', () => {
    const wrapper = createComponent()
    const card = wrapper.findComponent(OverviewCard)
    expect(card.props('subtitle')).toBe('Pending Claim')
  })

  it('passes signed status to weekly-claims query', () => {
    createComponent()

    expect(queries.useGetTeamWeeklyClaimsQuery).toHaveBeenCalledWith(
      expect.objectContaining({
        queryParams: expect.objectContaining({ status: 'signed' })
      })
    )
  })

  it('logs query errors while keeping the summary rendered', async () => {
    const wrapper = createComponent()

    mockError.value = new Error('pending failed')
    await wrapper.vm.$nextTick()

    expect(wrapper.exists()).toBe(true)
    expect(mockLog.error).toHaveBeenCalledWith(
      'Failed to fetch monthly pending amount',
      expect.any(Error)
    )
  })
})
