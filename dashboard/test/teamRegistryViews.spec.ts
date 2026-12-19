import { enableAutoUnmount, flushPromises, mount } from '@vue/test-utils'
import { FlexRender, getCoreRowModel, getFilteredRowModel, getSortedRowModel, useVueTable, type ColumnDef } from '@tanstack/vue-table'
import { computed, defineComponent, h, nextTick, onMounted, ref, resolveComponent, useTemplateRef, type PropType } from 'vue'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import Overview from '~/pages/teams/index.vue'
import Details from '~/pages/teams/[id].vue'
import AddressLink from '~/components/contracts/AddressLink.vue'
import TeamsList from '~/components/teams/TeamsList.vue'
import TeamsStats from '~/components/teams/TeamsStats.vue'
import TeamContractGroups from '~/components/teams/TeamContractGroups.vue'
import ContractLogs from '~/components/teams/ContractLogs.vue'
import ContractTable from '~/components/teams/ContractTable.vue'
import ContractBalance from '~/components/teams/ContractBalance.vue'
import TeamOfficersCell from '~/components/teams/TeamOfficersCell.vue'
import OfficerRegistryVersion from '~/components/teams/OfficerRegistryVersion.vue'
import OfficerBeacon from '~/components/teams/OfficerBeacon.vue'
import OfficerBeaconSummary from '~/components/teams/OfficerBeaconSummary.vue'
import ProjectTvlCard from '~/components/teams/ProjectTvlCard.vue'
import { useContractRegistry } from '~/composables/useContractRegistry'
import type { Team, TeamContract, TeamOfficer } from '~/types'
import { registryStubs } from './helpers/registryViews'

enableAutoUnmount(afterEach)

const first = '0x1111111111111111111111111111111111111111'
const second = '0x2222222222222222222222222222222222222222'
const stamp = '2025-01-03T10:00:00Z'
const baseTeam: Team = { id: 7, name: 'Operations', description: 'Treasury team', ownerAddress: first, createdAt: stamp, updatedAt: stamp, currentOfficer: null }
const baseContract: TeamContract = { id: 9, type: 'Bank', address: first, teamId: 7, deployer: second, officerId: 1, createdAt: stamp, activatedAt: stamp, removedAt: null, updatedAt: stamp }
const generation: TeamOfficer = { id: 1, address: first, teamId: 7, version: '2.0.1', isCurrent: true, deployer: second, deployedAt: stamp, deployBlockNumber: '100', previousOfficerId: null, createdAt: stamp, updatedAt: stamp, contracts: [baseContract] }

function query<T>() {
  return { data: ref<T>(), isLoading: ref(false), isError: ref(false) }
}
const teamRead = query<Team>()
const officers = query<TeamOfficer[]>()
const beacon = query<string>()
const native = query<bigint>()
const tokens = query<{ address: string, formatted: string, symbol: string }[]>()
type LogRow = { eventName: string, args: Record<string, unknown>, blockNumber: bigint | null, transactionHash: string | null, logIndex: number | null }
const logPages = ref<{ pages: { rows: LogRow[], scannedFrom: bigint | null }[] }>()
const logBusy = ref(false)
const logError = ref(false)
const nextPageError = ref(false)
const nextPage = vi.fn()
const teams = ref<Team[]>([])
const teamId = ref(7)
const fetchTeams = vi.fn()
const stats = ref<{ beacon: string | null, total: number, current: number, legacy: number, versions: Record<string, number> }[]>([])
const loading = ref(false)
const error = ref<string>()
const tvl = ref({ native: 0n, stableValue: 0, tokens: [] as { raw: bigint, symbol: string, decimals: number }[], loading: false })
const page = ref(1)
const pageSize = ref(10)

