import { RouterLinkStub, mount } from '@vue/test-utils'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { makeCurrencyStoreMock, mockUserSession } from '@/tests/mocks'
import type { Address } from 'viem'
import type { Team } from '@/types'
import TeamCard from '@/components/sections/TeamView/TeamCard.vue'
import type { TeamTreasuryDisplay } from '@/utils/teams/treasury'
import { UDropdownStub } from '@/tests/stubs/nuxt-ui.stubs'
import { useCurrencyStore } from '@/stores/currencyStore'

// `makeCurrencyStoreMock` exposes `localCurrency` unwrapped (as a real Pinia
// store does) and is the shape the card reads; it has no `getTokenInfo`, which
// the wage conversion needs, so add a priced one: 1 USDC = $1, 1 native = $2000.
const mockCurrencyStore = {
  ...makeCurrencyStoreMock(),
  getTokenInfo: vi.fn((tokenId: string) => ({
    id: tokenId,
    prices: [{ id: 'local', price: tokenId === 'native' ? 2000 : 1, code: 'USD', symbol: '$' }]
  }))
}

beforeEach(() => {
  vi.mocked(useCurrencyStore).mockReturnValue(
    mockCurrencyStore as unknown as ReturnType<typeof useCurrencyStore>
  )
})

const OWNER = '0x0000000000000000000000000000000000000001' as Address
const OUTSIDER = '0x4b6Bf5cD91446408290725879F5666dcd9785F62' as Address

const TEAM_CONTRACTS = [
  { type: 'Bank', address: '0x1111111111111111111111111111111111111111' },
  { type: 'Safe', address: '0x2222222222222222222222222222222222222222' },
  { type: 'ExpenseAccountEIP712', address: '0x3333333333333333333333333333333333333333' },
  { type: 'CashRemunerationEIP712', address: '0x4444444444444444444444444444444444444444' }
] as unknown as Team['teamContracts']

const makeTeam = (overrides: Partial<Team> = {}): Team =>
  ({
    id: '1',
    name: 'Team A',
    slug: 'team-a',
    description: 'This is a description of Team A.',
    isHidden: false,
    isArchived: false,
    members: [],
    ownerAddress: OWNER,
    teamContracts: TEAM_CONTRACTS,
    ...overrides
  }) as Team

const makeTreasury = (overrides: Partial<TeamTreasuryDisplay> = {}): TeamTreasuryDisplay => ({
  state: 'ready',
  formattedTotal: '$202,000.00',
  accountShares: [
    { label: 'Bank', barClass: 'bg-primary/40', percent: 25, percentLabel: '25%' },
    { label: 'Safe', barClass: 'bg-primary', percent: 25, percentLabel: '25%' },
    { label: 'Expense', barClass: 'bg-accent', percent: 25, percentLabel: '25%' },
    { label: 'Cash', barClass: 'bg-warning', percent: 25, percentLabel: '25%' }
  ],
  ...overrides
})

const mountCard = (team: Team = makeTeam(), treasury = makeTreasury()) =>
  mount(TeamCard, {
    props: { team, treasury, to: { name: 'show-team', params: { id: team.id } } },
    global: { stubs: { RouterLink: RouterLinkStub } }
  })

