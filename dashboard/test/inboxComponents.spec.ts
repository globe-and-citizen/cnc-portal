import { flushPromises, mount } from '@vue/test-utils'
import { Suspense, defineComponent, h, nextTick, ref } from 'vue'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import Inbox from '~/pages/inbox.vue'
import InboxList from '~/components/inbox/InboxList.vue'
import InboxMail from '~/components/inbox/InboxMail.vue'
import type { Mail } from '~/types'
import { formStubs, stubVueAutoImports } from './dashboardFormStubs'

const mails: Mail[] = [
  { id: 1, subject: 'Review request', body: 'Please review the changes.', unread: true,
    from: { id: 1, name: 'Alice', email: 'alice@example.invalid', status: 'subscribed', location: 'Lomé', avatar: {} }, date: '2026-01-01T10:00:00Z' },
  { id: 2, subject: 'Status', body: 'The checks passed.', unread: false,
    from: { id: 2, name: 'Ben', email: 'ben@example.invalid', status: 'subscribed', location: 'Accra', avatar: {} }, date: '2026-01-02T10:00:00Z' }
]
const shortcuts = vi.fn()
const toast = { add: vi.fn() }
const global = { stubs: { ...formStubs, UDropdownMenu: { template: '<div><slot /></div>' }, UChip: true, UBadge: true } }
beforeEach(() => {
  stubVueAutoImports()
  vi.clearAllMocks()
  vi.stubGlobal('defineShortcuts', shortcuts)
  vi.stubGlobal('useToast', () => toast)
})
afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

describe('inbox', () => {
  it('moves selection with keyboard shortcuts, stops at the list ends and scrolls the selected row into view', async () => {
    const scroll = vi.fn()
    const first = mount(InboxList, { props: { mails, modelValue: null }, global })
    const rows = first.findAll('p.truncate')
    for (const row of rows) {
      const scroller = row.element.parentElement!.parentElement!
      Object.defineProperty(scroller, 'scrollIntoView', { value: scroll, configurable: true })
    }
    const { arrowup, arrowdown } = shortcuts.mock.calls[0]![0]
    arrowdown()
    expect(first.emitted('update:modelValue')!.at(-1)).toEqual([mails[0]])
    await first.setProps({ modelValue: mails[0] })
    expect(scroll).toHaveBeenCalledWith({ block: 'nearest' })
    arrowup()
    expect(first.emitted('update:modelValue')).toHaveLength(1)
    arrowdown()
    expect(first.emitted('update:modelValue')!.at(-1)).toEqual([mails[1]])
    await first.setProps({ modelValue: mails[1] })
    arrowdown()
    expect(first.emitted('update:modelValue')).toHaveLength(2)
    arrowup()
    expect(first.emitted('update:modelValue')!.at(-1)).toEqual([mails[0]])
    await first.setProps({ modelValue: { ...mails[0]!, id: 99 } })
    expect(scroll).toHaveBeenCalledTimes(2)
    await first.setProps({ modelValue: null })
    arrowup()
    expect(first.emitted('update:modelValue')!.at(-1)).toEqual([mails[1]])
    await rows[0]!.trigger('click')
    expect(first.emitted('update:modelValue')!.at(-1)).toEqual([mails[0]])
  })

  it('clears a sent reply, reports completion and closes the displayed message', async () => {
    vi.useFakeTimers()
    const wrapper = mount(InboxMail, { props: { mail: mails[0]! }, global })
    expect(wrapper.text()).toContain(mails[0]!.body)
    const reply = wrapper.get('textarea')
    await reply.setValue('Reviewed')
    await wrapper.get('form').trigger('submit')
    expect(reply.attributes('disabled')).toBeDefined()
    await vi.advanceTimersByTimeAsync(1000)
    expect(reply.element.value).toBe('')
    expect(toast.add).toHaveBeenCalledWith(expect.objectContaining({ title: 'Email sent' }))
    await wrapper.get('button[data-icon="i-lucide-x"]').trigger('click')
    expect(wrapper.emitted('close')).toHaveLength(1)
  })

  it('closes an excluded message when filtering and synchronizes the mobile panel', async () => {
    const fetch = vi.fn((_path: string, options: { default: () => Mail[] }) => {
      expect(options.default()).toEqual([])
      return { data: ref(mails) }
    })
    vi.stubGlobal('useFetch', fetch)
    vi.stubGlobal('useBreakpoints', () => ({ smaller: () => ref(true) }))
    const list = { props: ['mails', 'modelValue'], emits: ['update:modelValue'], template: '<section />' }
    const viewer = { props: ['mail'], emits: ['close'], template: '<article>{{mail.subject}}</article>' }
    const slide = { props: ['open'], emits: ['update:open'], template: '<aside v-if="open"><slot name="content" /></aside>' }
    const tab = { props: ['modelValue'], emits: ['update:modelValue'], template: '<nav />' }
    const wrapper = mount(defineComponent({ render: () => h(Suspense, null, { default: () => h(Inbox) }) }), {
      global: { stubs: { ...global.stubs, InboxList: list, InboxMail: viewer, UTabs: tab, UDashboardSidebarCollapse: true,
        ClientOnly: { template: '<div><slot /></div>' }, USlideover: slide } }
    })
    await flushPromises()
    const listing = wrapper.getComponent(list)
    expect(fetch).toHaveBeenCalledWith('/api/mails', expect.anything())
    expect(listing.props('mails')).toHaveLength(2)
    listing.vm.$emit('update:modelValue', mails[1])
    await nextTick()
    expect(wrapper.get('aside').text()).toBe('Status')
    wrapper.getComponent(tab).vm.$emit('update:modelValue', 'unread')
    await nextTick()
    expect(listing.props('mails')).toEqual([mails[0]])
    expect(wrapper.find('article').exists()).toBe(false)
    listing.vm.$emit('update:modelValue', mails[0])
    await nextTick()
    wrapper.getComponent(slide).vm.$emit('update:open', true)
    await nextTick()
    expect(wrapper.get('aside').text()).toBe('Review request')
    wrapper.getComponent(tab).vm.$emit('update:modelValue', 'all')
    await nextTick()
    expect(listing.props('modelValue')).toEqual(mails[0])
    wrapper.findAllComponents(viewer)[1]!.vm.$emit('close')
    await nextTick()
    expect(wrapper.find('article').exists()).toBe(false)
    listing.vm.$emit('update:modelValue', mails[0])
    await nextTick()
    wrapper.findAllComponents(viewer)[0]!.vm.$emit('close')
    await nextTick()
    expect(wrapper.find('article').exists()).toBe(false)
    listing.vm.$emit('update:modelValue', mails[0])
    await nextTick()
    wrapper.getComponent(slide).vm.$emit('update:open', false)
    await nextTick()
    expect(wrapper.find('article').exists()).toBe(false)
  })
})
