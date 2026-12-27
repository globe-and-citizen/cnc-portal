import { beforeEach, describe, expect, it, vi } from 'vitest'
import { mockUseClipboard, mockUserData, mockUserSession, renderWithProviders } from '@/tests/mocks'
import EditUserForm from '@/components/forms/EditUserForm.vue'
import { flushPromises } from '@vue/test-utils'
import { ref } from 'vue'
import { useUpdateUserMutation } from '@/queries/user.queries'

// Type for the mutation mock
type MockMutation = ReturnType<typeof useUpdateUserMutation>

// Helper to create a mock mutation response
const createMockMutation = (): Partial<MockMutation> & {
  mutateAsync: ReturnType<typeof vi.fn>
  isPending: { value: boolean }
  isError: { value: boolean }
} => ({
  mutate: vi.fn(),
  mutateAsync: vi.fn(() => Promise.resolve(mockUserData)),
  isPending: ref(false),
  isError: ref(false),
  error: ref(null),
  data: ref(undefined),
  reset: vi.fn()
})

// Mock window.open for explorer tests
global.window.open = vi.fn()

const createWrapper = () =>
  renderWithProviders(EditUserForm, {
    tooltipProvider: true,
    global: {
      stubs: {
        ProfileImageUpload: {
          name: 'ProfileImageUpload',
          template: '<div data-test="profile-image-upload"></div>',
          props: ['modelValue'],
          emits: ['update:modelValue']
        }
      }
    }
  })

beforeEach(() => {
  vi.clearAllMocks()
  mockUseClipboard.copied.value = false

  // Reset store mocks
  mockUserSession.name = 'John Doe'
  mockUserSession.address = '0x4b6Bf5cD91446408290725879F5666dcd9785F62'
  mockUserSession.imageUrl = 'https://example.com/image.jpg'

  // Reset window.open mock
  vi.mocked(window.open).mockClear()
})

