import { describe, expect, it } from 'vitest'
import {
  isRepresentableUsdRate,
  usdAmountFromNumber,
  usdAmountFromToken,
  usdAmountToNumber,
  usdRateFromNumber,
  usdRateToNumber
} from '../monetaryAmount'
import type { AssetMetadata } from '@/utils/tokens/assets'

const token: AssetMetadata = {
  id: 'erc20:137:0x1111111111111111111111111111111111111111',
  chainId: 137,
  address: '0x1111111111111111111111111111111111111111',
  symbol: 'TEST',
  name: 'Test Asset',
  decimals: 8
}

describe('USD monetary precision', () => {
  it.each([NaN, Infinity, -1, Number.MAX_SAFE_INTEGER])(
    'rejects an unrepresentable rate %s',
    (rate) => {
      expect(isRepresentableUsdRate(rate)).toBe(false)
      expect(() => usdRateFromNumber(rate)).toThrow(/USD rate/)
    }
  )

  it('rounds the recorded rate to six places and preserves signed reporting amounts', () => {
    expect(isRepresentableUsdRate(1.1234567)).toBe(true)
    expect(usdRateToNumber(usdRateFromNumber(1.1234567))).toBe(1.123457)
    expect(usdAmountToNumber(usdAmountFromNumber(-0.012345))).toBeCloseTo(-0.012345, 8)
    expect(() => usdAmountFromNumber(Number.MAX_SAFE_INTEGER)).toThrow(/USD amount exceeds/)
  })

  it('values both directions at token precision and distinguishes missing from unsupported precision', () => {
    const rate = usdRateFromNumber(2)
    expect(usdAmountFromToken(-1n, token.id, rate, token)).toBe(2n * 10n ** 16n)
    expect(usdAmountFromToken(1n, token.id, rate)).toBe(0n)
    expect(() => usdAmountFromToken(1n, token.id, rate, { ...token, decimals: 19 })).toThrow(
      /accounting decimals/
    )
  })
})
