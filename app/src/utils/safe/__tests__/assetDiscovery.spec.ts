import { describe, expect, it } from 'vitest'
import { SUPPORTED_TOKENS } from '@/constant'
import type { SafeIncomingTransfer } from '@/types/safe'
import { discoverSafeAssets } from '../assetDiscovery'

const alpha = '0x1111111111111111111111111111111111111111'
const beta = '0x2222222222222222222222222222222222222222'
const logo = 'https://example.test/logo.png'

const transfer = (overrides: Partial<SafeIncomingTransfer>): SafeIncomingTransfer => ({
  type: 'ERC20_TRANSFER',
  executionDate: '2026-01-01T00:00:00Z',
  blockNumber: 1,
  transactionHash: '0x01',
  to: alpha,
  from: beta,
  value: '1',
  ...overrides
})

const metadata = (address: string, decimals: number, logoUri?: string) => ({
  type: 'ERC20',
  address,
  name: 'Example Token',
  symbol: 'TEST',
  decimals,
  logoUri
})

describe('Safe asset discovery', () => {
  it('ignores non-fungible, native, missing, invalid and already supported token addresses', () => {
    const rows = [
      transfer({ type: 'ERC721_TRANSFER', tokenAddress: alpha }),
      transfer({ type: 'ETHER_TRANSFER' }),
      transfer({}),
      transfer({ tokenAddress: 'invalid' }),
      ...SUPPORTED_TOKENS.map(({ address }) => transfer({ tokenAddress: address }))
    ]
    expect(discoverSafeAssets(rows, 137)).toEqual([])
  })

  it('keeps unique chain-scoped identities sorted, even when tokens share a symbol', () => {
    const rows = [beta, alpha, beta].map((address) =>
      transfer({ tokenAddress: address, tokenInfo: metadata(address, 6) })
    )
    const ids = (chain: number) => discoverSafeAssets(rows, chain).map(({ id }) => id)
    expect(ids(137)).toEqual([`erc20:137:${alpha}`, `erc20:137:${beta}`])
    expect(ids(1)).toEqual([`erc20:1:${alpha}`, `erc20:1:${beta}`])
  })

  it('retains an existing logo when a later transfer supplies valid decimals', () => {
    const rows = [
      transfer({ tokenAddress: alpha, tokenInfo: metadata(alpha, 24, logo) }),
      transfer({ tokenAddress: alpha, tokenInfo: metadata(alpha, 8) })
    ]
    expect(discoverSafeAssets(rows, 1)).toMatchObject([
      { address: alpha, decimals: 8, logoUri: logo }
    ])
  })

  it('enriches an existing asset with its first logo without replacing known precision', () => {
    const rows = [
      transfer({ tokenAddress: alpha, tokenInfo: metadata(alpha, 6) }),
      transfer({ tokenAddress: alpha, tokenInfo: metadata(alpha, 4, logo) }),
      transfer({
        tokenAddress: alpha,
        tokenInfo: metadata(alpha, 18, 'https://example.test/other.png')
      })
    ]
    expect(discoverSafeAssets(rows, 1)).toMatchObject([
      { address: alpha, decimals: 6, logoUri: logo }
    ])
  })
})
