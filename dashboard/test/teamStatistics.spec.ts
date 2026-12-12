import { computed, ref } from 'vue'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { useStats } from '~/composables/useStats'
import { useTeams } from '~/composables/useTeams'
import { contractsInUse } from '~/utils/teamSafes'
import type { TeamContract } from '~/types'

const { getToken, clearAuth } = vi.hoisted(() => ({ getToken: vi.fn(), clearAuth: vi.fn() }))
vi.mock('~/stores/useAuthStore', () => ({ useAuthStore: () => ({ getToken, clearAuth }) }))
const request = vi.fn()

beforeEach(() => {
  vi.stubGlobal('ref', ref)
  vi.stubGlobal('computed', computed)
  vi.stubGlobal('useRuntimeConfig', () => ({ public: { backendUrl: '' } }))
  vi.stubGlobal('fetch', request.mockReset())
  getToken.mockReset().mockReturnValue('fixture')
  clearAuth.mockReset()
})
afterEach(() => {
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

describe('dashboard team statistics', () => {
  it('requests each scoped summary and returns partial results after one service fails', async () => {
    request.mockImplementation(async (url: string) =>
      url.includes('/teams?') ? Response.json({ message: 'unavailable' }, { status: 503 }) : Response.json({ url })
    )
    const stats = useStats()
    const scoped = await stats.refreshAllStats('7d', 7)
    expect(scoped.teams).toBeNull()
    for (const field of ['overview', 'users', 'claims', 'wages', 'expenses', 'contracts', 'actions'] as const) {
      expect(scoped[field]).toEqual({ url: `/api/stats/${field}?period=7d&teamId=7` })
    }
    expect(scoped.recentActivity).toEqual({ url: '/api/stats/activity/recent?limit=20&teamId=7' })
    await stats.refreshAllStats()
    expect(request).toHaveBeenCalledWith('/api/stats/overview?period=30d', {
      headers: { Authorization: 'Bearer fixture' }
    })
    expect(request).toHaveBeenCalledWith('/api/stats/teams?period=30d&page=1&limit=10', expect.anything())
  })

  it('keeps an unauthenticated request local and clears an expired session', async () => {
    getToken.mockReturnValueOnce(null)
    const stats = useStats()
    await expect(stats.getOverviewStats()).resolves.toBeNull()
    expect(stats.error.value?.code).toBe('AUTH_REQUIRED')
    expect(request).not.toHaveBeenCalled()
    request.mockResolvedValue(Response.json({}, { status: 401 }))
    await expect(stats.getOverviewStats()).resolves.toBeNull()
    expect(stats.error.value?.code).toBe('AUTH_EXPIRED')
    expect(clearAuth).toHaveBeenCalledOnce()
  })

  it.each([
    [403, '', 'ACCESS_DENIED', 'Access denied'],
    [500, 'upstream is offline', 'FETCH_ERROR', 'Failed to fetch statistics'],
    [400, '{"message":"Bad period","code":"BAD_PERIOD"}', 'BAD_PERIOD', 'Bad period']
  ] as const)('maps HTTP %i into a displayable error', async (status, body, code, message) => {
    request.mockResolvedValue(new Response(body, { status }))
    const stats = useStats()
    await expect(stats.getClaimsStats()).resolves.toBeNull()
    expect(stats.error.value).toEqual({ code, message })
    expect(stats.isLoading.value).toBe(false)
  })

  it('recovers after a network error and clears the previous error on retry', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    request.mockRejectedValueOnce(new TypeError('Offline')).mockResolvedValueOnce(Response.json({ count: 3 }))
    const stats = useStats()
    await stats.getTeamsStats()
    expect(stats.error.value?.code).toBe('NETWORK_ERROR')
    const pending = stats.getTeamsStats('all', 2, 5)
    expect(stats.isLoading.value).toBe(true)
    await expect(pending).resolves.toEqual({ count: 3 })
    expect(stats.error.value).toBeNull()
    expect(stats.isLoading.value).toBe(false)
  })

  it('derives team and membership counts from the loaded teams', async () => {
    const list = useTeams()
    expect(list.stats.value.avgMembersPerTeam).toBe(0)
    const teams = [{ id: 1, _count: { members: 3 }, currentOfficer: {} }, { id: 2 }]
    request.mockResolvedValue(Response.json(teams))
    await expect(list.fetchTeams()).resolves.toEqual(teams)
    expect(list.teams.value).toEqual(teams)
    expect(list.stats.value).toEqual({ totalTeams: 2, totalMembers: 3, teamsWithOfficer: 1, avgMembersPerTeam: 2 })
  })

  it('distinguishes team-list errors and clears credentials only on expiry', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    getToken.mockReturnValueOnce(null)
    request
      .mockResolvedValueOnce(new Response(null, { status: 503 }))
      .mockResolvedValueOnce(new Response(null, { status: 401 }))
      .mockRejectedValueOnce(new TypeError('Offline'))
    const list = useTeams()
    for (const message of [
      'Authentication required',
      'Failed to fetch teams',
      'Authentication expired. Please sign in again.',
      'An error occurred while fetching teams'
    ]) {
      await expect(list.fetchTeams()).resolves.toEqual([])
      expect(list.error.value).toBe(message)
      expect(list.isLoading.value).toBe(false)
    }
    expect(clearAuth).toHaveBeenCalledTimes(1)
  })
})

describe('active team contracts', () => {
  const contract = (
    id: number,
    type: string,
    activatedAt: string,
    removedAt: string | null = null
  ): TeamContract => ({
    id,
    type,
    activatedAt,
    removedAt,
    address: String(id),
    deployer: 'owner',
    teamId: 1,
    officerId: 1,
    createdAt: activatedAt,
    updatedAt: activatedAt
  })

  it('preserves non-Safe contracts and selects the last activated Safe that is still active', () => {
    const bank = contract(1, 'Bank', '2024-01-01')
    const newest = contract(2, 'Safe', '2024-03-01')
    const retired = contract(3, 'Safe', '2024-04-01', '2024-05-01')
    const old = contract(4, 'Safe', '2024-02-01')
    expect(contractsInUse([old, bank, retired, newest])).toEqual([bank, newest])
    expect(contractsInUse([retired])).toEqual([])
    expect(contractsInUse(undefined)).toEqual([])
  })
})
