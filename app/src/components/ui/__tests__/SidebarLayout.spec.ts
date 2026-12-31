import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createMemoryHistory, createRouter } from 'vue-router'
import SidebarLayout from '@/components/ui/SidebarLayout.vue'
import { mount } from '@vue/test-utils'
import { nextTick } from 'vue'
import { ref } from 'vue'
import { useGetUserQuery } from '@/queries/user.queries'
import { useUserSession } from '@/composables/useUserSession'

describe('SidebarLayout.vue', () => {
  let router: ReturnType<typeof createRouter>

  beforeEach(() => {
    router = createRouter({
      history: createMemoryHistory(),
      routes: [
        {
          path: '/',
          component: { template: '<div>Home</div>' }
        },
        {
          path: '/teams',
          component: { template: '<div>Teams</div>' }
        },
        {
          path: '/teams/:id',
          name: 'show-team',
          component: { template: '<div>Team Detail</div>' }
        },
        {
          path: '/teams/:id/bank-account',
          name: 'bank-account',
          component: { template: '<div>Bank Account</div>' }
        },
        {
          path: '/teams/:id/safe-account/:address',
          name: 'safe-account',
          component: { template: '<div>Safe Account</div>' }
        },
        {
          path: '/teams/:id/expense-account',
          name: 'expense-account',
          component: { template: '<div>Expense Account</div>' }
        },
        {
          path: '/teams/:id/payroll-account',
          name: 'payroll-account',
          component: { template: '<div>Payroll Account</div>' }
        },
        {
          path: '/teams/:id/payroll-history/:memberAddress',
          name: 'payroll-history',
          component: { template: '<div>Payroll History</div>' }
        },
        {
          path: '/teams/:id/team-payroll',
          name: 'team-payroll',
          component: { template: '<div>Team Payroll</div>' }
        },
        {
          path: '/teams/:id/contract-management',
          name: 'contract-management',
          component: { template: '<div>Contract Management</div>' }
        },
        {
          path: '/teams/:id/sher-token',
          name: 'sher-token',
          component: { template: '<div>SHER Token</div>' }
        },
        {
          path: '/teams/:id/bod-elections',
          name: 'bod-elections',
          component: { template: '<div>BoD Elections</div>' }
        },
        {
          path: '/teams/:id/vesting',
          name: 'vesting',
          component: { template: '<div>Vesting</div>' }
        },
        {
          path: '/teams/:id/accounting',
          name: 'accounting',
          component: { template: '<div>Accounting</div>' }
        },
        {
          path: '/teams/:id/accounting/summary',
          name: 'accounting-summary',
          component: { template: '<div>Summary</div>' }
        },
        {
          path: '/teams/:id/accounting/income',
          name: 'accounting-income',
          component: { template: '<div>Income Statement</div>' }
        },
        {
          path: '/teams/:id/accounting/balance',
          name: 'accounting-balance',
          component: { template: '<div>Balance Sheet</div>' }
        },
        {
          path: '/teams/:id/accounting/trial',
          name: 'accounting-trial',
          component: { template: '<div>Trial Balance</div>' }
        },
        {
          path: '/teams/:id/accounting/ledger',
          name: 'accounting-ledger',
          component: { template: '<div>General Ledger</div>' }
        },
        {
          path: '/teams/:id/community-credit',
          name: 'community-credit',
          component: { template: '<div>Community Credit</div>' }
        },
        {
          path: '/teams/:id/payment-gate',
          name: 'payment-gate',
          component: { template: '<div>Payment Gate</div>' }
        },
        {
          path: '/teams/:id/payment-gate/reference',
          name: 'payment-gate-reference',
          component: { template: '<div>Payment Gate Reference</div>' }
        },
        {
          path: '/teams/:id/payment-gate/history',
          name: 'payment-gate-history',
          component: { template: '<div>Payment Gate History</div>' }
        }
      ]
    })
    vi.clearAllMocks()
  })

  it('[AC-US-PROFILE-001-01] opens the profile form from the sidebar identity', async () => {
    await router.push('/teams/1')
    await router.isReady()

    const wrapper = mount(SidebarLayout, {
      global: {
        stubs: {
          UDashboardSidebar: {
            template: `
              <div>
                <slot name="header" :collapsed="false" />
                <slot name="default" :collapsed="false" />
                <slot name="footer" :collapsed="false" />
              </div>
            `,
            props: ['collapsible', 'resizable', 'class', 'ui']
          },
          DashboardSidebar: {
            template: `
              <div>
                <slot name="header" :collapsed="false" />
                <slot name="default" :collapsed="false" />
                <slot name="footer" :collapsed="false" />
              </div>
            `,
            props: ['collapsible', 'resizable', 'class', 'ui']
          },
          UNavigationMenu: true,
          NavigationMenu: true,
          UModal: {
            template: `
              <div>
                <slot />
                <template v-if="open">
                  <div data-test="modal-body">
                    <slot name="body" />
                  </div>
                </template>
              </div>
            `,
            props: ['open', 'title', 'description'],
            emits: ['update:open']
          },
          Modal: {
            template: `
              <div>
                <slot />
                <template v-if="open">
                  <div data-test="modal-body">
                    <slot name="body" />
                  </div>
                </template>
              </div>
            `,
            props: ['open', 'title', 'description'],
            emits: ['update:open']
          },
          EditUserForm: true
        },
        plugins: [router]
      }
    })

    const userCard = wrapper.find('[data-test="edit-user-card"]')
    expect(userCard.exists()).toBe(true)
    // Modal body hidden until `open` becomes true (UModal stub respects `open` prop)
    expect(wrapper.find('[data-test="modal-body"]').exists()).toBe(false)

    await userCard.trigger('click')
    await nextTick()

    expect(wrapper.find('[data-test="modal-body"]').exists()).toBe(true)
  })

  it('falls back to default avatar and name when profile is empty', async () => {
    vi.mocked(useGetUserQuery).mockReturnValueOnce({
      data: ref({ name: '', imageUrl: '' })
    } as never)
    vi.mocked(useUserSession).mockReturnValueOnce({
      address: '0xUSER',
      name: '',
      imageUrl: '',
      isAuth: false
    } as never)

    await router.push('/teams/1')
    await router.isReady()

    const wrapper = mount(SidebarLayout, {
      global: {
        stubs: {
          UDashboardSidebar: {
            template: `
              <div>
                <slot name="header" :collapsed="false" />
                <slot name="default" :collapsed="false" />
                <slot name="footer" :collapsed="false" />
              </div>
            `,
            props: ['collapsible', 'resizable', 'class', 'ui']
          },
          UNavigationMenu: true,
          UModal: {
            template: `<div><slot /></div>`,
            props: ['open', 'title', 'description'],
            emits: ['update:open']
          },
          EditUserForm: true
        },
        plugins: [router]
      }
    })

    const avatarImg = wrapper.find('img[alt="User Avatar"]')
    expect(avatarImg.attributes('src')).toContain('img.daisyui.com')

    const userName = wrapper.find('[data-test="user-name"]')
    expect(userName.text()).toBe('User')
  })
})
