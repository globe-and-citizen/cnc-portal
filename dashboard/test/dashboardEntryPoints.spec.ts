import { flushPromises, mount } from '@vue/test-utils'
import { computed, nextTick, onMounted, reactive, ref } from 'vue'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import Portal from '~/app.vue'
import AuthLayout from '~/layouts/auth.vue'
import BlankLayout from '~/layouts/blank.vue'
import ErrorPage from '~/error.vue'
import DatePickerDemo from '~/pages/date-picker-demo.vue'
import AccessDenied from '~/pages/access-denied.vue'

const surface = { template: '<div><slot /></div>' }
const head = vi.fn()
const meta = vi.fn()
const theme = ref('light')
const stubs = { UApp: surface, NuxtLayout: surface, NuxtPage: true, NuxtLoadingIndicator: true }

beforeEach(() => {
  vi.stubGlobal('ref', ref)
  vi.stubGlobal('computed', computed)
  vi.stubGlobal('onMounted', onMounted)
  vi.stubGlobal('useHead', head.mockClear())
  vi.stubGlobal('useSeoMeta', meta.mockClear())
  vi.stubGlobal('definePageMeta', vi.fn())
  vi.stubGlobal('useColorMode', () => theme)
  theme.value = 'light'
})
afterEach(() => {
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

describe('dashboard entry points', () => {
  it.each(['correct', 'switched', 'failed'])(
    'shows the outcome of the initial network check (%s)',
    async (status) => {
      const wake = vi.fn()
      const switchNetwork = vi.fn()
      if (status === 'failed') switchNetwork.mockRejectedValue(new Error('Wallet declined the change'))
      const add = vi.fn()
      vi.stubGlobal('useBackendWake', wake)
      vi.stubGlobal('useChainValidator', () => ({
        isCorrectChain: ref(status === 'correct'),
        switchToCorrectChain: switchNetwork,
        chainId: ref(1),
        expectedChainId: ref(2)
      }))
      vi.stubGlobal('useToast', () => ({ add }))
      vi.spyOn(console, 'error').mockImplementation(() => {})
      vi.spyOn(console, 'log').mockImplementation(() => {})
      const wrapper = mount(Portal, { global: { stubs } })
      await flushPromises()
      expect(wake).toHaveBeenCalledOnce()
      if (status === 'correct') {
        expect(switchNetwork).not.toHaveBeenCalled()
        expect(add).not.toHaveBeenCalled()
      } else {
        expect(switchNetwork).toHaveBeenCalledOnce()
        expect(add).toHaveBeenCalledWith(
          expect.objectContaining({ color: status === 'switched' ? 'success' : 'error' })
        )
      }
      expect(meta).toHaveBeenCalledWith(expect.objectContaining({ title: 'CNC Portal Dashboard' }))
      const color = head.mock.calls[0]![0].meta.find(
        (tag: { name?: string }) => tag.name === 'theme-color'
      ).content
      expect(color.value).toBe('white')
      theme.value = 'dark'
      expect(color.value).toBe('#1b1718')
      wrapper.unmount()
    }
  )

  it('renders entry content in both layouts and updates the sign-in theme', () => {
    const auth = mount(AuthLayout, { slots: { default: 'Connect your wallet' }, global: { stubs } })
    expect(auth.text()).toContain('Connect your wallet')
    const color = head.mock.calls[0]![0].meta[0].content
    expect(color.value).toBe('white')
    theme.value = 'dark'
    expect(color.value).toBe('#1b1718')
    const blank = mount(BlankLayout, { slots: { default: 'Public content' } })
    expect(blank.text()).toBe('Public content')
    auth.unmount()
    blank.unmount()
  })

  it('renders the original error status on the public error page', () => {
    const wrapper = mount(ErrorPage, {
      props: {
        error: Object.assign(new Error('Page unavailable'), {
          statusCode: 404,
          fatal: false,
          unhandled: false,
          toJSON: () => ({ statusCode: 404 })
        })
      },
      global: {
        stubs: {
          ...stubs,
          UError: { props: ['error'], template: '<div>{{ error.statusCode }} {{ error.message }}</div>' }
        }
      }
    })
    expect(wrapper.text()).toBe('404 Page unavailable')
    expect(meta).toHaveBeenCalledWith(expect.objectContaining({ title: 'Page not found' }))
    wrapper.unmount()
  })

  it('shows the current role and takes the user back or to sign-in', async () => {
    const roles = reactive<{ userRoles?: string[], isAdmin: boolean }>({ isAdmin: false })
    const router = { back: vi.fn(), push: vi.fn() }
    vi.stubGlobal('useRoleStore', () => roles)
    vi.stubGlobal('useRouter', () => router)
    const wrapper = mount(AccessDenied, {
      global: {
        stubs: {
          ...stubs,
          UBadge: surface,
          UCard: surface,
          UIcon: true,
          UButton: { template: '<button><slot /></button>' }
        }
      }
    })
    expect(wrapper.text()).toContain('User')
    roles.userRoles = []
    await nextTick()
    expect(wrapper.text()).toContain('User')
    roles.userRoles = ['Reviewer', 'Admin']
    roles.isAdmin = true
    await nextTick()
    expect(wrapper.text()).toContain('Reviewer, Admin (Admin)')
    const [back, login] = wrapper.findAll('button')
    await back!.trigger('click')
    await login!.trigger('click')
    expect(router.back).toHaveBeenCalledOnce()
    expect(router.push).toHaveBeenCalledWith({ name: 'login' })
    wrapper.unmount()
  })

  it('converts the selected demo date and range into ISO strings and Unix seconds', async () => {
    const picker = { props: ['mode', 'modelValue'], emits: ['update:modelValue'], template: '<div />' }
    const wrapper = mount(DatePickerDemo, { global: { stubs: { DatePicker: picker } } })
    expect(wrapper.findAll('dd').every(el => el.text().includes('—'))).toBe(true)
    const [single, range] = wrapper.findAllComponents(picker)
    const start = new Date('2025-01-01T00:00:00Z')
    const end = new Date('2025-01-02T00:00:00Z')
    single!.vm.$emit('update:modelValue', start)
    range!.vm.$emit('update:modelValue', { start, end })
    await nextTick()
    expect(wrapper.findAll('dd').map(el => el.text())).toEqual([
      start.toISOString(),
      '1735689600',
      start.toISOString(),
      end.toISOString(),
      '1735689600 → 1735776000'
    ])
    wrapper.unmount()
  })
})
