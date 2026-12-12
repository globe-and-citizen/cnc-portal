import { describe, expect, it } from 'vitest'
import LegacyExpenseApprovalWarning from '../LegacyExpenseApprovalWarning.vue'
import { mount } from '@vue/test-utils'

describe('legacy spending approval warning', () => {
  it('explains the lifetime of signed approvals and links to the current team', async () => {
    const wrapper = mount(LegacyExpenseApprovalWarning, {
      props: { teamId: '17' }
    })
    expect(wrapper.get('[data-test="legacy-approval-warning"]').text()).toContain(
      'Moving funds does not revoke signatures'
    )
    expect(wrapper.get('a').attributes('href')).toBe('/teams/17/accounts/expense-account')
    await wrapper.setProps({ teamId: '32' })
    expect(wrapper.get('a').attributes('href')).toBe('/teams/32/accounts/expense-account')
  })
})
