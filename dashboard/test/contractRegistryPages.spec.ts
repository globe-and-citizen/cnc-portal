import { enableAutoUnmount, mount } from '@vue/test-utils'
import { computed, nextTick, ref } from 'vue'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import ContractIndex from '~/pages/contracts/index.vue'
import History from '~/pages/contracts/history.vue'
import Versions from '~/pages/contracts/versions.vue'
import ContractHistoryCard from '~/components/contracts/ContractHistoryCard.vue'
import ContractOwner from '~/components/contracts/ContractOwner.vue'
import AddressLink from '~/components/contracts/AddressLink.vue'
import OfficerVersionTable from '~/components/contracts/OfficerVersionTable.vue'
import { useContractRegistry } from '~/composables/useContractRegistry'
import type { OfficerVersionAuditRow } from '~/composables/useOfficerVersionAudit'
import { registryStubs } from './helpers/registryViews'

enableAutoUnmount(afterEach)

const first = '0x1111111111111111111111111111111111111111'
const second = '0x2222222222222222222222222222222222222222'
const rows = ref<OfficerVersionAuditRow[]>([])
const loadingAudit = ref(false)
const teams = vi.fn()
const write = vi.fn()
const writeError = ref<Error>()
const directOwner = ref<string>()
const loadingOwner = ref(false)

vi.mock('~/queries/upgradeOwner.query', () => ({
  useUpgradeOwnerQuery: (beacon: () => string | null, proxy: () => string | null) => ({
    data: computed(() => (beacon() ?? proxy()) ? directOwner.value : undefined), isLoading: loadingOwner
  })
}))
vi.mock('~/queries/team.query', () => ({ useTeamsQuery: (args: unknown) => teams(args) }))
vi.mock('~/queries/contract.query', () => ({
  useSyncOfficerVersionsMutation: () => ({ mutate: write, error: writeError, isPending: ref(false) })
}))
vi.mock('~/composables/useOfficerVersionAudit', () => ({
  useOfficerVersionAudit: () => {
    const count = (status: string) => computed(() => rows.value.filter(row => row.status === status).length)
    return { rows, total: computed(() => rows.value.length), aligned: count('aligned'), toUpdate: count('update'), unresolved: count('unresolved'), isLoading: loadingAudit }
  }
}))

const global = {
  components: { AddressLink, ContractOwner, ContractHistoryCard, OfficerVersionTable },
  stubs: {
    ...registryStubs,
    UCheckbox: { props: ['modelValue'], template: '<input type="checkbox" :checked="modelValue" @change="$emit(\'update:modelValue\', $event.target.checked)" />' },
    UModal: { name: 'UModal', props: ['open'], template: '<div v-if="open" role="dialog"><slot name="body" /></div>' }
  }
}

beforeEach(() => {
  vi.clearAllMocks()
  rows.value = []
  loadingAudit.value = false
  writeError.value = undefined
  teams.mockReturnValue({ data: ref([]), isLoading: ref(false) })
  loadingOwner.value = false
  directOwner.value = undefined
})

