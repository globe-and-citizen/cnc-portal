import { createPinia, defineStore, setActivePinia } from 'pinia'
import { mount } from '@vue/test-utils'
import { computed, ref } from 'vue'
import type { ApiUser } from '~/types'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { UserRole, useRoleStore } from '~/stores/useRoleStore'
import { UserRole as ApiRole } from '~/types/user'
import Denied from '~/pages/access-denied.vue'
import { formStubs } from './dashboardFormStubs'

const user = ref<Partial<ApiUser>>()
const profile = vi.fn((_address: string) => ({ data: user }))
const address = ref<string | null>(null)
vi.mock('~/queries/index', () => ({ useUserQuery: (key: string) => profile(key) }))
beforeEach(() => {
  setActivePinia(createPinia())
  user.value = undefined
  address.value = null
  vi.stubGlobal('computed', computed)
  vi.stubGlobal('defineStore', defineStore)
  vi.stubGlobal('useAuthStore', () => ({ address }))
})
afterEach(() => vi.unstubAllGlobals())

describe('dashboard role display', () => {
  it.each([null, '0x1111111111111111111111111111111111111111'])('looks up the active session profile', async (value) => {
    address.value = value
    const { useUserStore } = await import('~/stores/useUserStore')
    const store = useUserStore()
    expect(profile).toHaveBeenLastCalledWith(value ?? '')
    user.value = { roles: [UserRole.ROLE_USER] }
    expect(store.user).toMatchObject({ roles: [UserRole.ROLE_USER] })
  })

  it('recomputes inherited roles and the highest role from the loaded profile', async () => {
    const { useUserStore } = await import('~/stores/useUserStore')
    vi.stubGlobal('useUserStore', useUserStore)
    const roles = useRoleStore()
    expect(Object.values(ApiRole).sort()).toEqual(Object.values(UserRole).sort())
    const { ROLE_USER, ROLE_ADMIN, ROLE_SUPER_ADMIN } = ApiRole
    expect(roles.highestRole).toBeNull()
    expect(roles.getAllRoles()).toEqual([])
    for (const granted of [ROLE_USER, ROLE_ADMIN, ROLE_SUPER_ADMIN]) {
      user.value = { roles: [granted] }
      expect(roles.highestRole).toBe(granted)
      expect(roles.isRegularUser).toBe(true)
      expect(roles.isAdmin).toBe(granted !== ROLE_USER)
      expect(roles.isSuperAdmin).toBe(granted === ROLE_SUPER_ADMIN)
      expect(roles.hasAnyRole([ROLE_SUPER_ADMIN, ROLE_ADMIN])).toBe(granted !== ROLE_USER)
      expect(roles.hasAllRoles([ROLE_USER, ROLE_SUPER_ADMIN])).toBe(granted === ROLE_SUPER_ADMIN)
      expect(roles.getRoleDescription(granted)).toMatch(/user|admin/i)
    }
  })

  it('renders the current role with back and sign-in actions', async () => {
    const roles = ref<string[]>([])
    const back = vi.fn()
    const push = vi.fn()
    vi.stubGlobal('definePageMeta', vi.fn())
    vi.stubGlobal('useRoleStore', () => ({
      get userRoles() {
        return roles.value
      },
      get isAdmin() {
        return roles.value.includes('ROLE_ADMIN')
      }
    }))
    vi.stubGlobal('useRouter', () => ({ back, push }))
    const wrapper = mount(Denied, { global: { stubs: { ...formStubs, UApp: { template: '<div><slot/></div>' }, UBadge: { template: '<span><slot/></span>' } } } })
    expect(wrapper.text()).toContain('User')
    roles.value = ['ROLE_ADMIN']
    await wrapper.vm.$nextTick()
    expect(wrapper.text()).toContain('ROLE_ADMIN (Admin)')
    await wrapper.findAll('button').find(button => button.text() === 'Go Back')!.trigger('click')
    await wrapper.findAll('button').find(button => button.text() === 'Login Again')!.trigger('click')
    expect(back).toHaveBeenCalledOnce()
    expect(push).toHaveBeenCalledWith({ name: 'login' })
  })
})
