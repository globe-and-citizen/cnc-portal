import { QueryClient, VueQueryPlugin } from '@tanstack/vue-query'
import { createApp, effectScope, ref } from 'vue'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { zeroAddress } from 'viem'
import { useOfficerVersionAudit } from '~/composables/useOfficerVersionAudit'
import { useOfficerBeaconSummary } from '~/composables/useOfficerBeaconSummary'
import {
  registryVersionForOfficerBeacon,
  semverForOfficerBeacon,
  useContractRegistry
} from '~/composables/useContractRegistry'
import { useUpgradeOwnerQuery } from '~/queries/upgradeOwner.query'
import { useOfficerBeaconQuery } from '~/queries/officerBeacon.query'
import { useOfficerOnchainVersionQuery } from '~/queries/officerVersion.query'
import { useContractBalanceQuery } from '~/queries/contractBalance.query'
import { useContractTokenBalancesQuery } from '~/queries/contractTokenBalances.query'
import type { Team } from '~/types'

const { officers, readContract, storage, balance, multicall } = vi.hoisted(() => ({
  officers: vi.fn(),
  readContract: vi.fn(),
  storage: vi.fn(),
  balance: vi.fn(),
  multicall: vi.fn()
}))
vi.mock('~/api/contract', () => ({ getTeamOfficers: officers }))
vi.mock('@wagmi/vue', () => ({ useClient: () => ref({}) }))
vi.mock('viem/actions', () => ({ getStorageAt: storage, readContract, getBalance: balance, multicall }))

const current = '0x1111111111111111111111111111111111111111'
const old = '0x2222222222222222222222222222222222222222'
const unknown = '0x3333333333333333333333333333333333333333'
const word = (address: string) => `0x${address.slice(2).padStart(64, '0')}`
const team: Team = {
  id: 7,
  name: 'Finance',
  description: null,
  ownerAddress: current,
  currentOfficer: null,
  createdAt: '',
  updatedAt: ''
}

function setup<T>(create: () => T) {
  vi.stubGlobal('useRuntimeConfig', () => ({ public: { chainId: 137 } }))
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  const app = createApp({})
  app.use(VueQueryPlugin, { queryClient: client })
  const scope = effectScope()
  const result = app.runWithContext(() => scope.run(create)!)
  return {
    result,
    close() {
      scope.stop()
      client.clear()
      client.unmount()
    }
  }
}

afterEach(() => {
  vi.unstubAllGlobals()
  vi.resetAllMocks()
})

describe('Officer version audit', () => {
  /**
   * Covers:
   * - [AC-US-CONTRACT-OPS-002-02]
   * - [AC-US-CONTRACT-OPS-002-03]
   * - [AC-US-CONTRACT-OPS-002-06]
   * - [AC-US-CONTRACT-OPS-002-07]
   */
  it('compares database versions with on-chain and beacon evidence and retains unresolved generations', async () => {
    const registry = useContractRegistry()
    const generation = registry.contracts.value
      .find(contract => contract.name === 'Officer')!
      .deployments.find(d => d.version === 'V1')!
    const beacon = generation.beacon!
    expect(registryVersionForOfficerBeacon(beacon.toLowerCase())).toBe('V1')
    expect(semverForOfficerBeacon(beacon)).toBe('1.0.0')
    expect(registry.versions.value.filter(v => v.isCurrent).map(v => v.version)).toEqual([
      registry.currentVersion
    ])
    officers.mockResolvedValue([
      { id: 1, address: current, isCurrent: true, version: '2.0.1' },
      { id: 2, address: old, isCurrent: false, version: '0.1.0' },
      { id: 3, address: unknown, isCurrent: false, version: null }
    ])
    storage.mockImplementation(async (_client, { address }) =>
      address === unknown ? word(zeroAddress) : word(beacon)
    )
    readContract.mockImplementation(async (_client, { address }) => {
      if (address === old) throw new Error('Version unavailable')
      return address === current ? '2.0.1' : ''
    })
    const context = setup(() => ({
      audit: useOfficerVersionAudit([team]),
      summary: useOfficerBeaconSummary([team]),
      version: useOfficerOnchainVersionQuery(current),
      beacon: useOfficerBeaconQuery(old)
    }))
    try {
      const { audit, summary } = context.result
      await vi.waitFor(() => expect(audit.aligned.value).toBe(1))
      expect([audit.total.value, audit.toUpdate.value, audit.unresolved.value]).toEqual([3, 1, 1])
      expect(audit.rows.value.map(row => [row.detectedVersion, row.source, row.status])).toEqual([
        ['2.0.1', 'onchain', 'aligned'],
        ['1.0.0', 'beacon', 'update'],
        [null, null, 'unresolved']
      ])
      expect(summary.stats.value).toMatchObject([
        { total: 2, current: 1, legacy: 1, versions: { '2.0.1': 1, '0.1.0': 1 } },
        { beacon: null, total: 1, versions: { unknown: 1 } }
      ])
      expect(context.result.version.data.value).toBe('2.0.1')
      expect(context.result.beacon.data.value?.toLowerCase()).toBe(beacon.toLowerCase())
      expect([audit.isLoading.value, summary.isLoading.value]).toEqual([false, false])
      expect(officers).toHaveBeenCalledTimes(1)
    } finally {
      context.close()
    }
  })

  it('reads balances and upgrade owners from the selected contract addresses', async () => {
    storage.mockResolvedValue(word(old))
    readContract.mockResolvedValue(current)
    balance.mockResolvedValue(5n)
    multicall.mockResolvedValue([
      { status: 'failure' },
      { status: 'success', result: 1200000n },
      { status: 'success', result: 0n }
    ])
    const context = setup(() => ({
      transparent: useUpgradeOwnerQuery(undefined, unknown),
      beacon: useUpgradeOwnerQuery(old, undefined),
      native: useContractBalanceQuery(current),
      tokens: useContractTokenBalancesQuery(current)
    }))
    try {
      const { transparent, beacon, native, tokens } = context.result
      await vi.waitFor(() => expect(tokens.data.value).toBeDefined())
      expect(tokens.data.value).toMatchObject([{ symbol: 'USDC.e', raw: 1200000n, formatted: '1.2' }])
      expect(native.data.value).toBe(5n)
      expect([transparent.data.value, beacon.data.value]).toEqual([current, current])
      expect(storage).toHaveBeenCalledTimes(1)
      expect(readContract).toHaveBeenCalledWith(
        expect.anything(),
        expect.objectContaining({ address: old, functionName: 'owner' })
      )
      readContract.mockRejectedValueOnce(new Error('Unavailable'))
      expect((await beacon.refetch()).data).toBeNull()
      storage.mockResolvedValueOnce(undefined).mockResolvedValueOnce(word(zeroAddress))
      expect((await transparent.refetch()).data).toBeNull()
      expect((await transparent.refetch()).data).toBeNull()
    } finally {
      context.close()
    }
  })
})
