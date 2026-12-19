import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import {
  mockInvestorReads,
  mockInvestorWrites,
  mockTeamStore,
  mockToast,
  useQueryClientFn,
  useReadContractFn
} from '@/tests/mocks'
import MintForm from '../MintForm.vue'
import { createTestingPinia } from '@pinia/testing'
import { parseUnits } from 'viem'
import { ref } from 'vue'

const VALID_ADDRESS = '0x1234567890123456789012345678901234567890'

type MintOptions = {
  onSuccess?: (hash: `0x${string}`) => void
  onError?: (e: unknown) => void
}

const setSupplyAndBalance = (supply: bigint, balance: bigint) => {
  mockInvestorReads.totalSupply.data.value = supply
  mockInvestorReads.balanceOf.data.value = balance
}

// Stake fields reach the form via an emitted payload, then UForm re-validates — let both
// the reactive payload chain and the (debounced) validation settle before asserting.
const settle = async () => {
  await flushPromises()
  await new Promise((resolve) => setTimeout(resolve))
  await flushPromises()
}

const mountForm = (props: Record<string, unknown> = {}) =>
  mount(MintForm, {
    props,
    global: {
      plugins: [createTestingPinia({ createSpy: vi.fn })],
      stubs: {
        UAlert: {
          name: 'UAlert',
          props: ['color', 'title', 'description', 'variant', 'icon'],
          template: '<div data-test="u-alert">{{ title }}{{ description }}</div>'
        },
        SelectMemberContractsInput: {
          name: 'SelectMemberContractsInput',
          props: ['modelValue', 'disabled'],
          emits: ['update:modelValue', 'selectItem'],
          template: `<div data-test="address-input">
            <button data-test="emit-member-input"
              @click="
                $emit('update:modelValue', { name: 'Alice', address: '${VALID_ADDRESS}' });
                $emit('selectItem', { name: 'Alice', address: '${VALID_ADDRESS}', type: 'member' })
              ">
              select
            </button>
          </div>`
        }
      }
    }
  })

