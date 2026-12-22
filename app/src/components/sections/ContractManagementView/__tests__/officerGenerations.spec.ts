import { describe, expect, it } from 'vitest'
import { mockTeamStore, mockUserSession } from '@/tests/mocks'
import type { ContractGeneration } from '@/types/deployments'
import CurrentOfficerContractsSection from '../CurrentOfficerContractsSection.vue'
import OfficerDeploymentHistorySection from '../OfficerDeploymentHistorySection.vue'
import { mount } from '@vue/test-utils'

const officer = '0x1111111111111111111111111111111111111111'
const bank = {
  type: 'Bank',
  deployer: officer,
  address: '0x2222222222222222222222222222222222222222'
} as const
const campaign = {
  type: 'Campaign',
  deployer: officer,
  address: '0x3333333333333333333333333333333333333333'
} as const
const current: ContractGeneration = {
  key: 2,
  officerAddress: officer,
  version: 'v2',
  isCurrent: true,
  contracts: [bank, campaign]
}

const table = {
  name: 'ManagedContractsTable',
  props: ['contracts', 'version', 'showActions'],
  template: '<div />'
}
const redeploy = {
  name: 'RedeployOfficerModal',
  props: ['open'],
  emits: ['update:open'],
  template: '<div />'
}
const withdraw = {
  name: 'LegacyGenerationWithdrawAction',
  props: ['contracts', 'officerAddress'],
  template: '<div />'
}
const accordion = {
  name: 'UAccordion',
  props: ['items', 'modelValue'],
  emits: ['update:modelValue'],
  template:
    '<div><div v-for="item in items" :key="item.accordionValue"><slot :item="item"/><slot v-if="modelValue.includes(item.accordionValue)" name="body" :item="item"/></div></div>'
}
const stubs = {
  UCard: { template: '<section><slot/></section>' },
  UEmpty: { props: ['title'], template: '<span>{{ title }}</span>' },
  UAlert: { props: ['title'], template: '<span>{{ title }}</span>' },
  UBadge: { template: '<span><slot/></span>' },
  AddressTooltip: { props: ['address'], template: '<span>{{ address }}</span>' },
  UAccordion: accordion,
  Accordion: accordion,
  LegacyGenerationWithdrawAction: withdraw,
  ManagedContractsTable: table,
  RedeployOfficerModal: redeploy
}

describe('current Officer contracts', () => {
  const render = (generation?: ContractGeneration) =>
    mount(CurrentOfficerContractsSection, { props: { generation }, global: { stubs } })

  it('waits for team metadata before reporting an absent deployment', () => {
    mockTeamStore.currentTeamMeta.isPending = true
    const loading = render()
    expect(loading.text()).not.toContain('No active deployment found')
    expect(loading.findComponent(table).exists()).toBe(false)
    mockTeamStore.currentTeamMeta.isPending = false
    expect(render().text()).toContain('No active deployment found')
  })

  it('shows only managed contracts and opens redeployment for the active owner', async () => {
    mockUserSession.address = mockTeamStore.currentTeam.ownerAddress
    const wrapper = render(current)
    expect(wrapper.text()).toContain('controls 1 workspace contracts')
    expect(wrapper.getComponent(table).props('contracts')).toEqual([bank])
    expect(wrapper.getComponent(table).props('version')).toBe('v2')
    expect(wrapper.text()).toContain(officer)
    await wrapper.get('[data-test="redeploy-officer"]').trigger('click')
    expect(wrapper.getComponent(redeploy).props('open')).toBe(true)
    wrapper.getComponent(redeploy).vm.$emit('update:open', false)
    await wrapper.setProps({ generation: { ...current, version: null } })
    expect(wrapper.getComponent(redeploy).props('open')).toBe(false)
    expect(wrapper.text()).toContain('Unknown version')
  })

  it('disables redeployment for a non-owner or archived team', () => {
    mockUserSession.address = bank.address
    expect(
      render(current).get('[data-test="redeploy-officer"]').attributes('disabled')
    ).toBeDefined()
    mockUserSession.address = mockTeamStore.currentTeam.ownerAddress
    mockTeamStore.currentTeamMeta.data = { ...mockTeamStore.currentTeamMeta.data, isArchived: true }
    expect(
      render(current).get('[data-test="redeploy-officer"]').attributes('disabled')
    ).toBeDefined()
  })
})

describe('Officer deployment history', () => {
  const retired: ContractGeneration = { ...current, isCurrent: false }
  const older: ContractGeneration = {
    ...retired,
    key: 1,
    officerAddress: bank.address,
    version: null,
    contracts: [bank]
  }

  it('starts with the most recent archived generation and keeps actions bound to that deployment', () => {
    const wrapper = mount(OfficerDeploymentHistorySection, {
      props: { generations: [retired, older] },
      global: { stubs }
    })
    expect(wrapper.text()).toContain('Archived contracts are read-only')
    expect(wrapper.text()).toContain('Unknown version')
    expect(wrapper.getComponent(accordion).props('modelValue')).toEqual(['2'])
    expect(wrapper.getComponent(withdraw).props()).toMatchObject({
      officerAddress: officer,
      contracts: retired.contracts
    })
    expect(wrapper.getComponent(table).props()).toMatchObject({
      version: 'v2',
      showActions: false,
      contracts: retired.contracts
    })
  })

  it('preserves selections that still exist, then falls back to the first remaining generation', async () => {
    const wrapper = mount(OfficerDeploymentHistorySection, {
      props: { generations: [retired, older] },
      global: { stubs }
    })
    wrapper.getComponent(accordion).vm.$emit('update:modelValue', ['1'])
    await wrapper.setProps({ generations: [older, retired] })
    expect(wrapper.getComponent(accordion).props('modelValue')).toEqual(['1'])
    expect(wrapper.getComponent(withdraw).props('officerAddress')).toBe(bank.address)
    await wrapper.setProps({ generations: [retired] })
    expect(wrapper.getComponent(accordion).props('modelValue')).toEqual(['2'])
    await wrapper.setProps({ generations: [] })
    expect(wrapper.findComponent(table).exists()).toBe(false)
    expect(wrapper.text()).toContain('No archived deployments')
  })
})
