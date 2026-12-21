import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { fetchEtherscanTokenTransfers } from '../server/utils/etherscan'

vi.mock('../server/utils/etherscan', () => ({ fetchEtherscanTokenTransfers: vi.fn() }))
const wallet = '0x1111111111111111111111111111111111111111'
const getQuery = vi.fn()
const event = {} as never
async function handle() {
  const { default: handler } = await import('../server/api/polygonscan/transfers.get')
  return handler(event)
}
beforeEach(() => {
  vi.clearAllMocks()
  vi.stubGlobal('defineEventHandler', (fn: unknown) => fn)
  vi.stubGlobal('getQuery', getQuery.mockReturnValue({ address: ' ' + wallet + ' ' }))
  vi.stubGlobal('createError', (details: unknown) => details)
  vi.stubGlobal('useRuntimeConfig', () => ({ etherscanApiKey: 'test-key' }))
})
afterEach(() => vi.unstubAllGlobals())

describe('wallet transfer proxy', () => {
  it('uses the configured key and normalized address', async () => {
    const payload = { transfers: [], truncated: false }
    vi.mocked(fetchEtherscanTokenTransfers).mockResolvedValueOnce(payload)
    await expect(handle()).resolves.toEqual(payload)
    expect(fetchEtherscanTokenTransfers).toHaveBeenCalledWith('test-key', wallet)
  })

  it.each([undefined, 'invalid'])('rejects an invalid address before reaching the explorer', async (address) => {
    getQuery.mockReturnValueOnce({ address })
    await expect(handle()).rejects.toMatchObject({ statusCode: 400 })
    expect(fetchEtherscanTokenTransfers).not.toHaveBeenCalled()
  })

  it('reports missing server configuration before calling the explorer', async () => {
    vi.stubGlobal('useRuntimeConfig', () => ({}))
    await expect(handle()).rejects.toMatchObject({ statusCode: 500 })
    expect(fetchEtherscanTokenTransfers).not.toHaveBeenCalled()
  })

  it.each([[new Error('offline'), 'offline'], [null, 'Failed to reach Etherscan.']])('reports upstream failures', async (failure, statusMessage) => {
    vi.mocked(fetchEtherscanTokenTransfers).mockRejectedValueOnce(failure)
    await expect(handle()).rejects.toMatchObject({ statusCode: 502, statusMessage })
  })
})
