import { computed, reactive, ref } from 'vue'
import { QueryClient, VueQueryPlugin } from '@tanstack/vue-query'
import { mount } from '@vue/test-utils'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import AccountingPage from '~/pages/accounting.vue'
import AccountingSummary from '~/components/accounting/AccountingSummary.vue'
import AccountingBalanceSheet from '~/components/accounting/AccountingBalanceSheet.vue'
import AccountingIdentitiesCard from '~/components/accounting/AccountingIdentitiesCard.vue'

const address = '0x1111111111111111111111111111111111111111'
const surface = { template: '<div><slot /></div>' }
const request = vi.fn()
let queryClient: QueryClient
const route = reactive({ query: {} as Record<string, string> })
const replace = vi.fn((next: typeof route) => {
  route.query = next.query
})
const date = {
  props: ['modelValue'],
  emits: ['update:modelValue'],
  template: '<button @click="$emit(\'update:modelValue\', new Date(0))">At opening</button>'
}

function openPage() {
  return mount(AccountingPage, {
    global: {
      plugins: [[VueQueryPlugin, { queryClient }]],
      components: { AccountingSummary, AccountingIdentitiesCard, AccountingBalanceSheet },
      stubs: {
        UPageCard: surface,
        UFormField: surface,
        UIcon: true,
        UBadge: surface,
        UTooltip: surface,
        UPopover: { template: '<div><slot/><slot name="content"/></div>' },
        DatePicker: date,
        AccountingIncomeStatement: true,
        AccountingLedger: true,
        AccountingPositions: true,
        UTabs: { template: '<div><slot name="summary"/><slot name="balance"/></div>' },
        UInput: {
          props: ['modelValue'],
          emits: ['update:modelValue'],
          template: '<input :value="modelValue" @input="$emit(\'update:modelValue\', $event.target.value)">'
        },
        UButton: { props: ['label', 'to'], template: '<button :data-href="to">{{ label }}</button>' },
        UAlert: {
          props: ['title', 'description'],
          template: '<div role="alert">{{ title }} {{ description }}</div>'
        }
      }
    }
  })
}

beforeEach(() => {
  localStorage.clear()
  route.query = { view: 'summary' }
  queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  replace.mockClear()
  vi.stubGlobal('ref', ref)
  vi.stubGlobal('computed', computed)
  vi.stubGlobal('useRoute', () => route)
  vi.stubGlobal('useRouter', () => ({ replace }))
  vi.stubGlobal('$fetch', request.mockReset())
})
afterEach(() => {
  queryClient.clear()
  localStorage.clear()
  vi.unstubAllGlobals()
})

describe('accounting wallet reports', () => {
  it('loads the selected wallet, shows truncation and recomputes historical figures at the selected date', async () => {
    request.mockImplementation(async (url: string) => {
      if (url.endsWith('/transfers')) return { transfers: [], truncated: true }
      if (url.endsWith('/user-pnl')) return { data: { points: [{ timestamp: 1, position_pnl: 42 }] } }
      return { data: [], pagination: { next_cursor: null } }
    })
    const wrapper = openPage()
    try {
      expect(wrapper.text()).toContain('Enter a wallet address')
      expect(request).not.toHaveBeenCalled()
      await wrapper.get('input').setValue(address.slice(0, 5))
      expect(replace).not.toHaveBeenCalled()
      await wrapper.get('input').setValue(address)
      expect(route.query).toEqual({ address, view: 'summary' })
      await vi.waitFor(() => expect(wrapper.text()).toContain('+$42.00'))
      expect(wrapper.text()).toContain('Transfer history truncated')
      expect(wrapper.text()).toContain('Books reconciled')
      expect(wrapper.find('[data-href]').attributes('data-href')).toMatch(new RegExp(address + '$'))
      await wrapper.getComponent(AccountingSummary).get('button').trigger('click')
      expect(wrapper.text()).toContain('Snapshot as of a past date')
      await wrapper.get('input').setValue('')
      expect(route.query).toEqual({ view: 'summary' })
    } finally {
      wrapper.unmount()
    }
  })

  it('surfaces a required-feed error, then recovers on refresh while profile P&L is unavailable', async () => {
    route.query.address = address
    let available = false
    request.mockImplementation(async (url: string) => {
      if (url.endsWith('/transfers')) {
        if (!available)
          throw Object.assign(new Error('Network unavailable'), {
            data: { statusMessage: 'Transfer service offline' }
          })
        return { transfers: [], truncated: false }
      }
      if (url.endsWith('/user-pnl')) throw new Error('Profile unavailable')
      return { data: [], pagination: { next_cursor: null } }
    })
    const wrapper = openPage()
    try {
      await vi.waitFor(() => expect(wrapper.text()).toContain('Transfer service offline'))
      expect(wrapper.findComponent(AccountingSummary).exists()).toBe(false)
      available = true
      await wrapper
        .findAll('button')
        .find(button => button.text() === 'Refresh')!
        .trigger('click')
      await vi.waitFor(() => expect(wrapper.text()).toContain('Books reconciled'))
      expect(wrapper.find('[role=alert]').exists()).toBe(false)
    } finally {
      wrapper.unmount()
    }
  })
})
