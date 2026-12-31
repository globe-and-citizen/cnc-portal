import { describe, expect, it } from 'vitest'
import MemoField from '../MemoField.vue'
import { renderWithProviders } from '@/tests/mocks'

const render = (props: { modelValue: string; help?: string }) =>
  renderWithProviders(MemoField, { props })

describe('MemoField', () => {
  it('tells the member the memo is visible in Accounting and stored off-chain', () => {
    const field = render({ modelValue: '' })

    expect(field.text()).toContain('Memo (optional)')
    expect(field.text()).toContain(
      'Shown on this transaction in Accounting to team members. Saved by the portal, not on the blockchain.'
    )
  })

  it('shows the help given for the operation instead of the default', () => {
    const field = render({
      modelValue: '',
      help: 'Explains this approval to team members. Not shown in Accounting.'
    })

    expect(field.text()).toContain('Not shown in Accounting.')
    expect(field.text()).not.toContain('not on the blockchain')
  })

  it('stops the typing at 500 characters without showing a counter', () => {
    const field = render({ modelValue: 'Figma seat' })

    expect(field.text()).not.toContain('/ 500')
    expect(field.get('textarea[data-test="memo-input"]').attributes('maxlength')).toBe('500')
  })

  it('emits the memo as the member types it', async () => {
    const field = render({ modelValue: '' })

    await field.get('textarea[data-test="memo-input"]').setValue('Invoice #142')

    expect(field.emitted('update:modelValue')?.at(-1)).toEqual(['Invoice #142'])
  })
})
