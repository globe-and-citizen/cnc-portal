import { describe, expect, it } from 'vitest'
import SafeTransactionFeedback from '../SafeTransactionFeedback.vue'
import { mount } from '@vue/test-utils'

const defaultProps = {
  hasError: false,
  isLoading: false,
  isEmpty: false,
  selectedStatus: 'needs-action' as const,
  emptyDescription: 'Everything is complete for now.'
}

describe('[US-ACCOUNTS-SAFE-005] SafeTransactionFeedback', () => {
  it('identifies a provider rate limit instead of blaming the connection', () => {
    const wrapper = mount(SafeTransactionFeedback, {
      props: { ...defaultProps, hasError: true, error: { response: { status: 429 } } }
    })
    expect(wrapper.get('[data-test="safe-transactions-error"]').text()).toContain(
      'Safe is limiting requests'
    )
  })
  /**
   * Covers:
   * - [AC-US-ACCOUNTS-SAFE-005-08]
   * - [AC-US-ACCOUNTS-SAFE-005-09]
   */
  it('distinguishes a transaction read failure and offers a retry', async () => {
    const wrapper = mount(SafeTransactionFeedback, {
      props: { ...defaultProps, hasError: true }
    })

    const error = wrapper.get('[data-test="safe-transactions-error"]')
    expect(error.attributes('role')).toBe('alert')
    expect(error.text()).toContain('Approval queue unavailable')

    await wrapper.get('[data-test="retry-safe-transactions-button"]').trigger('click')
    expect(wrapper.emitted('retry')).toHaveLength(1)
  })

  it('[AC-US-ACCOUNTS-SAFE-005-07] shows an empty result for the selected transaction scope', async () => {
    const wrapper = mount(SafeTransactionFeedback, {
      props: { ...defaultProps, isEmpty: true }
    })

    expect(wrapper.get('[data-test="safe-transactions-empty"]').text()).toContain(
      'No transactions need action'
    )

    await wrapper.get('[data-test="clear-safe-transaction-filter"]').trigger('click')
    expect(wrapper.emitted('clear')).toHaveLength(1)
  })
})
