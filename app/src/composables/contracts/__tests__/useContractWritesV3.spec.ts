import {
  ABI,
  ADDRESS,
  HASH,
  okSimulation,
  revertedReceipt,
  successReceipt
} from './useContractWritesV3.test-utils'
import { type Abi, type Address, BaseError } from 'viem'
import {
  ContractWriteRevertedError,
  type ContractWriteV3Config,
  executeContractWrite,
  useContractWritesV3
} from '../useContractWritesV3'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import {
  mockInvalidateQueries,
  smartUseMutation,
  useMutationFn,
  useQueryClientFn
} from '@/tests/mocks/composables.mock'
import { simulateContract, waitForTransactionReceipt, writeContract } from '@wagmi/core'
import { SENTRY_WEB3_BOUNDARY_META_KEY } from '@/lib/sentry'
import { mockLog } from '@/tests/mocks/utils.mock'
import { ref } from 'vue'

beforeEach(() => {
  vi.clearAllMocks()
  // Opt into the smart mutation impl so mutationFn / onSuccess / onError fire.
  useMutationFn.mockImplementation(smartUseMutation)
  // Opt into the stable invalidateQueries spy so onSuccess assertions are inspectable.
  useQueryClientFn.mockReturnValue({
    invalidateQueries: mockInvalidateQueries,
    getQueryData: vi.fn(),
    setQueryData: vi.fn(),
    removeQueries: vi.fn()
  })
})

