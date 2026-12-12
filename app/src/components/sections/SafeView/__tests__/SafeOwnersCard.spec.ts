import { type VueWrapper, mount } from '@vue/test-utils'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { defineComponent, nextTick, ref } from 'vue'
import { useTeamStore, useUserDataStore } from '@/stores'
import type { Address } from 'viem'
import SafeOwnersCard from '../SafeOwnersCard.vue'
import { useChainIdFn } from '@/tests/mocks'

// Mock @iconify/vue FIRST
vi.mock('@iconify/vue', () => ({
  Icon: {
    name: 'Icon',
    template: '<span></span>',
    props: ['icon']
  }
}))

// Define interfaces for type safety
interface MockSafeInfo {
  address: Address
  threshold: number
  owners: Address[]
}

interface MockTeam {
  safeAddress?: Address
  id: string
  name: string
}

// Hoisted mocks
const { mockuseGetSafeInfoQuery } = vi.hoisted(() => ({
  mockuseGetSafeInfoQuery: vi.fn()
}))

// Test constants - defined before mocks
const MOCK_DATA = {
  safeAddress: '0x1234567890123456789012345678901234567890' as Address,
  owners: [
    '0x1111111111111111111111111111111111111111' as Address,
    '0x2222222222222222222222222222222222222222' as Address,
    '0x3333333333333333333333333333333333333333' as Address
  ],
  safeInfo: {
    address: '0x1234567890123456789012345678901234567890' as Address,
    threshold: 2,
    owners: [
      '0x1111111111111111111111111111111111111111' as Address,
      '0x2222222222222222222222222222222222222222' as Address,
      '0x3333333333333333333333333333333333333333' as Address
    ]
  } as MockSafeInfo,
  team: {
    safeAddress: '0x1234567890123456789012345678901234567890' as Address,
    id: '1',
    name: 'Test Team'
  } as MockTeam
} as const

// Mock reactive refs for query return
const mockSafeInfoData = ref<MockSafeInfo | null>(null)
const mockIsLoading = ref(false)
const mockError = ref<Error | null>(null)
const mockRefetch = vi.fn()

// Mock Safe queries - return function that returns reactive refs
vi.mock('@/queries/safe.queries', () => ({
  useGetSafeInfoQuery: mockuseGetSafeInfoQuery
}))

// Component stubs
const SELECTORS = {
  card: '[data-test="card-component"]',
  cardHeader: '[data-test="card-header"]',
  cardBody: '[data-test="card-body"]',
  cardFooter: '[data-test="card-footer"]',
  addSignerBtn: '[data-test="add-signer-button"]',
  updateThresholdBtn: '[data-test="update-threshold-button"]',
  ownerItem: '[data-test="owner-item"]',
  removeOwnerBtn: '[data-test="remove-owner-button"]',
  addSignerModal: '[data-test="add-signer-modal"]',
  updateThresholdModal: '[data-test="update-threshold-modal"]',
  loadingSpinner: '.animate-spin'
} as const

const AddressTooltipStub = defineComponent({
  props: ['address'],
  template: '<div data-test="address-tooltip">{{ address }}</div>'
})

const RemoveOwnerButtonStub = defineComponent({
  props: ['ownerAddress', 'safeAddress', 'totalOwners', 'threshold', 'isConnectedUserOwner'],
  template: `
    <button data-test="remove-owner-button">
      Remove
    </button>
  `
})

const AddSignerModalStub = defineComponent({
  props: ['modelValue', 'safeAddress', 'currentOwners', 'currentThreshold'],
  emits: ['update:modelValue', 'signer-added'],
  template: '<div data-test="add-signer-modal"></div>'
})

const UpdateThresholdModalStub = defineComponent({
  props: ['open', 'safeAddress', 'currentOwners', 'currentThreshold'],
  emits: ['update:open', 'threshold-updated'],
  template: '<div data-test="update-threshold-modal"></div>'
})

