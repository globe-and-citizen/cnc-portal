import { beforeEach, describe, expect, it, vi } from 'vitest'
import CashRemunerationTotalBalance from '../CashRemunerationTotalBalance.vue'
import TrendIndicator from '@/components/ui/TrendIndicator.vue'
import { createTestingPinia } from '@pinia/testing'
import { mockLog } from '@/tests/mocks/utils.mock'
import { mockUseContractBalance } from '@/tests/mocks/composables.mock'
import { nextTick } from 'vue'
import { shallowMount } from '@vue/test-utils'

const pastBalance = vi.hoisted(() => ({
  data: null as unknown as { value: { total: { local: { value: number } } } | undefined },
  error: null as unknown as { value: Error | null }
}))

vi.mock('@/composables/usePastContractBalance', async () => {
  const { ref } = await import('vue')
  pastBalance.data = ref()
  pastBalance.error = ref(null)
  return { usePastContractBalance: () => pastBalance }
})

describe('CashRemunerationTotalBalance', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    pastBalance.data.value = undefined
    pastBalance.error.value = null
    mockUseContractBalance.hasData.value = true
    mockUseContractBalance.total.value = {
      usd: { value: 50500, formatted: '$50.5K' },
      local: { value: 50500, formatted: '$50.5K' }
    }
  })

  const createComponent = () => {
    return shallowMount(CashRemunerationTotalBalance, {
      global: {
        plugins: [createTestingPinia({ createSpy: vi.fn })],
        stubs: {
          OverviewCard: { name: 'OverviewCard', props: ['title'], template: '<div><slot /></div>' }
        }
      }
    })
  }

  it('renders the total balance summary', () => {
    const wrapper = createComponent()
    expect(wrapper.exists()).toBeTruthy()
  })

  it('[AC-US-PAYROLL-013-01] passes formatted total balance to OverviewCard title', () => {
    const wrapper = createComponent()
    const card = wrapper.findComponent({ name: 'OverviewCard' })
    expect(card.props('title')).toBe('$50.5K')
  })

  it('falls back to 0 before the first balance read lands', () => {
    mockUseContractBalance.hasData.value = false

    const wrapper = createComponent()
    const card = wrapper.findComponent({ name: 'OverviewCard' })
    expect(card.props('title')).toBe(0)
  })

  it('[AC-US-PAYROLL-013-09] compares with the balance held a week ago', () => {
    pastBalance.data.value = { total: { local: { value: 101000 } } }

    const trend = createComponent().findComponent(TrendIndicator)

    expect(trend.props()).toEqual({ change: -50, period: 'last week' })
  })

  it('[AC-US-PAYROLL-013-09] shows no trend and reports it when the past balance is unreadable', async () => {
    const wrapper = createComponent()

    pastBalance.error.value = new Error('no archive node')
    await nextTick()

    expect(wrapper.findComponent(TrendIndicator).props('change')).toBeNull()
    expect(mockLog.error).toHaveBeenCalledWith(
      'Failed to read the payroll balance of last week',
      expect.any(Error)
    )
  })
})