describe('executeContractWrite (standalone)', () => {
  it('[AC-US-AUTH-004-07] rejects a different target chain before simulation or submission', async () => {
    await expect(
      executeContractWrite({ address: ADDRESS, abi: ABI, functionName: 'foo', chainId: 1 })
    ).rejects.toThrow('not connected to the requested chain')
    expect(simulateContract).not.toHaveBeenCalled()
    expect(writeContract).not.toHaveBeenCalled()
  })

  it('returns hash, receipt, and simulation on success', async () => {
    vi.mocked(simulateContract).mockResolvedValueOnce(okSimulation)
    vi.mocked(writeContract).mockResolvedValueOnce(HASH)
    vi.mocked(waitForTransactionReceipt).mockResolvedValueOnce(successReceipt())

    const result = await executeContractWrite({
      address: ADDRESS,
      abi: ABI as unknown as Abi,
      functionName: 'foo',
      args: [42n]
    })

    expect(result.hash).toBe(HASH)
    expect(result.simulation).toBe(okSimulation)
    expect(simulateContract).toHaveBeenCalledTimes(1)
    expect(simulateContract).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({ chainId: 31337 })
    )
    expect(waitForTransactionReceipt).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({ chainId: 31337 })
    )
    // The write reuses the validated simulation request.
    expect(writeContract).toHaveBeenCalledWith(expect.anything(), okSimulation.request)
  })

  it('omits `value` from simulation params when not provided', async () => {
    vi.mocked(simulateContract).mockResolvedValueOnce(okSimulation)
    vi.mocked(writeContract).mockResolvedValueOnce(HASH)
    vi.mocked(waitForTransactionReceipt).mockResolvedValueOnce(successReceipt())

    await executeContractWrite({
      address: ADDRESS,
      abi: ABI as unknown as Abi,
      functionName: 'foo'
    })

    const [, params] = vi.mocked(simulateContract).mock.calls[0]!
    expect(params).not.toHaveProperty('value')
  })

  it('forwards `value` to simulation params when provided', async () => {
    vi.mocked(simulateContract).mockResolvedValueOnce(okSimulation)
    vi.mocked(writeContract).mockResolvedValueOnce(HASH)
    vi.mocked(waitForTransactionReceipt).mockResolvedValueOnce(successReceipt())

    await executeContractWrite({
      address: ADDRESS,
      abi: ABI as unknown as Abi,
      functionName: 'foo',
      value: 1_000n
    })

    const [, params] = vi.mocked(simulateContract).mock.calls[0]!
    expect(params).toMatchObject({ value: 1_000n })
  })

  it('throws ContractWriteRevertedError with BaseError cause when replay decodes the revert', async () => {
    const replayErr = new BaseError('execution reverted: InsufficientTokenBalance')
    vi.mocked(simulateContract).mockResolvedValueOnce(okSimulation).mockRejectedValueOnce(replayErr)
    vi.mocked(writeContract).mockResolvedValueOnce(HASH)
    vi.mocked(waitForTransactionReceipt).mockResolvedValueOnce(
      revertedReceipt({ blockNumber: 100n })
    )

    let caught: unknown
    try {
      await executeContractWrite({
        address: ADDRESS,
        abi: ABI as unknown as Abi,
        functionName: 'foo'
      })
    } catch (e) {
      caught = e
    }

    expect(caught).toBeInstanceOf(ContractWriteRevertedError)
    const err = caught as ContractWriteRevertedError
    expect(err.cause).toBe(replayErr)
    expect(err.hash).toBe(HASH)
    expect(err.receipt.blockNumber).toBe(100n)

    expect(simulateContract).toHaveBeenCalledTimes(2)
    const [, replayParams] = vi.mocked(simulateContract).mock.calls[1]!
    expect((replayParams as { blockNumber: bigint }).blockNumber).toBe(99n)
  })

  it('reports replay errors via callback and leaves cause undefined when replay throws non-BaseError', async () => {
    const onReplayError = vi.fn()
    const networkErr = new Error('RPC unavailable')
    vi.mocked(simulateContract)
      .mockResolvedValueOnce(okSimulation)
      .mockRejectedValueOnce(networkErr)
    vi.mocked(writeContract).mockResolvedValueOnce(HASH)
    vi.mocked(waitForTransactionReceipt).mockResolvedValueOnce(revertedReceipt())

    let caught: unknown
    try {
      await executeContractWrite({
        address: ADDRESS,
        abi: ABI as unknown as Abi,
        functionName: 'foo',
        onReplayError
      })
    } catch (e) {
      caught = e
    }

    expect(caught).toBeInstanceOf(ContractWriteRevertedError)
    expect((caught as ContractWriteRevertedError).cause).toBeUndefined()
    expect(onReplayError).toHaveBeenCalledTimes(1)
    expect(onReplayError).toHaveBeenCalledWith(networkErr)
  })

  it('skips the replay when receipt blockNumber is 0n (genesis guard)', async () => {
    vi.mocked(simulateContract).mockResolvedValueOnce(okSimulation)
    vi.mocked(writeContract).mockResolvedValueOnce(HASH)
    vi.mocked(waitForTransactionReceipt).mockResolvedValueOnce(revertedReceipt({ blockNumber: 0n }))

    await expect(
      executeContractWrite({
        address: ADDRESS,
        abi: ABI as unknown as Abi,
        functionName: 'foo'
      })
    ).rejects.toBeInstanceOf(ContractWriteRevertedError)

    expect(simulateContract).toHaveBeenCalledTimes(1)
  })

  it('propagates writeContract errors (e.g. user rejection) without waiting for a receipt', async () => {
    const userReject = new BaseError('User rejected the request')
    vi.mocked(simulateContract).mockResolvedValueOnce(okSimulation)
    vi.mocked(writeContract).mockRejectedValueOnce(userReject)

    await expect(
      executeContractWrite({
        address: ADDRESS,
        abi: ABI as unknown as Abi,
        functionName: 'foo'
      })
    ).rejects.toBe(userReject)

    expect(waitForTransactionReceipt).not.toHaveBeenCalled()
  })

  it('propagates simulateContract pre-flight errors without writing', async () => {
    const simErr = new BaseError('execution reverted at simulation time')
    vi.mocked(simulateContract).mockRejectedValueOnce(simErr)

    await expect(
      executeContractWrite({
        address: ADDRESS,
        abi: ABI as unknown as Abi,
        functionName: 'foo'
      })
    ).rejects.toBe(simErr)

    expect(writeContract).not.toHaveBeenCalled()
  })
})

