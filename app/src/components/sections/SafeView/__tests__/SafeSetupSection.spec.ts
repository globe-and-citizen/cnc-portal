import { describe, expect, it } from 'vitest'
import SafeDeploymentCard from '../SafeDeploymentCard.vue'
import SafeHistoryCard from '../SafeHistoryCard.vue'
import SafeImportCard from '../SafeImportCard.vue'
import SafeSetupSection from '../SafeSetupSection.vue'
import { mockTeamStore } from '@/tests/mocks/store.mock'
import { mount } from '@vue/test-utils'
import { reactive } from 'vue'

const address = '0x1111111111111111111111111111111111111111'
describe('Safe setup', () => {
  it('explains owner-only registration, forwards the registered address and preserves prior Safes', async () => {
    mockTeamStore.currentTeamId = '12'
    mockTeamStore.currentTeam = reactive({ ...mockTeamStore.currentTeam, teamContracts: [] })
    const view = mount(SafeSetupSection, {
      props: { canManage: false },
      global: { stubs: { SafeDeploymentCard: true, SafeImportCard: true, SafeHistoryCard: true } }
    })
    expect(view.get('[aria-label="Safe setup steps"]').findAll('li')).toHaveLength(3)
    expect(view.find('[data-test="safe-setup-owner-notice"]').exists()).toBe(true)
    expect(view.findComponent(SafeHistoryCard).exists()).toBe(false)
    await view.setProps({ canManage: true })
    expect(view.find('[data-test="safe-setup-owner-notice"]').exists()).toBe(false)
    const deploy = view.getComponent(SafeDeploymentCard)
    const imported = view.getComponent(SafeImportCard)
    expect(deploy.props('teamId')).toBe(12)
    expect(imported.props('teamId')).toBe(12)
    deploy.vm.$emit('safe-deployed', address)
    imported.vm.$emit('safe-imported', address)
    expect(view.emitted('safe-registered')).toEqual([[address], [address]])
    mockTeamStore.currentTeam.teamContracts = [
      { type: 'Safe', address, deployer: address, admins: [], removedAt: '2026-01-01' }
    ]
    await view.vm.$nextTick()
    expect(view.getComponent(SafeHistoryCard).props('canManage')).toBe(true)
    view.unmount()
  })
})
