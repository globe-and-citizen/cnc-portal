import { describe, expect, it } from 'vitest'
import { mount, shallowMount } from '@vue/test-utils'
import HistoryCard from '@/components/sections/PaymentGateView/HistoryCard.vue'
import HistoryView from '../HistoryView.vue'
import IntegrationCard from '@/components/sections/PaymentGateView/IntegrationCard.vue'
import IntegrationView from '../IntegrationView.vue'
import ReferenceView from '../ReferenceView.vue'
import TokenConfigCard from '@/components/sections/PaymentGateView/TokenConfigCard.vue'
import WidgetPreviewCard from '@/components/sections/PaymentGateView/WidgetPreviewCard.vue'
import { nextTick } from 'vue'

describe('Payment Gate routes', () => {
  it('renders the history from the team widget on the History route', () => {
    const view = shallowMount(HistoryView)
    expect(view.findComponent(HistoryCard).exists()).toBe(true)
    expect(view.getComponent({ name: 'PageHeader' }).props('title')).toBe('History')
  })
  it('uses the configured token for both the integration example and the widget preview', async () => {
    const view = shallowMount(IntegrationView)
    const integration = view.getComponent(IntegrationCard)
    const preview = view.getComponent(WidgetPreviewCard)
    const config = view.getComponent(TokenConfigCard)
    expect(integration.props('selectedToken')).toBe('USDC')
    expect(preview.props('selectedToken')).toBe('USDC')
    config.vm.$emit('update:selectedToken', 'USDCe')
    await nextTick()
    expect(config.props('selectedToken')).toBe('USDCe')
    expect(integration.props('selectedToken')).toBe('USDCe')
    expect(preview.props('selectedToken')).toBe('USDCe')
  })
  it('documents the recall lookup, payment states and limitations on the reference route', () => {
    const view = mount(ReferenceView, {
      global: {
        stubs: {
          UPageHeader: true,
          UCard: { template: '<section><slot name="header"/><slot/></section>' },
          UBadge: { template: '<span><slot/></span>' },
          UInput: {
            props: ['modelValue', 'readonly'],
            template: '<input :value="modelValue" :readonly="readonly"/>'
          },
          UAlert: {
            props: ['title', 'description'],
            template: '<aside>{{title}} {{description}}</aside>'
          }
        }
      }
    })
    const reference = view.get('[data-test="payment-gate-reference-card"]')
    expect(reference.text()).toContain('Backend not built yet')
    expect(reference.get('input').element.value).toContain(
      '/v1/payments/{facture-id}?bank={bankAddress}'
    )
    expect(reference.get('input').element.readOnly).toBe(true)
    expect(JSON.parse(reference.get('code').text())).toMatchObject({
      status: 'paid',
      amount: '128.00',
      token: 'USDC'
    })
    for (const value of ['pending', 'paid', 'failed', 'never registered', 'never reached']) {
      expect(reference.text()).toContain(value)
    }
  })
})
