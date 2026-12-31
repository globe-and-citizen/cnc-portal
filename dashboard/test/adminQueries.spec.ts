import { createApp, effectScope, nextTick, ref } from 'vue'
import { QueryClient, VueQueryPlugin } from '@tanstack/vue-query'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import * as teams from '~/queries/team.query'
import * as features from '~/queries/feature.query'
import { useSyncOfficerVersionsMutation, useTeamOfficersQuery } from '~/queries/contract.query'
import { useUpdateUser, useUserNonce, useUserQuery, useUsers } from '~/queries/user.queries'

const { request } = vi.hoisted(() => ({ request: vi.fn() }))
vi.mock('~/lib/fetch', () => ({ apiFetch: request }))

const name = 'SUBMIT_RESTRICTION'
const feature = { functionName: name, status: 'beta' as const }
const override = { featureName: name, teamId: 7, status: 'enabled' as const }
const owner = '0x1111111111111111111111111111111111111111'
const team = { name: 'Finance', ownerAddress: owner }
const addToast = vi.fn()
let scope: ReturnType<typeof effectScope>
let app: ReturnType<typeof createApp>
let client: QueryClient

function setup<T>(create: () => T): T {
  return app.runWithContext(() => scope.run(create)!)
}

beforeEach(() => {
  request.mockReset()
  addToast.mockReset()
  vi.stubGlobal('useToast', () => ({ add: addToast }))
  scope = effectScope()
  client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  app = createApp({})
  app.use(VueQueryPlugin, { queryClient: client })
})

