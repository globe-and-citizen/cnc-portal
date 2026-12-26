import { beforeEach, describe, expect, it, vi } from 'vitest'
import ExpenseAccountTotalApproved from '../ExpenseAccountTotalApproved.vue'
import { createMockQueryResponse } from '@/tests/mocks'
import { mount } from '@vue/test-utils'
import { useGetExpensesQuery } from '@/queries/expense.queries'

describe('[US-ACCOUNTS-EXP-004] ExpenseAccountTotalApproved', () => {
  beforeEach(() => {
    vi.mocked(useGetExpensesQuery).mockReturnValue(createMockQueryResponse([]))
  })

  const amountText = () => mount(ExpenseAccountTotalApproved).find('[data-test="amount"]').text()

  it('[AC-US-ACCOUNTS-EXP-004-01] counts distinct approved members for the account summary', () => {
    vi.mocked(useGetExpensesQuery).mockReturnValue(
      createMockQueryResponse([
        { userAddress: '0xAAA' },
        { userAddress: '0xaaa' },
        { userAddress: '0xBBB' }
      ])
    )
    expect(amountText()).toBe('2')
  })

  it('reports zero when there are no approvals', () => {
    expect(amountText()).toBe('0')
  })
})
