import { flushPromises, mount } from '@vue/test-utils'
import { defineComponent, h, nextTick, reactive, ref, Suspense } from 'vue'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import Layout from '~/layouts/default.vue'
import Notifications from '~/components/NotificationsSlideover.vue'
import { useDashboard } from '~/composables/useDashboard'
import { formStubs, stubVueAutoImports } from './dashboardFormStubs'

const route = reactive({ path: '/', fullPath: '/', name: 'index' })
const isAdmin = ref(true)
const push = vi.fn()
const register = vi.fn<(bindings: Record<string, () => void>) => void>()
const documentHead = vi.fn<(meta: { title: () => string }) => void>()
const token = { id: 12, body: 'Invoice ready', sender: { name: 'Maya', avatar: {} }, unread: true, date: '2026-01-01' }
const notifications = ref([token])
const navigation = {
  props: ['items'],
  template: '<nav><template v-for="item in items" :key="item.label"><a v-for="link in item.children || [item]" :key="link.label" :href="link.to" @click.prevent="link.onSelect?.()">{{link.label}}</a></template></nav>'
}
const sidebar = {
  props: ['open'], emits: ['update:open'],
  template: '<aside :data-open="open"><button data-toggle @click="$emit(\'update:open\', !open)">Toggle sidebar</button><slot name="header" :collapsed="!open"/><slot :collapsed="!open"/><slot name="footer" :collapsed="!open"/></aside>'
}
const stubs = {
  ...formStubs,
  UDashboardGroup: { template: '<main><slot/></main>' },
  UDashboardSidebar: sidebar,
  UDashboardPanel: { template: '<article><slot name="header"/><slot name="body"/></article>' },
  UDashboardNavbar: { props: ['title'], template: '<header><slot name="leading"/><h1>{{title}}</h1><slot name="right"/></header>' },
  UDashboardSearch: { props: ['groups'], template: '<div data-search>{{groups.map(group => group.label).join(" / ")}}</div>' },
  UDashboardSearchButton: true, UDashboardSidebarCollapse: true, UserMenu: true,
  UNavigationMenu: navigation,
  NuxtLink: { props: ['to'], template: '<a :href="to"><slot/></a>' },
  UTooltip: { props: ['text'], template: '<div :aria-label="text"><slot/></div>' },
  UDropdownMenu: { template: '<div><slot/></div>' },
  UChip: { props: ['show'], template: '<span :data-unread="show"><slot/></span>' },
  USlideover: {
    props: ['open', 'title'], emits: ['update:open'],
    template: '<section v-if="open" role="dialog"><h2>{{title}}</h2><button data-close @click="$emit(\'update:open\', false)">Close</button><slot name="body"/></section>'
  },
  NotificationsSlideover: Notifications
}

const mounted: Array<{ unmount: () => void }> = []
async function mountDashboardLayout() {
  const wrapper = mount(defineComponent({
    render: () => h(Suspense, null, { default: () => h(Layout, null, { default: () => 'Current page' }) })
  }), { global: { stubs } })
  mounted.push(wrapper)
  await flushPromises()
  return wrapper
}
beforeEach(() => {
  vi.clearAllMocks()
  stubVueAutoImports()
  isAdmin.value = true
  Object.assign(route, { path: '/', fullPath: '/', name: 'index' })
  notifications.value = [token]
  vi.stubGlobal('useDashboard', useDashboard)
  vi.stubGlobal('useRoute', () => route)
  vi.stubGlobal('useRouter', () => ({ push }))
  vi.stubGlobal('useRoleStore', () => ({ isAdmin }))
  vi.stubGlobal('storeToRefs', () => ({ isAdmin }))
  vi.stubGlobal('useHead', documentHead)
  vi.stubGlobal('defineShortcuts', register)
  vi.stubGlobal('useFetch', vi.fn(async () => ({ data: notifications })))
})
afterEach(() => {
  mounted.splice(0).forEach(wrapper => wrapper.unmount())
  vi.unstubAllGlobals()
})

describe('dashboard navigation', () => {
  it('keeps titles, panel ids and access in sync with the current page and role', async () => {
    const wrapper = await mountDashboardLayout()
    const title = documentHead.mock.calls[0]![0].title
    expect(title()).toBe('Overview | CNC Portal Dashboard')
    expect(wrapper.get('article').attributes('id')).toBe('home')
    expect(wrapper.get('article').text()).toContain('Current page')
    expect(wrapper.get('[data-search]').text()).toBe('Go to / Code')
    Object.assign(route, { path: '/reports/daily', fullPath: '/reports/daily', name: 'reports-daily' })
    await nextTick()
    expect(wrapper.get('h1').text()).toBe('Reports')
    expect(wrapper.get('article').attributes('id')).toBe('reports')
    Object.assign(route, { path: '/', fullPath: '/', name: '' })
    await nextTick()
    expect(title()).toBe('Home | CNC Portal Dashboard')
    isAdmin.value = false
    await nextTick()
    expect(wrapper.text()).toContain('Checking permissions')
    expect(push).toHaveBeenCalledExactlyOnceWith({ name: 'access-denied' })
    route.name = 'access-denied'
    isAdmin.value = true
    await nextTick()
    isAdmin.value = false
    await nextTick()
    expect(push).toHaveBeenCalledTimes(1)
  })

  it('closes the open sidebar after choosing each destination', async () => {
    const wrapper = await mountDashboardLayout()
    const menu = wrapper.get('nav')
    expect(wrapper.get('aside img').attributes('src')).toBe('/logo-icon.png')
    for (const link of menu.findAll('a')) {
      await wrapper.get('[data-toggle]').trigger('click')
      expect(wrapper.get('aside img').attributes('src')).toBe('/logo.png')
      expect(wrapper.get('aside').attributes('data-open')).toBe('true')
      await link.trigger('click')
      expect(wrapper.get('aside').attributes('data-open')).toBe('false')
    }
    expect(menu.findAll('a').map(link => link.attributes('href'))).toContain('/contracts/versions')
  })

  it('shares the notifications panel between the navbar and shortcuts and closes it when navigating', async () => {
    const wrapper = await mountDashboardLayout()
    const shortcuts = register.mock.calls[0]![0]
    await wrapper.get('[aria-label="Notifications"] button').trigger('click')
    const dialog = wrapper.get('[role="dialog"]')
    expect(dialog.get('a').attributes('href')).toBe('/inbox?id=12')
    expect(dialog.text()).toContain('Invoice ready')
    expect(dialog.get('[data-unread]').attributes('data-unread')).toBe('true')
    await dialog.get('[data-close]').trigger('click')
    expect(wrapper.find('[role="dialog"]').exists()).toBe(false)
    shortcuts.n!()
    await nextTick()
    expect(wrapper.get('[role="dialog"]').text()).toContain('Maya')
    route.fullPath = '/settings'
    await nextTick()
    expect(wrapper.find('[role="dialog"]').exists()).toBe(false)
    for (const [key, path] of Object.entries({ 'g-h': '/', 'g-i': '/inbox', 'g-c': '/customers', 'g-s': '/settings' })) {
      shortcuts[key]!()
      expect(push).toHaveBeenLastCalledWith(path)
    }
  })
})
