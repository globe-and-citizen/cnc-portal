import { enableAutoUnmount, flushPromises, mount } from '@vue/test-utils'
import { nextTick, ref } from 'vue'
import { zeroAddress } from 'viem'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import Panel from '~/components/sections/FeeCollectorView/FeeCollectorManagedPanel.vue'
import type { TokenDisplay } from '~/types/token'

enableAutoUnmount(afterEach)

const wallet = '0xaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa'
const token = '0xbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb'
const unknown = '0xcccccccccccccccccccccccccccccccccccccccc'
const feeOwner = ref(false)
const unknownTokens = ref<string[]>([])
const tokens = ref<TokenDisplay[]>([])
const toast = vi.fn()
const mutation = { mutateAsync: vi.fn(), reset: vi.fn(), isPending: ref(false), isError: ref(false), error: ref<Error>() }

function read<T>() {
  return { data: ref<T>(), isLoading: ref(false), error: ref<Error>() }
}
const balance = read<string>()
const owner = read<string>()
const beneficiary = read<string>()
const configs = read<{ contractType: string, feeBps: number, feePercent?: number }[]>()

vi.mock('~/composables/useFeeCollector', () => ({
  useFeeCollector: () => ({ tokens, unknownSupportedTokens: unknownTokens, formattedTotalUsd: balance.data, isLoading: balance.isLoading, error: balance.error })
}))
vi.mock('~/composables/FeeCollector/read', () => ({
  isFeeCollectorOwner: () => feeOwner, useFeeCollectorOwner: () => owner,
  useFeeCollectorBeneficiary: () => beneficiary, useFeeConfigs: () => configs
}))
vi.mock('~/composables/FeeCollector/writes', () => ({ useWithdrawAll: () => mutation }))
vi.mock('@/utils', () => ({ parseErrorV2: (err: Error) => err.message }))
vi.mock('~/components/AddressSearchInput.vue', () => ({ default: { template: '<input />' } }))
vi.mock('~/components/UserIdentity.vue', () => ({
  default: { props: ['address'], template: '<span data-identity>{{ address }}</span>' }
}))

function modal(name: string) {
  return {
    name, props: ['modelValue', 'token', 'feeConfig', 'mode'], emits: ['update:modelValue', 'close'],
    template: '<button v-if="modelValue" :data-form="$options.name" @click="$emit(\'update:modelValue\', false); $emit(\'close\')">{{ token?.symbol || feeConfig?.feePercent || mode }}</button>'
  }
}
const stubs = {
  UCard: { template: '<section><slot name="header" /><slot /></section>' },
  UButton: { template: '<button><slot /></button>' },
  UBadge: { template: '<b><slot /></b>' },
  UAvatar: { template: '<i><slot name="fallback" /></i>' },
  UIcon: { props: ['name'], template: '<i :data-icon="name" />' },
  UAlert: { props: ['title', 'description'], template: '<aside>{{ title }} {{ description }}</aside>' },
  UModal: {
    name: 'UModal', props: ['open', 'close'], emits: ['update:modelValue'],
    template: '<div v-if="open" role="dialog"><slot name="body" /><slot name="footer" /><button data-dismiss @click="close.onClick()">Dismiss</button></div>'
  },
  UTable: {
    props: ['data', 'columns'],
    template: '<div><slot v-if="!data.length" name="empty" /><div v-for="row in data" :key="row.address" data-row><slot v-for="col in columns" :key="col.id || col.accessorKey" :name="(col.id || col.accessorKey) + \'-cell\'" :row="{original: row}" /></div></div>'
  },
  AddTokenSupportModal: true,
  RemoveTokenSupportModal: modal('RemoveTokenSupportModal'),
  BeneficiaryFormModal: modal('BeneficiaryFormModal'),
  TransferOwnershipModal: modal('TransferOwnershipModal'),
  FeeConfigFormModal: modal('FeeConfigFormModal')
}

beforeEach(() => {
  vi.clearAllMocks()
  vi.stubGlobal('useToast', () => ({ add: toast }))
  feeOwner.value = false
  tokens.value = []
  unknownTokens.value = []
  for (const query of [balance, owner, beneficiary, configs]) {
    query.data.value = undefined
    query.isLoading.value = false
    query.error.value = undefined
  }
  mutation.isPending.value = false
  mutation.isError.value = false
  mutation.error.value = undefined
  mutation.mutateAsync.mockResolvedValue(undefined)
})

