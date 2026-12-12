import { CalendarDate } from '@internationalized/date'
import { computed, defineComponent, nextTick, reactive, ref, watch } from 'vue'
import { mount } from '@vue/test-utils'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import DatePicker from '~/components/DatePicker.vue'

const calendar = defineComponent({
  name: 'CalendarInput',
  props: ['modelValue'],
  emits: ['update:modelValue'],
  template: '<div />'
})
const global = {
  stubs: {
    UPopover: { template: '<div><slot/><slot name="content"/></div>' },
    UButton: { template: '<button><slot/><slot name="trailing"/></button>' },
    UIcon: true,
    UCalendar: calendar
  }
}
const trigger = '[data-test="date-picker-trigger"]'

beforeEach(() => {
  for (const [key, api] of Object.entries({ computed, reactive, ref, watch })) vi.stubGlobal(key, api)
  vi.useFakeTimers()
  vi.setSystemTime(new Date(2024, 1, 15, 12))
  localStorage.clear()
})
afterEach(() => {
  localStorage.clear()
  vi.unstubAllGlobals()
  vi.useRealTimers()
})

describe('reporting date control', () => {
  it('steps through months and restores its persisted selection on remount', async () => {
    const props = { mode: 'date' as const, storageKey: 'coverage-reporting-date' }
    const wrapper = mount(DatePicker, { props, global })
    expect(wrapper.get(trigger).text()).toContain('Feb 15, 2024')
    await wrapper.get('[data-test="date-picker-endOfMonth-next"]').trigger('click')
    expect(wrapper.get(trigger).text()).toContain('Mar 31, 2024')
    await wrapper.get('[data-test="date-picker-endOfMonth-previous"]').trigger('click')
    expect(wrapper.get(trigger).text()).toContain('Feb 29, 2024')
    expect(JSON.parse(localStorage.getItem(props.storageKey)!)).toMatchObject({ activeId: 'endOfMonth' })
    wrapper.unmount()
    const restored = mount(DatePicker, { props, global })
    expect(restored.get(trigger).text()).toContain('Feb 29, 2024')
    restored.unmount()
  })

  it.each(['{bad', '{"activeId":"invalid"}'])('recovers from an unreadable stored preset', (value) => {
    localStorage.setItem('filter', value)
    const wrapper = mount(DatePicker, { props: { mode: 'range', storageKey: 'filter' }, global })
    expect(wrapper.get(trigger).text()).toBe('All time')
    wrapper.unmount()
  })

  it('opens an externally supplied date and applies a specific calendar selection', async () => {
    const wrapper = mount(DatePicker, { props: { modelValue: new Date(2023, 2, 1) }, global })
    expect(wrapper.get(trigger).text()).toContain('Mar 1, 2023')
    const input = wrapper.getComponent(calendar)
    input.vm.$emit('update:modelValue', null)
    await nextTick()
    expect(wrapper.get(trigger).text()).toContain('Mar 1, 2023')
    input.vm.$emit('update:modelValue', new CalendarDate(2024, 5, 3))
    await nextTick()
    expect(wrapper.get(trigger).text()).toContain('May 3, 2024')
    await wrapper.get('[data-test="date-picker-preset-today"]').trigger('click')
    expect(wrapper.get(trigger).text()).toContain('Feb 15, 2024')
    wrapper.unmount()
  })

  it('preserves the last complete range during a partial or backwards calendar selection', async () => {
    const modelValue = { start: new Date(2024, 0, 1), end: new Date(2024, 0, 7) }
    const wrapper = mount(DatePicker, { props: { mode: 'range', modelValue }, global })
    const input = wrapper.getComponent(calendar)
    const start = new CalendarDate(2024, 3, 2)
    for (const selection of [
      { start, end: null },
      { start, end: new CalendarDate(2024, 3, 1) }
    ]) {
      input.vm.$emit('update:modelValue', selection)
      await nextTick()
      expect(wrapper.get(trigger).text()).toBe('From Jan 1, 2024 to Jan 7, 2024')
    }
    input.vm.$emit('update:modelValue', { start, end: new CalendarDate(2024, 3, 3) })
    await nextTick()
    expect(wrapper.get(trigger).text()).toBe('From Mar 2, 2024 to Mar 3, 2024')
    wrapper.unmount()
  })
})
