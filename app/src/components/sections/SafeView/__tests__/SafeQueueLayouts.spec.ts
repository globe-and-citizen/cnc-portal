import { describe, expect, it } from 'vitest'
import { makeTransaction, ownerAddress } from './safeTransactionFixture'
import type { SafeTransaction } from '@/types/safe'
import SafeTransactionMobileList from '../SafeTransactionMobileList.vue'
import SafeTransactionsTable from '../SafeTransactionsTable.vue'
import { buildSafeTransactionQueueRows } from '@/utils/safe/transactionState'
import { mount } from '@vue/test-utils'

describe('Safe approval queue layouts', () => {
  it.each([SafeTransactionsTable, SafeTransactionMobileList])(
    'renders the approval progress and forwards the transaction selected in each layout',
    async (layout) => {
      const awaiting = makeTransaction({ value: '1000000000000000000' })
      const confirmed = makeTransaction({
        confirmationsRequired: 1,
        confirmations: [
          {
            owner: ownerAddress,
            submissionDate: awaiting.modified,
            transactionHash: null,
            signature: '0xsigned',
            signatureType: 'ETH_SIGN'
          }
        ],
        dataDecoded: { method: 'changeThreshold', parameters: [] }
      })
      const rowsFor = (transaction: SafeTransaction) =>
        buildSafeTransactionQueueRows({
          transactions: [transaction],
          currentNonce: 4,
          isSigner: true,
          connectedAddress: ownerAddress,
          threshold: 2,
          isTransactionLoading: () => false
        })
      const view = mount(layout, {
        props: { transactions: rowsFor(awaiting) },
        global: { stubs: { AddressTooltip: true } }
      })
      expect(view.get('[role="progressbar"]').attributes('aria-valuenow')).toBe('0')
      expect(view.text()).toContain('transfer')
      await view.get('[data-test="view-details-button"]').trigger('click')
      await view.get('[data-test="approve-button"]').trigger('click')
      expect(view.emitted('view')).toEqual([[awaiting]])
      expect(view.emitted('approve')).toEqual([[awaiting]])
      await view.setProps({ transactions: rowsFor(confirmed) })
      expect(view.get('[role="progressbar"]').attributes('aria-valuenow')).toBe('1')
      expect(view.text()).toContain('changethreshold')
      await view.get('[data-test="execute-button"]').trigger('click')
      expect(view.emitted('execute')).toEqual([[confirmed]])
      await view.setProps({ actionsDisabled: true })
      expect(view.get('[data-test="execute-button"]').attributes('disabled')).toBeDefined()
      view.unmount()
    }
  )
})
