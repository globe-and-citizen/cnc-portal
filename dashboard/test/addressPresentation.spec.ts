import { flushPromises, mount } from '@vue/test-utils'
import { ref, type Ref } from 'vue'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import AddressSearchInput from '~/components/AddressSearchInput.vue'
import UserIdentity from '~/components/UserIdentity.vue'
import CopyButton from '~/components/CopyButton.vue'
import AccountingCounterparty from '~/components/accounting/AccountingCounterparty.vue'
import AccountingMetricExplainer from '~/components/accounting/AccountingMetricExplainer.vue'

type User = { address: string, name?: string, imageUrl?: string }
const wallet = '0xaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa'
const user = ref<User>()
const response = ref<{ users: User[] }>()
const searching = ref(false)
const copied = ref(false)
const copy = vi.fn()
const toast = vi.fn()
let search: Ref<string>
let getAddress: () => string
vi.mock('~/queries/user.queries', () => ({
  useUsers: (args: { search: Ref<string> }) => {
    search = args.search
    return { data: response, isFetching: searching }
  },
  useUserQuery: (getter: () => string) => {
    getAddress = getter
    return { data: user }
  }
}))
vi.mock('@vueuse/core', () => ({ useClipboard: () => ({ copy, copied }) }))
vi.mock('@nuxt/ui/composables', () => ({ useToast: () => ({ add: toast }) }))
const surface = { template: '<span><slot /></span>' }
const avatar = { props: ['src', 'alt'], template: '<div><img :src="src" :alt="alt"><slot name="fallback"/></div>' }
const menu = {
  props: ['items', 'searchTerm'],
  emits: ['update:modelValue', 'update:searchTerm'],
  template:
    '<div><slot v-for="item in items" name="item" :item="item"/><slot v-if="!items.length" name="empty"/></div>'
}

beforeEach(() => {
  user.value = undefined
  response.value = undefined
  copied.value = false
  searching.value = false
  vi.clearAllMocks()
})
afterEach(() => vi.useRealTimers())

describe('wallet search and identity', () => {
  it('debounces the query, shows search feedback and emits the full selected address', async () => {
    vi.useFakeTimers()
    const wrapper = mount(AddressSearchInput, {
      props: { modelValue: '' },
      global: { stubs: { UInputMenu: menu, UAvatar: avatar } }
    })
    const control = wrapper.getComponent(menu)
    expect(wrapper.text()).toContain('Start typing')
    control.vm.$emit('update:searchTerm', 'A')
    await wrapper.vm.$nextTick()
    control.vm.$emit('update:searchTerm', 'Ada')
    await wrapper.vm.$nextTick()
    expect(search.value).toBe('')
    expect(wrapper.text()).toContain('No user matches')
    await vi.advanceTimersByTimeAsync(200)
    expect(search.value).toBe('Ada')
    searching.value = true
    await wrapper.vm.$nextTick()
    expect(wrapper.text()).toContain('Searching')
    response.value = { users: [{ address: wallet, name: 'Ada', imageUrl: '/avatar.svg' }, { address: 'short' }] }
    await wrapper.vm.$nextTick()
    expect(wrapper.text()).toContain('Ada')
    expect(wrapper.text()).toContain('0xaaaa…aaaa')
    expect(wrapper.text()).toContain('Unnamed user')
    expect(wrapper.findAll('img').map(i => i.attributes('src'))).toEqual([
      '/avatar.svg',
      expect.stringContaining('seed=short')
    ])
    for (const input of [wallet, { address: wallet }, null, 1, {}]) control.vm.$emit('update:modelValue', input)
    expect(wrapper.emitted('update:modelValue')).toEqual([[wallet], [wallet], ['']])
    wrapper.unmount()
  })

  it('updates the lookup and identity when an address and a saved profile become available', async () => {
    const wrapper = mount(UserIdentity, {
      props: { address: undefined },
      global: { stubs: { UAvatar: avatar, UBadge: surface, CopyButton: true } }
    })
    expect(getAddress()).toBe('')
    expect(wrapper.text()).toContain('?')
    expect(wrapper.findComponent({ name: 'CopyButton' }).exists()).toBe(false)
    await wrapper.setProps({ address: wallet })
    expect(getAddress()).toBe(wallet)
    expect(wrapper.get('img').attributes('src')).toContain(wallet)
    user.value = { address: wallet, name: 'Ada', imageUrl: '/profile.svg' }
    await wrapper.vm.$nextTick()
    expect(wrapper.text()).toContain('Ada')
    expect(wrapper.get('img').attributes('src')).toBe('/profile.svg')
    wrapper.unmount()
  })

  it('copies the original value and announces the label or the copied value', async () => {
    copy.mockImplementation(async () => {
      copied.value = true
    })
    const wrapper = mount(CopyButton, {
      props: { value: wallet },
      global: { stubs: { UButton: { props: ['icon'], template: '<button :data-icon="icon" />' } } }
    })
    expect(wrapper.get('button').attributes('aria-label')).toBe('Copy ' + wallet)
    expect(wrapper.get('button').attributes('data-icon')).toContain('copy')
    await wrapper.get('button').trigger('click')
    await flushPromises()
    expect(copy).toHaveBeenCalledWith(wallet)
    expect(toast).toHaveBeenCalledWith(expect.objectContaining({ description: wallet }))
    expect(wrapper.get('button').attributes('data-icon')).toContain('check')
    await wrapper.setProps({ label: 'Wallet address' })
    await wrapper.get('button').trigger('click')
    await flushPromises()
    expect(toast).toHaveBeenLastCalledWith(expect.objectContaining({ description: 'Wallet address' }))
    wrapper.unmount()
  })
})

describe('accounting explanations', () => {
  it('distinguishes the cash direction, the wallet itself, and other counterparties', async () => {
    const wrapper = mount(AccountingCounterparty, {
      props: { address: '', walletAddress: wallet, category: 'DEPOSIT' },
      global: { stubs: { UTooltip: surface, UBadge: surface, UIcon: true } }
    })
    expect(wrapper.text()).toContain('Received from')
    await wrapper.setProps({ address: 'other', category: 'WITHDRAWAL' })
    expect(getAddress()).toBe('other')
    expect(wrapper.text()).toContain('Sent to')
    expect(wrapper.get('a').attributes('href')).toMatch(/\/other$/)
    await wrapper.setProps({ category: 'TRADE_BUY' })
    expect(wrapper.text()).toContain('Counterparty')
    user.value = { address: wallet, name: 'Ada' }
    await wrapper.setProps({ address: wallet.toUpperCase() })
    expect(wrapper.text()).toContain('Self-transfer')
    expect(wrapper.text()).toContain('Ada')
    wrapper.unmount()
  })

  it('shows the optional formula and example alongside the metric description', async () => {
    const wrapper = mount(AccountingMetricExplainer, {
      props: { title: 'Net value', description: 'Value at closing.' },
      global: { stubs: { UPopover: { template: '<div><slot/><slot name="content"/></div>' }, UIcon: true } }
    })
    expect(wrapper.get('button').attributes('aria-label')).toBe('Explain Net value')
    expect(wrapper.text()).toContain('Value at closing.')
    await wrapper.setProps({ formula: 'Assets − liabilities', example: '100 − 40 = 60' })
    expect(wrapper.text()).toContain('Assets − liabilities')
    expect(wrapper.text()).toContain('100 − 40 = 60')
    wrapper.unmount()
  })
})
