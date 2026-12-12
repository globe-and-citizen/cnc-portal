import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ref, type Ref } from 'vue'
import { parseEther, type Address } from 'viem'
import { getUSDCAddress, getUSDTAddress } from '~/constant'
import { useFeeCollector } from '~/composables/useFeeCollector'
import { formatUSD } from '~/utils/currency'

function read<T>() {
  return { data: ref<T>(), isLoading: ref(false), error: ref<Error>() }
}
const native = read<bigint>()
const supported = read<Address[]>()
const usdc = read<bigint>()
const usdt = read<bigint>()
const chain = ref<{ id: number, nativeCurrency: { symbol: string } }>()
const gate = new Map<Address, Ref<boolean>>()
const extra = '0x2222222222222222222222222222222222222222'
vi.mock('@wagmi/vue', () => ({ useConnection: () => ({ chain }) }))
vi.mock('~/composables/FeeCollector/read', () => ({
  useFeeBalance: () => native,
  useFeeSupportedTokens: () => supported,
  useFeeTokenBalance: (address: Address, enabled: Ref<boolean>) => {
    gate.set(address, enabled)
    return address === getUSDCAddress() ? usdc : usdt
  }
}))

beforeEach(() => {
  for (const state of [native, supported, usdc, usdt]) {
    state.data.value = undefined
    state.error.value = undefined
    state.isLoading.value = false
  }
  chain.value = undefined
  gate.clear()
  vi.stubGlobal('formatUSD', formatUSD)
  vi.stubGlobal('useTokenPriceStore', () => ({
    getTokenPrice: (token: { symbol: string }) => (token.symbol === 'POL' ? 2 : 1)
  }))
})
afterEach(() => vi.unstubAllGlobals())

describe('fee collector valuation', () => {
  it('enables registered tokens, prices native and ERC20 balances and reports unknown assets', () => {
    const balances = useFeeCollector()
    expect(balances.tokens.value.map(t => t.symbol)).toEqual(['ETH'])
    expect(balances.unknownSupportedTokens.value).toEqual([])
    expect(gate.get(getUSDCAddress())?.value).toBe(false)
    expect(balances.formattedTotalUsd.value).toBe('$0.00')
    chain.value = { id: 137, nativeCurrency: { symbol: 'POL' } }
    native.data.value = parseEther('2500')
    usdc.data.value = 1_500_000n
    supported.data.value = [getUSDCAddress().toLowerCase() as Address, getUSDTAddress(), extra]
    expect(gate.get(getUSDCAddress())?.value).toBe(true)
    expect(gate.get(getUSDTAddress())?.value).toBe(true)
    expect(balances.unknownSupportedTokens.value).toEqual([extra])
    expect(balances.tokens.value.map(t => [t.symbol, t.formattedBalance])).toEqual([
      ['POL', '2500'],
      ['USDC', '1.5'],
      ['USDT', '0']
    ])
    expect(balances.tokens.value[2]?.balance).toBe(0n)
    expect(balances.totalUsdAmount.value).toBe(5001.5)
    expect(balances.formattedTotalUsd.value).toBe(formatUSD(5001.5))
    supported.data.value = []
    expect(gate.get(getUSDCAddress())?.value).toBe(false)
    expect(balances.totalUsdAmount.value).toBe(5000)
  })

  it('propagates loading and error details independently for each read', () => {
    const balances = useFeeCollector()
    expect(balances.isLoading.value).toBe(false)
    expect(balances.error.value).toBeNull()
    for (const state of [native, supported, usdc, usdt]) {
      state.isLoading.value = true
      expect(balances.isLoading.value).toBe(true)
      state.isLoading.value = false
      state.error.value = new Error('Read unavailable')
    }
    expect(balances.error.value?.map(item => item.id)).toEqual(['native', 'supportedTokens', 'usdc', 'usdt'])
    expect(balances.isLoading.value).toBe(false)
  })
})
