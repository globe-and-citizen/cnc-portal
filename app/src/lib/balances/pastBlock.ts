interface BlockReader {
  getBlock(parameters?: { blockNumber: bigint }): Promise<{
    number: bigint | null
    timestamp: bigint
  }>
}

/** Enough blocks to average out irregular block times. */
const SAMPLE_BLOCKS = 100_000n

/**
 * The block mined about `secondsAgo` before the latest one, estimated from the recent
 * block time. `null` when the chain is younger than that.
 */
export async function estimatePastBlockNumber(
  client: BlockReader,
  secondsAgo: number
): Promise<bigint | null> {
  const latest = await client.getBlock()
  if (!latest.number) return null

  const sampledBlocks = latest.number < SAMPLE_BLOCKS ? latest.number : SAMPLE_BLOCKS
  const sample = await client.getBlock({ blockNumber: latest.number - sampledBlocks })
  const secondsPerBlock = Number(latest.timestamp - sample.timestamp) / Number(sampledBlocks)
  if (secondsPerBlock <= 0) return null

  const blocksAgo = BigInt(Math.round(secondsAgo / secondsPerBlock))
  return blocksAgo > latest.number ? null : latest.number - blocksAgo
}
