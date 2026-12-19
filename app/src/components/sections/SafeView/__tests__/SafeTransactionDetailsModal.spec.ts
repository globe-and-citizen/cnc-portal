import { NETWORK, USDC_ADDRESS } from '@/constant'
import { describe, expect, it } from 'vitest'
import type { SafeTransaction } from '@/types/safe'
import SafeTransactionDetailsModal from '../SafeTransactionDetailsModal.vue'
import { getSafeTransactionState } from '@/utils/safe/transactionState'
import { mockSafeTransactionData } from '@/tests/mocks/query.mock'
import { mount } from '@vue/test-utils'

const recipient = '0x1111111111111111111111111111111111111111'
const otherOwner = '0x2222222222222222222222222222222222222222'
const parameter = (name: string, value: string, type = 'address') => ({ name, value, type })

function details(overrides: Partial<SafeTransaction>, withState = false) {
  const transaction = { ...mockSafeTransactionData, ...overrides }
  return mount(SafeTransactionDetailsModal, {
    props: {
      modelValue: true,
      transaction,
      state: withState ? getSafeTransactionState(transaction, { currentNonce: 0 }) : undefined
    },
    global: {
      stubs: {
        AddressTooltip: { props: ['address'], template: '<span>{{ address }}</span>' }
      }
    }
  })
}

describe('Safe transaction details', () => {
  it('shows the native recipient once and explains the next signer action', async () => {
    const wrapper = details({ to: recipient, value: '1250000000000000000' }, true)
    expect(wrapper.text()).toContain(`This transaction sends funds from the Safe to ${recipient}.`)
    expect(wrapper.text()).toContain(`1.25 ${NETWORK.currencySymbol}`)
    expect(wrapper.text()).not.toContain('Target')
    expect(wrapper.text()).toContain('0 / 1')
    expect(wrapper.text()).toContain('Not executed')
    expect(wrapper.get('[data-test="transaction-state-summary"]').text()).toContain(
      'One more signer approval is required.'
    )
    await wrapper.get('[data-test="close-transaction-details-button"]').trigger('click')
    expect(wrapper.emitted('update:modelValue')).toEqual([[false]])
  })

  it('distinguishes an ERC20 recipient from the token contract and scales its six decimals', () => {
    const wrapper = details({
      to: USDC_ADDRESS,
      dataDecoded: {
        method: 'transfer',
        parameters: [parameter('_to', recipient), parameter('amount', '1500000', 'uint256')]
      },
      executionDate: '2026-01-01T12:00:00Z'
    })
    expect(wrapper.text()).toContain(`This transaction sends funds from the Safe to ${recipient}.`)
    expect(wrapper.text()).toContain('Target')
    expect(wrapper.text()).toContain(USDC_ADDRESS)
    expect(wrapper.text()).toContain('1.5 USDC')
    expect(wrapper.text()).not.toContain('Not executed')
  })

  it.each([
    {
      method: 'addOwnerWithThreshold',
      parameters: [parameter('_owner', recipient)],
      label: 'New Signer',
      summary: `adds signer ${recipient}`
    },
    {
      method: 'removeOwner',
      parameters: [parameter('previous', otherOwner), parameter('address', recipient)],
      label: 'Signer To Remove',
      summary: `removes signer ${recipient}`
    },
    {
      method: 'swapOwner',
      parameters: [
        parameter('previous', ''),
        parameter('_oldOwner', otherOwner),
        parameter('_newOwner', recipient)
      ],
      label: 'Old Signer',
      summary: `replaces signer ${otherOwner} with ${recipient}`
    },
    {
      method: 'enableModule',
      parameters: [parameter('module', recipient)],
      label: 'Module',
      summary: 'enables a Safe module'
    },
    {
      method: 'disableModule',
      parameters: [parameter('previous', otherOwner), parameter('address', recipient)],
      label: 'Module',
      summary: 'disables a Safe module'
    },
    {
      method: 'setGuard',
      parameters: [parameter('guard', recipient)],
      label: 'Guard Address',
      summary: 'updates the Safe security guard contract'
    },
    {
      method: 'setFallbackHandler',
      parameters: [parameter('handler', recipient)],
      label: 'Fallback Handler',
      summary: 'updates the Safe fallback handler contract'
    }
  ])(
    'explains $method and identifies its affected account',
    ({ method, parameters, label, summary }) => {
      const wrapper = details({ dataDecoded: { method, parameters } })
      expect(wrapper.text()).toContain(label)
      expect(wrapper.text()).toContain(summary)
      expect(wrapper.text()).toContain(recipient)
    }
  )

  it('shows both previous and proposed signature thresholds', () => {
    const wrapper = details({
      confirmationsRequired: 2,
      dataDecoded: {
        method: 'changeThreshold',
        parameters: [parameter(' _Threshold ', '3', 'uint256')]
      }
    })
    expect(wrapper.text()).toContain('changes required approvals from 2 to 3')
    expect(wrapper.text()).toContain('2 -> 3')
  })

  it('does not render an object as decoded transaction text', () => {
    const wrapper = details({
      dataDecoded: {
        method: 'addOwnerWithThreshold',
        parameters: [parameter('_owner', { invalid: true } as unknown as string)]
      }
    })
    expect(wrapper.text()).toContain('...')
    expect(wrapper.text()).not.toContain('[object Object]')
  })

  it.each([
    'addOwnerWithThreshold',
    'removeOwner',
    'swapOwner',
    'changeThreshold',
    'enableModule',
    'setGuard',
    'setFallbackHandler'
  ])(
    'marks the missing decoded fields of %s rather than displaying an unrelated address',
    (method) => {
      const wrapper = details({ dataDecoded: { method, parameters: [] } })
      expect(wrapper.text()).toContain('...')
      expect(wrapper.text()).toContain('Target')
    }
  )

  it('shows a generic interaction when the method is unrecognised and clears details on deselection', async () => {
    const wrapper = details({ dataDecoded: { method: 'customAction', parameters: [] } })
    expect(wrapper.text()).toContain('This is a contract interaction initiated by the Safe.')
    expect(wrapper.find('[data-test="transaction-state-summary"]').exists()).toBe(false)
    await wrapper.setProps({ transaction: null })
    expect(wrapper.find('[data-test="close-transaction-details-button"]').exists()).toBe(false)
    expect(wrapper.text()).not.toContain('Approvals')
  })
})