describe('EditUserForm', () => {
  describe('Rendering & State', () => {
    it('renders form elements and shows the submit button only after changes', async () => {
      const wrapper = createWrapper()

      // Verify initial rendering
      expect(wrapper.find('[data-test="edit-user-modal"]').exists()).toBe(true)
      expect(wrapper.find('[data-test="currency-select"]').exists()).toBe(true)
      expect(wrapper.find('[data-test="profile-image-upload"]').exists()).toBe(true)

      // Submit button hidden initially (no changes)
      expect(wrapper.find('[data-test="submit-edit-user"]').exists()).toBe(false)

      // Make a change
      const nameInput = wrapper.find('input[data-test="name-input"]')
      await nameInput.setValue('Jane Doe')
      await wrapper.vm.$nextTick()

      // Submit button now visible
      expect(wrapper.find('[data-test="submit-edit-user"]').exists()).toBe(true)
    })

    it('shows pending changes when the profile image is updated', async () => {
      const wrapper = createWrapper()

      await wrapper
        .findComponent({ name: 'ProfileImageUpload' })
        .vm.$emit('update:modelValue', 'https://example.com/new-image.jpg')
      await wrapper.vm.$nextTick()

      expect(wrapper.find('[data-test="submit-edit-user"]').exists()).toBe(true)
    })
  })

  describe('User Interactions', () => {
    it('[AC-US-PROFILE-001-03] presents the wallet address as read-only actions', async () => {
      const wrapper = createWrapper()

      // Click address to open explorer
      const address = wrapper.find('span[data-test="user-address"]')
      await address.trigger('click')
      expect(window.open).toHaveBeenCalledWith(
        expect.stringContaining(mockUserSession.address),
        '_blank'
      )

      // Click copy button
      const copyBtn = wrapper.find('button[data-test="copy-address-icon"]')
      await copyBtn.trigger('click')
      expect(mockUseClipboard.copy).toHaveBeenCalledWith(mockUserSession.address)

      // Verify copied feedback
      mockUseClipboard.copied.value = true
      await wrapper.vm.$nextTick()
      expect(wrapper.find('button[data-test="copied-icon"]').exists()).toBe(true)
    })
  })

  describe('Form Validation', () => {
    it('[AC-US-PROFILE-001-04] [UNIT] prevents submission with invalid name length', async () => {
      const mockMutation = createMockMutation()
      mockMutation.mutateAsync = vi.fn() as typeof mockMutation.mutateAsync
      vi.mocked(useUpdateUserMutation).mockReturnValue(mockMutation as MockMutation)

      const wrapper = createWrapper()
      const form = wrapper.find('[data-test="edit-user-modal"]')
      const nameInput = wrapper.find('input[data-test="name-input"]')

      // Test too short (< 3 characters)
      await nameInput.setValue('Jo')
      await form.trigger('submit')
      await flushPromises()
      expect(mockMutation.mutateAsync).not.toHaveBeenCalled()

      // Test too long (> 100 characters)
      mockMutation.mutateAsync.mockClear()
      await nameInput.setValue('a'.repeat(101))
      await form.trigger('submit')
      await flushPromises()
      expect(mockMutation.mutateAsync).not.toHaveBeenCalled()
    })
  })

  describe('Form Submission', () => {
    it('[AC-US-PROFILE-001-01] submits the updated profile and provides feedback', async () => {
      const updatedUser = { ...mockUserData, name: 'Jane Doe' }
      const mockMutation = createMockMutation()
      mockMutation.mutateAsync = vi.fn().mockResolvedValue(updatedUser)
      vi.mocked(useUpdateUserMutation).mockReturnValue(mockMutation as MockMutation)

      const wrapper = createWrapper()
      const nameInput = wrapper.find('input[data-test="name-input"]')
      await nameInput.setValue('Jane Doe')
      await flushPromises()

      const form = wrapper.find('[data-test="edit-user-modal"]')
      await form.trigger('submit')
      await flushPromises()

      expect(mockMutation.mutateAsync).toHaveBeenCalledWith(
        expect.objectContaining({
          pathParams: { address: mockUserSession.address },
          body: expect.objectContaining({ name: 'Jane Doe' })
        })
      )
    })

    it('[AC-US-PROFILE-001-07] reports profile submission errors', async () => {
      // Test error handling
      const mockMutation = createMockMutation()
      mockMutation.mutateAsync = vi.fn().mockRejectedValue(new Error('Update failed'))
      mockMutation.isError.value = true
      vi.mocked(useUpdateUserMutation).mockReturnValue(mockMutation as MockMutation)

      const wrapper = createWrapper()
      const nameInput = wrapper.find('input[data-test="name-input"]')
      await nameInput.setValue('Jane Doe')
      await flushPromises()

      const form = wrapper.find('[data-test="edit-user-modal"]')
      await form.trigger('submit')
      await flushPromises()

      expect(wrapper.find('div[data-test="error-alert"]').exists()).toBe(true)
    })

    it('disables the submit button while pending and keeps the page after success', async () => {
      vi.useFakeTimers()

      const reloadMock = vi.fn()
      const originalLocation = window.location

      // Mock window.location.reload
      Object.defineProperty(window, 'location', {
        value: { ...originalLocation, reload: reloadMock },
        writable: true,
        configurable: true
      })

      try {
        // Mock successful mutation
        const mockMutation = createMockMutation()
        mockMutation.mutateAsync = vi.fn().mockResolvedValue(mockUserData)
        mockMutation.isPending.value = false
        vi.mocked(useUpdateUserMutation).mockReturnValue(mockMutation as MockMutation)

        const wrapper = createWrapper()
        const nameInput = wrapper.find('input[data-test="name-input"]')
        await nameInput.setValue('Jane Doe')
        await flushPromises()

        // Submit button should exist
        const submitBtn = wrapper.find('button[data-test="submit-edit-user"]')
        expect(submitBtn.exists()).toBe(true)

        // Test disabled state when isPending is true
        mockMutation.isPending.value = true
        await wrapper.vm.$nextTick()
        expect((submitBtn.element as HTMLButtonElement).disabled).toBe(true)

        // Reset isPending for actual submission
        mockMutation.isPending.value = false
        await wrapper.vm.$nextTick()

        // Submit the form
        const form = wrapper.find('[data-test="edit-user-modal"]')
        const submitPromise = form.trigger('submit')

        // Wait for form submission
        await submitPromise
        await flushPromises()

        // Advance timers by 2000ms (the setTimeout delay before reload)
        await vi.advanceTimersByTimeAsync(2000)

        // Verify reload was called
        expect(reloadMock).not.toHaveBeenCalled()
      } finally {
        // Restore original location and timers
        Object.defineProperty(window, 'location', {
          value: originalLocation,
          writable: true,
          configurable: true
        })
        vi.useRealTimers()
      }
    })
  })
})
