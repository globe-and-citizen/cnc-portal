import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { fetchEtherscanTokenTransfers, type EtherscanTokenTransfer } from '../server/utils/etherscan'

function transfer(hash: string, blockNumber: string): EtherscanTokenTransfer {
  return { hash, blockNumber, from: 'sender', to: 'wallet', value: '1', timeStamp: '1',
    contractAddress: 'token', tokenName: 'USD Coin', tokenSymbol: 'USDC', tokenDecimal: '6' }
}
const first = transfer('first', '1')
const second = transfer('second', '2')
const third = transfer('third', '2')
const fetchPage = vi.fn()
const ok = (result: EtherscanTokenTransfer[]) => ({ status: '1', result })

describe('transfer history pagination', () => {
  beforeEach(() => vi.stubGlobal('$fetch', fetchPage.mockReset()))
  afterEach(() => vi.unstubAllGlobals())

  it('restarts at the boundary block and retains distinct transfers in that block', async () => {
    fetchPage.mockResolvedValueOnce(ok([first, second]))
      .mockResolvedValueOnce(ok([second, third]))
      .mockResolvedValueOnce(ok([second, third]))
    await expect(fetchEtherscanTokenTransfers('test', 'wallet', { pageSize: 2, maxPagesPerCursor: 1 }))
      .resolves.toMatchObject({ transfers: [first, second, third] })
    expect(fetchPage.mock.calls.map(([, options]) => options.params.startblock)).toEqual([0, 2])
  })

  it('advances page numbers within a cursor, stopping at the first short page', async () => {
    fetchPage.mockResolvedValueOnce(ok([first, second])).mockResolvedValueOnce(ok([third]))
    await expect(fetchEtherscanTokenTransfers('test', 'wallet', { pageSize: 2 }))
      .resolves.toEqual({ transfers: [first, second, third], truncated: false })
    expect(fetchPage.mock.calls.map(([, options]) => options.params.page)).toEqual([1, 2])
  })

  it('stops an entirely repeated cursor and enforces the configured size limit', async () => {
    fetchPage.mockResolvedValue(ok([first, second]))
    await expect(fetchEtherscanTokenTransfers('test', 'wallet', { pageSize: 2, maxPagesPerCursor: 1 }))
      .resolves.toMatchObject({ transfers: [first, second] })
    expect(fetchPage).toHaveBeenCalledTimes(2)
    await expect(fetchEtherscanTokenTransfers('test', 'wallet', { maxTotalTransfers: 1 }))
      .resolves.toEqual({ transfers: [first], truncated: true })
  })

  it.each([
    { status: '0', message: 'No transactions found', result: [] },
    { status: '1', message: '', result: '' }
  ])('returns an empty history when the response carries no transfers', async (response) => {
    fetchPage.mockResolvedValue(response)
    await expect(fetchEtherscanTokenTransfers('test', 'wallet')).resolves.toEqual({ transfers: [], truncated: false })
  })

  it.each([
    [{ status: '0', message: 'NOTOK', result: 'quota exceeded' }, 'quota exceeded'],
    [{ status: '0', message: 'unavailable', result: [] }, 'unavailable'],
    [{ status: '0', result: [] }, 'unknown error']
  ] as const)('surfaces the provider error to its caller', async (response, detail) => {
    fetchPage.mockResolvedValue(response)
    await expect(fetchEtherscanTokenTransfers('test', 'wallet')).rejects.toThrow(detail)
  })
})
