import { enableAutoUnmount, flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import { defineComponent, nextTick, ref } from 'vue'
import { zeroAddress } from 'viem'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import AddToken from '~/components/sections/FeeCollectorView/AddTokenSupportModal.vue'
import RemoveToken from '~/components/sections/FeeCollectorView/RemoveTokenSupportModal.vue'
import Beneficiary from '~/components/sections/FeeCollectorView/BeneficiaryFormModal.vue'
import Ownership from '~/components/sections/FeeCollectorView/TransferOwnershipModal.vue'
import FeeConfig from '~/components/sections/FeeCollectorView/FeeConfigFormModal.vue'

enableAutoUnmount(afterEach)

const owner = '0xaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa'
const target = '0xbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb'
const mutation = {
  mutateAsync: vi.fn(),
  reset: vi.fn(),
  isPending: ref(false),
  isError: ref(false),
  error: ref<Error>()
}
const connectedOwner = ref(true)
const currentOwner = ref<string>()
const supported = ref<string[]>()
const configs = ref<{ contractType: string, feeBps: number }[]>()

vi.mock('~/composables/FeeCollector/writes', () => ({
  useSetFeeBeneficiary: () => mutation,
  useSetFee: () => mutation,
  useTransferOwnership: () => mutation,
  useAddTokenSupport: () => mutation,
  useRemoveTokenSupport: () => mutation
}))
vi.mock('~/composables/FeeCollector/read', () => ({
  useFeeSupportedTokens: () => ({ data: supported }),
  useFeeCollectorOwner: () => ({ data: currentOwner }),
  useFeeConfigs: () => ({ data: configs }),
  isFeeCollectorOwner: () => connectedOwner
}))
vi.mock('@/utils', () => ({ parseErrorV2: (err: Error) => err.message }))
vi.mock('~/components/UserIdentity.vue', () => ({ default: { props: ['address'], template: '<span>{{ address }}</span>' } }))
vi.mock('~/components/AddressSearchInput.vue', () => ({
  default: { name: 'AddressSearchInput', template: '<input />' }
}))

const input = { props: ['modelValue'], template: '<input :value="modelValue" @input="$emit(\'update:modelValue\', $event.target.value)" />' }
const form = defineComponent({
  props: ['schema', 'state'],
  emits: ['submit'],
  setup(props, { emit }) {
    const message = ref('')
    function submit() {
      const result = props.schema.safeParse(props.state)
      if (result.success) emit('submit', { data: result.data })
      else message.value = result.error.issues[0].message
    }
    return { message, submit }
  },
  template: '<form @submit.prevent="submit"><slot /><output>{{ message }}</output></form>'
})
const stubs = {
  UForm: form,
  UFormField: { template: '<label><slot /></label>' },
  UCheckbox: { props: ['modelValue'], template: '<input type="checkbox" :checked="modelValue" @change="$emit(\'update:modelValue\', $event.target.checked)" />' },
  USelect: { props: ['modelValue', 'items'], template: '<select :value="modelValue" @change="$emit(\'update:modelValue\', $event.target.value)"><option v-for="item in items" :key="item">{{ item }}</option></select>' },
  UInput: input,
  AddressSearchInput: input,
  UAlert: { props: ['title', 'description'], template: '<aside>{{ title }} {{ description }}</aside>' },
  UAvatar: { template: '<span><slot name="fallback" /></span>' },
  UButton: { template: '<button><slot /></button>' },
  UIcon: true,
  UModal: {
    name: 'UModal', props: ['open', 'close', 'title'], emits: ['update:modelValue'],
    template: '<section v-if="open" role="dialog"><h2>{{ title }}</h2><slot name="body" /><slot name="footer" /><button data-dismiss @click="close.onClick()">Dismiss</button></section>'
  }
}

beforeEach(() => {
  vi.clearAllMocks()
  mutation.isPending.value = false
  mutation.isError.value = false
  mutation.error.value = undefined
  mutation.mutateAsync.mockReset().mockResolvedValue(undefined)
  currentOwner.value = owner
  connectedOwner.value = true
  supported.value = undefined
  configs.value = undefined
})

async function checkTransactionError(wrapper: VueWrapper, title: string) {
  mutation.isError.value = true
  await nextTick()
  expect(wrapper.text()).toContain(title)
  mutation.error.value = new Error('Wallet unavailable')
  await nextTick()
  expect(wrapper.text()).toContain('Wallet unavailable')
}

describe('FeeCollector management forms', () => {
  it('validates the beneficiary address, supports clearing it and retains a rejected edit', async () => {
    const wrapper = mount(Beneficiary, { props: { modelValue: false }, global: { stubs } })
    await wrapper.setProps({ modelValue: true })
    const submit = () => wrapper.get('form').trigger('submit')
    await wrapper.get('input').setValue('invalid')
    await submit()
    expect(wrapper.get('output').text()).toMatch(/valid 0x address/)
    expect(mutation.mutateAsync).not.toHaveBeenCalled()

    await wrapper.get('input').setValue(target)
    mutation.mutateAsync.mockRejectedValueOnce(new Error('Rejected'))
    await submit()
    await flushPromises()
    expect(mutation.mutateAsync).toHaveBeenCalledWith({ args: [target] })
    expect(wrapper.emitted('close')).toBeUndefined()
    mutation.isError.value = true
    await nextTick()
    expect(wrapper.text()).toContain('Failed to update beneficiary')
    mutation.error.value = new Error('Rejected')
    await nextTick()
    expect(wrapper.text()).toContain('Rejected')

    await wrapper.setProps({ modelValue: false })
    await wrapper.setProps({ modelValue: true })
    expect(wrapper.get('input').element.value).toBe('')
    mutation.isPending.value = true
    await submit()
    await wrapper.get('[data-dismiss]').trigger('click')
    expect(wrapper.emitted('close')).toBeUndefined()
    mutation.isPending.value = false
    await submit()
    await flushPromises()
    expect(mutation.mutateAsync).toHaveBeenLastCalledWith({ args: [zeroAddress] })
    expect(wrapper.emitted('update:modelValue')).toEqual([[false]])
    await wrapper.get('[data-dismiss]').trigger('click')
    expect(wrapper.emitted('close')).toHaveLength(2)
    wrapper.getComponent({ name: 'UModal' }).vm.$emit('update:modelValue', false)
    expect(wrapper.emitted('update:modelValue')).toHaveLength(3)
  })

  it('requires a distinct nonzero owner and explicit transfer confirmation', async () => {
    const wrapper = mount(Ownership, { props: { modelValue: false }, global: { stubs } })
    await wrapper.setProps({ modelValue: true })
    await checkTransactionError(wrapper, 'Failed to transfer ownership')
    const addr = wrapper.get('input:not([type="checkbox"])')
    for (const [value, message] of [['invalid', 'valid 0x address'], [zeroAddress, 'zero address'], [owner, 'differ from the current owner']] as const) {
      await addr.setValue(value)
      await wrapper.get('form').trigger('submit')
      expect(wrapper.get('output').text()).toContain(message)
    }
    await addr.setValue(target)
    await wrapper.get('form').trigger('submit')
    expect(wrapper.get('output').text()).toContain('must confirm')
    expect(mutation.mutateAsync).not.toHaveBeenCalled()
    await wrapper.get('input[type="checkbox"]').setValue(true)
    mutation.isPending.value = true
    await wrapper.get('form').trigger('submit')
    await wrapper.get('[data-dismiss]').trigger('click')
    expect(wrapper.emitted('close')).toBeUndefined()
    mutation.isPending.value = false
    currentOwner.value = undefined
    await nextTick()
    expect(wrapper.text()).toContain('loading')
    await wrapper.get('form').trigger('submit')
    await flushPromises()
    expect(mutation.mutateAsync).toHaveBeenCalledExactlyOnceWith({ args: [target] })
    expect(wrapper.emitted('close')).toHaveLength(1)
    await wrapper.setProps({ modelValue: false })
    await wrapper.setProps({ modelValue: true })
    expect(wrapper.get('input:not([type="checkbox"])').element.value).toBe('')
    wrapper.getComponent({ name: 'UModal' }).vm.$emit('update:modelValue', false)
    expect(wrapper.emitted('update:modelValue')).toHaveLength(2)
  })

  it('deduplicates supported tokens, resets on reopening and grants management to owners', async () => {
    connectedOwner.value = false
    const wrapper = mount(AddToken, { global: { stubs } })
    expect(wrapper.find('button').exists()).toBe(false)
    connectedOwner.value = true
    await nextTick()
    expect(wrapper.get('button').attributes('disabled')).toBeDefined()
    supported.value = []
    await nextTick()
    await wrapper.get('button').trigger('click')
    await checkTransactionError(wrapper, 'Failed to add token')
    const addr = wrapper.get('input')
    await addr.setValue(zeroAddress)
    await wrapper.get('form').trigger('submit')
    expect(wrapper.get('output').text()).toContain('zero address')
    supported.value = [target.toUpperCase()]
    await addr.setValue(target)
    await wrapper.get('form').trigger('submit')
    expect(wrapper.get('output').text()).toContain('already supported')
    supported.value = undefined
    mutation.isPending.value = true
    await wrapper.get('[data-dismiss]').trigger('click')
    await wrapper.get('form').trigger('submit')
    expect(mutation.mutateAsync).not.toHaveBeenCalled()
    mutation.isPending.value = false
    await wrapper.get('form').trigger('submit')
    await flushPromises()
    expect(mutation.mutateAsync).toHaveBeenCalledExactlyOnceWith({ args: [target] })
    expect(wrapper.find('[role="dialog"]').exists()).toBe(false)
    supported.value = [target]
    await nextTick()
    await wrapper.get('button').trigger('click')
    expect(wrapper.get('input').element.value).toBe('')
    await wrapper.get('[data-dismiss]').trigger('click')
    await wrapper.get('button').trigger('click')
    wrapper.getComponent({ name: 'UModal' }).vm.$emit('update:modelValue', false)
    await nextTick()
    expect(wrapper.find('[role="dialog"]').exists()).toBe(false)
  })

  it('warns about held funds before removing support for a selected token', async () => {
    const wrapper = mount(RemoveToken, { props: { modelValue: false, token: null }, global: { stubs } })
    await wrapper.setProps({ modelValue: true })
    await checkTransactionError(wrapper, 'Failed to remove token support')
    const confirm = () => wrapper.findAll('button').find(button => button.text() === 'Remove support')!
    expect(confirm().attributes('disabled')).toBeDefined()
    await wrapper.setProps({ token: { address: target, balance: 10n, symbol: 'USD', decimals: 6, formattedValue: '$1.00', formattedBalance: '1' } })
    expect(wrapper.text()).toContain('This token has a non-zero balance')
    expect(wrapper.text()).toContain('0xbbbb…bbbb')
    mutation.isPending.value = true
    await nextTick()
    await wrapper.get('[data-dismiss]').trigger('click')
    expect(wrapper.emitted('close')).toBeUndefined()
    mutation.isPending.value = false
    await nextTick()
    await confirm().trigger('click')
    await flushPromises()
    expect(mutation.mutateAsync).toHaveBeenCalledExactlyOnceWith({ args: [target] })
    expect(wrapper.emitted('close')).toHaveLength(1)
    await wrapper.setProps({ modelValue: false })
    await wrapper.setProps({ modelValue: true })
    await wrapper.get('[data-dismiss]').trigger('click')
    expect(wrapper.emitted('close')).toHaveLength(2)
    wrapper.getComponent({ name: 'UModal' }).vm.$emit('update:modelValue', false)
    expect(wrapper.emitted('update:modelValue')).toHaveLength(3)
  })

  it('filters configured contract types and stores percentage inputs as integral basis points', async () => {
    const wrapper = mount(FeeConfig, { props: { modelValue: false, mode: 'add' }, global: { stubs } })
    await wrapper.setProps({ modelValue: true })
    await checkTransactionError(wrapper, 'Failed to add fee')
    expect(wrapper.get('select').text()).toContain('PROPOSALS')
    configs.value = [{ contractType: 'PROPOSALS', feeBps: 100 }]
    await nextTick()
    expect(wrapper.get('select').text()).not.toContain('PROPOSALS')
    await wrapper.get('select').setValue('BANK')
    await wrapper.get('input[type="number"]').setValue('0.123')
    await wrapper.get('form').trigger('submit')
    expect(wrapper.get('output').text()).toContain('0.01% precision')
    expect(mutation.mutateAsync).not.toHaveBeenCalled()
    await wrapper.get('input[type="number"]').setValue('0.1')
    expect(wrapper.text()).toContain('10 BPS')
    await wrapper.get('form').trigger('submit')
    await flushPromises()
    expect(mutation.mutateAsync).toHaveBeenCalledExactlyOnceWith({ args: ['BANK', 10] })

    await wrapper.setProps({ modelValue: false })
    await wrapper.setProps({ modelValue: true, mode: 'edit', feeConfig: { contractType: 'BANK', feeBps: 75, feePercent: 0.75 } })
    expect(wrapper.text()).toContain('Edit Fee Config')
    expect(wrapper.get('input[type="number"]').element.value).toBe('0.75')
    expect(wrapper.text()).toContain('75 BPS')
    mutation.isPending.value = true
    await wrapper.get('form').trigger('submit')
    await wrapper.get('[data-dismiss]').trigger('click')
    expect(mutation.mutateAsync).toHaveBeenCalledTimes(1)
    wrapper.getComponent({ name: 'UModal' }).vm.$emit('update:modelValue', false)
    expect(wrapper.emitted('update:modelValue')).toHaveLength(2)
  })
})