afterEach(() => {
  scope.stop()
  client.clear()
  client.unmount()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

describe('team and feature administration', () => {
  const operations = [
    {
      action: 'create team',
      run: () => teams.useCreateTeamQuery().mutateAsync(team),
      url: '/teams',
      method: 'POST',
      body: team,
      keys: ['teams']
    },
    {
      action: 'update team',
      run: () => teams.useUpdateTeamQuery().mutateAsync({ id: 7, payload: { name: 'Audit' } }),
      url: '/teams/7',
      method: 'PUT',
      body: { name: 'Audit' },
      keys: ['teams', 'team']
    },
    {
      action: 'delete team',
      run: () => teams.useDeleteTeamQuery().mutateAsync(7),
      url: '/teams/7',
      method: 'DELETE',
      keys: ['teams']
    },
    {
      action: 'add members',
      run: () => teams.useAddTeamMembersQuery().mutateAsync({ id: 7, payload: { addresses: [owner] } }),
      url: '/teams/7/member',
      method: 'POST',
      body: { addresses: [owner] },
      keys: ['teams', 'team']
    },
    {
      action: 'remove member',
      run: () => teams.useDeleteTeamMemberQuery().mutateAsync({ id: 7, memberAddress: owner }),
      url: `/teams/7/member/${owner}`,
      method: 'DELETE',
      keys: ['teams', 'team']
    },
    {
      action: 'create feature',
      run: () => features.useCreateFeatureQuery().mutateAsync(feature),
      url: '/admin/features',
      method: 'POST',
      body: feature,
      keys: ['features']
    },
    {
      action: 'update feature',
      run: () => features.useUpdateFeatureQuery().mutateAsync(feature),
      url: `/admin/features/${name}`,
      method: 'PUT',
      body: { status: 'beta' },
      keys: ['features', 'feature']
    },
    {
      action: 'delete feature',
      run: () => features.useDeleteFeatureQuery().mutateAsync(name),
      url: `/admin/features/${name}`,
      method: 'DELETE',
      keys: ['features']
    },
    {
      action: 'create override',
      run: () => features.useCreateFeatureTeamOverrideQuery().mutateAsync(override),
      url: `/admin/features/${name}/teams`,
      method: 'POST',
      body: { teamId: 7, status: 'enabled' },
      keys: ['features', 'feature']
    },
    {
      action: 'update override',
      run: () => features.useUpdateFeatureTeamOverrideQuery().mutateAsync(override),
      url: `/admin/features/${name}/teams/7`,
      method: 'PUT',
      body: { status: 'enabled' },
      keys: ['features', 'feature']
    },
    {
      action: 'remove override',
      run: () => features.useRemoveFeatureTeamOverrideQuery().mutateAsync(override),
      url: `/admin/features/${name}/teams/7`,
      method: 'DELETE',
      keys: ['features', 'feature']
    }
  ]

  it.each(operations)(
    '$action sends the change and invalidates its cached views',
    async ({ run, url, method, body, keys }) => {
      const invalidate = vi.spyOn(client, 'invalidateQueries')
      request.mockResolvedValue({ id: 7 })
      await setup<Promise<unknown>>(run)
      expect(request).toHaveBeenCalledWith(url, body ? { method, body } : { method })
      expect(invalidate.mock.calls.map(([filter]) => filter?.queryKey?.[0])).toEqual(keys)
      expect(addToast).toHaveBeenCalledWith(expect.objectContaining({ color: 'success' }))
    }
  )

  it.each(operations)('$action reports the request error without refreshing cached data', async ({ run }) => {
    const invalidate = vi.spyOn(client, 'invalidateQueries')
    for (const message of ['Request declined', '']) {
      const error = new Error(message)
      request.mockRejectedValueOnce(error)
      await expect(setup<Promise<unknown>>(run)).rejects.toBe(error)
      expect(addToast).toHaveBeenLastCalledWith(
        expect.objectContaining({ color: 'error', description: message || expect.stringMatching(/\S/) })
      )
    }
    expect(invalidate).not.toHaveBeenCalled()
  })

  it('keeps archived-inclusive teams separate and loads team and feature details by ID', async () => {
    request.mockImplementation(async (url, options) => ({ url, options }))
    setup(() => {
      teams.useTeamsQuery()
      teams.useTeamsQuery({ showArchived: true })
      teams.useTeamQuery(7)
      teams.useTeamSubmitRestrictionQuery(7)
      features.useFeatureQuery(name)
      features.useFeaturesQuery()
      useTeamOfficersQuery(7)
    })
    await vi.waitFor(() => expect(client.isFetching()).toBe(0))
    expect(client.getQueryData(['teams', { showArchived: true }])).toEqual({
      url: '/teams',
      options: { query: { showArchived: true } }
    })
    expect(client.getQueryData(['teams', { showArchived: false }])).toEqual({
      url: '/teams',
      options: { query: undefined }
    })
    for (const url of ['/teams/7', '/teams/7/submit-restriction', '/admin/features', `/admin/features/${name}`]) {
      expect(request).toHaveBeenCalledWith(url)
    }
    expect(request).toHaveBeenCalledWith('/contract/officers', { query: { teamId: 7 } })
  })

  it('[AC-US-CONTRACT-OPS-003-04] keeps previewed Officer versions cached and refreshes them after a write', async () => {
    const invalidate = vi.spyOn(client, 'invalidateQueries')
    const mutation = setup(useSyncOfficerVersionsMutation)
    request
      .mockResolvedValueOnce({ dryRun: true })
      .mockResolvedValueOnce({ dryRun: false, updated: 1, scanned: 3 })
    await mutation.mutateAsync({ dryRun: true })
    expect(invalidate).not.toHaveBeenCalled()
    await mutation.mutateAsync({})
    expect(request).toHaveBeenCalledWith('/admin/officer-versions/sync', {
      method: 'POST',
      body: { dryRun: true }
    })
    expect(invalidate.mock.calls.map(([filter]) => filter?.queryKey)).toEqual([['teams'], ['team-officers']])
    expect(addToast).toHaveBeenCalledWith(
      expect.objectContaining({ description: '1 of 3 Officer versions realigned' })
    )
    request.mockRejectedValue(new Error('Unavailable'))
    await expect(mutation.mutateAsync({})).rejects.toThrow('Unavailable')
    expect(addToast).toHaveBeenLastCalledWith(expect.objectContaining({ description: 'Unavailable' }))
  })
})

describe('dashboard directory', () => {
  it('tracks search and wallet changes, encodes parameters and caches each response separately', async () => {
    const address = ref('')
    const search = ref('')
    request.mockImplementation(async url => ({ url }))
    const [user, list] = setup(() => [useUserQuery(address), useUsers({ search })] as const)
    await vi.waitFor(() => expect(list.data.value).toBeDefined())
    expect(request).toHaveBeenCalledWith('/user?page=1&limit=10')
    expect(user.data.value).toBeUndefined()
    address.value = owner
    search.value = 'team & ops'
    await nextTick()
    await vi.waitFor(() => expect(client.isFetching()).toBe(0))
    expect(user.data.value).toEqual({ url: `/user/${owner}` })
    expect(list.data.value).toEqual({ url: '/user?page=1&limit=10&search=team+%26+ops' })
    setup(() => useUserNonce(owner))
    await vi.waitFor(() => expect(request).toHaveBeenCalledWith(`/user/nonce/${owner}`))
  })

  it('updates the cached profile with the saved response', async () => {
    const saved = { address: owner, name: 'Finance', roles: [] }
    request.mockResolvedValue(saved)
    const update = setup(useUpdateUser)
    await update.mutateAsync({ address: owner, payload: { name: 'Finance' } })
    expect(request).toHaveBeenCalledWith(`/user/${owner}`, { method: 'PUT', body: { name: 'Finance' } })
    expect(client.getQueryData(['user', { address: owner }])).toEqual(saved)
  })
})
