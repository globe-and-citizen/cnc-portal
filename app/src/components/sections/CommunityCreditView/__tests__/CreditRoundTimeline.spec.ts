import { describe, expect, it } from 'vitest'
import type { CreditRound } from '@/types'
import CreditRoundTimeline from '../CreditRoundTimeline.vue'
import { creditRound } from './fixtures/creditRound'
import { mount } from '@vue/test-utils'

const timeline = (overrides: Partial<CreditRound> = {}) =>
  mount(CreditRoundTimeline, {
    props: { round: creditRound(overrides) },
    global: {
      stubs: { UBadge: { props: ['label'], template: '<span>{{ label }}</span>' }, UProgress: true }
    }
  })

describe('CreditRoundTimeline', () => {
  it('shows the funding target, term interest and open subscription progress', () => {
    const wrapper = timeline()
    expect(wrapper.text()).toContain('40%')
    expect(wrapper.text()).toContain('400 USDC')
    expect(wrapper.text()).toContain('1,000 USDC')
    expect(wrapper.text()).toContain('420 USDC')
    expect(wrapper.text()).toContain('20 USDC interest')
    expect(wrapper.text()).toContain('in progress')
    expect(wrapper.text()).toContain('pending')
    expect(wrapper.text()).toContain('No lenders yet.')
  })

  it('shows the share of each lender and marks refunded principal', () => {
    const lender = {
      name: 'Ada',
      addr: '0x1',
      gradient: '#000,#fff',
      amount: 300,
      expected: 315,
      paid: 0,
      date: 'Jul 2',
      you: false
    }
    const wrapper = timeline({
      status: 'refunded',
      fundable: false,
      lenders: [
        { ...lender, refunded: true },
        { ...lender, name: 'Bob', addr: '0x2', amount: 100, expected: 105 }
      ]
    })
    expect(wrapper.text()).toContain('Ada')
    expect(wrapper.text()).toContain('75% share')
    expect(wrapper.text()).toContain('Bob')
    expect(wrapper.text()).toContain('25% share')
    expect(wrapper.text()).toContain('2 lenders')
    expect(wrapper.text()).toContain('Principal refunded')
    expect(wrapper.text()).toContain('returned to lenders')
    expect(wrapper.text()).not.toContain('Repayment (principal + interest)')
  })

  it('keeps the maturity date visible on an overdue round and shows its final repayment date', async () => {
    const wrapper = timeline({ status: 'overdue', fundable: false })
    expect(wrapper.text()).toContain('until Jul 5')
    expect(wrapper.text()).toContain('Repayment (principal + interest)')
    expect(wrapper.text()).toContain('matures Jul 5')
    await wrapper.setProps({ round: creditRound({ status: 'repaid', repaidOn: 'Jul 6' }) })
    expect(wrapper.text()).toContain('Jul 6')
  })

  it('keeps an unfilled round pending after the deadline even when dates are missing', () => {
    const wrapper = timeline({ status: 'stalled', opened: undefined, maturity: '' })
    expect(wrapper.text()).toContain('pending')
    expect(wrapper.text()).toContain('matures —')
    expect(wrapper.text()).not.toContain('in progress')
  })

  it('uses a placeholder for a missing deadline on a funded round', () => {
    const wrapper = timeline({ status: 'funded', deadline: '', opened: undefined })
    expect(wrapper.text()).toMatch(/Funded\s*—/)
    expect(wrapper.text()).toContain('until Jul 5')
  })
})
