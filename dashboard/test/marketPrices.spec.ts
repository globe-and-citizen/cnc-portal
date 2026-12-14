import { createPinia, setActivePinia } from 'pinia'
import { ref } from 'vue'
import { zeroAddress } from 'viem'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { useTokenPricesQuery } from '~/queries/useTokenPricesQuery'
import { useTokenPriceStore } from '~/stores/useTokenPriceStore'
import { fetchTokenPrices } from '~/api/coingecko'
import type { TokenPrices } from '~/api/coingecko'

type Query = {
  queryKey: [string, () => number]
  queryFn: () => Promise<TokenPrices>
  retryDelay: (attempt: number) => number
}
const requests = vi.fn()
const options = vi.fn()
const chain = ref<number>()
const prices = ref<Partial<TokenPrices>>()
vi.mock('@wagmi/vue', () => ({ useChainId: () => chain }))
vi.mock('@tanstack/vue-query', () => ({
  useQuery: (opts: Query) => {
    options(opts)
    return { data: prices, isLoading: ref(false) }
  }
}))

beforeEach(() => {
  chain.value = undefined
  prices.value = undefined
  options.mockClear()
  requests.mockReset()
  vi.stubGlobal('$fetch', requests)
  vi.stubGlobal('useRuntimeConfig', () => ({ public: { backendUrl: '' } }))
  setActivePinia(createPinia())
})
afterEach(() => vi.unstubAllGlobals())

describe('dashboard token prices', () => {
  it('keys the market request by network and normalizes native and stablecoin prices', async () => {
    const override = ref<number>()
    useTokenPricesQuery(override)
    const query: Query = options.mock.calls[0]![0]
    expect(query.queryKey[1]()).toBe(1)
    chain.value = 1
    override.value = 137
    expect(query.queryKey[1]()).toBe(137)
    requests.mockResolvedValueOnce({ 'polygon-ecosystem-token': { usd: 0.18 }, 'usd-coin': { usd: 0.99 }, 'tether': { usd: 1.01 } })
    await expect(query.queryFn()).resolves.toEqual({ 'ethereum': 0, 'usd-coin': 0.99, 'tether': 1.01, 'polygon-ecosystem-token': 0.18 })
    expect(requests).toHaveBeenCalledWith('/api/coingecko/simple/price', { retry: 0, params: { ids: 'polygon-ecosystem-token,usd-coin,tether', vs_currencies: 'usd' } })
    override.value = 789
    requests.mockResolvedValueOnce({ ethereum: { usd: 1700 } })
    await expect(query.queryFn()).resolves.toEqual({ 'ethereum': 1700, 'usd-coin': 1, 'tether': 1, 'polygon-ecosystem-token': 0 })
    expect(requests).toHaveBeenLastCalledWith(expect.any(String), expect.objectContaining({ params: { ids: 'ethereum,usd-coin,tether', vs_currencies: 'usd' } }))
    expect([0, 1, 10].map(query.retryDelay)).toEqual([1000, 2000, 30000])
  })

  it('rejects an empty response', async () => {
    requests.mockResolvedValueOnce(null)
    await expect(fetchTokenPrices('ethereum')).rejects.toThrow('Failed to fetch token prices')
  })

  it('looks up native assets by chain and stablecoins by case-insensitive symbol', () => {
    const store = useTokenPriceStore()
    const query: Query = options.mock.calls[0]![0]
    expect(query.queryKey[1]()).toBe(1)
    const stable = { symbol: 'usdc', address: '0x1111111111111111111111111111111111111111' as const }
    const native = { address: zeroAddress, symbol: 'ETH' }
    expect(store.getTokenPrice(native)).toBe(0)
    prices.value = { 'ethereum': 2700, 'usd-coin': 0.98, 'tether': 1.01, 'polygon-ecosystem-token': 0.2 }
    expect(store.getTokenPrice(native)).toBe(2700)
    chain.value = 137
    expect(query.queryKey[1]()).toBe(137)
    expect(store.getTokenPrice(native)).toBe(0.2)
    chain.value = 789
    expect(store.getTokenPrice(native)).toBe(2700)
    expect(store.getTokenPrice(stable)).toBe(0.98)
    expect(store.getTokenPrice({ ...stable, symbol: 'usdt' })).toBe(1.01)
    expect(store.getTokenPrice({ ...stable, symbol: 'unknown' })).toBe(0)
    prices.value = {}
    expect(store.getTokenPrice(native)).toBe(0)
    expect(store.getTokenPrice(stable)).toBe(1)
    expect(store.getTokenPrice({ ...stable, symbol: 'USDT' })).toBe(1)
  })
})
