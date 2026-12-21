import { type AxiosAdapter, AxiosError, CanceledError } from 'axios'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const sentryMocks = vi.hoisted(() => ({
  captureException: vi.fn(),
  setTag: vi.fn(),
  withScope: vi.fn()
}))

vi.mock('@sentry/vue', () => sentryMocks)

import externalApiClient from '../external.axios'

describe('external Axios Safe authentication', () => {
  beforeEach(() => {
    vi.stubEnv('VITE_APP_SAFE_API_KEY', ' test-safe-key ')
    sentryMocks.captureException.mockClear()
    sentryMocks.setTag.mockClear()
    sentryMocks.withScope.mockImplementation((callback) => callback({ setTag: sentryMocks.setTag }))
  })
  afterEach(() => vi.unstubAllEnvs())

  it.each([
    ['https://api.safe.global/tx-service/pol/api/v1/safes/0xSafe/', 'Bearer test-safe-key'],
    ['https://safe-client.safe.global/v1/chains/137/', undefined],
    ['https://api.coingecko.com/api/v3/coins/polygon-ecosystem-token', undefined],
    ['https://api.safe.global/other-api/', undefined],
    ['https://api.safe.global.example/tx-service/pol/', undefined]
  ])('scopes the configured credential for %s', async (url, authorization) => {
    const adapter: AxiosAdapter = (config) => {
      expect(config.headers.get('Authorization')).toBe(authorization)
      return Promise.resolve({
        data: { address: '0xSafe' },
        status: 200,
        statusText: 'OK',
        headers: {},
        config
      })
    }
    const { data } = await externalApiClient.get(url, { adapter })
    expect(data).toEqual({ address: '0xSafe' })
  })

  it('allows public reads without a configured credential', async () => {
    vi.stubEnv('VITE_APP_SAFE_API_KEY', '')
    const adapter: AxiosAdapter = (config) => {
      expect(config.headers.has('Authorization')).toBe(false)
      return Promise.resolve({ data: {}, status: 200, statusText: 'OK', headers: {}, config })
    }
    await externalApiClient.get('https://api.safe.global/tx-service/pol/', { adapter })
  })

  it('redacts credentials while preserving the HTTP failure', async () => {
    let failure!: AxiosError
    const adapter: AxiosAdapter = (config) => {
      failure = new AxiosError('Too many requests', 'ERR_BAD_REQUEST', config, undefined, {
        data: {},
        status: 429,
        statusText: 'Too many requests',
        headers: {},
        config
      })
      return Promise.reject(failure)
    }
    await expect(
      externalApiClient.get('https://api.safe.global/tx-service/pol/', { adapter })
    ).rejects.toMatchObject({ response: { status: 429 } })
    expect(JSON.stringify(failure)).not.toContain('test-safe-key')
    expect(sentryMocks.captureException).toHaveBeenCalledTimes(1)
    expect(sentryMocks.setTag).toHaveBeenCalledWith('error.source', 'axios.external')
    expect(sentryMocks.setTag).toHaveBeenCalledWith('http.status_code', '429')
  })

  it('cancels an aborted request before sending it', async () => {
    const controller = new AbortController()
    controller.abort()
    const adapter = vi.fn()
    await expect(
      externalApiClient.get('https://api.safe.global/tx-service/pol/', {
        signal: controller.signal,
        adapter
      })
    ).rejects.toBeInstanceOf(CanceledError)
    expect(adapter).not.toHaveBeenCalled()
    expect(sentryMocks.captureException).not.toHaveBeenCalled()
  })

  it('does not capture expected client failures', async () => {
    const adapter: AxiosAdapter = (config) =>
      Promise.reject(
        new AxiosError('Not found', 'ERR_BAD_REQUEST', config, undefined, {
          data: {},
          status: 404,
          statusText: 'Not found',
          headers: {},
          config
        })
      )

    await expect(
      externalApiClient.get('https://safe-client.safe.global/v1/chains/137/', { adapter })
    ).rejects.toMatchObject({ response: { status: 404 } })
    expect(sentryMocks.captureException).not.toHaveBeenCalled()
  })
})
