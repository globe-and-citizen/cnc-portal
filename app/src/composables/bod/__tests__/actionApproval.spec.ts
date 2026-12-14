import { beforeEach, describe, expect, it, vi } from 'vitest'
import {
  mockInvalidateQueries,
  mockLog,
  mockTeamStore,
  mockWagmiCore,
  useQueryClientFn
} from '@/tests/mocks'
import { useCreateActionMutation, useUpdateActionMutation } from '@/queries/action.queries'
import type { Ref } from 'vue'
import { boardOfDirectorsAbi } from '@/artifacts/abi/generated'
import { useCreateBulkNotificationsMutation } from '@/queries/notification.queries'
import { useMutation } from '@tanstack/vue-query'

const { approve, register } = vi.hoisted(() => ({
  approve: vi.fn(),
  register:
    vi.fn<
      (opts: {
        contractAddress: Ref<string | undefined>
        functionName: string
        abi: unknown
        onSuccess?: () => Promise<void>
      }) => unknown
    >()
}))
vi.mock('@/composables/contracts/useContractWritesV3', () => ({ useContractWritesV3: register }))
const { useBodAddAction, useBodApproveAction } =
  await vi.importActual<typeof import('../writes')>('../writes')
const board = '0x1111111111111111111111111111111111111111'
const member = '0x2222222222222222222222222222222222222222'
const input = { targetAddress: member, description: 'Transfer', data: '0xab' } as const
const update = vi.fn()
const notifications = vi.fn()
const save = vi.fn()

beforeEach(() => {
  vi.clearAllMocks()
  mockTeamStore.getContractAddressByType.mockImplementation((type) =>
    type === 'BoardOfDirectors' ? board : ''
  )
  mockTeamStore.currentTeamId = '7'
  useQueryClientFn.mockReturnValue({
    invalidateQueries: mockInvalidateQueries,
    refetchQueries: vi.fn(),
    getQueryData: vi.fn(),
    setQueryData: vi.fn(),
    removeQueries: vi.fn()
  })
  vi.mocked(useUpdateActionMutation).mockReturnValue({
    mutateAsync: update
  } as unknown as ReturnType<typeof useUpdateActionMutation>)
  vi.mocked(useCreateActionMutation).mockReturnValue({ mutateAsync: save } as unknown as ReturnType<
    typeof useCreateActionMutation
  >)
  vi.mocked(useCreateBulkNotificationsMutation).mockReturnValue({
    mutateAsync: notifications
  } as unknown as ReturnType<typeof useCreateBulkNotificationsMutation>)
  register.mockReturnValue({ mutateAsync: approve })
})

describe('Board action approval', () => {
  it.each([true, false])(
    'synchronizes the database only after execution is confirmed (%s)',
    async (executed) => {
      const { executeApproveAction } = useBodApproveAction()
      const [options] = register.mock.lastCall!
      expect(options.functionName).toBe('approve')
      expect(options.abi).toBe(boardOfDirectorsAbi)
      expect(options.contractAddress.value).toBe(board)
      approve.mockResolvedValue('confirmed')
      expect(await executeApproveAction(3, 11)).toBe('confirmed')
      expect(approve).toHaveBeenCalledWith({ args: [3n] })
      mockWagmiCore.readContract.mockResolvedValueOnce(executed)
      await options.onSuccess!()
      expect(mockWagmiCore.readContract).toHaveBeenCalledWith(expect.anything(), {
        address: board,
        abi: boardOfDirectorsAbi,
        functionName: 'isActionExecuted',
        args: [3n]
      })
      expect(update.mock.calls).toEqual(executed ? [[{ pathParams: { id: 11 } }]] : [])
      expect(mockInvalidateQueries.mock.calls).toEqual([
        [{ queryKey: ['readContract', { functionName: 'isMember' }], exact: false }],
        [{ queryKey: ['readContract', { functionName: 'owner' }], exact: false }],
        [{ queryKey: ['getBodActions'] }]
      ])
    }
  )
  it('still refreshes the action list after a failed status read or a missing database id', async () => {
    const { executeApproveAction } = useBodApproveAction()
    const [options] = register.mock.lastCall!
    await executeApproveAction(4)
    await options.onSuccess!()
    expect(mockWagmiCore.readContract).not.toHaveBeenCalled()
    mockWagmiCore.readContract.mockRejectedValueOnce(new Error('unavailable'))
    await executeApproveAction(4, 6)
    await options.onSuccess!()
    expect(mockLog.error).toHaveBeenCalled()
    expect(mockInvalidateQueries).toHaveBeenCalledTimes(6)
    expect(update).not.toHaveBeenCalled()
  })
  it('rejects a second submission while a confirmed action is registering and notifies every member when the author is absent', async () => {
    useBodAddAction()
    const mutation = vi.mocked(useMutation).mock.lastCall![0] as {
      mutationFn: (data: typeof input) => Promise<unknown>
    }
    let release!: () => void
    const registration = new Promise<void>((resolve) => {
      release = resolve
    })
    save.mockReturnValueOnce(registration)
    mockWagmiCore.readContract.mockResolvedValueOnce(8n).mockResolvedValueOnce([member])
    const pending = mutation.mutationFn(input)
    await vi.waitFor(() => expect(save).toHaveBeenCalledTimes(1))
    await expect(mutation.mutationFn(input)).rejects.toThrow('already being submitted')
    expect(approve).toHaveBeenCalledTimes(1)
    release()
    await pending
    expect(notifications).toHaveBeenCalledWith({
      body: expect.objectContaining({
        author: '',
        userIds: [member],
        resource: 'teams/7/contract-management'
      })
    })
  })
})
