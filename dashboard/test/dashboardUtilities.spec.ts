import { afterEach, describe, expect, it, vi } from 'vitest'
import { isAddress, zeroAddress } from 'viem'
import {
  getAddressesForChain,
  getChainId,
  getSupportedTokens,
  getUSDCAddress,
  getUSDCeAddress,
  getUSDTAddress,
  resolveAddress,
  resolveAddressWithFallback,
  safeResolveAddress,
  TOKEN_ADDRESSES
} from '~/constant'
import { formatDataForDisplay, parseErrorV2, randomFrom, randomInt, waitForCondition } from '~/utils/index'
import { formatFeatureName } from '~/utils/generalUtil'

afterEach(() => {
  vi.useRealTimers()
  vi.restoreAllMocks()
})

describe('dashboard network configuration', () => {
  const feeCollector = 'FeeCollectorModule#FeeCollector'
  it('resolves token and contract addresses consistently for known and unconfigured networks', () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {})
    for (const id of [137, 80002] as const) {
      const expected = TOKEN_ADDRESSES[id]
      expect([getUSDCAddress(id), getUSDCeAddress(id), getUSDTAddress(id)]).toEqual([
        expected.USDC,
        expected.USDCe,
        expected.USDT
      ])
      expect(getSupportedTokens('POL', id).map(t => t.address)).toEqual([
        zeroAddress,
        expected.USDC,
        expected.USDCe,
        expected.USDT
      ])
    }
    for (const id of [31337, 11155111]) {
      const registry = getAddressesForChain(id)
      expect(getUSDCAddress(id)).toBe(registry['MockTokens#USDC'] ?? zeroAddress)
      expect(getUSDCeAddress(id)).toBe(registry['MockTokens#USDCe'] ?? zeroAddress)
      expect(getUSDTAddress(id)).toBe(registry['MockTokens#USDT'] ?? zeroAddress)
    }
    expect(getChainId()).toBe(137)
    expect(isAddress(resolveAddress(feeCollector))).toBe(true)
    expect(safeResolveAddress(feeCollector)).toBe(resolveAddress(feeCollector))
    expect(getAddressesForChain(987)).toEqual({})
    expect(() => resolveAddress(feeCollector, 987)).toThrow('Address not defined')
    expect(safeResolveAddress(feeCollector, 987)).toBeNull()
    expect(resolveAddressWithFallback(feeCollector, undefined, 987)).toBe(zeroAddress)
    expect(resolveAddressWithFallback(feeCollector)).toBe(resolveAddress(feeCollector))
    expect([getUSDCAddress(987), getUSDCeAddress(987), getUSDTAddress(987)]).toEqual([
      zeroAddress,
      zeroAddress,
      zeroAddress
    ])
  })

  it('rejects malformed configured values and preserves the caller fallback', () => {
    const registry = getAddressesForChain(137)
    const original = registry[feeCollector]
    const fallback = '0x1111111111111111111111111111111111111111'
    vi.spyOn(console, 'warn').mockImplementation(() => {})
    try {
      for (const value of [' ', 'invalid']) {
        registry[feeCollector] = value
        expect(() => resolveAddress(feeCollector, 137)).toThrow(
          value.trim() ? 'Invalid address format' : 'Address not defined'
        )
        expect(resolveAddressWithFallback(feeCollector, fallback, 137)).toBe(fallback)
      }
    } finally {
      registry[feeCollector] = original
    }
  })
})
describe('presentation utilities', () => {
  it('preserves displayable values, stringifies nested bigints and handles cyclic input', () => {
    expect(formatDataForDisplay(undefined)).toBe('null')
    expect(formatDataForDisplay(null)).toBe('null')
    expect(formatDataForDisplay({ ids: [7n], active: false })).toEqual({ ids: ['7'], active: false })
    const input: { self?: unknown } = {}
    input.self = input
    vi.spyOn(console, 'warn').mockImplementation(() => {})
    expect(formatDataForDisplay(input)).toBe('[object Object]')
    expect(parseErrorV2(new TypeError('First sentence. Details here.'))).toBe('TypeError: First sentence')
    expect(parseErrorV2(new Error('Offline'))).toBe('Error: Offline')
    expect(parseErrorV2(new Error())).toBe('Error: Unknown error')
    expect(formatFeatureName(undefined)).toBe('Feature')
    expect(formatFeatureName('SUBMIT_RESTRICTION')).toBe('Submit Restriction')
  })

  it('includes both ends of an integer selection and can pick the last array item', () => {
    const rng = vi.spyOn(Math, 'random')
    rng.mockReturnValue(0)
    expect(randomInt(-2, 2)).toBe(-2)
    rng.mockReturnValue(0.999)
    expect(randomInt(-2, 2)).toBe(2)
    expect(randomFrom(['first', 'last'])).toBe('last')
  })

  it('resolves when a condition becomes true and releases its timer on timeout', async () => {
    vi.useFakeTimers()
    vi.spyOn(console, 'log').mockImplementation(() => {})
    const condition = vi.fn().mockReturnValueOnce(false).mockReturnValue(true)
    const ready = waitForCondition(condition)
    await vi.advanceTimersByTimeAsync(2000)
    await expect(ready).resolves.toBe(true)
    expect(condition).toHaveBeenCalledTimes(2)
    const timedOut = expect(waitForCondition(() => false, 1000)).rejects.toThrow('Condition not met')
    await vi.advanceTimersByTimeAsync(2000)
    await timedOut
    expect(vi.getTimerCount()).toBe(0)
  })
})
