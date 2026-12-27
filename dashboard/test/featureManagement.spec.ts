import { flushPromises, mount } from '@vue/test-utils'
import { defineComponent, h, nextTick, ref } from 'vue'
import type { PropType } from 'vue'
import type { TableColumn } from '@nuxt/ui'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import AddTeamOverride from '~/components/features/AddTeamOverrideModal.vue'
import CreateFeature from '~/components/features/CreateFeatureModal.vue'
import DeleteFeature from '~/components/features/DeleteFeatureModal.vue'
import DeleteOverride from '~/components/features/DeleteTeamOverrideModal.vue'
import GlobalRestriction from '~/components/features/FeatureGlobalRestriction.vue'
import TeamOverrides from '~/components/features/TeamOverridesSection.vue'
import FeatureList from '~/pages/features/index.vue'
import FeatureDetails from '~/pages/features/[id].vue'
import type { Feature, TeamFunctionOverride } from '~/types/feature'
import { formStubs, stubVueAutoImports } from './dashboardFormStubs'

const actions = vi.hoisted(() => ({
  create: vi.fn(), update: vi.fn(), remove: vi.fn(), addOverride: vi.fn(), editOverride: vi.fn(),
  removeOverride: vi.fn(), push: vi.fn()
}))
const feature: Feature = {
  id: 1, functionName: 'SUBMIT_RESTRICTION', status: 'enabled', teamFunctionOverrides: [],
  createdAt: '2026-01-01T00:00:00Z', updatedAt: '2026-01-02T00:00:00Z'
}
const teamOverride = { id: 2, teamId: 7, team: { id: 7, name: 'Ops' },
  functionName: feature.functionName, status: 'beta', createdAt: feature.createdAt, updatedAt: feature.updatedAt
} as TeamFunctionOverride
const features = ref<Feature[]>([])
const teams = ref<Array<{ id: number, name: string }>>()
const pending = ref(false)
const failure = ref<Error | null>(null)
const selected = ref<Feature>()
const loading = ref(false)

vi.mock('~/queries/feature.query', () => ({
  useCreateFeatureQuery: () => ({ mutateAsync: actions.create, isPending: pending }),
  useDeleteFeatureQuery: () => ({ mutateAsync: actions.remove, isPending: pending }),
  useCreateFeatureTeamOverrideQuery: () => ({ mutateAsync: actions.addOverride, isPending: pending }),
  useUpdateFeatureQuery: () => ({ mutateAsync: actions.update, isPending: pending }),
  useFeaturesQuery: () => ({ data: features, isLoading: loading, error: failure }),
  useFeatureQuery: (key: { value: string }) => {
    expect(key.value).toBe(feature.functionName)
    return { data: selected, isLoading: loading, error: failure }
  }
}))
vi.mock('~/queries/team.query', () => ({ useTeamsQuery: () => ({ data: teams, isLoading: loading }) }))
vi.mock('~/queries', () => ({
  useRemoveFeatureTeamOverrideQuery: () => ({ mutateAsync: actions.removeOverride, isPending: pending }),
  useUpdateFeatureTeamOverrideQuery: () => ({ mutate: actions.editOverride }),
  useUpdateFeatureQuery: () => ({ mutateAsync: actions.update, isPending: pending })
}))
vi.mock('~/lib/fetch', () => ({ apiFetch: vi.fn() }))
vi.mock('#imports', () => ({ useRouter: () => ({ push: actions.push }), useRoute: () => ({ params: { id: feature.functionName } }) }))

const alert = { props: ['title', 'description'], template: '<aside>{{title}} {{description}} <slot name="description" /></aside>' }
const global = { stubs: { ...formStubs, UAlert: alert, Icon: true, USkeleton: { template: '<progress />' } } }
beforeEach(() => {
  vi.clearAllMocks()
  stubVueAutoImports()
  teams.value = undefined
  features.value = []
  selected.value = undefined
  loading.value = false
  failure.value = null
  pending.value = false
})
afterEach(() => vi.unstubAllGlobals())

