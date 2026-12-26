import { beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { mockTeamData, mockTeamStore, mockToast, mockUserSession } from '@/tests/mocks'
import SafeDeploymentCard from '@/components/sections/SafeView/SafeDeploymentCard.vue'
import { ref } from 'vue'

const mockDeploySafeMutation = {
  mutate: vi.fn(),
  mutateAsync: vi.fn(),
  isPending: ref(false),
  isError: ref(false),
  error: ref<Error | null>(null),
  data: ref(null),
  reset: vi.fn()
}

const mockCreateContractMutation = {
  mutate: vi.fn(),
  mutateAsync: vi.fn(),
  isPending: ref(false),
  isError: ref(false),
  error: ref<Error | null>(null),
  data: ref(null),
  reset: vi.fn()
}

vi.mock('@/composables/safe/useSafeDeployment', () => ({
  useDeploySafe: vi.fn(() => mockDeploySafeMutation)
}))

vi.mock('@/queries/contract.queries', () => ({
  useCreateContractMutation: vi.fn(() => mockCreateContractMutation)
}))

const SAFE_ADDRESS = '0xaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa'

function mountCard(props: { teamId?: number; teamOwnerAddress?: string } = {}) {
  return mount(SafeDeploymentCard, {
    props: { teamId: Number(mockTeamData.id), ...props }
  })
}

describe('SafeDeploymentCard', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mockDeploySafeMutation.isPending.value = false
    mockCreateContractMutation.isPending.value = false

    // Default: deploy + register both succeed synchronously so the chain
    // (deploy -> register -> toast -> emit) runs end-to-end.
    mockDeploySafeMutation.mutate.mockImplementation(
      (
        _vars: unknown,
        opts?: { onSuccess?: (data: { safeAddress: string }) => void | Promise<void> }
      ) => opts?.onSuccess?.({ safeAddress: SAFE_ADDRESS })
    )
    mockCreateContractMutation.mutate.mockImplementation(
      (_vars: unknown, opts?: { onSuccess?: () => void | Promise<void> }) => opts?.onSuccess?.()
    )
  })

  it('[AC-US-ACCOUNTS-SAFE-001-04] disables deployment for a non-owner', () => {
    mockUserSession.address = '0x0000000000000000000000000000000000000099'
    mockTeamStore.currentTeam = { ...mockTeamData, ownerAddress: mockTeamData.ownerAddress }

    const wrapper = mountCard()
    const button = wrapper.find('[data-test="deploy-safe-button"]')
    expect(button.attributes('disabled')).toBeDefined()
  })

  it('uses the supplied team owner when deployed from the team creation wizard', async () => {
    mockUserSession.address = mockTeamData.ownerAddress
    mockTeamStore.currentTeam = {
      ...mockTeamData,
      ownerAddress: '0x0000000000000000000000000000000000000099'
    }

    const wrapper = mountCard({ teamOwnerAddress: mockTeamData.ownerAddress })

    expect(wrapper.find('[data-test="deploy-safe-button"]').attributes('disabled')).toBeUndefined()

    await wrapper.find('[data-test="deploy-safe-button"]').trigger('click')

    expect(mockDeploySafeMutation.mutate).toHaveBeenCalledWith(
      { owners: [mockTeamData.ownerAddress], threshold: 1 },
      expect.any(Object)
    )
  })

  it('shows the full owner address in the deployment details', () => {
    mockUserSession.address = mockTeamData.ownerAddress
    mockTeamStore.currentTeam = mockTeamData

    const wrapper = mountCard()

    expect(wrapper.text()).toContain(mockTeamData.ownerAddress)
  })

  it('[AC-US-ACCOUNTS-SAFE-001-03] registers the deployed Safe and exposes it to the parent flow', async () => {
    mockUserSession.address = mockTeamData.ownerAddress
    mockTeamStore.currentTeam = mockTeamData

    const wrapper = mountCard()
    await wrapper.find('[data-test="deploy-safe-button"]').trigger('click')
    await flushPromises()

    expect(mockDeploySafeMutation.mutate).toHaveBeenCalledTimes(1)
    const [vars] = mockDeploySafeMutation.mutate.mock.calls[0]
    expect(vars).toEqual({ owners: [mockTeamData.ownerAddress], threshold: 1 })

    expect(mockCreateContractMutation.mutate).toHaveBeenCalledTimes(1)
    const [registerVars] = mockCreateContractMutation.mutate.mock.calls[0]
    expect(registerVars).toEqual({
      body: {
        teamId: String(mockTeamData.id),
        contractAddress: SAFE_ADDRESS,
        contractType: 'Safe',
        deployer: mockTeamData.ownerAddress
      }
    })

    expect(mockToast.add).toHaveBeenCalledWith(
      expect.objectContaining({ title: 'Success', color: 'success' })
    )
    expect(wrapper.emitted('safeDeployed')).toEqual([[SAFE_ADDRESS]])
  })

  it('[AC-US-ACCOUNTS-SAFE-001-10] keeps the Safe registration pending and allows retrying when registration fails', async () => {
    mockUserSession.address = mockTeamData.ownerAddress
    mockTeamStore.currentTeam = mockTeamData
    mockCreateContractMutation.mutate.mockImplementation(
      (_vars: unknown, opts?: { onError?: (err: Error) => void | Promise<void> }) =>
        opts?.onError?.(new Error('registration exploded'))
    )

    const wrapper = mountCard()
    await wrapper.find('[data-test="deploy-safe-button"]').trigger('click')
    await flushPromises()

    expect(mockToast.add).toHaveBeenCalledWith(
      expect.objectContaining({
        title: 'Registration pending',
        color: 'warning',
        description: expect.stringContaining('registration exploded')
      })
    )
    expect(wrapper.find('[data-test="safe-registration-pending"]').exists()).toBe(true)
    expect(wrapper.find('[data-test="retry-safe-registration-button"]').exists()).toBe(true)
    expect(wrapper.emitted('safeDeployed')).toBeUndefined()

    mockCreateContractMutation.mutate.mockImplementation(
      (_vars: unknown, opts?: { onSuccess?: () => void | Promise<void> }) => opts?.onSuccess?.()
    )
    await wrapper.find('[data-test="retry-safe-registration-button"]').trigger('click')
    await flushPromises()

    expect(wrapper.emitted('safeDeployed')).toEqual([[SAFE_ADDRESS]])
  })

  it('shows a rejection-specific toast when the user rejects the deploy transaction', async () => {
    mockUserSession.address = mockTeamData.ownerAddress
    mockTeamStore.currentTeam = mockTeamData
    mockDeploySafeMutation.mutate.mockImplementation(
      (_vars: unknown, opts?: { onError?: (err: Error) => void | Promise<void> }) =>
        opts?.onError?.(new Error('User rejected the request'))
    )

    const wrapper = mountCard()
    await wrapper.find('[data-test="deploy-safe-button"]').trigger('click')
    await flushPromises()

    expect(mockToast.add).toHaveBeenCalledWith(
      expect.objectContaining({
        title: 'Error',
        description: 'Transaction approval rejected',
        color: 'error'
      })
    )
    expect(mockCreateContractMutation.mutate).not.toHaveBeenCalled()
  })
})
