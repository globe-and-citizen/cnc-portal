import { describe, expect, it } from 'vitest'
import type { AdvertisingCampaign } from '@/composables/campaign/reads'
import AdvertisingCampaignDetailsSlideover from '../AdvertisingCampaignDetailsSlideover.vue'
import type { ExtendedEvent } from '@/lib/campaign/events'
import { mount } from '@vue/test-utils'
import { parseEther } from 'viem'

const activeCampaign: AdvertisingCampaign = {
  id: 12,
  code: 'SPRING',
  budget: parseEther('10'),
  amountSpent: parseEther('4'),
  remainingBudget: parseEther('6'),
  advertiser: '0x2222222222222222222222222222222222222222',
  status: 'active'
}

function mountDetails(campaign: AdvertisingCampaign | null, events: ExtendedEvent[] = []) {
  return mount(AdvertisingCampaignDetailsSlideover, {
    props: { campaign, events },
    global: {
      stubs: {
        Slideover: {
          name: 'USlideover',
          props: ['open'],
          emits: ['update:open'],
          template: '<aside><slot name="body" /></aside>'
        },
        AddressTooltip: { props: ['address'], template: '<span>{{ address }}</span>' },
        Badge: { template: '<span><slot /></span>' },
        Progress: {
          props: ['modelValue'],
          template: '<progress :value="modelValue" max="100" />'
        },
        Empty: { props: ['title'], template: '<p>{{ title }}</p>' },
        Separator: true,
        Icon: true
      }
    }
  })
}

describe('AdvertisingCampaignDetailsSlideover', () => {
  it('shows the active budget and its activity and identifies the campaign to withdraw', async () => {
    const wrapper = mountDetails(activeCampaign, [
      { eventName: 'PaymentReleased', campaignCode: 'SPRING', paymentAmount: parseEther('4') }
    ])
    expect(wrapper.text()).toContain('SPRING')
    expect(wrapper.text()).toContain('Active')
    expect(wrapper.text()).toContain('10 POL')
    expect(wrapper.text()).toContain('6 POL')
    expect(wrapper.text()).toContain(activeCampaign.advertiser)
    expect(wrapper.get('progress').element.value).toBe(40)
    expect(wrapper.text()).toContain('Payment Released')
    await wrapper.get('button').trigger('click')
    expect(wrapper.emitted('withdraw')).toEqual([[activeCampaign]])
  })

  it('shows zero usage and an empty activity list for a completed zero-budget campaign', () => {
    const wrapper = mountDetails({
      ...activeCampaign,
      status: 'completed',
      budget: 0n,
      amountSpent: 0n,
      remainingBudget: 0n
    })
    expect(wrapper.text()).toContain('Completed')
    expect(wrapper.text()).toContain('No activity recorded')
    expect(wrapper.get('progress').element.value).toBe(0)
    expect(wrapper.find('button').exists()).toBe(false)
  })

  it('opens for a selected campaign and forwards a close request only when dismissed', async () => {
    const wrapper = mountDetails(null)
    const panel = wrapper.getComponent({ name: 'USlideover' })
    expect(panel.props('open')).toBe(false)
    expect(wrapper.find('dl').exists()).toBe(false)
    await wrapper.setProps({ campaign: activeCampaign })
    expect(panel.props('open')).toBe(true)
    panel.vm.$emit('update:open', true)
    expect(wrapper.emitted('close')).toBeUndefined()
    panel.vm.$emit('update:open', false)
    expect(wrapper.emitted('close')).toEqual([[]])
  })
})
