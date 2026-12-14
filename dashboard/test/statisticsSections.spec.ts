import { mount } from '@vue/test-utils'
import { describe, expect, it } from 'vitest'
import StatsOverviewSection from '~/components/stats/StatsOverviewSection.vue'
import StatsActivitySection from '~/components/stats/StatsActivitySection.vue'
import StatsActionsSection from '~/components/stats/StatsActionsSection.vue'
import StatsClaimsSection from '~/components/stats/StatsClaimsSection.vue'
import StatsContractsSection from '~/components/stats/StatsContractsSection.vue'
import StatsExpensesSection from '~/components/stats/StatsExpensesSection.vue'
import StatsTeamsSection from '~/components/stats/StatsTeamsSection.vue'
import StatsUsersSection from '~/components/stats/StatsUsersSection.vue'
import StatsWagesSection from '~/components/stats/StatsWagesSection.vue'
import type { Activity, StatsOverview } from '~/types'

const slot = { template: '<div><slot /></div>' }
const global = {
  stubs: { UPageGrid: slot, UPageCard: slot, UBadge: slot, USkeleton: { template: '<progress />' }, UIcon: true }
}

describe('statistics panels', () => {
  const summary = {
    totalTeams: 3,
    activeTeams: 2,
    totalMembers: 1200,
    totalClaims: 40,
    totalContracts: 11,
    totalHoursWorked: 11.5,
    totalWeeklyClaims: 6,
    weeklyClaimsByStatus: {},
    totalExpenses: 4,
    expensesByStatus: {},
    totalNotifications: 12,
    notificationReadRate: 50,
    contractsByType: {},
    totalActions: 10,
    actionsExecutionRate: 30,
    period: '30d',
    growthMetrics: { teamsGrowth: 2, membersGrowth: 0, claimsGrowth: -1 }
  } satisfies StatsOverview

  it('shows placeholders while the overview loads, then renders counts and percentage-point changes', async () => {
    const wrapper = mount(StatsOverviewSection, { props: { isLoading: true, data: null }, global })
    expect(wrapper.find('progress').exists()).toBe(true)
    await wrapper.setProps({ isLoading: false })
    expect(wrapper.find('progress').exists()).toBe(false)
    await wrapper.setProps({ data: summary })
    for (const label of ['1,200', '+2.0%', '0.0%', '-1.0%', '+30.0%', '+50.0%', '11.5']) {
      expect(wrapper.text()).toContain(label)
    }
    await wrapper.setProps({
      data: { ...summary, growthMetrics: { teamsGrowth: 0, membersGrowth: 2, claimsGrowth: 3 } }
    })
    expect(wrapper.text()).toContain('+3.0%')
    wrapper.unmount()
  })

  it.each([
    [StatsActionsSection, { totalActions: 19, executedActions: 3 }, 'Total Actions: 19'],
    [StatsClaimsSection, { totalClaims: 18 }, 'Total Claims: 18'],
    [StatsContractsSection, { totalContracts: 17 }, 'Total Contracts: 17'],
    [StatsExpensesSection, { totalExpenses: 16 }, 'Total Expenses: 16'],
    [StatsTeamsSection, { totalTeams: 15, topTeamsByMembers: [] }, 'Total Teams: 15'],
    [StatsUsersSection, { totalUsers: 14, activeUsers: 7 }, 'Active Users: 7'],
    [StatsWagesSection, { totalWages: 13 }, 'Total Wages: 13']
  ] as const)('replaces the loading indicator with the requested metric', async (component, data, expected) => {
    const wrapper = mount(component, { props: { isLoading: true, data: null }, global })
    expect(wrapper.find('progress').exists()).toBe(true)
    await wrapper.setProps({ isLoading: false })
    expect(wrapper.text()).not.toContain(expected)
    await wrapper.setProps({ data })
    expect(wrapper.text()).toContain(expected)
    wrapper.unmount()
  })

  it('lists activity details and indicates when the server has more results', async () => {
    const wrapper = mount(StatsActivitySection, { props: { data: null, isLoading: true }, global })
    expect(wrapper.findAll('progress')).toHaveLength(5)
    await wrapper.setProps({ isLoading: false, data: { total: 0, activities: [] } })
    expect(wrapper.text()).toContain('No recent activity')
    const activities: Activity[] = (['claim', 'expense', 'action', 'contract'] as const).map((type, id) => ({
      type,
      id,
      description: `Recorded ${type}`,
      createdAt: new Date(2026, 1, 5, 12).toISOString(),
      team: { id: 7, name: 'Finance' },
      status: null,
      user: { address: 'owner', name: null }
    }))
    await wrapper.setProps({ data: { total: 9, activities } })
    expect(wrapper.text()).toContain('Showing 4 of 9 activities')
    for (const activity of activities) expect(wrapper.text()).toContain(activity.description)
    expect(wrapper.text()).toContain('Team: Finance')
    expect(wrapper.text()).toContain('Feb 5, 12:00')
    await wrapper.setProps({ data: { total: 4, activities } })
    expect(wrapper.text()).not.toContain('Showing')
    wrapper.unmount()
  })
})
