import { describe, expect, it } from 'vitest'
import { estimatePastBlockNumber } from '../pastBlock'

const chainOf = (height: bigint, secondsPerBlock: number) => ({
  getBlock: ({ blockNumber = height }: { blockNumber?: bigint } = {}) =>
    Promise.resolve({
      number: blockNumber,
      timestamp: BigInt(Math.round(1_700_000_000 + Number(blockNumber) * secondsPerBlock))
    })
})

describe('estimatePastBlockNumber', () => {
  it('goes back by the recent block time', async () => {
    expect(await estimatePastBlockNumber(chainOf(1_000_000n, 1.5), 604_800)).toBe(596_800n)
  })

  it('is unknown on a chain younger than the period', async () => {
    expect(await estimatePastBlockNumber(chainOf(100n, 1.5), 604_800)).toBeNull()
  })

  it('is unknown on a chain with only its first block', async () => {
    expect(await estimatePastBlockNumber(chainOf(0n, 1.5), 604_800)).toBeNull()
  })

  it('is unknown when time does not advance between blocks', async () => {
    expect(await estimatePastBlockNumber(chainOf(500n, 0), 604_800)).toBeNull()
  })
})
