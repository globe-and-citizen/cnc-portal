import { beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import DeployCampaignManagerForm from '@/components/sections/ContractManagementView/forms/DeployCampaignManagerForm.vue'
import { createMockMutationResponse } from '@/tests/mocks/query.mock'
import { mockDeployState } from '@/tests/mocks/composables.mock'
import { mockTeamStore } from '@/tests/mocks/store.mock'
import { useCreateContractMutation } from '@/queries/contract.queries'
import { useTeamStore } from '@/stores'

const mountComponent = () => mount(DeployCampaignManagerForm)

describe('[US-CONTRACT-003] DeployCampaignManagerForm.vue', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  describe('rendering', () => {
    it('renders the title and description', () => {
      const wrapper = mountComponent()
      expect(wrapper.text()).toContain('One-time company setup')
      expect(wrapper.text()).toContain('Configure rates')
      expect(wrapper.text()).toContain('Create funded campaigns')
    })

    it('pre-fills the bank address input from the team store', () => {
      const wrapper = mountComponent()
      const input = wrapper.find('[data-testid="bank-address-input"]')
      expect((input.element as HTMLInputElement).value).toBe(
        mockTeamStore.getContractAddressByType('Bank')
      )
    })

    it('disables the confirm button when bank address is missing', () => {
      vi.mocked(useTeamStore).mockReturnValueOnce({
        ...mockTeamStore,
        getContractAddressByType: vi.fn(() => undefined)
      } as unknown as ReturnType<typeof useTeamStore>)
      const wrapper = mountComponent()
      const btn = wrapper.find('[data-test="confirm-button"]')
      expect(btn.attributes('disabled')).toBeDefined()
    })

    it('shows the confirm button as not-loading by default', () => {
      const wrapper = mountComponent()
      const btn = wrapper.find('[data-test="confirm-button"]')
      expect(btn.attributes('disabled')).toBeUndefined()
    })

    it('disables the confirm button while deploying', async () => {
      mockDeployState.isPending.value = true
      const wrapper = mountComponent()
      await wrapper.vm.$nextTick()
      expect(wrapper.find('[data-test="confirm-button"]').attributes('disabled')).toBeDefined()
    })

    it('shows error alert when submissionError is set (bank missing at startup)', () => {
      vi.mocked(useTeamStore).mockReturnValueOnce({
        ...mockTeamStore,
        getContractAddressByType: vi.fn(() => undefined)
      } as unknown as ReturnType<typeof useTeamStore>)
      const wrapper = mountComponent()
      const alert = wrapper.find('[data-test="deploy-error-alert"]')
      expect(alert.exists()).toBe(true)
    })

    it('shows no error alert when everything is fine', () => {
      const wrapper = mountComponent()
      expect(wrapper.find('[data-test="deploy-error-alert"]').exists()).toBe(false)
    })
  })

  describe('errorMessage computed', () => {
    it('shows deploy error with shortMessage containing "User rejected"', async () => {
      mockDeployState.error.value = Object.assign(new Error('rejected'), {
        shortMessage: 'User rejected the request'
      })
      const wrapper = mountComponent()
      await wrapper.vm.$nextTick()
      expect(wrapper.find('[data-test="deploy-error-alert"]').exists()).toBe(true)
    })

    it('shows deploy error with shortMessage not containing "User rejected"', async () => {
      mockDeployState.error.value = Object.assign(new Error('low funds'), {
        shortMessage: 'insufficient funds'
      })
      const wrapper = mountComponent()
      await wrapper.vm.$nextTick()
      expect(wrapper.find('[data-test="deploy-error-alert"]').exists()).toBe(true)
    })

    it('shows deploy error with only .message when shortMessage is absent', async () => {
      mockDeployState.error.value = new Error('network failure')
      const wrapper = mountComponent()
      await wrapper.vm.$nextTick()
      expect(wrapper.find('[data-test="deploy-error-alert"]').exists()).toBe(true)
    })

    it('falls back to default message when error has neither shortMessage nor message', async () => {
      const errorWithoutMessage = {} as Error
      mockDeployState.error.value = errorWithoutMessage
      const wrapper = mountComponent()
      await wrapper.vm.$nextTick()
      expect(wrapper.find('[data-test="deploy-error-alert"]').exists()).toBe(true)
    })
  })

  describe('form submission', () => {
    it('calls deploy with correct args when form is valid', async () => {
      const wrapper = mountComponent()
      // Set formState directly (UInput's v-model needs reactivity system to propagate)
      const setupState = wrapper.getCurrentComponent().setupState as Record<string, unknown>
      const formState = setupState.formState as { costPerClick: string; costPerImpression: string }
      formState.costPerClick = '0.5'
      formState.costPerImpression = '0.2'
      await wrapper.vm.$nextTick()
      await wrapper.find('form').trigger('submit')
      await flushPromises()
      expect(mockDeployState.mutate).toHaveBeenCalledWith(
        {
          bankAddress: mockTeamStore.getContractAddressByType('Bank'),
          costPerClick: '0.5',
          costPerImpression: '0.2'
        },
        { onSuccess: expect.any(Function) }
      )
    })

    it('normalizes numeric input values before deploying', async () => {
      const wrapper = mountComponent()
      const setupState = wrapper.getCurrentComponent().setupState as Record<string, unknown>
      const formState = setupState.formState as {
        costPerClick: string | number
        costPerImpression: string | number
      }
      formState.costPerClick = 1
      formState.costPerImpression = 1

      await wrapper.vm.$nextTick()
      await wrapper.find('form').trigger('submit')
      await flushPromises()

      expect(mockDeployState.mutate).toHaveBeenCalledWith(
        {
          bankAddress: mockTeamStore.getContractAddressByType('Bank'),
          costPerClick: '1',
          costPerImpression: '1'
        },
        { onSuccess: expect.any(Function) }
      )
    })

    it('does not accept an object that converts to a numeric amount', async () => {
      const wrapper = mountComponent()
      const setupState = wrapper.getCurrentComponent().setupState as Record<string, unknown>
      const formState = setupState.formState as Record<string, unknown>
      formState.costPerClick = { toString: () => '1' }
      formState.costPerImpression = '1'

      await wrapper.vm.$nextTick()
      await wrapper.find('form').trigger('submit')
      await flushPromises()

      expect(mockDeployState.mutate).not.toHaveBeenCalled()
    })

    it('sets submissionError and skips deploy when bankAddress is missing', async () => {
      vi.mocked(useTeamStore).mockReturnValueOnce({
        ...mockTeamStore,
        getContractAddressByType: vi.fn(() => undefined)
      } as unknown as ReturnType<typeof useTeamStore>)
      const wrapper = mountComponent()
      // Set form values via setupState so validation passes and deployAdCampaign is called
      const formState = (wrapper.getCurrentComponent().setupState as Record<string, unknown>)
        .formState as { costPerClick: string; costPerImpression: string }
      formState.costPerClick = '0.5'
      formState.costPerImpression = '0.2'
      await wrapper.vm.$nextTick()
      await wrapper.find('form').trigger('submit')
      await flushPromises()
      expect(mockDeployState.mutate).not.toHaveBeenCalled()
    })

    it('does not call deploy when costPerClick is invalid (empty)', async () => {
      const wrapper = mountComponent()
      await wrapper.find('form').trigger('submit')
      await flushPromises()
      expect(mockDeployState.mutate).not.toHaveBeenCalled()
      expect(wrapper.text()).toContain('Required')
      expect(wrapper.text()).not.toContain('Invalid input')
    })
  })

  describe('deploy onSuccess (register contract)', () => {
    // Submit a valid form, then replay the onSuccess callback the component
    // passed to `mutate(args, { onSuccess })` with a freshly deployed address.
    const replayDeploySuccess = async (
      wrapper: ReturnType<typeof mountComponent>,
      address = '0xDeployedContract'
    ) => {
      const setupState = wrapper.getCurrentComponent().setupState as Record<string, unknown>
      const formState = setupState.formState as { costPerClick: string; costPerImpression: string }
      formState.costPerClick = '0.5'
      formState.costPerImpression = '0.2'
      await wrapper.vm.$nextTick()
      await wrapper.find('form').trigger('submit')
      await flushPromises()

      const lastCall = mockDeployState.mutate.mock.calls.at(-1)
      const onSuccess = (lastCall?.[1] as { onSuccess?: (addr: string) => unknown } | undefined)
        ?.onSuccess
      await onSuccess?.(address)
      await flushPromises()
    }

    // Capture the createContract `mutate` so we can replay the onSuccess/onError
    // callbacks the component registers (the mock `mutate` is otherwise inert).
    const stubCreateContract = () => {
      const mutate = vi.fn()
      vi.mocked(useCreateContractMutation).mockReturnValueOnce({
        ...createMockMutationResponse(),
        mutate
      } as unknown as ReturnType<typeof useCreateContractMutation>)
      return mutate
    }

    const lastCreateContractCallbacks = (mutate: ReturnType<typeof vi.fn>) =>
      mutate.mock.calls.at(-1)?.[1] as
        { onSuccess?: () => unknown; onError?: (e: Error) => unknown } | undefined

    it('emits close and shows toast on successful contract creation', async () => {
      const createContract = stubCreateContract()
      const wrapper = mountComponent()
      await replayDeploySuccess(wrapper)

      await lastCreateContractCallbacks(createContract)?.onSuccess?.()
      await flushPromises()

      expect(wrapper.emitted('close')).toBeTruthy()
    })

    it('stays open and shows error toast when createContract mutation fails', async () => {
      const createContract = stubCreateContract()
      const wrapper = mountComponent()
      await replayDeploySuccess(wrapper)

      lastCreateContractCallbacks(createContract)?.onError?.(new Error('backend down'))
      await flushPromises()

      expect(wrapper.emitted('close')).toBeFalsy()
    })

    it('does nothing when the deployed address arrives but currentTeam is null', async () => {
      vi.mocked(useTeamStore).mockReturnValueOnce({
        ...mockTeamStore,
        currentTeam: null
      } as unknown as ReturnType<typeof useTeamStore>)

      const wrapper = mountComponent()
      await replayDeploySuccess(wrapper)
      expect(wrapper.emitted('close')).toBeFalsy()
    })
  })

  describe('viewContractCode()', () => {
    it('opens the correct URL in a new tab', async () => {
      const openSpy = vi.spyOn(window, 'open').mockImplementation(vi.fn())
      const wrapper = mountComponent()
      const viewCodeBtn = wrapper
        .findAll('button')
        .find((b) => b.text() === 'Review contract source')
      expect(viewCodeBtn).toBeDefined()
      await viewCodeBtn!.trigger('click')
      expect(openSpy).toHaveBeenCalledWith(
        'https://github.com/globe-and-citizen/cnc-portal/blob/develop/contract/contracts/AdCampaignManager.sol',
        '_blank'
      )
      openSpy.mockRestore()
    })
  })
})
