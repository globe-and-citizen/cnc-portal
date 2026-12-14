import { createApp, effectScope, ref } from 'vue'
import { mount } from '@vue/test-utils'
import { QueryClient, VueQueryPlugin } from '@tanstack/vue-query'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { formatNative, formatToken, useTeamsBalanceRecaps } from '~/composables/useTeamsBalanceRecaps'
import TeamBalanceRecap from '~/components/teams/TeamBalanceRecap.vue'
import type { Team } from '~/types'

const { getOfficers, getTeam, readBalances } = vi.hoisted(() => ({
  getOfficers: vi.fn(),
  getTeam: vi.fn(),
  readBalances: vi.fn()
}))
vi.mock('~/api/contract', () => ({ getTeamOfficers: getOfficers }))
vi.mock('~/api/teams', () => ({ getTeam }))
vi.mock('@wagmi/vue', () => ({ useClient: () => ref({}) }))
vi.mock('viem/actions', () => ({ multicall: readBalances }))

const bank = '0x1111111111111111111111111111111111111111'
const safe = '0x2222222222222222222222222222222222222222'
const team: Team = {
  id: 1,
  name: 'Finance',
  description: null,
  ownerAddress: bank,
  currentOfficer: null,
  createdAt: '',
  updatedAt: ''
}

describe('team balance recaps', () => {
  afterEach(() => vi.unstubAllGlobals())

  it('aggregates the current Safe and the value-holding contracts by Officer generation', async () => {
    vi.stubGlobal('useRuntimeConfig', () => ({ public: { chainId: 137 } }))
    getOfficers.mockResolvedValue([
      {
        id: 1,
        version: 'V2',
        isCurrent: true,
        address: bank,
        contracts: [
          { type: 'Bank', address: bank },
          { type: 'Voting', address: safe }
        ]
      },
      { id: 2, version: 'V1', isCurrent: false, address: safe }
    ])
    getTeam.mockResolvedValue({
      teamContracts: [
        { type: 'Safe', address: safe, officerId: null, activatedAt: '2025-01-01', removedAt: null },
        { type: 'Safe', address: bank, officerId: null, activatedAt: '2025-02-01', removedAt: '2025-02-02' }
      ]
    })
    readBalances.mockImplementation(async (_client, { contracts }) =>
      contracts.map((call: { functionName: string, args: string[] }, index: number) => {
        if (call.functionName === 'getEthBalance')
          return { status: 'success', result: call.args[0] === bank ? 10n ** 18n : 0n }
        if (index % 3 === 1) return { status: 'failure' }
        return { status: 'success', result: call.args[0] === bank ? 2200000n : 1n }
      })
    )
    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
    const app = createApp({})
    app.use(VueQueryPlugin, { queryClient })
    const scope = effectScope()
    const recap = app.runWithContext(() => scope.run(() => useTeamsBalanceRecaps([team]))!)
    const wrapper = mount(TeamBalanceRecap, {
      props: { recap: recap.get(999) },
      global: {
        stubs: {
          USkeleton: { template: '<progress />' },
          UBadge: { template: '<span><slot /></span>' },
          UIcon: true
        }
      }
    })
    try {
      expect(wrapper.text()).toBe('—')
      await wrapper.setProps({ recap: { ...recap.get(999), loading: true } })
      expect(wrapper.find('progress').exists()).toBe(true)
      await vi.waitFor(() => expect(recap.totals.value.native).toBe(10n ** 18n))
      const result = recap.get(1)
      expect(result.generations).toHaveLength(1)
      expect(result.generations[0]?.contracts.map(c => c.address)).toEqual([bank])
      expect(result.shared.map(c => c.address)).toEqual([safe])
      expect(recap.totals.value.stableValue).toBeCloseTo(4.400002, 8)
      expect(result.totalStableValue).toBeCloseTo(recap.totals.value.stableValue, 8)
      await wrapper.setProps({ recap: result })
      for (const label of ['V2', 'current', 'Bank', 'Shared', 'Safe', '1 POL', '<0.01'])
        expect(wrapper.text()).toContain(label)
      expect(wrapper.text()).not.toContain('Voting')
    } finally {
      wrapper.unmount()
      scope.stop()
      queryClient.clear()
      queryClient.unmount()
    }
  })

  it('shows dust explicitly while leaving an empty balance at zero', () => {
    expect(formatNative(0n)).toBe('0')
    expect(formatNative(1n)).toBe('<0.01')
    expect(formatToken({ symbol: 'USDC', decimals: 6, raw: 10000n })).toBe('0.01')
  })
})
