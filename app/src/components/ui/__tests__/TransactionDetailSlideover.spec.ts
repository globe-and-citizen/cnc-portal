import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import type { TransactionHistoryItemRow } from '@/types/transaction-history'
import { defineComponent } from 'vue'
import { mockWagmiCore } from '@/tests/mocks'

const rpc = { getTransactionReceipt: vi.fn(), getTransaction: vi.fn() }

vi.mock('@nuxt/ui/components/Badge.vue', () => ({
  default: {
    name: 'UBadge',
    props: ['color', 'variant'],
    template: '<span data-test="u-badge"><slot /></span>'
  }
}))

vi.mock('@nuxt/ui/components/Divider.vue', () => ({
  default: {
    name: 'UDivider',
    template: '<hr data-test="u-divider" />'
  }
}))

vi.mock('@nuxt/ui/components/Slideover.vue', () => ({
  default: {
    name: 'USlideover',
    props: ['open', 'title'],
    template: '<div data-test="u-slideover"><slot name="body" /><slot name="footer" /></div>'
  }
}))

vi.mock('@nuxt/ui/components/Card.vue', () => ({
  default: {
    name: 'UCard',
    template: '<div data-test="u-card"><slot /></div>'
  }
}))

import TransactionDetailSlideover from '../TransactionDetailSlideover.vue'

const AddressTooltipStub = defineComponent({
  name: 'AddressTooltip',
  props: {
    address: { type: String, required: true },
    slice: { type: Boolean, required: false },
    type: { type: String, required: false }
  },
  template: '<span data-test="address-tooltip">{{ address }}</span>'
})

const UserIdentityStub = defineComponent({
  name: 'UserIdentity',
  props: {
    user: { type: Object, required: false }
  },
  template: '<span data-test="user-component-stub">{{ user?.address }}</span>'
})

const BASE_TRANSACTION: TransactionHistoryItemRow = {
  txHash: '0xaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa',
  date: '2026-01-10T10:00:00.000Z',
  from: '0x1111111111111111111111111111111111111111',
  to: '0x2222222222222222222222222222222222222222',
  amount: '10',
  amountUSD: 0,
  amountLocal: 1250,
  tokenAddress: '0x3333333333333333333333333333333333333333',
  token: 'USDC',
  type: 'transfer'
}

const mountComponent = (overrides: Partial<TransactionHistoryItemRow> = {}, open = true) =>
  mount(TransactionDetailSlideover, {
    props: {
      transaction: { ...BASE_TRANSACTION, ...overrides },
      open
    },
    global: {
      stubs: {
        AddressTooltip: AddressTooltipStub,
        UserIdentity: UserIdentityStub
      }
    }
  })

describe('[US-PAYGATE-004] TransactionDetailSlideover', () => {
  it('displays the friendly type label in the event badge', () => {
    const wrapper = mountComponent({ type: 'tokenTransfer' })

    expect(wrapper.text()).toContain('Token transfer')
    expect(wrapper.text()).not.toContain('tokenTransfer')
  })

  it('shows Token row and Amount row when event has a token', () => {
    const wrapper = mountComponent({ type: 'tokenTransfer', token: 'USDC', amount: '25' })

    expect(wrapper.text()).toContain('Token')
    expect(wrapper.text()).toContain('USDC')
    expect(wrapper.text()).toContain('Amount')
  })

  it('shows From/To user components when event has no token', () => {
    const wrapper = mountComponent({
      type: 'approvalActivated',
      token: '-',
      amount: '0'
    })

    const userStubs = wrapper.findAll('[data-test="user-component-stub"]')
    expect(userStubs.length).toBeGreaterThanOrEqual(1)
  })

  it('hides Amount row when amount is zero', () => {
    const wrapper = mountComponent({ type: 'safeDepositsEnabled', token: '-', amount: '0' })

    expect(wrapper.text()).not.toContain('Amount')
  })

  it('shows Amount row when token is dash but amount is positive', () => {
    const wrapper = mountComponent({ type: 'safeMultiplierUpdated', token: '-', amount: '2.5' })

    expect(wrapper.text()).toContain('Amount')
  })

  it('shows summary section when transaction has a summary', () => {
    const wrapper = mountComponent({ type: 'tokenDeposit', amount: '10', token: 'USDC' })

    expect(wrapper.text()).toContain('Summary')
    expect(wrapper.text()).toContain('Token deposit')
  })

  it('does not show To row for tokenSupportAdded when to equals tokenAddress', () => {
    const tokenAddr = '0x3333333333333333333333333333333333333333'
    const wrapper = mountComponent({
      type: 'tokenSupportAdded',
      token: 'USDC',
      tokenAddress: tokenAddr,
      to: tokenAddr,
      amount: '0'
    })

    expect(wrapper.text()).toContain('Token')
    // address should appear only once (in Token row), not twice (which would indicate a To row)
    const addressOccurrences = (wrapper.text().match(new RegExp(tokenAddr.slice(0, 10), 'g')) ?? [])
      .length
    expect(addressOccurrences).toBe(1)
  })

  it('shows friendly label for config events like safeDepositsEnabled', () => {
    const wrapper = mountComponent({ type: 'safeDepositsEnabled', token: '-', amount: '0' })

    expect(wrapper.text()).toContain('Safe deposits enabled')
    expect(wrapper.text()).not.toContain('safeDepositsEnabled')
  })

  it('shows the tx hash in the transaction section', () => {
    const wrapper = mountComponent()

    expect(wrapper.text()).toContain('Tx hash')
    expect(wrapper.text()).toContain(BASE_TRANSACTION.txHash)
  })

  it('shows the timestamp in the transaction section', () => {
    const wrapper = mountComponent()

    expect(wrapper.text()).toContain('Timestamp')
  })
})

