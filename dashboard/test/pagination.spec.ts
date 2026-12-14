import { reactive, ref } from 'vue'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { usePagination } from '~/composables/usePagination'

function routeWith(query: Record<string, string | string[]>) {
  const route = reactive({ query })
  vi.stubGlobal('useRoute', () => route)
  vi.stubGlobal('useRouter', () => ({
    replace: (location: typeof route) => { route.query = location.query }
  }))
  return route
}

describe('shareable table pagination', () => {
  afterEach(() => vi.unstubAllGlobals())

  it('restores the first page when a deep link contains invalid numbers or unsupported sizes', () => {
    const route = routeWith({ page: '-1', pageSize: '3' })
    const total = ref(0)
    const pager = usePagination(() => total.value)
    expect([pager.page.value, pager.pageSize.value, pager.rangeStart.value]).toEqual([1, 20, 0])
    route.query.page = ['2', '3']
    total.value = 50
    expect(pager.rangeStart.value).toBe(21)
    pager.page.value = 0
    expect(route.query).toEqual({ pageSize: '3' })
  })

  it('anchors the first visible item when resizing and preserves other tables and filters', () => {
    const route = routeWith({ ledgerPage: '2', search: 'fee', page: '4' })
    const pager = usePagination(() => 50, { key: 'ledger', defaultPageSize: 10, pageSizeOptions: [5, 10] })
    expect(pager.rangeStart.value).toBe(11)
    pager.pageSize.value = 5
    expect(route.query).toEqual({ ledgerPage: '3', ledgerSize: '5', search: 'fee', page: '4' })
    pager.reset()
    pager.pageSize.value = 10
    expect(route.query).toEqual({ search: 'fee', page: '4' })
    pager.page.value = 2
    expect(route.query.ledgerPage).toBe('2')
  })
})
