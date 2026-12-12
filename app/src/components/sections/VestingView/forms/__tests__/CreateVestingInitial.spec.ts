import { type VueWrapper, flushPromises, mount } from '@vue/test-utils'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import CreateVesting from '@/components/sections/VestingView/forms/CreateVesting.vue'
import SelectMemberInput from '@/components/ui/inputs/SelectMemberInput.vue'
import { createTestingPinia } from '@pinia/testing'
import { resetContractMocks } from '@/tests/mocks'

describe('CreateVesting.vue — configuration', () => {
  let wrapper: VueWrapper

  beforeEach(() => {
    vi.clearAllMocks()
    resetContractMocks()
    wrapper = mount(CreateVesting, {
      global: { plugins: [createTestingPinia({ createSpy: vi.fn })] }
    })
  })

  it('presents the configure stage with minute-precision boundaries', () => {
    expect(wrapper.text()).toContain('Configure')
    expect(wrapper.text()).toContain('Review')
    expect(wrapper.find('[data-test="member"]').exists()).toBe(true)
    expect(wrapper.find('[data-test="total-amount"]').exists()).toBe(true)
    expect(wrapper.find('[data-test="vesting-start-date"]').exists()).toBe(true)
    expect(wrapper.find('[data-test="vesting-start-time"]').exists()).toBe(true)
    expect(wrapper.find('[data-test="vesting-end-date"]').exists()).toBe(true)
    expect(wrapper.find('[data-test="vesting-end-time"]').exists()).toBe(true)
    expect(wrapper.find('[data-test="submit-btn"]').text()).toContain('Review schedule')
  })

  it('replaces the search field with one selected-member card and can change it', async () => {
    await wrapper.findComponent(SelectMemberInput).vm.$emit('selectMember', {
      name: 'Ada Lovelace',
      address: '0x120000000000000000000000000000000000dead'
    })
    await wrapper.vm.$nextTick()

    expect(wrapper.find('[data-test="selected-member"]').text()).toContain('Ada Lovelace')
    expect(wrapper.find('[data-test="member"]').exists()).toBe(false)

    await wrapper.find('[data-test="change-member"]').trigger('click')
    expect(wrapper.find('[data-test="member"]').exists()).toBe(true)
  })

  it('[AC-US-VESTING-001-13] closes without creating when configuration is cancelled', async () => {
    await wrapper.find('[data-test="cancel-button"]').trigger('click')

    expect(wrapper.emitted('closeAddVestingModal')).toHaveLength(1)
  })

  it('shows field feedback instead of silently ignoring an invalid review action', async () => {
    await wrapper.find('form').trigger('submit')
    await flushPromises()

    expect(wrapper.findComponent({ name: 'VestingSummary' }).exists()).toBe(false)
    expect(wrapper.text()).toContain('Choose a valid team member')
    expect(wrapper.text()).toContain('Enter the total number of shares')
    expect(wrapper.text()).toContain('Choose an end date and time')
  })

  it('clears the beneficiary error once a non-checksummed member address is selected', async () => {
    await wrapper.find('form').trigger('submit')
    await flushPromises()
    expect(wrapper.text()).toContain('Choose a valid team member')

    await wrapper.findComponent(SelectMemberInput).vm.$emit('selectMember', {
      name: 'Komla',
      address: '0x1234567890abcdef1234567890abcdef12345678'
    })
    await flushPromises()

    expect(wrapper.text()).not.toContain('Choose a valid team member')
  })
  it('returns to custom calendar dates after selecting a duration preset', async () => {
    const preset = wrapper.get('[data-test="duration-12"]')
    const custom = wrapper.get('[data-test="duration-custom"]')
    await preset.trigger('click')
    expect(preset.attributes('aria-checked')).toBe('true')
    await wrapper.get('[data-test="cliff-12"]').trigger('click')
    expect(wrapper.get('[data-test="claim-preview"]').text()).toContain(
      'Accrued shares become claimable when the cliff ends.'
    )
    await custom.trigger('click')
    expect(custom.attributes('aria-checked')).toBe('true')
    expect(preset.attributes('aria-checked')).toBe('false')
  })
})