describe('contract registry pages', () => {
  /**
   * Covers:
   * - [AC-US-CONTRACT-OPS-001-02]
   * - [AC-US-CONTRACT-OPS-001-03]
   * - [AC-US-CONTRACT-OPS-001-04]
   * - [AC-US-CONTRACT-OPS-001-06]
   * - [AC-US-CONTRACT-OPS-001-07]
   * - [AC-US-CONTRACT-OPS-001-08]
   * - [AC-US-CONTRACT-OPS-001-09]
   */
  it('renders every registered generation, current badges, proxy types and upgrade owners', async () => {
    expect(mount(ContractIndex).text()).toBe('Contract Pages')
    const registry = useContractRegistry()
    loadingOwner.value = true
    const view = mount(History, { global })
    for (const version of registry.versions.value) expect(view.text()).toContain(version.version)
    const cards = view.findAllComponents(ContractHistoryCard)
    expect(cards.map(card => card.props('contract').name)).toEqual(registry.contracts.value.map(contract => contract.name))
    expect(view.text()).toContain('Beacon proxy')
    expect(view.text()).toContain('Transparent proxy')
    expect(view.find('[data-skeleton]').exists()).toBe(true)
    loadingOwner.value = false
    await nextTick()
    expect(view.text()).toContain('—')
    directOwner.value = first
    await nextTick()
    expect(view.get('[data-user]').text()).toBe(first)
    const link = mount(AddressLink, { props: { address: second }, global })
    expect(link.get('a').attributes('href')).toMatch(new RegExp(second + '$'))
    expect(link.get('button').attributes('data-copy')).toBe(second)
    expect(link.get('button').text()).toBe('Address copied')
    await link.setProps({ address: null })
    expect(link.find('a').exists()).toBe(false)
  })

  /**
   * Covers:
   * - [AC-US-CONTRACT-OPS-002-02]
   * - [AC-US-CONTRACT-OPS-002-04]
   * - [AC-US-CONTRACT-OPS-002-05]
   * - [AC-US-CONTRACT-OPS-002-07]
   * - [AC-US-CONTRACT-OPS-002-08]
   * - [AC-US-CONTRACT-OPS-002-09]
   * - [AC-US-CONTRACT-OPS-003-01]
   * - [AC-US-CONTRACT-OPS-003-09]
   * - [AC-US-CONTRACT-OPS-003-10]
   */
  it('previews archived and current rows, filters changes and compares the confirmed sync result', async () => {
    const row: OfficerVersionAuditRow = { officerId: 1, teamId: 4, teamName: 'Operations', address: first, isCurrent: true, storedVersion: null, detectedVersion: '2.0.1', status: 'update', source: 'onchain' }
    rows.value = [row, { ...row, officerId: 2, address: second, storedVersion: '1.0.0', detectedVersion: '1.0.0', status: 'aligned', source: 'beacon', isCurrent: false }, { ...row, officerId: 3, detectedVersion: null, source: null, status: 'unresolved' }]
    loadingAudit.value = true
    const view = mount(Versions, { global })
    expect(teams).toHaveBeenCalledWith({ showArchived: true })
    expect(view.find('[data-skeleton]').exists()).toBe(true)
    loadingAudit.value = false
    await nextTick()
    expect(view.findAll('tbody tr')).toHaveLength(1)
    expect(view.text()).toContain('Some Officers could not be identified')
    await view.get('input').setValue(false)
    expect(view.findAll('tbody tr')).toHaveLength(3)
    expect(view.text()).toContain('legacy')
    expect(view.text()).toContain('version()')
    expect(view.get('tbody a').attributes('href')).toBe('/teams/4')
    const start = view.get('[data-test="run-sync-btn"]')
    await start.trigger('click')
    expect(write).not.toHaveBeenCalled()
    const modal = view.getComponent({ name: 'UModal' })
    modal.vm.$emit('update:open', false)
    await nextTick()
    expect(view.find('[role="dialog"]').exists()).toBe(false)
    await start.trigger('click')
    await view.get('[role="dialog"] button').trigger('click')
    expect(view.find('[role="dialog"]').exists()).toBe(false)

    for (const version of ['2.0.1', null]) {
      await start.trigger('click')
      writeError.value = new Error('Sync unavailable')
      await nextTick()
      expect(view.get('[role="dialog"]').text()).toContain('Sync unavailable')
      await view.get('[data-test="confirm-sync-btn"]').trigger('click')
      const [, callbacks] = write.mock.lastCall!
      callbacks.onSuccess({ results: [{ officerId: 1, to: version }], updated: 1, unchanged: 1, unresolved: 1 })
      await nextTick()
      expect(view.find('[role="dialog"]').exists()).toBe(false)
      if (version === null) {
        expect(view.text()).toContain('The sync disagreed with this simulation')
        expect(view.get('[title*="nothing"]').exists()).toBe(true)
      } else expect(view.text()).toContain('Sync complete')
    }
    rows.value = []
    await nextTick()
    expect(view.text()).toContain('No Officers found')
    await view.get('input').setValue(true)
    expect(view.text()).toContain('Every Officer version already matches')
  })
})