describe('TeamCard', () => {
  describe('[US-COMPANIES-009] Pin', () => {
    const findPin = (team: Team) => mountCard(team).find('[data-test="team-favorite"]')

    it('offers to pin a company that is not pinned', () => {
      expect(findPin(makeTeam()).attributes('aria-label')).toBe('Pin Team A')
    })

    it('offers to unpin a pinned company', () => {
      expect(findPin(makeTeam({ isFavorite: true })).attributes('aria-label')).toBe('Unpin Team A')
    })

    it('[AC-US-COMPANIES-009-01] announces the toggle when the pin is clicked', async () => {
      const wrapper = mountCard()

      await wrapper.find('[data-test="team-favorite"]').trigger('click')

      expect(wrapper.emitted('toggleFavorite')).toHaveLength(1)
    })
  })

  describe('Identity', () => {
    it('exposes the whole company card as an accessible router link', () => {
      const wrapper = mountCard()
      const link = wrapper.findComponent(RouterLinkStub)

      expect(link.props('to')).toEqual({ name: 'show-team', params: { id: '1' } })
      expect(link.attributes('aria-label')).toBe('Open Team A')
    })

    it('renders the team name and description', () => {
      const wrapper = mountCard()

      expect(wrapper.find('[data-test="team-name"]').text()).toBe('Team A')
      expect(wrapper.find('[data-test="team-desc"]').text()).toBe(
        'This is a description of Team A.'
      )
    })

    it('shows the Owner badge when the current user owns the team', () => {
      expect(mountCard().text()).toContain('Owner')
    })

    it('shows the Employee badge when the current user is not the owner', () => {
      const wrapper = mountCard(makeTeam({ ownerAddress: OUTSIDER }))

      expect(wrapper.text()).toContain('Employee')
      expect(wrapper.text()).not.toContain('Owner')
    })

    it('flags a team whose Officer is on an older contract generation', () => {
      const wrapper = mountCard(
        makeTeam({
          currentOfficer: { address: OUTSIDER } as Team['currentOfficer'],
          isMigrated: false
        })
      )

      expect(wrapper.find('[data-test="team-legacy-badge"]').exists()).toBe(true)
    })

    it('does not flag an onboarding team that has no Officer yet', () => {
      const wrapper = mountCard(makeTeam({ isMigrated: false }))

      expect(wrapper.find('[data-test="team-legacy-badge"]').exists()).toBe(false)
    })
  })

  describe('Treasury', () => {
    it('[AC-US-COMPANIES-003-10] totals the balance across the four team accounts', () => {
      const wrapper = mountCard()

      expect(wrapper.find('[data-test="total-balance"]').text()).toBe('$202,000.00')
    })

    it('[AC-US-COMPANIES-003-10] breaks the balance down into one legend entry per funded account', () => {
      const text = mountCard().text()

      expect(text).toContain('Bank 25%')
      expect(text).toContain('Safe 25%')
      expect(text).toContain('Expense 25%')
      expect(text).toContain('Cash 25%')
    })

    it('reports an unknown treasury rather than claiming zero', () => {
      const wrapper = mountCard(
        makeTeam({ teamContracts: [] }),
        makeTreasury({ state: 'unavailable', formattedTotal: '—', accountShares: [] })
      )

      expect(wrapper.find('[data-test="total-balance"]').text()).toBe('—')
      expect(wrapper.text()).not.toContain('Bank')
    })

    it('shows the collection-owned loading state before a balance arrives', () => {
      const wrapper = mountCard(
        makeTeam(),
        makeTreasury({ state: 'loading', formattedTotal: '—', accountShares: [] })
      )

      expect(wrapper.find('[data-test="balance-loading"]').exists()).toBe(true)
      expect(wrapper.find('[data-test="total-balance"]').exists()).toBe(false)
    })

    it('renders a bar segment per funded account', () => {
      const segments = mountCard().find('[data-test="account-bar"]').element.children

      expect(segments).toHaveLength(4)
    })
  })

  describe('Roster', () => {
    it('uses the authoritative member count over the members it was sent', () => {
      const wrapper = mountCard(
        makeTeam({
          members: [{ name: 'Mary Kay', address: OWNER }] as Team['members'],
          _count: { members: 8 }
        })
      )

      expect(wrapper.find('[data-test="member-count"]').text()).toBe('8 members')
      expect(wrapper.find('[data-test="member-overflow"]').text()).toBe('+7')
    })

    it('renders member initials and caps the avatar stack at three', () => {
      const wrapper = mountCard(
        makeTeam({
          members: [
            { name: 'Mary Kay', address: '0xaa' },
            { name: 'Ada Devine', address: '0xbb' },
            { name: 'Jo Rivers', address: '0xcc' },
            { name: 'Zed Last', address: '0xdd' }
          ] as Team['members'],
          _count: { members: 4 }
        })
      )

      const text = wrapper.text()
      expect(text).toContain('MK')
      expect(text).toContain('AD')
      expect(text).toContain('JR')
      expect(text).not.toContain('ZL')
      expect(wrapper.find('[data-test="member-overflow"]').text()).toBe('+1')
    })

    it('singularises the label for a one-person team', () => {
      const wrapper = mountCard(makeTeam({ _count: { members: 1 } }))

      expect(wrapper.find('[data-test="member-count"]').text()).toBe('1 member')
    })

    it('omits the overflow badge when every member is shown', () => {
      const wrapper = mountCard(
        makeTeam({
          members: [{ name: 'Mary Kay', address: OWNER }] as Team['members'],
          _count: { members: 1 }
        })
      )

      expect(wrapper.find('[data-test="member-overflow"]').exists()).toBe(false)
    })
  })

  describe("Viewer's wage", () => {
    it('reports when the viewer has no wage on the team', () => {
      expect(mountCard().find('[data-test="wage-pill"]').text()).toBe('No wage set')
    })

    it('prices the hourly rates into a weekly figure', () => {
      const wrapper = mountCard(
        makeTeam({
          callerWage: {
            ratePerHour: [{ type: 'usdc', amount: 10 }],
            maximumHoursPerWeek: 40,
            disabled: false
          } as Team['callerWage']
        })
      )

      expect(wrapper.find('[data-test="wage-pill"]').text()).toBe('Wage set · $400 / week')
    })

    it('sums rates across every priced token', () => {
      const wrapper = mountCard(
        makeTeam({
          callerWage: {
            ratePerHour: [
              { type: 'usdc', amount: 10 },
              { type: 'native', amount: 0.01 }
            ],
            maximumHoursPerWeek: 10,
            disabled: false
          } as Team['callerWage']
        })
      )

      // (10 x $1) + (0.01 x $2000) = $30/h over 10h
      expect(wrapper.find('[data-test="wage-pill"]').text()).toBe('Wage set · $300 / week')
    })

    it('distinguishes a paused wage from an absent one', () => {
      const wrapper = mountCard(
        makeTeam({
          callerWage: {
            ratePerHour: [{ type: 'usdc', amount: 10 }],
            maximumHoursPerWeek: 40,
            disabled: true
          } as Team['callerWage']
        })
      )

      expect(wrapper.find('[data-test="wage-pill"]').text()).toBe('Wage paused')
    })
  })

  describe('Actions', () => {
    const menuItems = (team: Team) =>
      mountCard(team).findComponent(UDropdownStub).props('items') as Array<{
        label: string
        onSelect: () => void
      }>

    it('offers the full management menu to an owner', () => {
      expect(menuItems(makeTeam()).map((item) => item.label)).toEqual([
        'Update',
        'Archive',
        'Hide',
        'Delete'
      ])
    })

    it('lets a non-owner only drop the team from their own list', () => {
      expect(menuItems(makeTeam({ ownerAddress: OUTSIDER })).map((item) => item.label)).toEqual([
        'Hide'
      ])
    })

    // An action that has already been taken has to offer the way back out,
    // otherwise a hidden or archived team is stranded in that state.
    it('offers the reverse action once the team is hidden or archived', () => {
      expect(menuItems(makeTeam({ isHidden: true })).map((item) => item.label)).toEqual([
        'Update',
        'Archive',
        'Show',
        'Delete'
      ])
      expect(menuItems(makeTeam({ isArchived: true })).map((item) => item.label)).toEqual([
        'Update',
        'Unarchive',
        'Hide',
        'Delete'
      ])
      expect(menuItems(makeTeam({ isHidden: true, ownerAddress: OUTSIDER })).map((i) => i.label)) //
        .toEqual(['Show'])
    })

    // The backend answers a metadata write on an archived team with a 409, so
    // the card must not offer it as a live action.
    it('disables Update while the team is archived', () => {
      const disabledOf = (team: Team) =>
        (menuItems(team) as Array<{ label: string; disabled?: boolean }>).find(
          (item) => item.label === 'Update'
        )?.disabled

      expect(disabledOf(makeTeam({ isArchived: true }))).toBe(true)
      expect(disabledOf(makeTeam())).toBe(false)
    })

    // The menu is a sibling of the overlay link, avoiding invalid nested
    // interactive controls and keeping card actions independent from navigation.
    it('keeps the action menu outside the company link', () => {
      const wrapper = mountCard()
      const link = wrapper.find('[data-test="team-link"]')
      const menu = wrapper.find('[data-test="team-menu"]')

      expect(link.element.contains(menu.element)).toBe(false)
    })

    it('emits the chosen action instead of mutating the team itself', () => {
      const wrapper = mountCard()
      const items = wrapper.findComponent(UDropdownStub).props('items') as Array<{
        label: string
        onSelect: () => void
      }>

      items.find((item) => item.label === 'Archive')?.onSelect()

      expect(wrapper.emitted('archive')).toHaveLength(1)
      expect(wrapper.emitted('delete')).toBeUndefined()
    })
  })

  describe('Store wiring', () => {
    it('re-reads ownership from the user store rather than caching it', () => {
      mockUserSession.address = OUTSIDER

      expect(mountCard().text()).toContain('Employee')
    })
  })
})
