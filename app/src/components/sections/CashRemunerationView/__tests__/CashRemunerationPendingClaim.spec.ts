import * as queries from '@/queries'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import CashRemunerationPendingClaim from '../CashRemunerationPendingClaim.vue'
import OverviewCard from '@/components/ui/OverviewCard.vue'
import { createTestingPinia } from '@pinia/testing'
import { mockLog } from '@/tests/mocks/utils.mock'
import { mockTeamStore } from '@/tests/mocks'
import { ref } from 'vue'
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
        plugins: [createTestingPinia({ createSpy: vi.fn })]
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
