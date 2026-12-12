import { type Address, getAddress } from 'viem'
import {
  MutationObserver,
  type MutationObserverOptions,
  QueryClient,
  useMutation
} from '@tanstack/vue-query'
import type { SendTransactionConfig, SendTransactionVariables } from '../useSafeSendTransaction'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { mockInvalidateQueries, mockLog, mockWagmiCore, useQueryClientFn } from '@/tests/mocks'
import { configuredChainId } from '@/lib/walletNetwork'
import { ref } from 'vue'

const { useSafeSendTransaction } = await vi.importActual<
  typeof import('../useSafeSendTransaction')
>('../useSafeSendTransaction')
const sender = '0x1111111111111111111111111111111111111111'
const recipient = '0xaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa'
const hash = '0xabcd'
const { report } = vi.hoisted(() => ({ report: vi.fn() }))
vi.mock('@/lib/sentry', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/sentry')>()),
  captureWeb3Error: report
}))

function mutation(config: SendTransactionConfig) {
  useSafeSendTransaction(config)
  const options = vi.mocked(useMutation).mock.lastCall![0] as MutationObserverOptions<
    unknown,
    Error,
    SendTransactionVariables
  >
  return new MutationObserver(
    new QueryClient({ defaultOptions: { mutations: { gcTime: 0 } } }),
    options
  )
}

describe('native transfer lifecycle', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    useQueryClientFn.mockReturnValue({
      invalidateQueries: mockInvalidateQueries,
      refetchQueries: vi.fn(),
      getQueryData: vi.fn(),
      setQueryData: vi.fn(),
      removeQueries: vi.fn()
    })
  })
  it('submits calldata to a reactive recipient and refreshes the sender and receiver balances after confirmation', async () => {
    const to = ref<Address>()
    const send = mutation({ to })
    to.value = recipient
    const receipt = { status: 'success', to: recipient, from: sender, chainId: configuredChainId }
    mockWagmiCore.sendTransaction.mockResolvedValue(hash)
    mockWagmiCore.waitForTransactionReceipt.mockResolvedValue(receipt)
    expect(await send.mutate({ value: 5n, data: '0x01' })).toEqual({ hash, receipt })
    const params = { to: recipient, chainId: configuredChainId, value: 5n, data: '0x01' }
    expect(mockWagmiCore.estimateGas).toHaveBeenCalledWith(expect.anything(), params)
    expect(mockWagmiCore.sendTransaction).toHaveBeenCalledWith(expect.anything(), params)
    expect(mockInvalidateQueries.mock.calls).toEqual(
      [recipient, sender].map((a) => [
        { queryKey: ['balance', { address: getAddress(a), chainId: configuredChainId }] }
      ])
    )
  })
  it('can skip estimation and scopes balance refreshes to available receipt addresses', async () => {
    const receipt = { status: 'success', to: null, from: sender, chainId: 1 }
    const send = mutation({
      to: recipient,
      chainId: configuredChainId,
      config: { skipGasEstimation: true }
    })
    mockWagmiCore.sendTransaction.mockResolvedValue(hash)
    mockWagmiCore.waitForTransactionReceipt.mockResolvedValue(receipt)
    await send.mutate({ value: 1n })
    expect(mockWagmiCore.estimateGas).not.toHaveBeenCalled()
    expect(mockWagmiCore.sendTransaction).toHaveBeenCalledWith(expect.anything(), {
      to: recipient,
      chainId: configuredChainId,
      value: 1n
    })
    expect(mockInvalidateQueries.mock.calls).toEqual([
      [{ queryKey: ['balance', { address: sender, chainId: configuredChainId }] }]
    ])
  })
  it('reports a missing recipient before sending and permits disabling the secondary log', async () => {
    const send = mutation({ to: undefined, config: { log: false } })
    await expect(send.mutate({ value: 1n })).rejects.toThrow('Recipient address')
    expect(report).toHaveBeenCalledWith(
      expect.any(Error),
      expect.objectContaining({ operation: 'native-transfer', force: true })
    )
    expect(mockLog.error).not.toHaveBeenCalled()
    expect(mockWagmiCore.sendTransaction).not.toHaveBeenCalled()
    expect(mockInvalidateQueries).not.toHaveBeenCalled()
  })
  it('reports a reverted receipt without refreshing cached balances', async () => {
    mockWagmiCore.sendTransaction.mockResolvedValue(hash)
    mockWagmiCore.waitForTransactionReceipt.mockResolvedValue({ status: 'reverted' })
    await expect(mutation({ to: recipient }).mutate({ value: 1n })).rejects.toThrow(hash)
    expect(report).toHaveBeenCalledWith(
      expect.any(Error),
      expect.objectContaining({ contractAddress: recipient })
    )
    expect(mockLog.error).toHaveBeenCalled()
    expect(mockInvalidateQueries).not.toHaveBeenCalled()
  })
})
