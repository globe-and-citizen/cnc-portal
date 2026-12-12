import {
  MutationObserver,
  type MutationObserverOptions,
  QueryClient,
  useMutation,
  useQuery
} from '@tanstack/vue-query'
import { type Ref, ref } from 'vue'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { mockInvalidateQueries, useQueryClientFn } from '@/tests/mocks/composables.mock'
import type { BaseMutationParams } from '../queryFactory'
import apiClient from '@/lib/axios'

const actions = await vi.importActual<typeof import('../action.queries')>('../action.queries')
const health = await vi.importActual<typeof import('../health.queries')>('../health.queries')
const migrations = await vi.importActual<typeof import('../investorMigration.queries')>(
  '../investorMigration.queries'
)
const members = await vi.importActual<typeof import('../member.queries')>('../member.queries')
const notifications =
  await vi.importActual<typeof import('../notification.queries')>('../notification.queries')
const wages = await vi.importActual<typeof import('../wage.queries')>('../wage.queries')

function latestQuery() {
  return vi.mocked(useQuery).mock.lastCall![0] as {
    queryKey: Ref<unknown[]>
    enabled?: () => boolean
    queryFn: () => Promise<unknown>
  }
}

describe('team operation queries', () => {
  it('requests Board actions only for the selected team and includes the execution filter', async () => {
    const teamId = ref<string | null>(null)
    const isExecuted = ref<boolean>()
    actions.useGetBodActionsQuery({ queryParams: { teamId, isExecuted } })
    const query = latestQuery()
    expect(query.enabled!()).toBe(false)
    teamId.value = '7'
    isExecuted.value = false
    expect(query.enabled!()).toBe(true)
    expect(query.queryKey.value).toEqual(['actions', 'list', { teamId: '7', isExecuted: false }])
    vi.mocked(apiClient.get).mockResolvedValue({ data: { actions: [] } })
    expect(await query.queryFn()).toEqual({ actions: [] })
    expect(apiClient.get).toHaveBeenCalledWith('actions', {
      params: { teamId: '7', isExecuted: false }
    })
    isExecuted.value = true
    expect(query.queryKey.value).toEqual(['actions', 'list', { teamId: '7', isExecuted: true }])
  })
  it.each([
    ['investor-migration', migrations.useGetInvestorMigrationQuery, ['investorMigration', '7']],
    ['wage/', wages.useGetTeamWagesQuery, ['wages', 'team', { teamId: 7 }]]
  ] as const)(
    'loads %s when a team is available and scopes its cache key',
    async (endpoint, read, key) => {
      const teamId = ref(0)
      read({ queryParams: { teamId } })
      const query = latestQuery()
      expect(query.enabled!()).toBe(false)
      teamId.value = 7
      expect(query.enabled!()).toBe(true)
      expect(query.queryKey.value).toEqual(key)
      vi.mocked(apiClient.get).mockResolvedValue({ data: [] })
      expect(await query.queryFn()).toEqual([])
      expect(apiClient.get).toHaveBeenCalledWith(endpoint, { params: { teamId: 7 } })
    }
  )
  it.each([
    ['health', health.useGetBackendHealthQuery, ['health', 'backend']],
    ['notification', notifications.useGetNotificationsQuery, ['notifications']]
  ] as const)('reads %s without a team scope', async (endpoint, read, key) => {
    read({})
    const query = latestQuery()
    expect(query.queryKey.value).toEqual(key)
    vi.mocked(apiClient.get).mockResolvedValue({ data: { ok: true } })
    expect(await query.queryFn()).toEqual({ ok: true })
    expect(apiClient.get).toHaveBeenCalledWith(endpoint, undefined)
  })
})

function observe(factory: () => unknown) {
  factory()
  const options = vi.mocked(useMutation).mock.lastCall![0] as MutationObserverOptions<
    unknown,
    Error,
    BaseMutationParams
  >
  return new MutationObserver(
    new QueryClient({ defaultOptions: { mutations: { gcTime: 0 } } }),
    options
  )
}

const address = '0x1111111111111111111111111111111111111111'
const teamDetail = ['teams', 'detail', { teamId: '7' }]
const recipients = {
  userIds: [address],
  message: 'Please vote',
  subject: 'Election',
  author: 'Ada',
  resource: 'election'
}
const wage = {
  teamId: 7,
  userAddress: address,
  ratePerHour: [{ type: 'native', amount: 8 }],
  maximumHoursPerWeek: 32
}
const snapshot = {
  teamId: 7,
  previousInvestorAddress: address,
  newInvestorAddress: '0x2222222222222222222222222222222222222222',
  merkleRoot: '0xbeef',
  blockNumber: 7,
  shareholders: []
}

