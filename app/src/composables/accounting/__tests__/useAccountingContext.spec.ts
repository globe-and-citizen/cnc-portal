import { defineComponent, h, ref } from 'vue'
import { describe, expect, it, vi } from 'vitest'
import { mount } from '@vue/test-utils'

const { accounting, mockUseCNCAccounting, mockUseGetTransactionMemosQuery } = vi.hoisted(() => {
  const accounting = {
    journal: { value: [{ id: 'deposit', txHash: '0xabc' }] },
    status: {
      state: { value: 'ready' },
      sources: { value: [] },
      diagnostics: { value: [] },
      isLoading: { value: false }
    },
    refetch: vi.fn()
  }
  const memos = { data: { value: [{ txHash: '0xABC', memo: 'Client invoice #142' }] } }
  return {
    accounting,
    mockUseCNCAccounting: vi.fn(() => accounting),
    mockUseGetTransactionMemosQuery: vi.fn(() => memos)
  }
})

vi.mock('../useCNCAccounting', () => ({ useCNCAccounting: mockUseCNCAccounting }))
vi.mock('@/queries/transactionMemo.queries', () => ({
  useGetTransactionMemosQuery: mockUseGetTransactionMemosQuery
}))

import { provideAccounting, useAccountingContext } from '../useAccountingContext'

describe('useAccountingContext', () => {
  it('shares one Accounting read model with every descendant', () => {
    const teamId = ref('team-a')
    let firstContext: ReturnType<typeof useAccountingContext> | undefined
    let secondContext: ReturnType<typeof useAccountingContext> | undefined

    const Consumer = defineComponent({
      props: { position: { type: Number, required: true } },
      setup(props) {
        const context = useAccountingContext()
        if (props.position === 1) firstContext = context
        else secondContext = context
        return () => h('div')
      }
    })
    const Provider = defineComponent({
      setup() {
        provideAccounting(() => teamId.value)
        return () => h('div', [h(Consumer, { position: 1 }), h(Consumer, { position: 2 })])
      }
    })

    mount(Provider)

    expect(mockUseCNCAccounting).toHaveBeenCalledTimes(1)
    expect(firstContext).toBe(secondContext)
    expect(firstContext).toMatchObject({ status: accounting.status, refetch: accounting.refetch })
    const teamIdSource = mockUseCNCAccounting.mock.calls[0]?.[0] as () => string
    expect(teamIdSource()).toBe('team-a')
    teamId.value = 'team-b'
    expect(teamIdSource()).toBe('team-b')
  })

  it('[AC-US-ACCT-011-03] annotates the shared journal with the company transaction memos', () => {
    let context: ReturnType<typeof useAccountingContext> | undefined
    const Consumer = defineComponent({
      setup() {
        context = useAccountingContext()
        return () => h('div')
      }
    })
    const Provider = defineComponent({
      setup() {
        provideAccounting(() => 'team-a')
        return () => h(Consumer)
      }
    })

    mount(Provider)

    expect(context?.journal.value[0]?.transactionMemo).toBe('Client invoice #142')
    const [{ queryParams }] = mockUseGetTransactionMemosQuery.mock.calls.at(-1) as unknown as [
      { queryParams: { teamId: () => string } }
    ]
    expect(queryParams.teamId()).toBe('team-a')
  })

  it('fails explicitly outside the Accounting route provider', () => {
    const Consumer = defineComponent({
      setup() {
        useAccountingContext()
        return () => h('div')
      }
    })

    expect(() => mount(Consumer)).toThrowError(
      'useAccountingContext must be used within the Accounting route'
    )
  })
})
