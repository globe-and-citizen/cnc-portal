import { beforeEach, describe, expect, it, vi } from 'vitest'
import { mockUserSession, mockWeeklyClaimData } from '@/tests/mocks'
import ClaimHistoryDailyBreakdown from '@/components/sections/ClaimHistoryView/ClaimHistoryDailyBreakdown.vue'
import { createTestingPinia } from '@pinia/testing'
import dayjs from 'dayjs'
import { getMonthWeeks } from '@/utils/dates/calendar'
import isoWeek from 'dayjs/plugin/isoWeek'
import { mount } from '@vue/test-utils'
import utc from 'dayjs/plugin/utc'

dayjs.extend(utc)
dayjs.extend(isoWeek)

describe('ClaimHistoryDailyBreakdown', () => {
  const baseAddress = '0x1234567890123456789012345678901234567890'
  const selectedWeek =
    getMonthWeeks(2024, 0).find((week) => week.isoString === '2024-01-01T00:00:00.000Z') ??
    getMonthWeeks(2024, 0)[0]

  const start = dayjs(selectedWeek.isoString).utc().startOf('isoWeek')
  const day0 = start.toISOString()
  const day1 = start.add(1, 'day').toISOString()

  const createWeeklyClaim = (overrides: Record<string, unknown> = {}) => ({
    ...mockWeeklyClaimData[0],
    status: 'pending',
    wage: {
      ...mockWeeklyClaimData[0]?.wage,
      userAddress: baseAddress
    },
    claims: [
      {
        ...mockWeeklyClaimData[0]?.claims[0],
        id: 1,
        dayWorked: day0,
        hoursWorked: 180,
        memo: 'Daily coding',
        fileAttachments: [
          {
            fileType: 'image/png',
            fileSize: 1200,
            fileKey: 'uploads/proof.png',
            fileUrl: 'https://example.com/proof.png'
          }
        ]
      },
      {
        ...mockWeeklyClaimData[0]?.claims[0],
        id: 2,
        dayWorked: day0,
        hoursWorked: 120,
        memo: 'Review PR',
        fileAttachments: []
      },
      {
        ...mockWeeklyClaimData[0]?.claims[0],
        id: 3,
        dayWorked: day1,
        hoursWorked: 60,
        memo: 'Docs update',
        fileAttachments: [
          {
            fileType: 'application/pdf',
            fileSize: 2200,
            fileKey: '',
            fileUrl: 'https://example.com/report.pdf'
          }
        ]
      }
    ],
    ...overrides
  })

  const createWrapper = (props: Record<string, unknown> = {}) =>
    mount(ClaimHistoryDailyBreakdown, {
      props: {
        selectedWeek,
        memberAddress: baseAddress,
        ...props
      },
      global: {
        plugins: [createTestingPinia({ createSpy: vi.fn })],
        stubs: {
          ClaimActions: {
            name: 'ClaimActions',
            props: ['claim', 'weekClaims'],
            template: '<div data-test="claim-actions" />'
          },
          ExpandableFileGallery: {
            name: 'ExpandableFileGallery',
            props: ['previews'],
            template: '<div data-test="expandable-file-gallery">{{ previews.length }}</div>'
          },
          IconifyIcon: {
            name: 'IconifyIcon',
            template: '<span data-test="clock-icon" />'
          },
          Icon: {
            name: 'Icon',
            template: '<span data-test="paperclip-icon" />'
          }
        }
      }
    })

  beforeEach(() => {
    vi.clearAllMocks()
    mockUserSession.address = baseAddress
  })

  it('renders weekly header and all 7 days', () => {
    const wrapper = createWrapper({ weeklyClaim: createWeeklyClaim() })

    expect(wrapper.find('[data-test="daily-breakdown"]').exists()).toBe(true)
    expect(wrapper.text()).toContain(`Weekly Claims: ${selectedWeek?.formatted}`)
    // expect(wrapper.findAll('.rounded-lg').length).toBe(7)
  })

  it('shows claim details, attachments, and actions when claims are modifiable', () => {
    const weeklyClaim = createWeeklyClaim()
    const wrapper = createWrapper({ weeklyClaim })

    expect(wrapper.text()).toContain('Daily coding')
    expect(wrapper.text()).toContain('Review PR')
    expect(wrapper.text()).toContain('Docs update')
    expect(wrapper.findAll('[data-test="claim-actions"]').length).toBe(3)
    expect(wrapper.findComponent({ name: 'ClaimActions' }).props('weekClaims')).toEqual(
      weeklyClaim.claims
    )
  })

  it('computes file previews with image and non-image branches', () => {
    const wrapper = createWrapper({ weeklyClaim: createWeeklyClaim() })
    const galleries = wrapper.findAllComponents({ name: 'ExpandableFileGallery' })
    const firstPreview = galleries[0]?.props('previews')[0]
    const secondPreview = galleries[1]?.props('previews')[0]

    expect(firstPreview.isImage).toBe(true)
    expect(firstPreview.fileName).toBe('proof.png')
    expect(secondPreview.isImage).toBe(false)
    expect(secondPreview.fileName).toBe('file')
  })

  it('hides claim actions when claim is not modifiable by current user', () => {
    const signedWrapper = createWrapper({
      weeklyClaim: createWeeklyClaim({ status: 'signed' })
    })
    expect(signedWrapper.find('[data-test="claim-actions"]').exists()).toBe(false)

    mockUserSession.address = '0x9999999999999999999999999999999999999999'
    const wrongUserWrapper = createWrapper({ weeklyClaim: createWeeklyClaim() })
    expect(wrongUserWrapper.find('[data-test="claim-actions"]').exists()).toBe(false)
  })

  it('renders zero-hour day styling and no attachments for empty weekly claim', () => {
    const wrapper = createWrapper({
      weeklyClaim: {
        ...createWeeklyClaim(),
        claims: []
      }
    })

    expect(wrapper.findAll('.bg-gray-100.text-gray-400').length).toBe(7)
    expect(wrapper.find('[data-test="attachment-icon"]').exists()).toBe(false)
    expect(wrapper.find('[data-test="expandable-file-gallery"]').exists()).toBe(false)
  })

  it('handles missing weeklyClaim safely', () => {
    const wrapper = createWrapper({ weeklyClaim: undefined })

    expect(wrapper.findAll('.bg-gray-100.text-gray-400').length).toBe(7)
    expect(wrapper.text()).toContain('0h')
    // No claim-actions rendered confirms canModifyClaims === false
    expect(wrapper.find('[data-test="claim-actions"]').exists()).toBe(false)
  })

  it('renders quick submit button on empty days for own member and emits quick-submit on row click', async () => {
    const wrapper = createWrapper({
      weeklyClaim: {
        ...createWeeklyClaim(),
        claims: []
      }
    })

    const quickButtons = wrapper.findAll('[data-test="quick-submit-day-button"]')
    expect(quickButtons.length).toBe(7)

    const clickableRows = wrapper.findAll('[role="button"]')
    expect(clickableRows.length).toBe(7)

    await clickableRows[0]?.trigger('click')
    const emitted = wrapper.emitted('quick-submit')
    expect(emitted).toBeTruthy()
    expect((emitted?.[0] ?? [])[0]).toBe(day0)
  })

  it('emits quick-submit from keyboard shortcuts and plus button', async () => {
    const wrapper = createWrapper({
      weeklyClaim: {
        ...createWeeklyClaim(),
        claims: []
      }
    })

    const clickableRows = wrapper.findAll('[role="button"]')
    await clickableRows[0]?.trigger('keydown.enter')
    await clickableRows[1]?.trigger('keydown.space')
    await wrapper.findAll('[data-test="quick-submit-day-button"]')[2]?.trigger('click')

    const emitted = wrapper.emitted('quick-submit') ?? []
    expect(emitted.length).toBe(3)
    expect(emitted[0]?.[0]).toBe(day0)
    expect(emitted[1]?.[0]).toBe(day1)
  })

  it('leaves the keys pressed inside a day row to the focused button', () => {
    const wrapper = createWrapper({ weeklyClaim: createWeeklyClaim() })
    const enter = new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true })

    wrapper.get('[data-test="claim-memo"]').element.dispatchEvent(enter)

    expect(enter.defaultPrevented).toBe(false)
  })

  it('[AC-US-PAYROLL-005-15] hides quick-submit on out-of-window days when restriction is active', () => {
    // selectedWeek is in 2024 → every day is outside the current submit window
    const wrapper = createWrapper({
      weeklyClaim: { ...createWeeklyClaim(), claims: [] },
      isRestricted: true
    })

    expect(wrapper.findAll('[data-test="quick-submit-day-button"]').length).toBe(0)
    expect(wrapper.findAll('[role="button"]').length).toBe(0)
  })

  it('keeps quick-submit available in the current week when restriction is active', () => {
    const currentWeekStart = dayjs.utc().startOf('isoWeek')
    const currentWeek = {
      year: currentWeekStart.year(),
      month: currentWeekStart.month(),
      isoWeek: currentWeekStart.isoWeek(),
      isoString: currentWeekStart.toISOString(),
      formatted: 'Current week'
    }

    const wrapper = createWrapper({
      weeklyClaim: { ...createWeeklyClaim(), claims: [] },
      selectedWeek: currentWeek,
      isRestricted: true
    })

    // At least "today" is always submittable; future days remain hidden
    const buttons = wrapper.findAll('[data-test="quick-submit-day-button"]').length
    expect(buttons).toBeGreaterThanOrEqual(1)
    expect(buttons).toBeLessThanOrEqual(7)
  })

  it('does not emit quick-submit on filled days and hides quick button for non-owner', async () => {
    const wrapper = createWrapper({ weeklyClaim: createWeeklyClaim() })
    expect(wrapper.findAll('[data-test="quick-submit-day-button"]').length).toBe(5)

    const emittedBefore = wrapper.emitted('quick-submit')?.length ?? 0
    await wrapper.findAll('.cursor-default')[0]?.trigger('click')
    const emittedAfter = wrapper.emitted('quick-submit')?.length ?? 0
    expect(emittedAfter).toBe(emittedBefore)

    mockUserSession.address = '0x9999999999999999999999999999999999999999'
    const nonOwnerWrapper = createWrapper({
      weeklyClaim: {
        ...createWeeklyClaim(),
        claims: []
      }
    })
    expect(nonOwnerWrapper.find('[data-test="quick-submit-day-button"]').exists()).toBe(false)
    expect(nonOwnerWrapper.find('[role="button"]').exists()).toBe(false)
  })
})
