import { enableAutoUnmount, flushPromises, mount } from '@vue/test-utils'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { nextTick, ref } from 'vue'
import { resolveFeeCollector } from '~/artifacts/feeCollectorRegistry'
import PanelV0 from '~/components/sections/FeeCollectorView/legacy/FeeCollectorPanelV0.vue'
import PanelV01 from '~/components/sections/FeeCollectorView/legacy/FeeCollectorPanelV01.vue'
import * as v0 from '~/composables/FeeCollector/v0/read'
import * as v01 from '~/composables/FeeCollector/v0_1/read'

enableAutoUnmount(afterEach)

const hooks = vi.hoisted(() => ({ read: vi.fn(), write: vi.fn(), connection: vi.fn() }))
vi.mock('@wagmi/vue', () => ({ useReadContract: hooks.read, useConnection: hooks.connection }))
vi.mock('~/composables/useContractWritesV3', () => ({ useContractWritesV3: hooks.write }))
vi.mock('~/components/UserIdentity.vue', () => ({
  default: { props: ['address'], template: '<span>{{ address }}</span>' }
}))
vi.mock('@/utils', () => ({ parseErrorV2: (err: Error) => err.message }))

const owner = '0xaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa'
const token = '0xbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb'

function query<T>(value: T) {
  return { data: ref(value), isLoading: ref(false), error: ref<Error>() }
}

function mutation() {
  return { mutateAsync: vi.fn().mockResolvedValue(undefined), reset: vi.fn(), isPending: ref(false), isError: ref(false), error: ref<Error>() }
}

const stubs = {
  UAlert: { props: ['title', 'description'], template: '<aside>{{ title }} {{ description }}</aside>' },
  UButton: { template: '<button><slot /></button>' },
  UCard: { template: '<section><slot name="header" /><slot /></section>' },
  UFormField: { template: '<label><slot /></label>' },
  UIcon: { props: ['name'], template: '<i :data-icon="name" />' },
  UInput: { props: ['modelValue'], template: '<input :value="modelValue" @input="$emit(\'update:modelValue\', $event.target.value)">' },
  UModal: { name: 'UModal', props: ['open', 'title', 'close'], emits: ['update:open'], template: '<section v-if="open" role="dialog"><h2>{{ title }}</h2><slot name="body" /></section>' }
}