interface MutationCase {
  register: () => unknown
  method: 'post' | 'put' | 'patch' | 'delete'
  endpoint: string
  input: BaseMutationParams
  invalidates: unknown[][]
}
const writes: MutationCase[] = [
  {
    register: actions.useCreateActionMutation,
    method: 'post',
    endpoint: 'actions/',
    input: { body: { teamId: 7 } },
    invalidates: [['actions']]
  },
  {
    register: actions.useUpdateActionMutation,
    method: 'patch',
    endpoint: 'actions/5',
    input: { pathParams: { id: 5 } },
    invalidates: [['actions']]
  },
  {
    register: actions.useCreateElectionNotificationsMutation,
    method: 'post',
    endpoint: 'elections/7',
    input: { pathParams: { teamId: 7 } },
    invalidates: [['notifications']]
  },
  {
    register: members.useAddMembersMutation,
    method: 'post',
    endpoint: 'teams/7/member',
    input: { pathParams: { teamId: 7 }, body: [{ address, name: 'Ada' }] },
    invalidates: [teamDetail]
  },
  {
    register: members.useDeleteMemberMutation,
    method: 'delete',
    endpoint: `teams/7/member/${address}`,
    input: { pathParams: { teamId: 7, memberAddress: address } },
    invalidates: [teamDetail]
  },
  {
    register: notifications.useCreateBulkNotificationsMutation,
    method: 'post',
    endpoint: 'notification/bulk/',
    input: { body: recipients },
    invalidates: [['notifications']]
  },
  {
    register: notifications.useUpdateNotificationMutation,
    method: 'put',
    endpoint: 'notification/5',
    input: { pathParams: { id: 5 } },
    invalidates: [['notifications']]
  },
  {
    register: wages.useSetMemberWageMutation,
    method: 'put',
    endpoint: 'wage/setWage',
    input: { body: wage },
    invalidates: [['wages', 'team', { teamId: 7 }], teamDetail]
  },
  {
    register: wages.useToggleWageStatusMutation,
    method: 'put',
    endpoint: 'wage/5',
    input: { pathParams: { wageId: 5 }, queryParams: { action: 'disable' } },
    invalidates: [['wages', 'team']]
  },
  {
    register: migrations.useCreateInvestorMigrationMutation,
    method: 'post',
    endpoint: 'investor-migration',
    input: { body: snapshot },
    invalidates: [['investorMigration', '7']]
  },
  {
    register: migrations.useGenerateMerkleSnapshotMutation,
    method: 'post',
    endpoint: 'investor-migration/generate',
    input: { body: { previousInvestorAddress: address } },
    invalidates: []
  }
]

describe('team operation mutations', () => {
  beforeEach(() => {
    mockInvalidateQueries.mockClear()
    useQueryClientFn.mockReturnValue({
      invalidateQueries: mockInvalidateQueries,
      refetchQueries: vi.fn(),
      getQueryData: vi.fn(),
      setQueryData: vi.fn(),
      removeQueries: vi.fn()
    })
  })
  it.each(writes)(
    'sends $method $endpoint and refreshes the affected records',
    async ({ register, method, endpoint, input, invalidates }) => {
      const response = { id: 5 }
      const request = vi.mocked(apiClient[method])
      request.mockResolvedValue({ data: response })
      const result = await observe(register).mutate(input)
      expect(result).toBe(response)
      if (method === 'delete') {
        expect(request).toHaveBeenCalledWith(endpoint, { data: undefined })
      } else {
        expect(request).toHaveBeenCalledWith(
          endpoint,
          input.body,
          input.queryParams ? { params: input.queryParams } : undefined
        )
      }
      expect(mockInvalidateQueries.mock.calls).toEqual(
        invalidates.map((queryKey) => [{ queryKey }])
      )
    }
  )
  it('leaves the wage cache alone when the server rejects a change', async () => {
    vi.mocked(apiClient.put).mockRejectedValueOnce(new Error('wage rejected'))
    await expect(observe(wages.useSetMemberWageMutation).mutate({ body: wage })).rejects.toThrow(
      'wage rejected'
    )
    expect(mockInvalidateQueries).not.toHaveBeenCalled()
  })
})