describe('on-chain transaction details', () => {
  beforeEach(() => {
    mockWagmiCore.getPublicClient.mockReturnValue(rpc)
  })
  afterEach(() => {
    rpc.getTransaction.mockReset()
    rpc.getTransactionReceipt.mockReset()
    vi.unstubAllGlobals()
    vi.useRealTimers()
  })

  it('decodes the transfer into named inputs, shows the receipt and copies exactly the submitted calldata', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
    const recipient = '0x2222222222222222222222222222222222222222'
    const { encodeFunctionData, erc20Abi } = await vi.importActual<typeof import('viem')>('viem')
    const input = encodeFunctionData({
      abi: erc20Abi,
      functionName: 'transfer',
      args: [recipient, 42n]
    })
    rpc.getTransactionReceipt.mockResolvedValue({
      status: 'success',
      blockNumber: 24n,
      gasUsed: 900n
    })
    rpc.getTransaction.mockResolvedValue({ from: recipient, to: BASE_TRANSACTION.from, input })
    const writeText = vi.fn().mockResolvedValue(undefined)
    vi.stubGlobal('navigator', Object.create(navigator, { clipboard: { value: { writeText } } }))
    const wrapper = mountComponent()
    expect(wrapper.text()).toContain('Loading on-chain data')
    await flushPromises()
    expect(rpc.getTransaction).toHaveBeenCalledWith({ hash: BASE_TRANSACTION.txHash })
    expect(wrapper.text()).toContain('Decoded Inputs')
    expect(wrapper.text()).toContain('transfer(…)')
    expect(wrapper.text()).toContain('42')
    expect(wrapper.text()).toContain('Success')
    expect(wrapper.text()).toContain('Initiator')
    expect(wrapper.text()).toContain('900')
    const button = (name: string) => wrapper.findAll('button').find((b) => b.text() === name)!
    await button('Copy raw calldata').trigger('click')
    expect(writeText).toHaveBeenCalledWith(input)
    expect(button('Copied!')).toBeDefined()
    await vi.advanceTimersByTimeAsync(2000)
    expect(button('Copy raw calldata')).toBeDefined()
    await button('Close').trigger('click')
    expect(wrapper.emitted('update:open')).toEqual([[false]])
    wrapper.unmount()
  })

  it('keeps grouped events and reverted receipts visible when input cannot be decoded', async () => {
    rpc.getTransactionReceipt.mockResolvedValue({
      status: 'reverted',
      blockNumber: 15n,
      gasUsed: 7n
    })
    rpc.getTransaction.mockResolvedValue({ to: BASE_TRANSACTION.from, input: '0xab' })
    const group = {
      ...BASE_TRANSACTION,
      subRows: [{ ...BASE_TRANSACTION, token: '-', amount: 0, from: '', to: '' }]
    }
    const wrapper = mountComponent(group)
    await flushPromises()
    expect(wrapper.text()).toContain('Events · 2')
    expect(wrapper.text()).toContain('Reverted')
    expect(wrapper.text()).not.toContain('Decoded Inputs')
    expect(wrapper.text()).not.toContain('Initiator')
    await wrapper.setProps({ transaction: { ...BASE_TRANSACTION, txHash: 'another' } })
    await flushPromises()
    expect(rpc.getTransaction).toHaveBeenLastCalledWith({ hash: 'another' })
    wrapper.unmount()
  })

  it('shows the event details after a failed lookup and skips lookups for an empty hash', async () => {
    rpc.getTransactionReceipt.mockRejectedValue(new Error('Provider unavailable'))
    rpc.getTransaction.mockResolvedValue({})
    const wrapper = mountComponent({ txHash: '' })
    expect(rpc.getTransaction).not.toHaveBeenCalled()
    await wrapper.setProps({ transaction: BASE_TRANSACTION })
    await flushPromises()
    expect(wrapper.text()).toContain('Events · 1')
    expect(wrapper.text()).not.toContain('Gas used')
    expect(wrapper.text()).not.toContain('Loading on-chain data')
    expect(
      wrapper.findAll('button').find((b) => b.text() === 'Copy raw calldata')?.element.disabled
    ).toBe(true)
    wrapper.unmount()
  })
})
