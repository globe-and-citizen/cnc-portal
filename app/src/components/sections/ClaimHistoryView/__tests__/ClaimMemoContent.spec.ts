import { afterEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import ClaimMemoContent from '../ClaimMemoContent.vue'

const MEMO = 'Reviewed the payment screen\nFixed two bugs\nWrote the tests\nCalled the client'

/** jsdom has no layout: give the text the height it would have once clamped to three lines. */
const mockTextHeight = (fullHeight: number, clampedHeight: number) => {
  vi.spyOn(HTMLElement.prototype, 'scrollHeight', 'get').mockReturnValue(fullHeight)
  vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockReturnValue(clampedHeight)
}

const render = async () => {
  const content = mount(ClaimMemoContent, { props: { memo: MEMO } })
  await flushPromises()
  return content
}

const toggleOf = (content: Awaited<ReturnType<typeof render>>) =>
  content.find('[data-test="claim-memo-toggle"]')

describe('ClaimMemoContent', () => {
  afterEach(() => vi.restoreAllMocks())

  it('shows a short memo without a toggle', async () => {
    mockTextHeight(40, 40)
    const content = await render()

    expect(content.get('[data-test="claim-memo"]').text()).toBe(MEMO)
    expect(toggleOf(content).exists()).toBe(false)
  })

  it('[AC-US-PAYROLL-012-14] unfolds and folds a memo longer than three lines', async () => {
    mockTextHeight(80, 60)
    const content = await render()
    expect(toggleOf(content).text()).toBe('Read more')
    expect(toggleOf(content).attributes('aria-expanded')).toBe('false')

    await toggleOf(content).trigger('click')
    expect(toggleOf(content).text()).toBe('Show less')
    expect(toggleOf(content).attributes('aria-expanded')).toBe('true')

    await toggleOf(content).trigger('click')
    expect(toggleOf(content).text()).toBe('Read more')
  })

  it('drops the toggle when an edit makes the unfolded memo short', async () => {
    mockTextHeight(80, 60)
    const content = await render()
    await toggleOf(content).trigger('click')

    mockTextHeight(20, 20)
    await content.setProps({ memo: 'Short' })
    await flushPromises()

    expect(toggleOf(content).exists()).toBe(false)
  })
})
