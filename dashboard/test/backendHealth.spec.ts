import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises } from '@vue/test-utils'
import { useBackendHealth, useBackendWake } from '~/composables/useBackendWake'

type Options = { queryFn: () => Promise<unknown>, queryKey: string[], retry: number, staleTime: number }
let options: Options
const get = vi.fn()
const refetch = vi.fn()
vi.mock('@tanstack/vue-query', () => ({
  useQuery: (config: Options) => {
    options = config
    return { refetch }
  }
}))

beforeEach(() => {
  vi.stubGlobal('useRuntimeConfig', () => ({ public: { backendUrl: '/backend' } }))
  vi.stubGlobal('fetch', get.mockReset())
  refetch.mockReset()
})
afterEach(() => {
  vi.useRealTimers()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

describe('backend health', () => {
  it('loads the health endpoint and clears the request timeout on success and failure', async () => {
    vi.useFakeTimers()
    useBackendHealth()
    const healthy = { success: true, status: 'ok' }
    get.mockResolvedValueOnce(Response.json(healthy)).mockResolvedValueOnce(new Response(null, { status: 503 }))
    await expect(options.queryFn()).resolves.toEqual(healthy)
    expect(get).toHaveBeenCalledWith(
      '/backend/api/health',
      expect.objectContaining({ method: 'GET', signal: expect.any(AbortSignal) })
    )
    await expect(options.queryFn()).rejects.toThrow('Health check failed')
    expect(vi.getTimerCount()).toBe(0)
    expect(options).toMatchObject({ queryKey: ['backend-health'], retry: 2, staleTime: 180000 })
  })

  it('aborts a stalled request after five seconds', async () => {
    vi.useFakeTimers()
    useBackendHealth()
    get.mockImplementation(
      (_url, { signal }: { signal: AbortSignal }) =>
        new Promise((_resolve, reject) => {
          signal.addEventListener('abort', () => reject(signal.reason))
        })
    )
    const check = expect(options.queryFn()).rejects.toMatchObject({ name: 'AbortError' })
    await vi.advanceTimersByTimeAsync(5000)
    await check
    expect(vi.getTimerCount()).toBe(0)
  })

  it('starts the background check on mount and handles an unavailable service', async () => {
    let mountPage!: () => void
    const log = vi.spyOn(console, 'debug').mockImplementation(() => {})
    vi.stubGlobal('onMounted', (callback: () => void) => {
      mountPage = callback
    })
    const failure = new Error('Service unavailable')
    refetch.mockRejectedValue(failure)
    useBackendWake()
    expect(refetch).not.toHaveBeenCalled()
    mountPage()
    await flushPromises()
    expect(refetch).toHaveBeenCalledOnce()
    expect(log).toHaveBeenCalledWith(expect.any(String), failure)
  })
})
