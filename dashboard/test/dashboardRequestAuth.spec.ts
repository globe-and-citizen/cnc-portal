import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { FetchOptions } from 'ofetch'

const store = vi.hoisted(() => ({ token: vi.fn(), clear: vi.fn(), getStore: vi.fn() }))
vi.mock('~/stores/useAuthStore', () => ({ useAuthStore: store.getStore }))
type Options = { headers?: HeadersInit }
type Hooks = {
  baseURL: string
  credentials: FetchOptions['credentials']
  onRequest: (context: { options: Options }) => void
  onResponseError: (context: { response: { status: number, url: string } }) => void
}
const request = vi.fn()
let hooks: Hooks
beforeEach(async () => {
  vi.resetModules()
  vi.clearAllMocks()
  localStorage.clear()
  store.getStore.mockReturnValue({ getToken: store.token, clearAuth: store.clear })
  vi.stubGlobal('useRuntimeConfig', () => ({ public: { backendUrl: 'https://data.invalid' } }))
  vi.stubGlobal('$fetch', { create: (options: Hooks) => {
    hooks = options
    return request
  } })
  await import('~/lib/fetch')
})
afterEach(() => {
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

describe('dashboard API session hooks', () => {
  it('posts the signed message and validates the supplied token', async () => {
    const { authenticateWithSiwe, validateToken } = await import('~/api/auth')
    request.mockResolvedValueOnce({ accessToken: 'issued' }).mockResolvedValueOnce({ valid: true })
    await expect(authenticateWithSiwe('signed message', 'example signature')).resolves.toEqual({ accessToken: 'issued' })
    expect(request).toHaveBeenCalledWith('/auth/siwe', { method: 'POST', body: { message: 'signed message', signature: 'example signature' } })
    await expect(validateToken('issued')).resolves.toEqual({ valid: true })
    expect(request).toHaveBeenCalledWith('/auth/token', { headers: { Authorization: 'Bearer issued' } })
  })

  it('preserves existing headers and credentials when adding the current session', () => {
    store.token.mockReturnValue('session')
    const options: Options = { headers: { Accept: 'application/json' } }
    hooks.onRequest({ options })
    expect(hooks.baseURL).toBe('https://data.invalid/api')
    expect(hooks.credentials).toBe('include')
    expect(new Headers(options.headers).get('accept')).toBe('application/json')
    expect(new Headers(options.headers).get('authorization')).toBe('Bearer session')
    hooks.onResponseError({ response: { status: 401, url: '/' } })
    expect(store.clear).toHaveBeenCalledOnce()
  })

  it('uses saved credentials while the store is unavailable and clears them after rejection', () => {
    store.getStore.mockImplementation(() => {
      throw new Error('not ready')
    })
    localStorage.setItem('dashboard-auth-token', 'saved')
    localStorage.setItem('dashboard-auth-address', 'wallet')
    const options: Options = {}
    hooks.onRequest({ options })
    expect(new Headers(options.headers).get('authorization')).toBe('Bearer saved')
    hooks.onResponseError({ response: { status: 401, url: '/' } })
    expect(localStorage.getItem('dashboard-auth-token')).toBeNull()
    expect(localStorage.getItem('dashboard-auth-address')).toBeNull()
    const next: Options = {}
    hooks.onRequest({ options: next })
    expect(next.headers).toBeUndefined()
  })

  it('handles authentication failures without browser storage during server rendering', () => {
    store.getStore.mockImplementation(() => {
      throw new Error('not ready')
    })
    vi.stubGlobal('localStorage', undefined)
    const options: Options = {}
    hooks.onRequest({ options })
    hooks.onResponseError({ response: { status: 401, url: '/' } })
    expect(options.headers).toBeUndefined()
  })

  it.each([400, 403, 404, 429, 503])('keeps the session for HTTP %i', (status) => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    const logError = vi.spyOn(console, 'error').mockImplementation(() => {})
    hooks.onResponseError({ response: { status, url: '/resource' } })
    expect(store.clear).not.toHaveBeenCalled()
    if (status === 503) expect(logError).toHaveBeenCalledWith(expect.any(String), { status, url: '/resource' })
    else if (status === 429) expect(warn).not.toHaveBeenCalled()
    else expect(warn).toHaveBeenCalledWith(expect.any(String), { status, url: '/resource' })
  })
})
