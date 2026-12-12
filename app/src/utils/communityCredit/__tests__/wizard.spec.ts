import {
  type CreditCallTermsSchemaContext,
  createCreditCallTermsSchema
} from '@/types/communityCredit.schemas'
import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  buildCreditOfferingForm,
  createDefaultCreditCallForm,
  creditCallDeadlineContext
} from '@/utils/communityCredit/wizard'

afterEach(() => {
  vi.useRealTimers()
})

function at(iso: string) {
  vi.useFakeTimers()
  vi.setSystemTime(new Date(iso))
}

describe('createDefaultCreditCallForm', () => {
  // The issuer must pick the subscription deadline consciously, so a new form has no
  // date — and therefore can never ship a stale default date either.
  it('leaves the subscription deadline date empty and pre-fills only the time', () => {
    const form = createDefaultCreditCallForm()

    expect(form.deadline).toBe('')
    expect(form.deadlineTime).toBe('23:59')
  })

  it('blocks the Terms step until a deadline date is picked', () => {
    at('2026-08-01T00:00:00Z')

    const form = createDefaultCreditCallForm()
    const context: CreditCallTermsSchemaContext = creditCallDeadlineContext()
    const result = createCreditCallTermsSchema(context).safeParse({
      rate: form.rate,
      deadline: form.deadline,
      deadlineTime: form.deadlineTime,
      period: form.period
    })

    expect(result.success).toBe(false)
    expect(result.error?.issues.map((issue) => issue.message)).toContain(
      'Subscription deadline is required'
    )
  })
})

describe('credit offer draft conversion', () => {
  it('retains whitelist access, cap and fractional rates when converting the wizard values', () => {
    const form = {
      ...createDefaultCreditCallForm(),
      name: ' Credit ',
      desc: ' Terms ',
      access: 'restricted' as const,
      capOn: true,
      cap: '12.5',
      rate: '2.75'
    }
    expect(buildCreditOfferingForm(form)).toMatchObject({
      title: 'Credit',
      purpose: 'Terms',
      principal: 25000,
      rate: 2.75,
      cap: 12.5,
      capOn: true,
      access: 'whitelist'
    })
  })
  it('represents empty numeric fields as zero on an unrestricted draft', () => {
    const form = { ...createDefaultCreditCallForm(), target: '', rate: '', cap: '' }
    expect(buildCreditOfferingForm(form)).toMatchObject({
      principal: 0,
      rate: 0,
      cap: 0,
      access: 'general'
    })
  })
})
