import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { mockRouterReplace, mockTeamData, mockTeamsData } from '@/tests/mocks'
import ListIndex from '@/views/team/ListIndex.vue'
import type { Team } from '@/types'
import { createMockQueryResponse } from '@/tests/mocks/query.mock'
import { createTestingPinia } from '@pinia/testing'
import { mockUserStore } from '@/tests/mocks/store.mock'
import { mount } from '@vue/test-utils'
import { ref } from 'vue'
import { useRoute } from 'vue-router'

// Import after mocks are defined
import { useGetTeamsQuery } from '@/queries/team.queries'

describe('[US-COMPANIES-003] ListIndex - Team List View', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    vi.mocked(useRoute).mockReturnValue({
      params: { id: '0' },
      meta: { name: 'Team List View' }
    } as ReturnType<typeof useRoute>)
  })

  afterEach(() => {
    vi.clearAllMocks()
  })

  // Helper function for component mounting
  const createWrapper = (
    teamsData: Team[] = mockTeamsData,
    isLoading = false,
    error: Error | null = null,
    query = createMockQueryResponse(teamsData, isLoading, error)
  ) => {
    vi.mocked(useGetTeamsQuery).mockReturnValueOnce(query)

    return mount(ListIndex, {
      global: {
        plugins: [createTestingPinia({ createSpy: vi.fn })],
        stubs: {
          AddTeamCard: {
            template:
              '<div data-test="add-team-card"><button data-test="add-team">Add Team</button></div>'
          },
          TeamCard: {
            name: 'TeamCard',
            template:
              '<div :data-test="`team-card-${team.id}`" class="team-card"><strong>{{ team.name }}</strong></div>',
            props: ['team', 'treasury', 'to']
          }
        }
      }
    })
  }

  describe('Component Rendering', () => {
    it('renders the page heading when teams are visible', () => {
      const wrapper = createWrapper()
      expect(wrapper.find('h2').text()).toContain('Team List View')
    })

    it('hides the page heading when no teams are visible', async () => {
      const wrapper = createWrapper([])
      await wrapper.vm.$nextTick()

      expect(wrapper.find('h2').exists()).toBe(false)
    })

    it('renders the team list layout', () => {
      const wrapper = createWrapper()
      expect(wrapper.find('.flex.flex-col.gap-6').exists()).toBe(true)
    })
  })

  describe('Loading State', () => {
    it('displays loader when teams are being fetched', async () => {
      const wrapper = createWrapper([], true) // Loading state with empty teams
      await wrapper.vm.$nextTick()

      expect(wrapper.find('[data-test="loader"]').exists()).toBe(true)
      expect(wrapper.findAll('[data-test="loader"] [aria-busy="true"]')).toHaveLength(16) // 4 skeletons × 4 items
    })

    it('hides team list during loading', async () => {
      const wrapper = createWrapper([], true)
      await wrapper.vm.$nextTick()

      expect(wrapper.find('[data-test="team-list"]').exists()).toBe(false)
    })

    it('hides add team button during loading', async () => {
      const wrapper = createWrapper([], true)
      await wrapper.vm.$nextTick()

      expect(wrapper.find('[data-test="add-team-button"]').exists()).toBe(false)
    })

    it('hides the page heading during loading', async () => {
      const wrapper = createWrapper([], true)
      await wrapper.vm.$nextTick()

      expect(wrapper.find('h2').exists()).toBe(false)
    })
  })

  describe('Empty State', () => {
    it('displays empty state when no teams exist', async () => {
      const wrapper = createWrapper([]) // Empty teams array
      await wrapper.vm.$nextTick()

      expect(wrapper.find('[data-test="empty-state"]').exists()).toBe(true)
    })

    it('displays appropriate message in empty state', async () => {
      const wrapper = createWrapper([])
      await wrapper.vm.$nextTick()

      const emptyState = wrapper.find('[data-test="empty-state"]')
      expect(emptyState.text()).toContain('You are currently not a part of any team')
      expect(emptyState.text()).toContain('Create a new team now!')
    })

    it('displays illustration in empty state', async () => {
      const wrapper = createWrapper([])
      await wrapper.vm.$nextTick()

      const illustration = wrapper.find('img[alt="Login illustration"]')
      expect(illustration.exists()).toBe(true)
      expect(illustration.attributes('width')).toBe('300')
    })

    // The grid itself still renders — it is what holds the create tile — but it
    // holds no team cards.
    it('does not display any team card when teams array is empty', async () => {
      const wrapper = createWrapper([])
      await wrapper.vm.$nextTick()

      expect(wrapper.findAll('[data-test^="team-card-"]')).toHaveLength(0)
    })

    it('displays add team button when no teams and not loading', async () => {
      const wrapper = createWrapper([], false)
      await wrapper.vm.$nextTick()

      expect(wrapper.find('[data-test="add-team-button"]').exists()).toBe(true)
    })
  })

  describe('Error State', () => {
    it('displays error message when teams fetch fails', async () => {
      const error = new Error('Failed to fetch teams')
      const wrapper = createWrapper([], false, error)
      await wrapper.vm.$nextTick()

      expect(wrapper.find('[data-test="error-state"]').exists()).toBe(true)
    })

    it('displays error alert with appropriate message', async () => {
      const error = new Error('Network error')
      const wrapper = createWrapper([], false, error)
      await wrapper.vm.$nextTick()

      const errorAlert = wrapper.find('[data-test="error-state"]')
      expect(errorAlert.exists()).toBe(true)
      expect(errorAlert.text()).toContain('We are unable to retrieve your teams')
    })

    it('hides team list on error', async () => {
      const error = new Error('Failed to fetch')
      const wrapper = createWrapper([], false, error)
      await wrapper.vm.$nextTick()

      expect(wrapper.find('[data-test="team-list"]').exists()).toBe(false)
    })

    it('hides add team button on error', async () => {
      const error = new Error('Failed to fetch')
      const wrapper = createWrapper([], false, error)
      await wrapper.vm.$nextTick()

      expect(wrapper.find('[data-test="add-team-button"]').exists()).toBe(false)
    })

    it('hides the page heading on error', async () => {
      const error = new Error('Failed to fetch')
      const wrapper = createWrapper([], false, error)
      await wrapper.vm.$nextTick()

      expect(wrapper.find('h2').exists()).toBe(false)
    })
  })

  describe('Teams List Display', () => {
    it('displays teams when data is loaded', async () => {
      const wrapper = createWrapper(mockTeamsData)
      await wrapper.vm.$nextTick()

      expect(wrapper.find('[data-test="team-list"]').exists()).toBe(true)
    })

    it('renders team cards for each team', async () => {
      const wrapper = createWrapper(mockTeamsData)
      await wrapper.vm.$nextTick()

      const teamCards = wrapper.findAll('[data-test^="team-card-"]')
      expect(teamCards).toHaveLength(mockTeamsData.length)
    })

    it('renders team card with correct team data', async () => {
      const wrapper = createWrapper(mockTeamsData)
      await wrapper.vm.$nextTick()

      const teamCard = wrapper.find(`[data-test="team-card-${mockTeamData.id}"]`)
      expect(teamCard.exists()).toBe(true)
      expect(teamCard.text()).toContain(mockTeamData.name)
    })

    it('displays add team button even when teams exist and not loading', async () => {
      const wrapper = createWrapper(mockTeamsData, false)
      await wrapper.vm.$nextTick()

      // The button shows when there's no error and not loading, regardless of team count
      expect(wrapper.find('[data-test="add-team-button"]').exists()).toBe(true)
    })
  })

  describe('Company links', () => {
    it('passes an explicit treasury display model to every company card', async () => {
      const wrapper = createWrapper(mockTeamsData)
      await wrapper.vm.$nextTick()

      const card = wrapper.findComponent({ name: 'TeamCard' })

      expect(card.props('treasury')).toMatchObject({
        state: 'unavailable',
        formattedTotal: '—',
        accountShares: []
      })
    })

    it('gives each team card a route to its company overview', async () => {
      const wrapper = createWrapper(mockTeamsData)
      await wrapper.vm.$nextTick()

      const teamCard = wrapper
        .findAllComponents({ name: 'TeamCard' })
        .find((card) => card.props('team').id === mockTeamData.id)

      expect(teamCard?.props('to')).toEqual({
        name: 'show-team',
        params: { id: mockTeamData.id }
      })
    })

    it('creates a distinct destination for every company', async () => {
      const teams = [
        { ...mockTeamData, id: '1' },
        { ...mockTeamData, id: '2', name: 'Team 2' },
        { ...mockTeamData, id: '3', name: 'Team 3' }
      ]
      const wrapper = createWrapper(teams)
      await wrapper.vm.$nextTick()

      expect(
        wrapper.findAllComponents({ name: 'TeamCard' }).map((card) => card.props('to'))
      ).toEqual(teams.map((team) => ({ name: 'show-team', params: { id: team.id } })))
    })
  })

  describe('User Interactions', () => {
    it('opens add team modal when add team button is clicked', async () => {
      const wrapper = createWrapper([], false)
      await wrapper.vm.$nextTick()

      const addTeamBtn = wrapper.find('[data-test="add-team"]')
      expect(addTeamBtn.exists()).toBe(true)
      await addTeamBtn.trigger('click')
      expect(wrapper.find('[data-test="close-wage-modal-button"]').exists()).toBe(true)
    })
  })

  describe('Add Team Button', () => {
    it('displays add team button when empty and not loading', async () => {
      const wrapper = createWrapper([], false)
      await wrapper.vm.$nextTick()

      expect(wrapper.find('[data-test="add-team-button"]').exists()).toBe(true)
    })
  })

  describe('Empty State with User Data', () => {
    it('displays user name in empty state message', async () => {
      const wrapper = createWrapper([], false)
      await wrapper.vm.$nextTick()

      const emptyState = wrapper.find('[data-test="empty-state"]')
      expect(emptyState.find('strong').text()).toBe(mockUserStore.name)
    })
  })

  describe('Edge Cases', () => {
    it('handles loading state that transitions to success', async () => {
      const data = ref<Team[]>([])
      const isPending = ref(true)
      const wrapper = createWrapper([], true, null, {
        ...createMockQueryResponse([], true),
        data,
        isPending
      })
      await wrapper.vm.$nextTick()

      expect(wrapper.find('[data-test="loader"]').exists()).toBe(true)

      data.value = mockTeamsData
      isPending.value = false
      await wrapper.vm.$nextTick()
      expect(wrapper.find('[data-test="loader"]').exists()).toBe(false)
      expect(wrapper.findAll('[data-test^="team-card-"]')).toHaveLength(mockTeamsData.length)
    })

    it('remains rendered when team data is null', async () => {
      const useTeamsMock = vi.fn()
      useTeamsMock.mockReturnValue(createMockQueryResponse(null, false))
      vi.mocked(useGetTeamsQuery).mockImplementation(useTeamsMock)

      const wrapper = mount(ListIndex, {
        global: {
          plugins: [createTestingPinia({ createSpy: vi.fn })],
          stubs: {
            AddTeamCard: { template: '<div data-test="add-team-card"></div>' },
            TeamCard: { template: '<div></div>', props: ['team', 'treasury'] }
          }
        }
      })

      await wrapper.vm.$nextTick()
      // Should render without crashing
      expect(wrapper.exists()).toBe(true)
    })

    it('renders one card for a single team', async () => {
      const singleTeam = [mockTeamData]
      const wrapper = createWrapper(singleTeam)
      await wrapper.vm.$nextTick()

      const teamCards = wrapper.findAll('[data-test^="team-card-"]')
      expect(teamCards).toHaveLength(1)
    })
  })

  describe('Create company deep link', () => {
    it('auto-opens the create modal and clears the query when navigated with ?create=1', async () => {
      vi.mocked(useRoute).mockReturnValue({
        params: {},
        meta: { name: 'Team List View' },
        query: { create: '1' }
      } as unknown as ReturnType<typeof useRoute>)
      vi.mocked(useGetTeamsQuery).mockReturnValueOnce(createMockQueryResponse(mockTeamsData))

      const wrapper = mount(ListIndex, {
        global: {
          plugins: [createTestingPinia({ createSpy: vi.fn })],
          stubs: { AddTeamCard: true, TeamCard: true, AddTeamForm: true }
        }
      })
      await wrapper.vm.$nextTick()

      // The mocked UModal only renders its body (with the close button) when open.
      expect(wrapper.find('[data-test="close-wage-modal-button"]').exists()).toBe(true)
      expect(mockRouterReplace).toHaveBeenCalledWith({ query: {} })
    })
  })
})
