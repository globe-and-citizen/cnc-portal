import { describe, expect, it } from 'vitest'
import TrendIndicator from '../TrendIndicator.vue'
import { mount } from '@vue/test-utils'

const createWrapper = (change: number | null) =>
  mount(TrendIndicator, { props: { change, period: 'last week' } })

describe('TrendIndicator', () => {
  it('shows a rise', () => {
    const wrapper = createWrapper(12.34)

    expect(wrapper.text()).toMatch(/\+ 12\.3%\s*than last week/)
    expect(wrapper.find('[data-test="trend"]').attributes('data-direction')).toBe('up')
  })

  it('shows a fall', () => {
    const wrapper = createWrapper(-18.1)

    expect(wrapper.find('[data-test="percentage-change"]').text()).toBe('- 18.1%')
    expect(wrapper.find('[data-test="trend"]').attributes('data-direction')).toBe('down')
  })

  it('shows no change as zero', () => {
    expect(createWrapper(0).find('[data-test="percentage-change"]').text()).toBe('+ 0.0%')
  })

  it('shows nothing when the change is unknown', () => {
    expect(createWrapper(null).text()).toBe('')
  })
})
