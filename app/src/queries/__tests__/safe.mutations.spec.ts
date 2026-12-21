import type {
  ApproveTransactionParams,
  ExecuteTransactionParams,
  SafeExecutionResult,
  TransferFromSafeParams,
  UpdateSafeOwnersParams
} from '@/types/safe.mutation'
import {
  MutationObserver,
  type MutationObserverOptions,
  QueryClient,
  useMutation
} from '@tanstack/vue-query'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { mockInvalidateQueries, useQueryClientFn } from '@/tests/mocks/composables.mock'
import { USDC_ADDRESS } from '@/constant'
import externalApiClient from '@/lib/external.axios'
import { flushPromises } from '@vue/test-utils'
import { mockLog } from '@/tests/mocks/utils.mock'
import { mockSafeTransactionData } from '@/tests/mocks/query.mock'
import { ref } from 'vue'
import { safeKeys } from '../safe.queries'
import { useChainIdFn } from '@/tests/mocks/wagmi.vue.mock'

const { loadSafe } = vi.hoisted(() => ({ loadSafe: vi.fn() }))
vi.mock('@/composables/safe/useSafeSdk', () => ({ useSafeSDK: () => ({ loadSafe }) }))
const mutations = await vi.importActual<typeof import('../safe.mutations')>('../safe.mutations')

const safe = '0x1111111111111111111111111111111111111111'
const recipient = '0x2222222222222222222222222222222222222222'
const safeHash = '0xaaa'
const executedHash = '0xbbb'
const call = { to: recipient, value: '0', data: '0x', operation: 0 }
const ownerParams = { pathParams: { safeAddress: safe }, queryParams: { chainId: 137 } }
const params = {
  pathParams: { safeAddress: safe, safeTxHash: safeHash },
  queryParams: { chainId: 137 }
}

function observe<Variables, Data>(factory: () => unknown) {
  factory()
  const options = vi.mocked(useMutation).mock.lastCall![0] as MutationObserverOptions<
    Data,
    Error,
    Variables
  >
  return new MutationObserver(
    new QueryClient({ defaultOptions: { mutations: { gcTime: 0 } } }),
    options
  )
}

function sdk(threshold: number) {
  const result = {
    getThreshold: vi.fn().mockResolvedValue(threshold),
    getNonce: vi.fn().mockResolvedValue(7),
    createTransaction: vi.fn().mockResolvedValue({ data: call }),
    createAddOwnerTx: vi.fn().mockResolvedValue({ data: call }),
    createRemoveOwnerTx: vi.fn().mockResolvedValue({ data: call }),
    createChangeThresholdTx: vi.fn().mockResolvedValue({ data: call }),
    getTransactionHash: vi.fn().mockResolvedValue(safeHash),
    signHash: vi.fn().mockResolvedValue({ data: '0xccc' }),
    executeTransaction: vi.fn().mockResolvedValue({ hash: executedHash })
  }
  loadSafe.mockResolvedValue(result)
  return result
}

