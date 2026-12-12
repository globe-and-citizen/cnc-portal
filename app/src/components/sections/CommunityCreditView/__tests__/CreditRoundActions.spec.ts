import type { CreditRound, RoundStatus } from '@/types'
import { describe, expect, it } from 'vitest'
import CreditRoundActions from '../CreditRoundActions.vue'
import { creditRound } from './fixtures/creditRound'
import { mount } from '@vue/test-utils'

function controls(
  round: CreditRound,
  capabilities: {
    isOwner?: boolean
    isLendAllowed?: boolean
    isLendPositionUnavailable?: boolean
    isRepaymentAvailable?: boolean
    isRefundPending?: boolean
    isPartialFundingPending?: boolean
  } = {}
) {
  return mount(CreditRoundActions, {
    props: {
      round,
      isOwner: false,
      isLendAllowed: false,
      isLendPositionUnavailable: false,
      isRepaymentAvailable: false,
      isRefundPending: false,
      isPartialFundingPending: false,
      ...capabilities
    }
  })
}

describe('CreditRoundActions', () => {
  it('passes the selected open round through the lend action', async () => {
    const round = creditRound()
    const wrapper = controls(round, { isLendAllowed: true })
    await wrapper.get('[data-test="round-cta-lend"]').trigger('click')
    expect(wrapper.emitted('lend')).toEqual([[round]])
  })

  it('offers an eligibility retry only when the position read is unavailable', async () => {
    const wrapper = controls(creditRound())
    expect(wrapper.text()).toBe('')
    await wrapper.setProps({ isLendPositionUnavailable: true })
    expect(wrapper.find('[data-test="round-cta-lend"]').exists()).toBe(false)
    await wrapper.get('[data-test="round-cta-retry-lend-position"]').trigger('click')
    expect(wrapper.emitted('retryLendPosition')).toEqual([[]])
  })

  it.each<RoundStatus>(['funded', 'active', 'overdue'])(
    'enables repayment of a %s round for a wallet with treasury capability',
    async (status) => {
      const wrapper = controls(creditRound({ status }), { isOwner: true })
      expect(wrapper.text()).toBe('')
      await wrapper.setProps({ isOwner: false, isRepaymentAvailable: true })
      await wrapper.get('[data-test="round-cta-repay"]').trigger('click')
      expect(wrapper.emitted('repay')).toEqual([[]])
    }
  )

  it('lets the issuer refund a stalled round or accept the amount already raised', async () => {
    const wrapper = controls(creditRound({ status: 'stalled' }))
    expect(wrapper.text()).toBe('')
    await wrapper.setProps({ isOwner: true })
    await wrapper.get('[data-test="round-cta-refundable"]').trigger('click')
    await wrapper.get('[data-test="round-cta-accept-partial"]').trigger('click')
    expect(wrapper.emitted('refund')).toEqual([[]])
    expect(wrapper.emitted('acceptPartialFunding')).toEqual([[]])

    await wrapper.setProps({ isRefundPending: true, isPartialFundingPending: true })
    expect(wrapper.get('[data-test="round-cta-refundable"]').attributes('disabled')).toBeDefined()
    expect(
      wrapper.get('[data-test="round-cta-accept-partial"]').attributes('disabled')
    ).toBeDefined()
  })

  it('hides partial acceptance for an unfunded round and all actions after closure', async () => {
    const wrapper = controls(creditRound({ status: 'stalled', raised: 0 }), { isOwner: true })
    expect(wrapper.find('[data-test="round-cta-accept-partial"]').exists()).toBe(false)
    expect(wrapper.find('[data-test="round-cta-refundable"]').exists()).toBe(true)
    await wrapper.setProps({ round: creditRound({ status: 'repaid' }) })
    expect(wrapper.text()).toBe('')
  })
})
