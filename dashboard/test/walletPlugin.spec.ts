import { afterEach, expect, it, vi } from 'vitest'
import { mainnet, polygon, sepolia, polygonAmoy, hardhat } from '@wagmi/vue/chains'
import { QueryClient, VueQueryPlugin } from '@tanstack/vue-query'

const helpers = vi.hoisted(() => ({ configure: vi.fn((config: unknown) => config), injected: vi.fn(() => 'injected'), plugin: {} }))
vi.mock('@wagmi/vue', () => ({ createConfig: helpers.configure, WagmiPlugin: helpers.plugin, http: (url?: string) => ({ url }) }))
vi.mock('@wagmi/vue/connectors', () => ({ injected: helpers.injected }))
vi.mock('viem', async original => ({ ...(await original<typeof import('viem')>()), fallback: (transports: unknown[]) => transports }))
afterEach(() => vi.unstubAllGlobals())

it('provides the injected wallet transport and prioritizes the configured Polygon endpoint', async () => {
  vi.stubGlobal('defineNuxtPlugin', (setup: unknown) => setup)
  vi.stubGlobal('useRuntimeConfig', () => ({ public: { polygonRpcUrl: 'https://chain.invalid' } }))
  const install = vi.fn()
  const { default: plugin } = await import('~/plugins/wagmi.client')
  const result = await plugin({ vueApp: { use: install } } as never)
  const config = helpers.configure.mock.calls[0]![0] as { chains: unknown[], connectors: unknown[], transports: Record<number, Array<{ url?: string }>> }
  expect(config.chains).toEqual([mainnet, sepolia, polygon, hardhat, polygonAmoy])
  expect(config.connectors).toEqual(['injected'])
  expect(config.transports[polygon.id]![0]).toEqual({ url: 'https://chain.invalid' })
  expect(config.transports[polygon.id]!.length).toBeGreaterThan(1)
  expect(result).toEqual({ provide: { wagmiConfig: config } })
  expect(install).toHaveBeenCalledWith(helpers.plugin, { config })
  expect(install).toHaveBeenCalledWith(VueQueryPlugin, { queryClient: expect.any(QueryClient) })
})