describe.each([
  { version: 'V0', panel: PanelV0, reads: v0 },
  { version: 'V0.1', panel: PanelV01, reads: v01 }
] as const)('$version FeeCollector', ({ version, panel, reads }) => {
  const wallet = ref<string>()
  const chain = ref<{ nativeCurrency: { symbol: string } }>()
  const ownerQuery = query<string | undefined>(owner)
  const balance = query<bigint | undefined>(undefined)
  const configs = query<{ contractType: string, feeBps: bigint }[] | undefined>(undefined)
  const writes = new Map<string, ReturnType<typeof mutation>>()

  beforeEach(() => {
    vi.clearAllMocks()
    wallet.value = undefined
    chain.value = undefined
    ownerQuery.data.value = owner
    balance.data.value = undefined
    configs.data.value = undefined
    for (const read of [ownerQuery, balance, configs]) {
      read.isLoading.value = false
      read.error.value = undefined
    }
    writes.clear()
    hooks.connection.mockReturnValue({ chain, address: wallet })
    hooks.read.mockImplementation(({ functionName }) => {
      if (functionName === 'owner') return ownerQuery
      if (functionName === 'getAllFeeConfigs') return configs
      return balance
    })
    hooks.write.mockImplementation(({ functionName }) => {
      const state = mutation()
      writes.set(functionName, state)
      return state
    })
  })

  function renderPanel() {
    return mount(panel, { global: { stubs } })
  }

  it('shows historical data, all loading and error states, and gates actions on ownership', async () => {
    const wrapper = renderPanel()
    expect(wrapper.text()).toContain(`Legacy version ${version}`)
    expect(wrapper.text()).toContain('No fee configurations')
    expect(wrapper.text()).toContain('0 MATIC')
    expect(wrapper.findAll('button')).toHaveLength(0)

    for (const read of [configs, ownerQuery, balance]) {
      read.isLoading.value = true
      await nextTick()
      expect(wrapper.findAll('[data-icon="i-heroicons-arrow-path"]')).toHaveLength(3)
      read.isLoading.value = false
      read.error.value = new Error('Unavailable')
    }
    await nextTick()
    expect(wrapper.text()).toContain('Failed to load balance')
    expect(wrapper.text()).toContain('Failed to load owner')
    expect(wrapper.text()).toContain('Failed to load fee configurations')

    for (const read of [configs, ownerQuery, balance]) read.error.value = undefined
    balance.data.value = 1500000000000000000n
    configs.data.value = [{ contractType: 'BANK', feeBps: 125n }]
    chain.value = { nativeCurrency: { symbol: 'POL' } }
    wallet.value = token
    await nextTick()
    expect(wrapper.text()).toContain('1.5 POL')
    expect(wrapper.text()).toContain('BANK')
    expect(wrapper.text()).toContain('1.25%')
    expect(wrapper.findAll('button')).toHaveLength(0)
    wallet.value = owner.toUpperCase()
    await nextTick()
    expect(wrapper.findAll('button')).toHaveLength(6)

    const deployment = resolveFeeCollector(version)
    for (const [read] of hooks.read.mock.calls) {
      expect(read.address).toBe(deployment.address)
      expect(read.abi).toBe(deployment.abi)
    }
    for (const [write] of hooks.write.mock.calls) {
      expect(write.contractAddress).toBe(deployment.address)
      expect(write.abi).toBe(deployment.abi)
    }
  })

  it('honors reactive enablement for token reads against the selected deployment', () => {
    const enabled = ref(false)
    reads.useFeeTokenBalance(token)
    reads.useFeeTokenBalance(token, enabled)
    const [first, second] = hooks.read.mock.calls.map(([config]) => config)
    expect(first).toMatchObject({ address: resolveFeeCollector(version).address, functionName: 'getTokenBalance', args: [token] })
    expect(first.query.enabled.value).toBe(true)
    expect(second.query.enabled.value).toBe(false)
    enabled.value = true
    expect(second.query.enabled.value).toBe(true)
    ownerQuery.data.value = undefined
    expect(reads.isFeeCollectorOwner().value).toBe(false)
  })

  it.each([
    ['Withdraw native', 'withdraw'],
    ['Withdraw token', 'withdrawToken'],
    ['Add token', 'addTokenSupport'],
    ['Remove token', 'removeTokenSupport'],
    ['Transfer ownership', 'transferOwnership'],
    ['Set fee', 'setFee']
  ])('validates and submits the %s action to the bound deployment', async (label, functionName) => {
    wallet.value = owner
    const wrapper = renderPanel()
    const action = wrapper.findAll('button').find(button => button.text() === label)!
    await action.trigger('click')
    const dialog = wrapper.get('[role="dialog"]')
    const confirm = dialog.findAll('button').find(button => button.text() === 'Confirm')!
    const selected = writes.get(functionName)!
    expect(selected.reset).toHaveBeenCalledOnce()
    const inputs = dialog.findAll('input')
    let args: (string | bigint)[] = []
    if (functionName === 'setFee') {
      expect(confirm.attributes('disabled')).toBeDefined()
      await inputs[0]!.setValue(' BANK ')
      await inputs[1]!.setValue('-1')
      expect(confirm.attributes('disabled')).toBeDefined()
      await inputs[1]!.setValue('125')
      args = ['BANK', 125n]
    } else if (functionName !== 'withdraw') {
      await inputs[0]!.setValue('invalid')
      expect(confirm.attributes('disabled')).toBeDefined()
      await inputs[0]!.setValue(token)
      args = [token]
    }
    expect(confirm.attributes('disabled')).toBeUndefined()
    await confirm.trigger('click')
    await flushPromises()
    expect(selected.mutateAsync).toHaveBeenCalledExactlyOnceWith({ args })
    expect(wrapper.find('[role="dialog"]').exists()).toBe(false)
  })

  it('dismisses a dialog from its close control or overlay and keeps a pending action open', async () => {
    wallet.value = owner
    const wrapper = renderPanel()
    await wrapper.get('button').trigger('click')
    const modal = wrapper.getComponent({ name: 'UModal' })
    const selected = writes.get('withdraw')!
    selected.isPending.value = true
    await nextTick()
    modal.props('close').onClick()
    await nextTick()
    expect(wrapper.find('[role="dialog"]').exists()).toBe(true)
    selected.isPending.value = false
    modal.vm.$emit('update:open', true)
    await nextTick()
    expect(wrapper.find('[role="dialog"]').exists()).toBe(true)
    modal.vm.$emit('update:open', false)
    await nextTick()
    expect(wrapper.find('[role="dialog"]').exists()).toBe(false)
    await wrapper.get('button').trigger('click')
    modal.props('close').onClick()
    await nextTick()
    expect(wrapper.find('[role="dialog"]').exists()).toBe(false)
    expect(selected.mutateAsync).not.toHaveBeenCalled()
  })

  it('keeps a pending withdrawal open and allows cancellation after an error', async () => {
    wallet.value = owner
    const wrapper = renderPanel()
    await wrapper.get('button').trigger('click')
    const selected = writes.get('withdraw')!
    selected.isPending.value = true
    await nextTick()
    const dialog = wrapper.get('[role="dialog"]')
    expect(dialog.findAll('button').every(button => button.attributes('disabled') !== undefined)).toBe(true)
    selected.isPending.value = false
    selected.isError.value = true
    await nextTick()
    expect(dialog.text()).toContain('Transaction failed')
    selected.error.value = new Error('Rejected by wallet')
    await nextTick()
    expect(dialog.text()).toContain('Rejected by wallet')
    await dialog.findAll('button').find(button => button.text() === 'Cancel')!.trigger('click')
    expect(wrapper.find('[role="dialog"]').exists()).toBe(false)
    expect(selected.mutateAsync).not.toHaveBeenCalled()
  })
})