describe('useContractWritesV3 — input validation & logging', () => {
  const baseConfig = (overrides: Partial<ContractWriteV3Config> = {}): ContractWriteV3Config => ({
    contractAddress: ADDRESS,
    abi: ABI as unknown as Abi,
    functionName: 'foo',
    ...overrides
  })

  it('rejects when contract address is undefined', async () => {
    const m = useContractWritesV3(baseConfig({ contractAddress: ref(undefined) }))
    await expect(m.mutateAsync({})).rejects.toThrow('Contract address is undefined')
  })

  it('rejects with the corrected "empty" wording when functionName is empty', async () => {
    const m = useContractWritesV3(baseConfig({ functionName: '' }))
    await expect(m.mutateAsync({})).rejects.toThrow('Function name is empty')
  })

  it('logs failures by default', async () => {
    const err = new BaseError('boom')
    vi.mocked(simulateContract).mockRejectedValueOnce(err)

    const m = useContractWritesV3(baseConfig())
    await expect(m.mutateAsync({})).rejects.toBe(err)
    expect(mockLog.error).toHaveBeenCalled()
  })

  it('suppresses logging when config.log is false', async () => {
    const err = new BaseError('boom')
    vi.mocked(simulateContract).mockRejectedValueOnce(err)

    const m = useContractWritesV3(baseConfig({ config: { log: false } }))
    await expect(m.mutateAsync({})).rejects.toBe(err)
    expect(mockLog.error).not.toHaveBeenCalled()
  })

  it('marks the mutation as a specialized Web3 Sentry boundary', () => {
    useContractWritesV3(baseConfig())

    const options = vi.mocked(useMutationFn).mock.calls[0]?.[0] as {
      meta?: Record<string, unknown>
    }

    expect(options.meta).toEqual({ [SENTRY_WEB3_BOUNDARY_META_KEY]: true })
  })

  it('does not pass an onReplayError callback when logging is disabled', async () => {
    vi.mocked(simulateContract)
      .mockResolvedValueOnce(okSimulation)
      .mockRejectedValueOnce(new Error('rpc down'))
    vi.mocked(writeContract).mockResolvedValueOnce(HASH)
    vi.mocked(waitForTransactionReceipt).mockResolvedValueOnce(revertedReceipt())

    const m = useContractWritesV3(baseConfig({ config: { log: false } }))
    await expect(m.mutateAsync({})).rejects.toBeInstanceOf(ContractWriteRevertedError)

    expect(mockLog.error).not.toHaveBeenCalled()
  })
})

describe('useContractWritesV3 — caller callbacks', () => {
  const baseConfig = (overrides: Partial<ContractWriteV3Config> = {}): ContractWriteV3Config => ({
    contractAddress: ADDRESS,
    abi: ABI as unknown as Abi,
    functionName: 'foo',
    ...overrides
  })

  it('awaits the caller onSuccess after invalidating the built-in reads', async () => {
    vi.mocked(simulateContract).mockResolvedValueOnce(okSimulation)
    vi.mocked(writeContract).mockResolvedValueOnce(HASH)
    vi.mocked(waitForTransactionReceipt).mockResolvedValueOnce(successReceipt())

    const order: string[] = []
    mockInvalidateQueries.mockImplementationOnce(() => {
      order.push('builtin-invalidate')
      return Promise.resolve()
    })
    const onSuccess = vi.fn(async () => {
      order.push('caller-onSuccess-start')
      await Promise.resolve()
      order.push('caller-onSuccess-end')
    })

    const m = useContractWritesV3(baseConfig({ onSuccess }))
    await m.mutateAsync({ args: [1n] })

    expect(onSuccess).toHaveBeenCalledTimes(1)
    expect(onSuccess.mock.calls[0]![1]).toEqual({ args: [1n] })
    expect(order).toEqual(['builtin-invalidate', 'caller-onSuccess-start', 'caller-onSuccess-end'])
  })

  it('still fires onSuccess when the address went undefined and built-in invalidation was skipped', async () => {
    const address = ref<Address | undefined>(ADDRESS)
    vi.mocked(simulateContract).mockResolvedValueOnce(okSimulation)
    vi.mocked(writeContract).mockImplementationOnce(() => {
      address.value = undefined
      return Promise.resolve(HASH)
    })
    vi.mocked(waitForTransactionReceipt).mockResolvedValueOnce(successReceipt())

    const onSuccess = vi.fn()
    const m = useContractWritesV3(baseConfig({ contractAddress: address, onSuccess }))
    await m.mutateAsync({})

    expect(mockInvalidateQueries).not.toHaveBeenCalled()
    expect(onSuccess).toHaveBeenCalledTimes(1)
  })

  it('invokes the caller onError after the built-in failure log', async () => {
    const err = new BaseError('boom')
    vi.mocked(simulateContract).mockRejectedValueOnce(err)

    const onError = vi.fn<NonNullable<ContractWriteV3Config['onError']>>()
    const m = useContractWritesV3(baseConfig({ onError }))
    await expect(m.mutateAsync({ args: [7n] })).rejects.toBe(err)

    expect(mockLog.error).toHaveBeenCalled()
    expect(onError).toHaveBeenCalledWith(err, { args: [7n] })
  })
})