describe('MintForm.vue', () => {
  const mintMutation = mockInvestorWrites.individualMint

  beforeEach(() => {
    vi.clearAllMocks()
    vi.stubGlobal('useToast', () => mockToast)

    mockInvestorReads.symbol.data.value = 'SHER'
    mockInvestorReads.totalSupply.data.value = undefined
    mockInvestorReads.balanceOf.data.value = undefined

    mockTeamStore.getContractAddressByType = vi.fn(
      () => '0x2222222222222222222222222222222222222222'
    )

    mintMutation.mutate.mockImplementation((_params: unknown, options?: MintOptions) => {
      options?.onSuccess?.('0xDefaultHash')
    })

    useReadContractFn
      .mockReset()
      .mockImplementation(({ functionName }: { functionName: string }) => {
        if (functionName === 'symbol') return { data: mockInvestorReads.symbol.data }
        if (functionName === 'totalSupply') return { data: mockInvestorReads.totalSupply.data }
        return { data: ref(undefined) }
      })
  })

  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('renders form essentials and token symbol', () => {
    const wrapper = mountForm()
    expect(wrapper.find('[data-test="address-input"]').exists()).toBe(true)
    expect(wrapper.find('[data-test="ending-mode-button"]').exists()).toBe(true)
    expect(wrapper.find('[data-test="add-mode-button"]').exists()).toBe(true)
    expect(wrapper.find('[data-test="percentage-input"]').exists()).toBe(true)
    expect(wrapper.find('[data-test="amount-input"]').exists()).toBe(true)
    expect(wrapper.find('[data-test="submit-button"]').exists()).toBe(true)
    expect(wrapper.find('[data-test="cancel-button"]').exists()).toBe(true)
    expect(wrapper.text()).toContain('SHER')
  })

  it('prefills member input from prop', async () => {
    const wrapper = mountForm({ memberInput: { name: 'Bob', address: VALID_ADDRESS } })
    await wrapper.vm.$nextTick()
    expect(
      wrapper.findComponent({ name: 'SelectMemberContractsInput' }).props('modelValue')
    ).toEqual({
      name: 'Bob',
      address: VALID_ADDRESS
    })
  })

  it('updates selected member on update:modelValue', async () => {
    const wrapper = mountForm()
    await wrapper.find('[data-test="emit-member-input"]').trigger('click')
    expect(
      wrapper.findComponent({ name: 'SelectMemberContractsInput' }).props('modelValue')
    ).toEqual({
      name: 'Alice',
      address: VALID_ADDRESS
    })
  })

  it('supports add-mode percentage based on current stake', async () => {
    setSupplyAndBalance(1_000_000_000n, 230_000_000n) // 1,000 tokens, recipient 230 -> 23%
    const wrapper = mountForm({ memberInput: { name: 'Bob', address: VALID_ADDRESS } })

    await wrapper.find('[data-test="add-mode-button"]').trigger('click')
    await wrapper.find('[data-test="percentage-input"]').setValue('5')

    const computedAmount = Number(
      (wrapper.find('[data-test="amount-input"]').element as HTMLInputElement).value
    )
    expect(computedAmount).toBeCloseTo(69.44, 1)
  })

  it('normalizes near-zero synced amount to 0 in add mode', async () => {
    setSupplyAndBalance(50_000_000n, 28_000_000n) // 50 tokens, recipient 28 -> 56%
    const wrapper = mountForm({ memberInput: { name: 'Bob', address: VALID_ADDRESS } })

    await wrapper.find('[data-test="add-mode-button"]').trigger('click')
    await wrapper.find('[data-test="percentage-input"]').setValue('0')
    await flushPromises()

    expect((wrapper.find('[data-test="amount-input"]').element as HTMLInputElement).value).toBe('0')
  })

  it('shows validation when ending stake is lower than current recipient stake', async () => {
    setSupplyAndBalance(1_000_000_000n, 230_000_000n) // 1,000 tokens, recipient 230 -> 23%
    const wrapper = mountForm({ memberInput: { name: 'Bob', address: VALID_ADDRESS } })

    await wrapper.find('[data-test="percentage-input"]').setValue('20')
    await settle()

    expect(wrapper.find('[data-test="ending-stake-validation-message"]').text()).toContain(
      'Ending % must be greater than 23%'
    )
  })

  it('shows validation when ending amount is lower than current recipient balance', async () => {
    setSupplyAndBalance(100_000_000n, 12_000_000n) // 100 tokens, recipient 12
    const wrapper = mountForm({ memberInput: { name: 'Bob', address: VALID_ADDRESS } })

    await wrapper.find('[data-test="amount-input"]').setValue('10')
    await settle()

    expect(wrapper.find('[data-test="ending-stake-validation-message"]').text()).toContain(
      'Ending % must be greater than 12%'
    )
    expect(wrapper.find('[data-test="recap-stake-line"]').text()).toContain('issuing -')
    expect(wrapper.find('[data-test="recap-token-stake-line"]').text()).toContain('issuing -2 SHER')
    expect(wrapper.find('[data-test="submit-button"]').attributes('disabled')).toBeDefined()
  })

  it('clamps direct negative amount input to 0', async () => {
    setSupplyAndBalance(50_000_000n, 28_000_000n) // current stake = 56%
    const wrapper = mountForm({ memberInput: { name: 'Bob', address: VALID_ADDRESS } })

    await wrapper.find('[data-test="amount-input"]').setValue('-22')
    await flushPromises()

    expect((wrapper.find('[data-test="amount-input"]').element as HTMLInputElement).value).toBe('0')
    expect((wrapper.find('[data-test="percentage-input"]').element as HTMLInputElement).value).toBe(
      '0'
    )
  })

  it('keeps recap informative when add % exceeds max range', async () => {
    setSupplyAndBalance(50_000_000n, 28_000_000n) // current stake = 56%, add max = 44%
    const wrapper = mountForm({ memberInput: { name: 'Bob', address: VALID_ADDRESS } })

    await wrapper.find('[data-test="add-mode-button"]').trigger('click')
    await wrapper.find('[data-test="percentage-input"]').setValue('46')
    await settle()

    expect(wrapper.find('[data-test="ending-stake-validation-message"]').text()).toContain(
      'Amount must be greater than 0'
    )
    expect(wrapper.find('[data-test="recap-stake-line"]').text()).toContain(
      'Recipient stake → 102.00%'
    )
    expect(wrapper.find('[data-test="recap-token-stake-line"]').text()).not.toContain(
      'issuing 0 SHER'
    )
  })

  it('disables submit when ending stake is not greater than current recipient stake', async () => {
    setSupplyAndBalance(1_000_000_000n, 230_000_000n)
    const wrapper = mountForm({ memberInput: { name: 'Bob', address: VALID_ADDRESS } })

    await wrapper.find('[data-test="percentage-input"]').setValue('20')
    await settle()

    expect(wrapper.find('[data-test="submit-button"]').attributes('disabled')).toBeDefined()
  })

  it('clears ending validation message when switching to add mode', async () => {
    setSupplyAndBalance(1_000_000_000n, 230_000_000n)
    const wrapper = mountForm({ memberInput: { name: 'Bob', address: VALID_ADDRESS } })

    await wrapper.find('[data-test="percentage-input"]').setValue('20')
    await settle()
    expect(wrapper.find('[data-test="ending-stake-validation-message"]').exists()).toBe(true)

    await wrapper.find('[data-test="add-mode-button"]').trigger('click')
    await settle()
    expect(wrapper.find('[data-test="ending-stake-validation-message"]').exists()).toBe(false)
  })

  it('re-evaluates ending validation message when switching back to ending mode', async () => {
    setSupplyAndBalance(1_000_000_000n, 230_000_000n)
    const wrapper = mountForm({ memberInput: { name: 'Bob', address: VALID_ADDRESS } })

    await wrapper.find('[data-test="percentage-input"]').setValue('20')
    await wrapper.find('[data-test="add-mode-button"]').trigger('click')
    await settle()
    expect(wrapper.find('[data-test="ending-stake-validation-message"]').exists()).toBe(false)

    await wrapper.find('[data-test="ending-mode-button"]').trigger('click')
    await settle()
    expect(wrapper.find('[data-test="ending-stake-validation-message"]').text()).toContain(
      'Ending % must be greater than 23%'
    )
  })

  it('emits close-modal on cancel', async () => {
    const wrapper = mountForm()
    await wrapper.find('[data-test="cancel-button"]').trigger('click')
    expect(wrapper.emitted('close-modal')).toBeTruthy()
  })

  it('disables buttons while mint pending', () => {
    mintMutation.isPending.value = true
    const wrapper = mountForm()
    expect(wrapper.find('[data-test="submit-button"]').attributes('disabled')).toBeDefined()
    expect(wrapper.find('[data-test="cancel-button"]').attributes('disabled')).toBeDefined()
  })

  it('submits valid form and calls mint', async () => {
    const wrapper = mountForm()
    await wrapper.find('[data-test="emit-member-input"]').trigger('click')
    await wrapper.find('[data-test="add-mode-button"]').trigger('click')
    await wrapper.find('[data-test="amount-input"]').setValue('10')
    await settle()
    await wrapper.find('form').trigger('submit')
    await flushPromises()
    expect(mintMutation.mutate).toHaveBeenCalled()
  })

  it('[AC-US-SHER-004-07] rejects issuance with an invalid recipient or stake', async () => {
    const invalidRecipient = mountForm()
    await invalidRecipient.find('[data-test="add-mode-button"]').trigger('click')
    await invalidRecipient.find('[data-test="amount-input"]').setValue('10')
    await settle()
    await invalidRecipient.find('form').trigger('submit')
    await flushPromises()

    const invalidStake = mountForm()
    await invalidStake.find('[data-test="emit-member-input"]').trigger('click')
    await invalidStake.find('[data-test="add-mode-button"]').trigger('click')
    await invalidStake.find('[data-test="amount-input"]').setValue('0')
    await settle()
    await invalidStake.find('form').trigger('submit')
    await flushPromises()

    expect(mintMutation.mutate).not.toHaveBeenCalled()
  })

  it('[AC-US-SHER-004-01] computes incremental issuance for an ending balance', async () => {
    setSupplyAndBalance(100_000_000n, 20_000_000n) // 100 tokens, recipient 20
    const wrapper = mountForm({ memberInput: { name: 'Bob', address: VALID_ADDRESS } })
    await wrapper.find('[data-test="amount-input"]').setValue('30') // ending balance target
    await settle()
    await wrapper.find('form').trigger('submit')
    await flushPromises()
    expect(mintMutation.mutate).toHaveBeenCalled()
    const latestCall = mintMutation.mutate.mock.calls[mintMutation.mutate.mock.calls.length - 1]
    expect(latestCall?.[0]).toMatchObject({
      args: [VALID_ADDRESS, parseUnits('10', 6)]
    })
  })

  it('[AC-US-SHER-004-08] reports a failed individual issuance', async () => {
    const wrapper = mountForm()
    await wrapper.find('[data-test="emit-member-input"]').trigger('click')
    await wrapper.find('[data-test="add-mode-button"]').trigger('click')
    await wrapper.find('[data-test="amount-input"]').setValue('10')
    await settle()

    mintMutation.mutate.mockImplementationOnce((_p: unknown, opts?: MintOptions) => {
      opts?.onError?.({ shortMessage: 'Insufficient funds' })
    })
    await wrapper.find('form').trigger('submit')
    await flushPromises()
    expect(wrapper.text()).toContain('Insufficient funds')

    mintMutation.mutate.mockImplementationOnce((_p: unknown, opts?: MintOptions) => {
      opts?.onError?.(new Error('Generic error'))
    })
    await wrapper.find('form').trigger('submit')
    await flushPromises()
    expect(wrapper.text()).toContain('Generic error')

    mintMutation.mutate.mockImplementationOnce((_p: unknown, opts?: MintOptions) => {
      opts?.onError?.({})
    })
    await wrapper.find('form').trigger('submit')
    await flushPromises()
    expect(wrapper.text()).toContain('Transaction failed')
  })

  it('waits for invalidation before closing the modal', async () => {
    const wrapper = mountForm()
    const queryClient = useQueryClientFn.mock.results.at(-1)?.value
    let resolveInvalidation!: () => void
    const invalidation = new Promise<void>((resolve) => (resolveInvalidation = resolve))
    queryClient.invalidateQueries.mockReturnValueOnce(invalidation)

    await wrapper.find('[data-test="emit-member-input"]').trigger('click')
    await wrapper.find('[data-test="add-mode-button"]').trigger('click')
    await wrapper.find('[data-test="amount-input"]').setValue('10')
    await settle()
    await wrapper.find('form').trigger('submit')
    await flushPromises()
    expect(wrapper.emitted('close-modal')).toBeFalsy()

    resolveInvalidation()
    await flushPromises()
    expect(wrapper.emitted('close-modal')).toBeTruthy()
  })
})
