import { beforeEach, describe, expect, it } from 'vitest'
import { mockTeamData, mockUserSession, renderWithProviders } from '@/tests/mocks'
import LedgerMemoCell from '../LedgerMemoCell.vue'

const MEMO = 'Figma seats, invoice #142\nRenewed until the redesign ships'
const OTHER_MEMBER = '0x3333333333333333333333333333333333333333'

const render = () => renderWithProviders(LedgerMemoCell, { props: { memo: MEMO } })

describe('LedgerMemoCell', () => {
  beforeEach(() => {
    mockUserSession.address = OTHER_MEMBER
  })

  it('[AC-US-ACCT-011-08] opens the whole memo from its one-line preview, for any member', () => {
    const cell = render()

    expect(cell.get('button[data-test="ledger-memo"]').text()).toContain('Figma seats')
    expect(cell.get('[data-test="ledger-memo-full"]').text()).toBe(MEMO)
  })

  it('[AC-US-ACCT-011-04] offers no way to change the memo, even to the owner', () => {
    mockUserSession.address = mockTeamData.ownerAddress!
    const cell = render()

    expect(cell.find('textarea').exists()).toBe(false)
    expect(cell.findAll('button')).toHaveLength(1)
  })
})
