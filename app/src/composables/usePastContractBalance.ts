import { type MaybeRefOrGetter, computed, toValue } from 'vue'
import { fetchTokenBalances, toContractBalances } from '@/lib/balances/tokenBalances'
import type { Address } from 'viem'
import type { ContractBalances } from '@/types'
import { SUPPORTED_TOKENS } from '@/constant'
import { estimatePastBlockNumber } from '@/lib/balances/pastBlock'
import { getPublicClient } from '@wagmi/core'
import { useChainId } from '@wagmi/vue'
import { useCurrencyStore } from '@/stores'
import { useQuery } from '@tanstack/vue-query'
import { config as wagmiConfig } from '@/wagmi.config'

type ConfiguredChainId = (typeof wagmiConfig)['chains'][number]['id']

/** A balance from days ago barely moves within an hour. */
const STALE_TIME = 3_600_000

/**
 * What `address` held about `secondsAgo` ago, valued at today's prices so that a
 * comparison with the current balance shows money moving, not the market.
 *
 * `data` is `undefined` while loading, when the chain is younger than that, and when no
 * configured node keeps the historical state.
 */
export function usePastContractBalance(
  address: MaybeRefOrGetter<Address | undefined>,
  secondsAgo: number
) {
  const chainId = useChainId()
  const currencyStore = useCurrencyStore()

  const query = useQuery({
    queryKey: computed(() => [
      'past-balance',
      { address: toValue(address), chainId: chainId.value, secondsAgo }
    ]),
    enabled: computed(() => !!toValue(address)),
    staleTime: STALE_TIME,
    queryFn: async () => {
      const client = getPublicClient(wagmiConfig, {
        chainId: chainId.value as ConfiguredChainId
      })
      if (!client) throw new Error(`No public client for chain ${chainId.value}`)
      const blockNumber = await estimatePastBlockNumber(client, secondsAgo)
      if (blockNumber === null) return null
      return fetchTokenBalances(wagmiConfig, {
        address: toValue(address) as Address,
        chainId: chainId.value,
        tokens: SUPPORTED_TOKENS,
        blockNumber
      })
    }
  })

  const data = computed<ContractBalances | undefined>(() => {
    const raw = query.data.value
    if (!raw) return undefined
    return toContractBalances(SUPPORTED_TOKENS, raw, currencyStore.getTokenInfo)
  })

  return { ...query, data }
}
