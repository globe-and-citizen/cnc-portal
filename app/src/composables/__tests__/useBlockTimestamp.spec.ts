import * as wagmi from '@wagmi/vue'
import { describe, expect, it, vi } from 'vitest'
import { effectScope, ref } from 'vue'
import { flushPromises } from '@vue/test-utils'
import { mockWagmiCore } from '@/tests/mocks'
const { useBlockTimestamp } =
  await vi.importActual<typeof import('../useBlockTimestamp')>('../useBlockTimestamp')

describe('latest block timestamp', () => {
  it('keeps the last confirmed time while data is unavailable and follows the next block', async () => {
    const block = ref<bigint>()
    const latestBlock = vi
      .spyOn(wagmi, 'useBlockNumber')
      .mockReturnValue({ data: block } as ReturnType<typeof wagmi.useBlockNumber>)
    mockWagmiCore.getPublicClient.mockReturnValue(undefined)
    const scope = effectScope()
    try {
      const timestamp = scope.run(useBlockTimestamp)!
      expect(latestBlock).toHaveBeenCalledWith({ watch: true })
      expect(timestamp.value).toBeNull()
      block.value = 1n
      await flushPromises()
      expect(timestamp.value).toBeNull()
      const getBlock = vi
        .fn()
        .mockResolvedValueOnce({ timestamp: 125n })
        .mockResolvedValueOnce({ timestamp: 130n })
      mockWagmiCore.getPublicClient.mockReturnValue({ getBlock })
      block.value = 2n
      await flushPromises()
      expect(getBlock).toHaveBeenCalledWith({ blockNumber: 2n })
      expect(timestamp.value).toBe(125n)
      block.value = undefined
      await flushPromises()
      expect(timestamp.value).toBe(125n)
      block.value = 3n
      await flushPromises()
      expect(timestamp.value).toBe(130n)
    } finally {
      scope.stop()
    }
  })
})