describe('managed FeeCollector panel', () => {
  function render() {
    const wrapper = mount(Panel, { global: { stubs } })
    return { wrapper, button: (text: string) => wrapper.findAll('button').find(item => item.text() === text)! }
  }

  it('renders independently loading and failed reads and resolves the beneficiary fallback', async () => {
    const { wrapper, button } = render()
    expect(wrapper.text()).toContain('No tokens available')
    for (const query of [balance, owner, beneficiary, configs]) query.isLoading.value = true
    await nextTick()
    expect(wrapper.findAll('[data-icon="i-heroicons-arrow-path"]').length).toBeGreaterThanOrEqual(4)
    for (const query of [balance, owner, beneficiary, configs]) {
      query.isLoading.value = false
      query.error.value = new Error('Offline')
    }
    await nextTick()
    for (const message of ['Failed to load balance', 'Failed to load owner', 'Failed to load beneficiary', 'Token balances are unavailable', 'Failed to load fee configurations']) expect(wrapper.text()).toContain(message)
    for (const query of [balance, owner, beneficiary, configs]) query.error.value = undefined
    balance.data.value = '$12.00'
    owner.data.value = wallet
    beneficiary.data.value = zeroAddress
    configs.data.value = []
    await nextTick()
    expect(wrapper.text()).toContain('$12.00')
    expect(wrapper.text()).toContain('Fallback → owner')
    expect(wrapper.text()).toContain('No fee configs available')
    expect(wrapper.findAll('[data-identity]').map(item => item.text())).toEqual([wallet, wallet])
    expect(button('Change')).toBeUndefined()

    beneficiary.data.value = token
    feeOwner.value = true
    await nextTick()
    expect(wrapper.findAll('[data-identity]').map(item => item.text())).toEqual([wallet, token])
    await button('Change').trigger('click')
    await wrapper.get('[data-form="BeneficiaryFormModal"]').trigger('click')
    await button('Transfer').trigger('click')
    await wrapper.get('[data-form="TransferOwnershipModal"]').trigger('click')
  })

  it('selects the fee configuration being edited and only offers token removal for ERC20 holdings', async () => {
    const { wrapper, button } = render()
    feeOwner.value = true
    await nextTick()
    expect(button('Add Fee Config').attributes('disabled')).toBeDefined()
    configs.data.value = [{ contractType: 'BANK', feeBps: 25 }, { contractType: 'VESTING', feeBps: 100, feePercent: 1 }]
    tokens.value = [
      { address: zeroAddress, symbol: 'POL', decimals: 18, balance: 0n },
      { address: token, symbol: 'USD', decimals: 6, balance: 1000000n, shortAddress: '0xbb…bb', formattedValue: '$1.00', formattedBalance: '1' }
    ]
    unknownTokens.value = [unknown]
    await nextTick()
    expect(wrapper.text()).toContain('Some supported tokens are not displayed')
    const rows = wrapper.findAll('[data-row]')
    expect(rows[0]!.text()).toContain('POL')
    expect(rows[0]!.find('button').exists()).toBe(false)
    expect(rows[1]!.text()).toContain('$1.00')
    await rows[1]!.get('button').trigger('click')
    await wrapper.get('[data-form="RemoveTokenSupportModal"]').trigger('click')
    expect(wrapper.getComponent({ name: 'RemoveTokenSupportModal' }).props('token')).toBeNull()

    await button('Add Fee Config').trigger('click')
    await wrapper.get('[data-form="FeeConfigFormModal"]').trigger('click')
    feeOwner.value = false
    await nextTick()
    expect(wrapper.find('[icon="i-heroicons-pencil"]').exists()).toBe(false)
    feeOwner.value = true
    await nextTick()
    const edit = wrapper.findAll('[icon="i-heroicons-pencil"]')
    for (const [index, percent] of [0.25, 1].entries()) {
      await edit[index]!.trigger('click')
      expect(wrapper.get('[data-form="FeeConfigFormModal"]').text()).toBe(String(percent))
      await wrapper.get('[data-form="FeeConfigFormModal"]').trigger('click')
    }
  })

  it('previews and sweeps funded tokens and prevents a pending withdrawal from closing', async () => {
    const { wrapper, button } = render()
    feeOwner.value = true
    await nextTick()
    await button('Withdraw').trigger('click')
    expect(wrapper.text()).toContain('Nothing to withdraw')
    expect(button('Withdraw all').attributes('disabled')).toBeDefined()
    tokens.value = [{ address: token, symbol: 'USD', decimals: 6, balance: 1n, formattedBalance: '0.000001', formattedValue: '$0.01' }]
    balance.data.value = '$0.01'
    await nextTick()
    expect(wrapper.get('[role="dialog"]').text()).toContain('Total ≈ $0.01')
    mutation.isPending.value = true
    await nextTick()
    await wrapper.get('[data-dismiss]').trigger('click')
    expect(wrapper.find('[role="dialog"]').exists()).toBe(true)
    mutation.isPending.value = false
    mutation.isError.value = true
    await nextTick()
    expect(wrapper.text()).toContain('Failed to withdraw fees')
    mutation.error.value = new Error('Wallet offline')
    await nextTick()
    expect(wrapper.text()).toContain('Wallet offline')
    await button('Cancel').trigger('click')
    expect(wrapper.find('[role="dialog"]').exists()).toBe(false)
    await button('Withdraw').trigger('click')
    await button('Withdraw all').trigger('click')
    await flushPromises()
    expect(mutation.mutateAsync).toHaveBeenCalledExactlyOnceWith({ args: [] })
    expect(toast).toHaveBeenCalledWith(expect.objectContaining({ color: 'success' }))
    expect(wrapper.find('[role="dialog"]').exists()).toBe(false)
    await button('Withdraw').trigger('click')
    wrapper.getComponent({ name: 'UModal' }).vm.$emit('update:modelValue', false)
    await nextTick()
    expect(wrapper.find('[role="dialog"]').exists()).toBe(false)
  })
})
