import { beforeEach, describe, expect, it, vi } from 'vitest'
import apiClient from '@/lib/axios'
import { flushPromises } from '@vue/test-utils'
import { mockUserSession } from '@/tests/mocks'

vi.mock('@/views/LoginView.vue', () => ({
  default: { template: '<div>Login</div>' }
}))

vi.mock('@/views/team/[id]/ShowIndex.vue', () => ({
  default: { template: '<div>Team</div>' }
}))

describe('Restoring a saved session', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mockUserSession.isAuth = false
  })

  it('[AC-US-AUTH-001-08] waits for verification before entering a protected route', async () => {
    vi.resetModules()
    const { default: startupRouter } = await import('@/router/index')
    const verification = Promise.withResolvers<{ data: object }>()
    vi.mocked(apiClient.get).mockReturnValueOnce(verification.promise)
    mockUserSession.token = 'saved-token'
    mockUserSession.confirmSession.mockImplementationOnce(() => {
      mockUserSession.isAuth = true
      return true
    })

    const navigation = startupRouter.push('/teams/123')
    await flushPromises()

    expect(apiClient.get).toHaveBeenCalledWith(
      'auth/token',
      expect.objectContaining({ headers: { Authorization: 'Bearer saved-token' } })
    )
    expect(startupRouter.currentRoute.value.matched).toHaveLength(0)
    expect(mockUserSession.confirmSession).not.toHaveBeenCalled()

    verification.resolve({ data: {} })
    await navigation
    expect(mockUserSession.confirmSession).toHaveBeenCalledWith('saved-token')
    expect(startupRouter.currentRoute.value.name).toBe('show-team')
  })

  it('redirects to sign-in after verification fails and leaves the saved token available', async () => {
    vi.resetModules()
    const { default: startupRouter } = await import('@/router/index')
    mockUserSession.token = 'saved-token'
    vi.mocked(apiClient.get).mockRejectedValueOnce(new Error('Verification unavailable'))

    await startupRouter.push('/teams/123')

    expect(startupRouter.currentRoute.value.name).toBe('login')
    expect(mockUserSession.confirmSession).not.toHaveBeenCalled()
    expect(mockUserSession.clearSession).not.toHaveBeenCalled()
  })
})