describe('feature settings', () => {
  it('[AC-US-FLAG-001-02] lists functions that can be created and resets the form when reopened', async () => {
    const wrapper = mount(CreateFeature, { props: { open: true }, global })
    const form = () => wrapper.getComponent(formStubs.UForm)
    const name = { label: 'Submit', value: feature.functionName }
    const status = { label: 'Beta', value: 'beta' }
    expect(wrapper.text()).toContain('No functions found')
    expect(form().props('schema').safeParse({ functionName: { ...name, value: '' }, status }).success).toBe(false)
    expect(form().props('schema').safeParse({ functionName: name, status }).success).toBe(true)
    expect(wrapper.findAllComponents(formStubs.USelectMenu)[0]!.props('items')).toMatchObject([{ value: feature.functionName }])
    wrapper.findAllComponents(formStubs.USelectMenu)[0]!.vm.$emit('update:modelValue', name)
    wrapper.findAllComponents(formStubs.USelectMenu)[1]!.vm.$emit('update:modelValue', status)
    await wrapper.get('form').trigger('submit')
    expect(actions.create).toHaveBeenCalledWith({ functionName: name.value, status: 'beta' })
    expect(wrapper.emitted('update:open')).toContainEqual([false])
    await wrapper.setProps({ open: false, existingFeatures: [feature] })
    await wrapper.setProps({ open: true })
    expect(wrapper.text()).toContain('All functions are already created')
    expect(form().props('state').functionName).toBeUndefined()
    expect(wrapper.findAllComponents(formStubs.USelectMenu)[0]!.props('items')).toEqual([])
    wrapper.getComponent(formStubs.UModal).vm.$emit('update:open', false)
    expect(wrapper.emitted('update:open')).toContainEqual([false])
  })

  it('[AC-US-FLAG-003-01] only deletes the feature currently under confirmation', async () => {
    const wrapper = mount(DeleteFeature, { props: { open: true, feature: null }, global })
    const confirm = () => wrapper.get('[data-test="confirm-delete-btn"]').trigger('click')
    await confirm()
    expect(actions.remove).not.toHaveBeenCalled()
    await wrapper.setProps({ feature })
    await confirm()
    await flushPromises()
    expect(actions.remove).toHaveBeenCalledWith(feature.functionName)
    expect(wrapper.emitted('update:open')).toContainEqual([false])
    wrapper.getComponent(formStubs.UModal).vm.$emit('update:open', false)
    expect(wrapper.emitted('update:open')).toHaveLength(2)
  })

  it('[AC-US-FLAG-002-02] restricts team choices to teams without overrides and submits the selected status', async () => {
    const wrapper = mount(AddTeamOverride, { props: { feature: { ...feature, teamFunctionOverrides: [teamOverride] } }, global })
    await wrapper.get('[data-test="add-override-btn"]').trigger('click')
    const selectors = () => wrapper.findAllComponents(formStubs.USelectMenu)
    expect(selectors()[0]!.props('disabled')).toBe(true)
    expect(wrapper.text()).toContain('All teams configured')
    wrapper.getComponent(formStubs.UModal).vm.$emit('update:open', false)
    await nextTick()
    await wrapper.get('[data-test="add-override-btn"]').trigger('click')
    teams.value = [{ id: 7, name: 'Ops' }, { id: 8, name: 'Support' }]
    await nextTick()
    const choice = { label: 'Support', value: 8 }
    const status = { label: 'Disabled', value: 'disabled' }
    expect(selectors()[0]!.props('items')).toEqual([choice])
    const schema = wrapper.getComponent(formStubs.UForm).props('schema')
    expect(schema.safeParse({ team: { ...choice, value: 0 }, status }).success).toBe(false)
    expect(schema.safeParse({ team: choice, status }).success).toBe(true)
    selectors()[0]!.vm.$emit('update:modelValue', choice)
    selectors()[1]!.vm.$emit('update:modelValue', status)
    await wrapper.get('form').trigger('submit')
    await flushPromises()
    expect(actions.addOverride).toHaveBeenCalledWith({ featureName: feature.functionName, teamId: 8, status: 'disabled' })
    expect(wrapper.find('article').exists()).toBe(false)
  })

  it('[AC-US-FLAG-001-03] shows new global values and ignores an empty selection', async () => {
    const wrapper = mount(GlobalRestriction, { props: { feature }, global })
    const select = wrapper.getComponent(formStubs.USelect)
    await wrapper.setProps({ feature: { ...feature, status: 'beta' } })
    expect(select.props('modelValue')).toBe('beta')
    select.vm.$emit('update:modelValue', undefined)
    expect(actions.update).not.toHaveBeenCalled()
    select.vm.$emit('update:modelValue', 'disabled')
    expect(actions.update).toHaveBeenCalledWith({ functionName: feature.functionName, status: 'disabled' })
  })

  it('[AC-US-FLAG-002-04] removes only the confirmed team override', async () => {
    const wrapper = mount(DeleteOverride, { props: { override: teamOverride }, global })
    await wrapper.get('button').trigger('click')
    expect(wrapper.get('article').text()).toContain('Ops')
    await wrapper.setProps({ override: { ...teamOverride, team: { ...teamOverride.team, name: '' } } })
    expect(wrapper.get('article').text()).toContain('Unknown Team')
    await wrapper.get('button[data-icon="i-lucide-x"]').trigger('click')
    expect(wrapper.find('article').exists()).toBe(false)
    await wrapper.get('button').trigger('click')
    await wrapper.findAll('button').find(button => button.text() === 'Cancel')!.trigger('click')
    expect(wrapper.find('article').exists()).toBe(false)
    await wrapper.get('button').trigger('click')
    wrapper.getComponent(formStubs.UModal).vm.$emit('update:open', false)
    await nextTick()
    await wrapper.get('button').trigger('click')
    await wrapper.get('[data-test="confirm-delete-override-btn"]').trigger('click')
    await flushPromises()
    expect(actions.removeOverride).toHaveBeenCalledWith({ featureName: feature.functionName, teamId: 7 })
    expect(wrapper.find('article').exists()).toBe(false)
  })

  it('[AC-US-FLAG-002-03] binds table rows to the selected team and displays missing team names', async () => {
    const grid = { props: ['data', 'columns'], template: '<div v-for="item in data"><slot name="team-cell" :row="{original: item}"/><slot name="status-cell" :row="{original: item}"/><slot name="actions-cell" :row="{original: item}"/></div>' }
    const wrapper = mount(TeamOverrides, { props: { feature: { ...feature, teamFunctionOverrides: [teamOverride, { ...teamOverride, team: null } as unknown as TeamFunctionOverride] } },
      global: { stubs: { ...global.stubs, UTable: grid, AddTeamOverrideModal: true, DeleteTeamOverrideModal: true } } })
    expect(wrapper.text()).toContain('2 overrides')
    expect(wrapper.text()).toContain('Ops')
    expect(wrapper.text()).toContain('Unknown Team')
    wrapper.findAllComponents(formStubs.USelect)[0]!.vm.$emit('update:modelValue', 'disabled')
    expect(actions.editOverride).toHaveBeenCalledWith({ featureName: feature.functionName, teamId: 7, status: 'disabled' })
    const dateColumn = wrapper.getComponent(grid).props('columns').find((c: { id?: string }) => c.id === 'updatedAt')
    expect(dateColumn.cell({ row: { original: teamOverride } })).toMatch(/2026/)
  })

  it('opens creation and deletion from the list and only persists changed statuses', async () => {
    const grid = defineComponent({
      props: { data: { type: Array as PropType<Feature[]>, required: true }, columns: { type: Array as PropType<TableColumn<Feature>[]>, required: true } },
      setup(props) {
        return () => h('div', props.data.map(item => h('section', props.columns.map((column) => {
          const row = { original: item, getValue: (key: keyof Feature) => item[key] }
          return typeof column.cell === 'function' ? column.cell({ row } as never) : null
        }))))
      }
    })
    const modal = { props: ['open', 'feature'], emits: ['update:open'], template: '<div />' }
    const wrapper = mount(FeatureList, { global: { stubs: { ...global.stubs, UTable: grid, CreateFeatureModal: { ...modal, name: 'CreateFeatureModal' }, DeleteFeatureModal: { ...modal, name: 'DeleteFeatureModal' } } } })
    expect(wrapper.text()).toContain('No Features Yet')
    await wrapper.get('[data-test="create-first-feature-btn"]').trigger('click')
    expect(wrapper.getComponent({ name: 'CreateFeatureModal' }).props('open')).toBe(true)
    wrapper.getComponent({ name: 'CreateFeatureModal' }).vm.$emit('update:open', false)
    await nextTick()
    await wrapper.get('[data-test="create-feature-btn"]').trigger('click')
    failure.value = new Error()
    await nextTick()
    expect(wrapper.text()).toContain('An unexpected error occurred')
    failure.value = new Error('offline')
    await nextTick()
    expect(wrapper.text()).toContain('offline')
    failure.value = null
    loading.value = true
    await nextTick()
    expect(wrapper.find('progress').exists()).toBe(true)
    loading.value = false
    features.value = [feature]
    await nextTick()
    expect(wrapper.text()).toContain(feature.functionName)
    const status = wrapper.getComponent(formStubs.USelect)
    status.vm.$emit('update:modelValue', 'enabled')
    expect(actions.update).not.toHaveBeenCalled()
    status.vm.$emit('update:modelValue', 'beta')
    expect(actions.update).toHaveBeenCalledWith({ functionName: feature.functionName, status: 'beta' })
    expect(wrapper.get('[data-test="view-feature-btn"]').attributes('to')).toBe('/features/' + feature.functionName)
    await wrapper.get('[data-test="delete-feature-btn"]').trigger('click')
    const deletion = wrapper.getComponent({ name: 'DeleteFeatureModal' })
    expect(deletion.props('feature')).toEqual(feature)
    deletion.vm.$emit('update:open', false)
    await nextTick()
    expect(deletion.props('open')).toBe(false)
  })

  it('displays loading, failure and settings states and navigates back', async () => {
    loading.value = true
    const wrapper = mount(FeatureDetails, { global: { stubs: { ...global.stubs, FeatureGlobalRestriction: true, TeamOverridesSection: true } } })
    expect(wrapper.find('progress').exists()).toBe(true)
    loading.value = false
    failure.value = new Error('unknown feature')
    await nextTick()
    expect(wrapper.text()).toContain('Feature Not Found')
    await wrapper.get('[data-test="back-to-features-btn"]').trigger('click')
    expect(actions.push).toHaveBeenCalledWith('/features')
    failure.value = null
    selected.value = feature
    await nextTick()
    expect(wrapper.text()).toContain('Submit Restriction')
  })
})
