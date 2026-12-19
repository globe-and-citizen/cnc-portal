import { QueryClient, VueQueryPlugin } from '@tanstack/vue-query'
import { mount } from '@vue/test-utils'
import { BaseError } from 'viem'
import type { Config } from '@wagmi/core'
import { defineComponent, ref } from 'vue'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ContractWriteRevertedError, executeContractWrite, useContractWritesV3 } from '~/composables/useContractWritesV3'
import type { ContractWriteV3Config } from '~/composables/useContractWritesV3'
import { log } from '~/utils'

const wallet = vi.hoisted(() => ({ simulate: vi.fn(), write: vi.fn(), receipt: vi.fn(), config: {} }))
vi.mock('@wagmi/core', () => ({ simulateContract: wallet.simulate, writeContract: wallet.write, waitForTransactionReceipt: wallet.receipt }))
vi.mock('@wagmi/vue', () => ({ useConfig: () => wallet.config }))
const address = '0xaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa' as const
const contract = { address, abi: [], functionName: 'deposit', chainId: 137 }
const simulation = { request: { account: 'sender', functionName: 'deposit' } }
const hash = '0xabc'
const client = new QueryClient()
const close: Array<() => void> = []
function mountMutation(config: ContractWriteV3Config) {
  let mutation!: ReturnType<typeof useContractWritesV3>
  const wrapper = mount(defineComponent({
    setup() {
      mutation = useContractWritesV3(config)
      return () => null
    }
  }), { global: { plugins: [[VueQueryPlugin, { queryClient: client }]] } })
  close.push(() => wrapper.unmount())
  return mutation
}
beforeEach(() => {
  wallet.simulate.mockReset().mockResolvedValue(simulation)
  wallet.write.mockReset().mockResolvedValue(hash)
  wallet.receipt.mockReset().mockResolvedValue({ status: 'success', blockNumber: 12n })
})
afterEach(() => {
  close.splice(0).forEach(cleanup => cleanup())
  client.clear()
  vi.restoreAllMocks()
})

describe('contract write lifecycle', () => {
  it('submits only the simulated request and preserves the value and receipt', async () => {
    const result = await executeContractWrite(wallet.config as Config, { ...contract, args: [1n], value: 0n })
    expect(wallet.simulate).toHaveBeenCalledWith(wallet.config, { ...contract, args: [1n], value: 0n })
    expect(wallet.write).toHaveBeenCalledWith(wallet.config, simulation.request)
    expect(wallet.receipt).toHaveBeenCalledWith(wallet.config, { hash, chainId: 137 })
    expect(result).toEqual({ simulation, hash, receipt: { status: 'success', blockNumber: 12n } })
  })

  it.each([true, false])('preserves the receipt and decoded cause after a mined revert', async (decoded) => {
    const failure = decoded ? new BaseError('insufficient funds') : new Error('unavailable')
    wallet.simulate.mockResolvedValueOnce(simulation).mockRejectedValueOnce(failure)
    wallet.receipt.mockResolvedValueOnce({ status: 'reverted', blockNumber: 10n })
    const error = await executeContractWrite(wallet.config as Config, { ...contract, ...(decoded ? { value: 2n } : {}) }).catch(reason => reason)
    expect(error).toBeInstanceOf(ContractWriteRevertedError)
    expect(error).toMatchObject({ hash, simulation, receipt: { status: 'reverted', blockNumber: 10n } })
    expect(error.cause).toBe(decoded ? failure : undefined)
    expect(wallet.simulate).toHaveBeenLastCalledWith(wallet.config, {
      ...contract, args: [], blockNumber: 9n, ...(decoded ? { value: 2n } : {})
    })
    expect(wallet.write).toHaveBeenCalledOnce()
  })

  it.each([137, undefined])('invalidates only cached reads belonging to the written address and applicable chain', async (chainId) => {
    const key = (network: number) => ['readContract', { address: address.toUpperCase(), chainId: network }]
    const otherKeys = [
      ['readContract', { address: 'other' }], ['balance'], ['readContract'], ['readContract', 'missing'],
      ['readContract', { address: 15 }]
    ]
    for (const cached of [key(137), key(1), ...otherKeys]) client.setQueryData(cached, 'before')
    const mutation = mountMutation({ contractAddress: ref(address), functionName: 'deposit', abi: [], chainId })
    await mutation.mutateAsync({})
    expect(client.getQueryState(key(137))?.isInvalidated).toBe(true)
    expect(client.getQueryState(key(1))?.isInvalidated).toBe(chainId === undefined)
    for (const cached of otherKeys) expect(client.getQueryState(cached)?.isInvalidated).toBe(false)
  })

  it('validates missing inputs and respects the caller’s error logging setting', async () => {
    const logger = vi.spyOn(log, 'error').mockImplementation(() => {})
    const missingAddress = mountMutation({ contractAddress: undefined, functionName: 'deposit', abi: [] })
    await expect(missingAddress.mutateAsync({})).rejects.toThrow('Contract address is undefined')
    expect(logger).toHaveBeenCalledOnce()
    const missingFunction = mountMutation({ contractAddress: address, functionName: '', abi: [], config: { log: false } })
    await expect(missingFunction.mutateAsync({})).rejects.toThrow('Function name is undefined')
    expect(logger).toHaveBeenCalledOnce()
    expect(wallet.simulate).not.toHaveBeenCalled()
  })

  it('skips cache invalidation when the current contract disappears before confirmation', async () => {
    const current = ref<typeof address | undefined>(address)
    const invalidation = vi.spyOn(client, 'invalidateQueries')
    wallet.receipt.mockImplementationOnce(async () => {
      current.value = undefined
      return { status: 'success', blockNumber: 12n }
    })
    const mutation = mountMutation({ contractAddress: current, functionName: 'deposit', abi: [] })
    await expect(mutation.mutateAsync({})).resolves.toMatchObject({ hash })
    expect(invalidation).not.toHaveBeenCalled()
  })
})