vi.mock('~/queries/contractLogs.query', () => ({
  useContractLogsQuery: (address: () => string) => ({
    data: computed(() => address() === first ? logPages.value : undefined),
    isLoading: logBusy, isError: logError, isFetchNextPageError: nextPageError,
    isFetchingNextPage: ref(false), hasNextPage: ref(false), fetchNextPage: nextPage, refetch: vi.fn()
  })
}))
vi.mock('~/queries/team.query', () => ({ useTeamQuery: (id: { value: number }) => ({ ...teamRead, data: computed(() => id.value === teamId.value ? teamRead.data.value : undefined) }) }))
vi.mock('~/queries/contract.query', () => ({ useTeamOfficersQuery: (id: () => number) => ({ ...officers, data: computed(() => id() === teamId.value ? officers.data.value : []) }) }))
vi.mock('~/queries/officerBeacon.query', () => ({ useOfficerBeaconQuery: (address: () => string) => ({ ...beacon, data: computed(() => address() === first ? beacon.data.value : undefined) }) }))
vi.mock('~/queries/contractBalance.query', () => ({ useContractBalanceQuery: (address: () => string) => ({ ...native, data: computed(() => address() === first ? native.data.value : undefined) }) }))
vi.mock('~/queries/contractTokenBalances.query', () => ({ useContractTokenBalancesQuery: (address: () => string) => ({ ...tokens, data: computed(() => address() === first ? tokens.data.value : []) }) }))
vi.mock('~/composables/useOfficerBeaconSummary', () => ({
  useOfficerBeaconSummary: (input: () => Team[]) => ({ stats: computed(() => input().length ? stats.value : []), isLoading: loading })
}))
vi.mock('~/components/UserIdentity.vue', () => ({ default: { props: ['address'], template: '<span>{{ address }}</span>' } }))

const global = {
  components: { AddressLink, TeamContractGroups, ContractTable, ContractBalance, TeamOfficersCell, OfficerRegistryVersion, OfficerBeacon, OfficerBeaconSummary, TeamsList, TeamsStats, ProjectTvlCard },
  stubs: {
    ...registryStubs,
    UInput: { props: ['modelValue'], template: '<input :value="modelValue" @input="$emit(\'update:modelValue\', $event.target.value)" />' },
    UModal: { template: '<div><slot /><slot name="body" /></div>' },
    ContractLogs: { props: ['address', 'type'], template: '<span :data-logs="type" />' },
    TeamBalanceRecap: true,
    AccountingPagination: { name: 'AccountingPagination', props: ['page', 'pageSize', 'total'], template: '<nav />' },
    NuxtLink: { props: ['to'], template: '<a :href="to"><slot /></a>' }
  }
}

beforeEach(() => {
  vi.clearAllMocks()
  vi.stubGlobal('computed', computed)
  vi.stubGlobal('onMounted', onMounted)
  vi.stubGlobal('ref', ref)
  vi.stubGlobal('resolveComponent', resolveComponent)
  vi.stubGlobal('useTemplateRef', useTemplateRef)
  vi.stubGlobal('h', h)
  vi.stubGlobal('useRoute', () => ({ params: { id: String(teamId.value) } }))
  vi.stubGlobal('usePagination', () => ({ page, pageSize }))
  vi.stubGlobal('useTeams', () => ({ teams, isLoading: loading, error, stats: { totalTeams: teams.value.length, totalMembers: 1, teamsWithOfficer: 1, avgMembersPerTeam: 1 }, fetchTeams }))
  vi.stubGlobal('useTeamsBalanceRecaps', () => ({ totals: tvl, get: () => ({ totalStableValue: 10 }) }))
  for (const read of [teamRead, officers, beacon, native, tokens]) {
    read.data.value = undefined
    read.isLoading.value = false
    read.isError.value = false
  }
  logPages.value = undefined
  logBusy.value = false
  logError.value = false
  nextPageError.value = false
  teams.value = []
  stats.value = []
  loading.value = false
  error.value = undefined
  tvl.value = { native: 0n, stableValue: 0, tokens: [], loading: false }
  page.value = 1
  pageSize.value = 10
})

