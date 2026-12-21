import { NETWORK, currentChainId } from '@/constant'
import { describe, expect, it, vi } from 'vitest'

import NavBar from '@/components/layout/NavBar.vue'
import { createTestingPinia } from '@pinia/testing'
import { latestDeployedVersionForChain } from '@/artifacts/registry'
import { mockUserSession } from '@/tests/mocks'
import { mount } from '@vue/test-utils'
import { nextTick } from 'vue'

describe('NavBar', () => {
  const createWrapper = () =>
    mount(NavBar, {
      props: {
        isCollapsed: false
      },
      global: {
        plugins: [createTestingPinia({ createSpy: vi.fn })],
        stubs: {
          EditUserForm: true,
          NotificationDropdown: true
        }
      }
    })

  describe('Render', () => {
    it('Renders the component', () => {
      const wrapper = createWrapper()
      expect(wrapper.exists()).toBe(true)
    })

    it('shows the latest contract version deployed on the current network in development', () => {
      const wrapper = createWrapper()
      const badge = wrapper.find('[data-test="contract-version-badge"]')
      const tooltip = wrapper.findComponent({ name: 'UTooltip' })

      expect(import.meta.env.DEV).toBe(true)
      expect(badge.text()).toContain(latestDeployedVersionForChain(currentChainId))
      expect(tooltip.props('text')).toBe(
        `Latest contract version deployed on ${NETWORK.networkName}`
      )
    })
  })

  it('[AC-US-PROFILE-001-01] opens the profile form from navigation settings', async () => {
    const wrapper = createWrapper()
    const dropdown = wrapper.findComponent({ name: 'UDropdown' })
    const items = dropdown.props('items') as Array<{ onSelect?: () => void }>

    items[0]?.onSelect?.()
    await nextTick()

    expect(wrapper.find('[data-test="close-wage-modal-button"]').exists()).toBe(true)
  })

  it('calls logout when logout item is selected', () => {
    const wrapper = createWrapper()
    const dropdown = wrapper.findComponent({ name: 'UDropdown' })
    const items = dropdown.props('items') as Array<{ onSelect?: () => void }>

    items[1]?.onSelect?.()

    expect(mockUserSession.clearSession).toHaveBeenCalledTimes(1)
  })
})
