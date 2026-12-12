import { flushPromises, mount } from '@vue/test-utils'
import { computed, defineComponent, h, nextTick, ref, Suspense, watch } from 'vue'
import type { Ref } from 'vue'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import Overview from '~/pages/index.vue'
import Statistics from '~/pages/stats.vue'
import { formStubs, stubVueAutoImports } from './dashboardFormStubs'

const sections = ['Overview', 'Teams', 'Users', 'Claims', 'Wages', 'Expenses', 'Contracts', 'Actions', 'Activity']
const queryName = (section: string) => section === 'Activity' ? 'getRecentActivity' : `get${section}Stats`
const stats = Object.fromEntries(sections.map(section => [queryName(section), vi.fn()]))
const failure = ref<Error>()
const pending = ref(false)
const teams = ref<Array<{ id: number }>>()
vi.mock('~/queries/team.query', () => ({ useTeamsQuery: () => ({ data: teams }) }))
vi.mock('~/composables/useTeamsBalanceRecaps', () => ({
  useTeamsBalanceRecaps: (readTeams: () => unknown[]) => ({ totals: computed(() => readTeams().length) })
}))

const Tabs = defineComponent({
  props: ['items', 'modelValue'],
  emits: ['update:modelValue'],
  setup(props, { slots, emit }) {
    const active = ref(0)
    return () => h('nav', [
      ...props.items.map((item: { label: string }, i: number) => h('button', {
        onClick: () => {
          active.value = i
          emit('update:modelValue', String(i))
        }
      }, item.label)),
      slots[props.items[active.value].slot]?.()
    ])
  }
})
const panel = { props: ['data', 'isLoading'], template: '<output :aria-busy="isLoading">{{data}}</output>' }
const stubs = {
  ...formStubs,
  UTabs: Tabs,
  USelectMenu: {
    props: ['modelValue', 'items'],
    emits: ['update:modelValue'],
    template: '<select :value="modelValue" @change="$emit(\'update:modelValue\', $event.target.value)"><option v-for="item in items" :key="item.value" :value="item.value">{{ item.label }}</option></select>'
  },
  UAlert: { props: ['description'], template: '<strong role="alert">{{description}}</strong>' },
  ProjectTvlCard: { props: ['tvl'], template: '<span data-tvl>{{tvl}}</span>' },
  ...Object.fromEntries(sections.map(section => [`Stats${section}Section`, panel]))
}
const mounted: Array<{ unmount: () => void }> = []
async function mountPage(page: typeof Overview | typeof Statistics) {
  const wrapper = mount(defineComponent({
    render: () => h(Suspense, null, { default: () => h(page) })
  }), { global: { stubs } })
  mounted.push(wrapper)
  await flushPromises()
  return wrapper
}

beforeEach(() => {
  pending.value = false
  failure.value = undefined
  teams.value = undefined
  for (const section of sections) stats[queryName(section)]!.mockReset().mockReturnValue(section + ' result')
  stubVueAutoImports()
  vi.stubGlobal('definePageMeta', vi.fn())
  vi.stubGlobal('useStats', () => ({ ...stats, isLoading: pending, error: failure }))
  vi.stubGlobal('useAsyncData', async (_key: string, query: () => string, options: { watch: Ref[] }) => {
    const data = ref(query())
    const refresh = () => {
      data.value = query()
    }
    watch(options.watch, refresh)
    return { data, refresh }
  })
})
afterEach(() => {
  mounted.splice(0).forEach(wrapper => wrapper.unmount())
  vi.unstubAllGlobals()
})

describe('platform statistics pages', () => {
  it.each([['home', Overview], ['statistics', Statistics]] as const)('refreshes all nine panels and reports loading failures on %s', async (_name, page) => {
    const wrapper = await mountPage(page)
    expect(wrapper.get('output').text()).toBe('Overview result')
    expect(stats.getTeamsStats).toHaveBeenCalledWith('30d', 1, 10)
    expect(stats.getRecentActivity).toHaveBeenCalledWith(50)
    const refresh = wrapper.findAll('button').find(button => button.text() === 'Refresh')!
    await refresh.trigger('click')
    for (const query of Object.values(stats)) expect(query).toHaveBeenCalledTimes(2)
    pending.value = true
    failure.value = new Error('Statistics are unavailable')
    await nextTick()
    expect(wrapper.get('output').attributes('aria-busy')).toBe('true')
    expect(wrapper.get('[role="alert"]').text()).toBe('Statistics are unavailable')
  })

  it('keeps refresh available after selecting a tab on the statistics route', async () => {
    const wrapper = await mountPage(Statistics)
    const tab = wrapper.findAll('nav button').find(button => button.text() === 'Teams')!
    await tab.trigger('click')
    const refresh = wrapper.findAll('button').find(button => button.text() === 'Refresh')!
    await refresh.trigger('click')
    expect(stats.getTeamsStats).toHaveBeenCalledTimes(2)
    expect(stats.getTeamsStats).toHaveBeenLastCalledWith('30d', 1, 10)
  })

  it('updates the home panels when changing period and displays the selected section and team totals', async () => {
    const wrapper = await mountPage(Overview)
    expect(wrapper.get('[data-tvl]').text()).toBe('0')
    teams.value = [{ id: 17 }, { id: 21 }]
    await wrapper.get('select').setValue('7d')
    for (const section of sections) {
      const tab = wrapper.findAll('nav button').find(button => button.text() === section)!
      await tab.trigger('click')
      expect(wrapper.get('output').text()).toBe(section + ' result')
      const args = section === 'Activity' ? [50] : section === 'Teams' ? ['7d', 1, 10] : ['7d']
      expect(stats[queryName(section)]).toHaveBeenLastCalledWith(...args)
    }
    expect(wrapper.get('[data-tvl]').text()).toBe('2')
  })
})