describe('team contract generations', () => {
  it('groups Officer contracts separately from the active shared Safe and renders balances only for custodial contracts', async () => {
    teamRead.isLoading.value = true
    const view = mount(Details, { global })
    expect(view.find('[data-skeleton]').exists()).toBe(true)
    teamRead.isLoading.value = false
    teamRead.isError.value = true
    await nextTick()
    expect(view.text()).toContain('Failed to load team')
    teamRead.isError.value = false
    teamRead.data.value = baseTeam
    await nextTick()
    expect(view.text()).toContain('No contracts deployed for this team yet.')
    officers.isError.value = true
    await nextTick()
    expect(view.text()).toContain('Failed to load contract versions')
    officers.isError.value = false
    officers.isLoading.value = true
    await nextTick()
    expect(view.find('[data-skeleton]').exists()).toBe(true)
    officers.isLoading.value = false
    const activeSafe = { ...baseContract, id: 22, address: second, type: 'Safe', officerId: null }
    teamRead.data.value = {
      ...baseTeam, description: null, currentOfficer: { ...generation, previousOfficer: null },
      teamContracts: [baseContract, { ...activeSafe, id: 21, removedAt: stamp }, activeSafe]
    }
    officers.data.value = [
      generation,
      { ...generation, id: 2, isCurrent: false, version: null, contracts: [{ ...baseContract, id: 3, type: 'Elections' }, { ...baseContract, id: 4, type: 'Voting' }] },
      { ...generation, id: 5, contracts: undefined }
    ]
    await nextTick()
    expect(view.text()).toContain('Shared (version-independent)')
    const groups = view.findAllComponents(ContractTable)
    expect(groups.map(group => group.props('contracts').map(contract => contract.id))).toEqual([[9], [3, 4], [22]])
    expect(view.text()).toContain('unknown')
    expect(view.text()).toContain('n/a')
    expect(view.findAllComponents(ContractBalance)).toHaveLength(2)
    expect(view.find('[data-logs="Elections"]').exists()).toBe(true)
    native.isLoading.value = true
    await nextTick()
    expect(view.find('[data-skeleton]').exists()).toBe(true)
    native.isLoading.value = false
    native.data.value = 1500000000000000000n
    tokens.data.value = [{ address: second, symbol: 'USD', formatted: '20' }]
    await nextTick()
    expect(view.text()).toContain('1.5 POL')
    expect(view.text()).toContain('20 USD')
    native.data.value = 0n
    await nextTick()
    expect(groups[0]!.text()).toContain('20 USD')
    expect(groups[0]!.text()).not.toContain('POL')
    tokens.data.value = []
    await nextTick()
    expect(view.text()).toContain('0 POL')
  })

  it('groups independent contracts even when there is no Officer generation', async () => {
    const view = mount(TeamContractGroups, { props: { teamId: 7 }, global })
    expect(view.text()).toContain('No contracts deployed')
    await view.setProps({ sharedContracts: [{ ...baseContract, type: 'Safe' }, { ...baseContract, id: 10, type: 'SafeDepositRouter' }] })
    expect(view.text()).toContain('2 contracts')
    expect(view.findAllComponents(ContractTable)).toHaveLength(1)
  })

  it('shows decoded log arguments, network-specific transaction labels and retries the failed page', async () => {
    vi.stubGlobal('useRuntimeConfig', () => ({ public: { chainId: 80002 } }))
    logBusy.value = true
    const view = mount(ContractLogs, { props: { address: first, type: 'Bank' }, global })
    expect(view.text()).toContain('Bank')
    expect(view.findAll('[data-skeleton]')).toHaveLength(4)
    logBusy.value = false
    logPages.value = { pages: [{ scannedFrom: 10n, rows: [{ eventName: 'Deposit', args: { sender: first, amount: 42n }, transactionHash: second, logIndex: null, blockNumber: null }] }] }
    await nextTick()
    expect(view.get('tbody tr').text()).toContain('amount: 42')
    expect(view.get('tbody tr').text()).toContain('Unknown')
    expect(view.get('tbody tr').text()).not.toContain(first)
    expect(view.find('tbody a').exists()).toBe(false)
    logError.value = true
    nextPageError.value = true
    await nextTick()
    await view.get('button').trigger('click')
    expect(nextPage).toHaveBeenCalledOnce()
  })

  it('reports the current and historical Officer timelines and identifies known beacons', async () => {
    const view = mount(TeamOfficersCell, { props: { teamId: 7 }, global })
    expect(view.text()).toContain('No officer deployed')
    officers.isLoading.value = true
    await nextTick()
    expect(view.find('[data-skeleton]').exists()).toBe(true)
    officers.isLoading.value = false
    officers.isError.value = true
    await nextTick()
    expect(view.text()).toContain('Failed to load officers')
    officers.isError.value = false
    officers.data.value = [generation, { ...generation, id: 2, isCurrent: false, version: null, address: second, deployBlockNumber: null, deployedAt: null }]
    beacon.isLoading.value = true
    await nextTick()
    expect(view.findAll('li')).toHaveLength(2)
    expect(view.find('[data-skeleton]').exists()).toBe(true)
    beacon.isLoading.value = false
    beacon.isError.value = true
    await nextTick()
    expect(view.text()).toContain('beacon?')
    beacon.isError.value = false
    const registry = useContractRegistry().contracts.value.find(contract => contract.name === 'Officer')!
    beacon.data.value = registry.deployments.find(deployment => deployment.version === 'V1')!.beacon!
    await nextTick()
    expect(view.text()).toContain('V1')
    expect(view.text()).toContain('no beacon')
    expect(view.find('a[href$="/block/100"]').exists()).toBe(true)
    expect(view.findAll('li')[1]!.text()).toContain('unknown')
  })

  it('sorts on team data and balances, filters by name and synchronizes the selected page', async () => {
    const tableComponent = defineComponent({
      props: {
        data: { type: Array as PropType<Team[]>, required: true },
        columns: { type: Array as PropType<ColumnDef<Team>[]>, required: true },
        pagination: Object,
        columnFilters: Array,
        columnVisibility: Object
      },
      setup(props, { expose }) {
        const tableApi = useVueTable({
          get data() { return props.data },
          get columns() { return props.columns },
          getCoreRowModel: getCoreRowModel(),
          getFilteredRowModel: getFilteredRowModel(),
          getSortedRowModel: getSortedRowModel()
        })
        expose({ tableApi })
        return () => h('table', [
          h('thead', tableApi.getHeaderGroups().map(group => h('tr', group.headers.map(header =>
            h('th', h(FlexRender, { render: header.column.columnDef.header, props: header.getContext() }))
          )))),
          h('tbody', tableApi.getRowModel().rows.map(row =>
            h('tr', row.getVisibleCells().map(cell => h('td', String(cell.getValue() ?? ''))))
          ))
        ])
      }
    })
    let filteredTotal!: () => number
    vi.stubGlobal('usePagination', (count: () => number) => {
      filteredTotal = count
      expect(count()).toBe(0)
      return { page, pageSize }
    })
    vi.stubGlobal('useTeamsBalanceRecaps', (input: () => Team[]) => ({
      totals: tvl,
      get: (id: number) => ({ totalStableValue: input().find(team => team.id === id)!.id * 10 })
    }))
    const newer = { ...baseTeam, id: 8, name: 'Engineering', _count: { members: 2 }, currentOfficer: { ...generation, previousOfficer: null } }
    const view = mount(TeamsList, {
      props: { teams: [baseTeam, newer] },
      global: { ...global, stubs: { ...global.stubs, UTable: tableComponent } }
    })
    const table = view.getComponent(tableComponent)
    const firstRow = () => view.get('tbody tr').findAll('td').map(cell => cell.text())
    const members = view.findAll('th button').find(button => button.text() === 'Members')!
    expect(members.attributes('icon')).toContain('up-down')
    await members.trigger('click')
    expect(firstRow()).toEqual(['7', 'Operations', '0', first, '', '70', '', stamp])
    expect(members.attributes('icon')).toContain('up-narrow-wide')
    await members.trigger('click')
    expect(firstRow()).toContain('Engineering')
    expect(members.attributes('icon')).toContain('down-wide-narrow')
    await view.get('input').setValue('engine')
    expect(filteredTotal()).toBe(1)
    expect(firstRow()).toEqual(['8', 'Engineering', '2', first, '2.0.1', '80', '', stamp])
    await view.get('input').setValue('')
    expect(filteredTotal()).toBe(2)
    table.vm.$emit('update:pagination', { pageIndex: 1, pageSize: 20 })
    await nextTick()
    expect([page.value, pageSize.value]).toEqual([2, 20])
    table.vm.$emit('update:pagination', { pageIndex: 1, pageSize: 20 })
    await nextTick()
    expect(table.props('pagination')).toEqual({ pageIndex: 1, pageSize: 20 })
    const filters = [{ id: 'name', value: 'engineering' }]
    table.vm.$emit('update:columnFilters', filters)
    table.vm.$emit('update:columnVisibility', { members: false })
    await nextTick()
    expect(table.props('columnFilters')).toEqual(filters)
    expect(table.props('columnVisibility')).toEqual({ members: false })
    const controls = view.getComponent({ name: 'AccountingPagination' })
    controls.vm.$emit('update:page', 3)
    controls.vm.$emit('update:pageSize', 5)
    await nextTick()
    expect(table.props('pagination')).toEqual({ pageIndex: 2, pageSize: 5 })
  })

  it('loads and refreshes the team directory and summarizes version counts and project balances', async () => {
    loading.value = true
    tvl.value.loading = true
    error.value = 'Directory unavailable'
    const view = mount(Overview, { global })
    await flushPromises()
    expect(fetchTeams).toHaveBeenCalledOnce()
    expect(view.text()).toContain('Directory unavailable')
    expect(view.find('[data-skeleton]').exists()).toBe(true)
    loading.value = false
    error.value = undefined
    teams.value = [baseTeam]
    tvl.value.loading = false
    await nextTick()
    expect(view.text()).toContain('1 team total')
    teams.value = [baseTeam, { ...baseTeam, id: 8, description: null, name: 'Engineering', _count: { members: 1 }, currentOfficer: { ...generation, previousOfficer: null } }]
    await nextTick()
    expect(view.text()).toContain('No officers deployed yet.')
    expect(view.text()).toContain('No funds held.')
    stats.value = [
      { beacon: first, total: 3, current: 2, legacy: 1, versions: { beta: 1, legacy: 1, alpha: 1 } },
      { beacon: null, total: 1, current: 0, legacy: 1, versions: { unknown: 1 } }
    ]
    tvl.value = { native: 2n * 10n ** 18n, stableValue: 10, tokens: [{ raw: 10000000n, decimals: 6, symbol: 'USD' }, { raw: 0n, decimals: 6, symbol: 'ZERO' }], loading: false }
    await nextTick()
    expect(view.text()).toContain('Unknown beacon')
    expect(view.text()).toContain('10 USD')
    expect(view.text()).toContain('2 POL')
    const summary = view.getComponent(OfficerBeaconSummary).text()
    expect(summary.indexOf('legacy: 1')).toBeLessThan(summary.indexOf('alpha: 1'))
    expect(summary.indexOf('alpha: 1')).toBeLessThan(summary.indexOf('beta: 1'))
    expect(view.find('a[href="/teams/7"]').exists()).toBe(true)
    expect(view.text()).toContain('1 member')
    expect(view.getComponent(TeamsList).text()).toContain('2.0.1')
    await view.findAll('button').find(button => button.text() === 'Refresh')!.trigger('click')
    expect(fetchTeams).toHaveBeenCalledTimes(2)
  })
})