describe('[US-SAFE-004] SafeOwnersCard', () => {
  let wrapper: VueWrapper<InstanceType<typeof SafeOwnersCard>>

  const defaultProps = { address: MOCK_DATA.safeAddress }

  const createWrapper = (props = {}) =>
    mount(SafeOwnersCard, {
      props: { ...defaultProps, ...props },
      global: {
        stubs: {
          AddressTooltip: AddressTooltipStub,
          RemoveOwnerButton: RemoveOwnerButtonStub,
          AddSignerModal: AddSignerModalStub,
          UpdateThresholdModal: UpdateThresholdModalStub
        }
      }
    })

  beforeEach(() => {
    vi.clearAllMocks()

    // Setup default query return
    mockuseGetSafeInfoQuery.mockReturnValue({
      data: mockSafeInfoData,
      error: mockError,
      isLoading: mockIsLoading,
      refetch: mockRefetch
    })

    // Setup default mocks
    useChainIdFn.mockReturnValue(ref(137))

    vi.mocked(useTeamStore).mockReturnValue({
      currentTeam: MOCK_DATA.team,
      currentTeamMeta: { data: { safeAddress: MOCK_DATA.safeAddress } }
    } as ReturnType<typeof useTeamStore>)
    vi.mocked(useUserDataStore).mockReturnValue({
      address: ''
    } as ReturnType<typeof useUserDataStore>)

    // Reset reactive values
    mockSafeInfoData.value = null
    mockIsLoading.value = false
    mockError.value = null
  })

  afterEach(() => {
    if (wrapper) wrapper.unmount()
  })

  describe('Component Rendering', () => {
    it('renders action buttons in card header', () => {
      wrapper = createWrapper()

      expect(wrapper.find(SELECTORS.addSignerBtn).exists()).toBe(true)
      expect(wrapper.find(SELECTORS.updateThresholdBtn).exists()).toBe(true)
    })
  })

  describe('Loading States', () => {
    it('shows loading spinner when data is fetching', () => {
      mockIsLoading.value = true
      wrapper = createWrapper()

      expect(wrapper.find(SELECTORS.loadingSpinner).exists()).toBe(true)
    })

    it('hides content during loading', () => {
      mockIsLoading.value = true
      wrapper = createWrapper()

      expect(wrapper.find(SELECTORS.ownerItem).exists()).toBe(false)
    })
  })

  describe('Owners Display', () => {
    it('[AC-US-SAFE-002-01] displays every Safe owner', async () => {
      mockSafeInfoData.value = MOCK_DATA.safeInfo
      wrapper = createWrapper()
      await nextTick()

      const ownerItems = wrapper.findAll(SELECTORS.ownerItem)
      expect(ownerItems).toHaveLength(MOCK_DATA.safeInfo.owners.length)
    })

    it('shows total owners count in footer', async () => {
      mockSafeInfoData.value = MOCK_DATA.safeInfo
      wrapper = createWrapper()
      await nextTick()

      const footer = wrapper.find(SELECTORS.cardFooter)
      if (footer.exists()) {
        expect(footer.text()).toContain('Total:')
        expect(footer.text()).toContain('owners')
      }
    })

    it('renders RemoveOwnerButton for each owner', async () => {
      mockSafeInfoData.value = MOCK_DATA.safeInfo
      wrapper = createWrapper()
      await nextTick()

      const removeButtons = wrapper.findAll(SELECTORS.removeOwnerBtn)
      expect(removeButtons).toHaveLength(MOCK_DATA.safeInfo.owners.length)
    })
  })

  describe('User Permissions', () => {
    /**
     * Covers:
     * - [AC-US-SAFE-004-05]
     * - [AC-US-SAFE-004-08]
     */
    it('disables signer management when the connected wallet is not a Safe owner', async () => {
      vi.mocked(useUserDataStore).mockReturnValue({
        address: '0x9999999999999999999999999999999999999999' as Address
      } as ReturnType<typeof useUserDataStore>)
      mockSafeInfoData.value = MOCK_DATA.safeInfo
      wrapper = createWrapper()
      await nextTick()

      const addSignerBtn = wrapper.find(SELECTORS.addSignerBtn)
      expect(addSignerBtn.attributes('disabled')).toBeDefined()
    })
  })
  it('identifies team signers and refreshes the policy after signer and threshold changes', async () => {
    mockSafeInfoData.value = MOCK_DATA.safeInfo
    vi.mocked(useTeamStore).mockReturnValue({
      currentTeam: { ...MOCK_DATA.team, members: [{ name: 'Alice', address: MOCK_DATA.owners[0] }] }
    } as ReturnType<typeof useTeamStore>)
    vi.mocked(useUserDataStore).mockReturnValue({ address: MOCK_DATA.owners[0] } as ReturnType<
      typeof useUserDataStore
    >)
    wrapper = createWrapper()
    expect(mockuseGetSafeInfoQuery.mock.lastCall![0].pathParams.safeAddress.value).toBe(
      MOCK_DATA.safeAddress
    )
    const owners = wrapper.findAll(SELECTORS.ownerItem)
    expect(owners[0]!.text()).toContain('Alice')
    expect(owners[0]!.text()).toContain('Connected wallet')
    expect(owners[1]!.text()).toContain('External signer')
    await wrapper.get(SELECTORS.addSignerBtn).trigger('click')
    const add = wrapper.getComponent(AddSignerModalStub)
    expect(add.props('modelValue')).toBe(true)
    add.vm.$emit('update:modelValue', false)
    add.vm.$emit('signer-added')
    await wrapper.get(SELECTORS.updateThresholdBtn).trigger('click')
    const threshold = wrapper.getComponent(UpdateThresholdModalStub)
    expect(threshold.props('open')).toBe(true)
    threshold.vm.$emit('update:open', false)
    threshold.vm.$emit('threshold-updated')
    await nextTick()
    expect(add.props('modelValue')).toBe(false)
    expect(threshold.props('open')).toBe(false)
    expect(mockRefetch).toHaveBeenCalledTimes(2)
  })

  it('retries a failed policy read and shows a Safe with no owners', async () => {
    mockError.value = new Error('Unavailable')
    wrapper = createWrapper()
    await wrapper.get('[data-test="retry-safe-owners-button"]').trigger('click')
    expect(mockRefetch).toHaveBeenCalledOnce()
    mockError.value = null
    mockSafeInfoData.value = { ...MOCK_DATA.safeInfo, owners: [] }
    await nextTick()
    expect(wrapper.text()).toContain('No Safe owners found')
    expect(wrapper.get(SELECTORS.updateThresholdBtn).attributes('disabled')).toBeDefined()
  })
})