describe('Safe transaction mutations', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    useChainIdFn.mockReturnValue(ref(137))
    useQueryClientFn.mockReturnValue({
      invalidateQueries: mockInvalidateQueries,
      refetchQueries: vi.fn(),
      getQueryData: vi.fn(),
      setQueryData: vi.fn(),
      removeQueries: vi.fn()
    })
    vi.spyOn(externalApiClient, 'post').mockResolvedValue({ data: {} })
  })

  it('posts the signed transaction hash and refreshes pending transactions after approval', async () => {
    const wallet = sdk(2)
    const approval = observe<ApproveTransactionParams, void>(
      mutations.useApproveTransactionMutation
    )
    await approval.mutate(params)
    expect(loadSafe).toHaveBeenCalledWith(safe)
    expect(wallet.signHash).toHaveBeenCalledWith(safeHash)
    expect(externalApiClient.post).toHaveBeenCalledWith(
      expect.stringContaining(`/multisig-transactions/${safeHash}/confirmations/`),
      { signature: '0xccc' }
    )
    expect(mockInvalidateQueries).toHaveBeenCalledWith({ queryKey: safeKeys.transactions(safe) })
  })

  it('keeps approval successful if refreshing transactions later fails', async () => {
    sdk(2)
    let failRefresh!: (error: Error) => void
    const refresh = new Promise<void>((_, reject) => {
      failRefresh = reject
    })
    mockInvalidateQueries.mockReturnValueOnce(refresh)
    const approval = observe<ApproveTransactionParams, void>(
      mutations.useApproveTransactionMutation
    )
    const signing = approval.mutate(params)
    await flushPromises()
    expect(approval.getCurrentResult().status).toBe('success')

    const error = new Error('Refresh unavailable')
    failRefresh(error)
    await flushPromises()
    await expect(signing).resolves.toBeUndefined()
    expect(mockLog.error).toHaveBeenCalledWith(
      'Failed to refresh approved Safe transactions:',
      error
    )
  })

  it('requires a transaction hash before signing or executing', async () => {
    const missing = { ...params, pathParams: { safeAddress: safe, safeTxHash: '' } }
    const approval = observe<ApproveTransactionParams, void>(
      mutations.useApproveTransactionMutation
    )
    await expect(approval.mutate(missing)).rejects.toThrow('Missing Safe transaction hash')
    const execution = observe<ExecuteTransactionParams, string>(
      mutations.useExecuteTransactionMutation
    )
    await expect(
      execution.mutate({ ...missing, body: { transactionData: mockSafeTransactionData } })
    ).rejects.toThrow('Missing Safe transaction hash')
    expect(loadSafe).not.toHaveBeenCalled()
    expect(mockInvalidateQueries).not.toHaveBeenCalled()
  })

  it('rejects an incomplete transaction payload before execution', async () => {
    const execution = observe<ExecuteTransactionParams, string>(
      mutations.useExecuteTransactionMutation
    )
    const incomplete = { ...params, body: {} } as ExecuteTransactionParams
    await expect(execution.mutate(incomplete)).rejects.toThrow('Transaction data is required')
    expect(loadSafe).not.toHaveBeenCalled()
  })

  it('executes the signed transaction, waits for its receipt and invalidates balances', async () => {
    const wallet = sdk(2)
    const wait = vi.fn().mockResolvedValue(undefined)
    wallet.executeTransaction.mockResolvedValue({
      transactionResponse: { hash: executedHash, wait }
    })
    const execution = observe<ExecuteTransactionParams, string>(
      mutations.useExecuteTransactionMutation
    )
    await expect(
      execution.mutate({ ...params, body: { transactionData: mockSafeTransactionData } })
    ).resolves.toBe(executedHash)
    expect(wallet.executeTransaction).toHaveBeenCalledWith(
      expect.objectContaining({ safeTxHash: mockSafeTransactionData.safeTxHash, nonce: '0' })
    )
    expect(wait).toHaveBeenCalledOnce()
    expect(mockInvalidateQueries).toHaveBeenCalledWith({ queryKey: safeKeys.all })
    expect(mockInvalidateQueries).toHaveBeenCalledWith({ queryKey: safeKeys.balance(safe, 137) })
  })

  it('rejects empty owner changes and invalid additions or removals before loading a wallet', async () => {
    const owners = observe<UpdateSafeOwnersParams, string>(mutations.useUpdateSafeOwnersMutation)
    await expect(owners.mutate({ ...ownerParams, body: {} })).rejects.toThrow(
      'No owner management operations specified'
    )
    for (const body of [{ ownersToAdd: ['invalid'] }, { ownersToRemove: ['invalid'] }]) {
      await expect(owners.mutate({ ...ownerParams, body })).rejects.toThrow(
        'Invalid owner address: invalid'
      )
    }
    expect(loadSafe).not.toHaveBeenCalled()
  })

  it('proposes owner changes by default and refreshes the owner set and transaction list', async () => {
    const wallet = sdk(2)
    const owners = observe<UpdateSafeOwnersParams, string>(mutations.useUpdateSafeOwnersMutation)
    await expect(
      owners.mutate({ ...ownerParams, body: { ownersToRemove: [recipient] } })
    ).resolves.toBe(safeHash)
    expect(wallet.createRemoveOwnerTx).toHaveBeenCalledWith({
      ownerAddress: recipient,
      threshold: 2
    })
    expect(wallet.signHash).toHaveBeenCalledWith(safeHash)
    expect(wallet.executeTransaction).not.toHaveBeenCalled()
    expect(mockInvalidateQueries).toHaveBeenCalledWith({ queryKey: safeKeys.info(safe) })
    expect(mockInvalidateQueries).toHaveBeenCalledWith({ queryKey: safeKeys.transactions(safe) })
  })

  it('executes a standalone owner threshold change when direct execution is selected', async () => {
    const wallet = sdk(1)
    const owners = observe<UpdateSafeOwnersParams, string>(mutations.useUpdateSafeOwnersMutation)
    await expect(
      owners.mutate({
        ...ownerParams,
        body: { newThreshold: 2, shouldPropose: false }
      })
    ).resolves.toBe(executedHash)
    expect(wallet.createChangeThresholdTx).toHaveBeenCalledWith(2)
    expect(wallet.executeTransaction).toHaveBeenCalledOnce()
    expect(externalApiClient.post).not.toHaveBeenCalled()
  })

  it('proposes native transfers at threshold two without refreshing on-chain balances', async () => {
    const wallet = sdk(2)
    const transfer = observe<TransferFromSafeParams, SafeExecutionResult>(
      mutations.useTransferFromSafeMutation
    )
    await expect(
      transfer.mutate({
        pathParams: { safeAddress: safe },
        body: { options: { to: recipient, amount: '0.25' } }
      })
    ).resolves.toEqual({ hash: safeHash, executed: false })
    expect(wallet.createTransaction).toHaveBeenCalledWith({
      transactions: [{ to: recipient, value: '250000000000000000', data: '0x', operation: 0 }]
    })
    expect(wallet.executeTransaction).not.toHaveBeenCalled()
    expect(mockInvalidateQueries.mock.calls).toEqual([[{ queryKey: safeKeys.transactions(safe) }]])
  })

  it('executes a single-signature token transfer and refreshes on-chain balances', async () => {
    const wallet = sdk(1)
    const transfer = observe<TransferFromSafeParams, SafeExecutionResult>(
      mutations.useTransferFromSafeMutation
    )
    await expect(
      transfer.mutate({
        pathParams: { safeAddress: safe },
        body: { options: { to: recipient, amount: '2.5', tokenId: 'usdc' } }
      })
    ).resolves.toEqual({ hash: executedHash, executed: true })
    expect(wallet.createTransaction).toHaveBeenCalledWith({
      transactions: [expect.objectContaining({ to: USDC_ADDRESS, value: '0' })]
    })
    expect(wallet.executeTransaction).toHaveBeenCalledOnce()
    expect(mockInvalidateQueries).toHaveBeenCalledWith({ queryKey: safeKeys.balance(safe, 137) })
  })

  it('rejects a zero amount before requesting the SDK', async () => {
    const transfer = observe<TransferFromSafeParams, SafeExecutionResult>(
      mutations.useTransferFromSafeMutation
    )
    await expect(
      transfer.mutate({
        pathParams: { safeAddress: safe },
        body: { options: { to: recipient, amount: '0' } }
      })
    ).rejects.toThrow('Invalid transfer amount')
    expect(loadSafe).not.toHaveBeenCalled()
  })
})
