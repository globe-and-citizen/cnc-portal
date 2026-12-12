import { flushPromises, mount } from '@vue/test-utils'
import { Suspense, defineComponent, h, ref } from 'vue'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import AddCustomer from '~/components/customers/AddModal.vue'
import DeleteCustomer from '~/components/customers/DeleteModal.vue'
import Members from '~/components/settings/MembersList.vue'
import Profile from '~/pages/settings/index.vue'
import Security from '~/pages/settings/security.vue'
import Notifications from '~/pages/settings/notifications.vue'
import MembersPage from '~/pages/settings/members.vue'
import Settings from '~/pages/settings.vue'
import { formStubs, stubVueAutoImports } from './dashboardFormStubs'

const toast = { add: vi.fn() }
const global = { stubs: formStubs }
beforeEach(() => {
  stubVueAutoImports()
  toast.add.mockReset()
  vi.stubGlobal('useToast', () => toast)
})
afterEach(() => {
  vi.useRealTimers()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

describe('customer dialogs', () => {
  it('validates the customer form and confirms the submitted name', async () => {
    const wrapper = mount(AddCustomer, { global })
    await wrapper.get('button').trigger('click')
    const form = wrapper.getComponent(formStubs.UForm)
    expect(form.props('schema').safeParse({ name: 'A', email: 'invalid' }).success).toBe(false)
    const [name, email] = wrapper.findAll('input')
    await name!.setValue('Alice')
    await email!.setValue('alice@example.invalid')
    await wrapper.get('form').trigger('submit')
    expect(toast.add).toHaveBeenCalledWith(expect.objectContaining({ description: 'New customer Alice added' }))
    expect(wrapper.find('article').exists()).toBe(false)
    await wrapper.get('button').trigger('click')
    await wrapper.findAll('button').find(button => button.text() === 'Cancel')!.trigger('click')
    expect(wrapper.find('form').exists()).toBe(false)
  })

  it('pluralizes the selected count and dismisses deletion after the delay', async () => {
    vi.useFakeTimers()
    const wrapper = mount(DeleteCustomer, { props: { count: 1 }, slots: { default: '<button>Select</button>' }, global })
    await wrapper.get('button').trigger('click')
    expect(wrapper.get('h2').text()).toBe('Delete 1 customer')
    await wrapper.setProps({ count: 3 })
    expect(wrapper.get('h2').text()).toBe('Delete 3 customers')
    await wrapper.findAll('button').find(button => button.text() === 'Delete')!.trigger('click')
    expect(wrapper.find('article').exists()).toBe(true)
    await vi.advanceTimersByTimeAsync(1000)
    expect(wrapper.find('article').exists()).toBe(false)
    await wrapper.get('button').trigger('click')
    await wrapper.findAll('button').find(button => button.text() === 'Cancel')!.trigger('click')
    expect(wrapper.find('article').exists()).toBe(false)
  })
})

describe('settings pages', () => {
  it('validates profile details, previews an avatar and confirms saving', async () => {
    const createObjectURL = vi.fn(() => 'blob:avatar')
    vi.stubGlobal('URL', class extends URL { static createObjectURL = createObjectURL })
    const wrapper = mount(Profile, { global })
    const form = wrapper.getComponent(formStubs.UForm)
    expect(form.props('schema').safeParse(form.props('state')).success).toBe(true)
    const [name, email, username] = wrapper.findAllComponents(formStubs.UInput)
    name!.vm.$emit('update:modelValue', 'Alice')
    email!.vm.$emit('update:modelValue', 'alice@example.invalid')
    username!.vm.$emit('update:modelValue', 'alice')
    await wrapper.get('textarea').setValue('Profile bio')
    expect(form.props('state')).toMatchObject({ name: 'Alice', email: 'alice@example.invalid', username: 'alice', bio: 'Profile bio' })
    const file = wrapper.get('input[type=file]')
    const choose = vi.spyOn(file.element as HTMLInputElement, 'click')
    await wrapper.findAll('button').find(button => button.text() === 'Choose')!.trigger('click')
    expect(choose).toHaveBeenCalledOnce()
    await file.trigger('change')
    expect(createObjectURL).not.toHaveBeenCalled()
    const avatar = new File(['image'], 'avatar.png', { type: 'image/png' })
    Object.defineProperty(file.element, 'files', { configurable: true, value: [avatar] })
    await file.trigger('change')
    expect(form.props('state').avatar).toBe('blob:avatar')
    await wrapper.get('form').trigger('submit')
    expect(toast.add).toHaveBeenCalledWith(expect.objectContaining({ description: 'Your settings have been updated.' }))
  })

  it('requires distinct passwords of at least eight characters', async () => {
    const wrapper = mount(Security, { global })
    const form = wrapper.getComponent(formStubs.UForm)
    const inputs = wrapper.findAll('input')
    await inputs[0]!.setValue('current-pass')
    await inputs[1]!.setValue('next-pass')
    expect(form.props('state')).toEqual({ current: 'current-pass', new: 'next-pass' })
    const validate = form.props('validate')
    expect(validate({})).toEqual([])
    expect(validate({ current: 'abcdefgh', new: 'abcdefgh' })).toEqual([{ name: 'new', message: 'Passwords must be different' }])
    expect(validate({ current: 'abcdefgh', new: 'ijklmnop' })).toEqual([])
    expect(form.props('schema').safeParse({ current: 'short', new: 'abcdefgh' }).success).toBe(false)
  })

  it('toggles individual notification preferences', async () => {
    const toggle = { props: ['modelValue'], emits: ['update:modelValue'], template: '<button :aria-pressed="modelValue" @click="$emit(\'update:modelValue\', !modelValue)" />' }
    const wrapper = mount(Notifications, { global: { stubs: { ...formStubs, USwitch: toggle } } })
    const switches = wrapper.findAll('button')
    expect(switches.map(button => button.attributes('aria-pressed'))).toEqual(['true', 'false', 'false', 'true', 'true'])
    await switches[1]!.trigger('click')
    expect(switches[1]!.attributes('aria-pressed')).toBe('true')
  })

  it('filters members by name or username and renders their roles', async () => {
    const data = ref([{ name: 'Alice', username: 'a123', role: 'owner' }, { name: 'Bob', username: 'bee', role: 'member' }])
    const read = vi.fn((_url: string, options: { default: () => unknown[] }) => {
      expect(options.default()).toEqual([])
      return { data }
    })
    vi.stubGlobal('useFetch', read)
    const wrapper = mount(defineComponent({ render: () => h(Suspense, null, { default: () => h(MembersPage) }) }), {
      global: { stubs: { ...formStubs, SettingsMembersList: Members, UDropdownMenu: { props: ['items'], template: '<div><slot /><button v-for="item in items" @click="item.onSelect()">{{item.label}}</button></div>' } } }
    })
    await flushPromises()
    expect(read).toHaveBeenCalledWith('/api/members', expect.anything())
    expect(wrapper.findAll('li')).toHaveLength(2)
    await wrapper.get('input').setValue('BEE')
    expect(wrapper.findAll('li')).toHaveLength(1)
    expect(wrapper.get('li').text()).toContain('Bobbee')
    expect(wrapper.getComponent(formStubs.USelect).props('modelValue')).toBe('member')
    await wrapper.get('input').setValue('ali')
    expect(wrapper.findAll('li')).toHaveLength(1)
    expect(wrapper.get('li').text()).toContain('Alicea123')
    const select = vi.spyOn(console, 'log').mockImplementation(() => {})
    for (const label of ['Edit member', 'Remove member']) {
      await wrapper.findAll('li button').find(button => button.text() === label)!.trigger('click')
      expect(select).toHaveBeenLastCalledWith(label)
    }
  })

  it('provides a settings link for each preferences page', () => {
    const Menu = { props: ['items'], template: '<nav />' }
    const wrapper = mount(Settings, { global: { stubs: {
      ...formStubs, UDashboardPanel: { template: '<div><slot name="header" /><slot name="body" /></div>' },
      UDashboardToolbar: { template: '<div><slot /></div>' }, UDashboardSidebarCollapse: true, UNavigationMenu: Menu, NuxtPage: true
    } } })
    expect(wrapper.getComponent(Menu).props('items')[0].map((link: { to: string }) => link.to)).toEqual([
      '/settings', '/settings/members', '/settings/notifications', '/settings/security'
    ])
  })
})
