import { describe, expect, it } from 'vitest'
import ApproveExpenseSummaryForm from '../ApproveExpenseSummaryForm.vue'
import { mount } from '@vue/test-utils'
const START_DATE = Math.floor(new Date().getTime() / 1000)
const END_DATE = START_DATE + 86400 * 30 // 30 days later

describe('[US-ACCOUNTS-EXP-001] ApproveExpenseSummaryForm', () => {
  const createComponent = (overrides = {}, memo?: string) => {
    return mount(ApproveExpenseSummaryForm, {
      props: {
        budgetLimit: {
          approvedAddress: '0x1234567890abcdef1234567890abcdef12345678',
          amount: 1000,
          frequencyType: 3,
          customFrequency: 0,
          startDate: START_DATE,
          endDate: END_DATE,
          tokenAddress: '0x0000000000000000000000000000000000000000',
          ...overrides
        },
        loading: false,
        memo
      }
    })
  }

  it('emits submit event on button click', async () => {
    const wrapper = createComponent()
    await wrapper.find('[data-test="approve-button"]').trigger('click')
    expect(wrapper.emitted()).toHaveProperty('submit')
  })

  it('emits close event on close button click', async () => {
    const wrapper = createComponent()
    await wrapper.find('[data-test="cancel-button"]').trigger('click')
    expect(wrapper.emitted()).toHaveProperty('close')
  })

  it('hides optional dates when startDate and endDate are missing', () => {
    const wrapper = createComponent({ startDate: 0, endDate: 0 })

    expect(wrapper.text()).not.toContain('Start Date')
    expect(wrapper.text()).not.toContain('End Date')
  })

  it('[AC-US-ACCOUNTS-EXP-001-16] shows the memo to review before signing', () => {
    const wrapper = createComponent({}, 'Figma seats for Q1')
    expect(wrapper.get('[data-test="approval-memo"]').text()).toBe('Figma seats for Q1')
  })

  it('hides the memo row when the approval has no memo', () => {
    expect(createComponent().find('[data-test="approval-memo"]').exists()).toBe(false)
  })
})
