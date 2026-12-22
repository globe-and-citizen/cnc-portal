import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

vi.unmock('@/composables/useUserSession')
import { queryClient } from '@/queries/queryClient'
import { useUserSession } from '@/composables/useUserSession'

describe('shared session', () => {
  const address = '0x123456789'
  beforeEach(() => {
    useUserSession().clearSession()
    localStorage.clear()
  })
  afterEach(() => {
    useUserSession().clearSession()
    vi.useRealTimers()
  })

  it('shares state and requires confirmation for the exact token', () => {
    const userSession = useUserSession()
    userSession.setAddress(address)
    expect(localStorage.getItem('userAddress')).toBe(address)
    userSession.setSessionToken('stored-token')
    expect(useUserSession().isAuth).toBe(false)
    expect(userSession.confirmSession('different-token')).toBe(false)
    expect(userSession.confirmSession('stored-token')).toBe(true)
    expect(useUserSession().isAuth).toBe(true)
    userSession.setSessionToken('new-token')
    expect(userSession.isAuth).toBe(false)
  })

  it('clears the session when the confirmed JWT expires', () => {
    vi.useFakeTimers()
    const exp = Math.floor(Date.now() / 1000) + 60
    const token = `header.${btoa(JSON.stringify({ exp })).replace(/=+$/, '')}.signature`
    const userSession = useUserSession()
    userSession.setAddress(address)
    userSession.setSessionToken(token)
    expect(userSession.confirmSession(token)).toBe(true)
    vi.advanceTimersByTime(exp * 1000 - Date.now())
    expect(userSession.isAuth).toBe(false)
    expect(localStorage.getItem('authToken')).toBeNull()
    expect(userSession.address).toBe('')
  })

  it('invalidates verification when the address changes', () => {
    const userSession = useUserSession()
    userSession.setAddress(address)
    userSession.setSessionToken('stored-token')
    expect(userSession.confirmSession('stored-token')).toBe(true)
    userSession.setAddress('0x987654321')
    expect(userSession.isAuth).toBe(false)
  })

  it('removes cached data when a session token changes', () => {
    const userSession = useUserSession()
    userSession.setSessionToken('old-token')
    queryClient.setQueryData(['private-data'], { owner: 'old-user' })
    userSession.setSessionToken('new-token')
    expect(queryClient.getQueryData(['private-data'])).toBeUndefined()
  })

  it('invalidates a confirmed session when another tab changes its token', () => {
    const userSession = useUserSession()
    userSession.setAddress(address)
    userSession.setSessionToken('old-token')
    expect(userSession.confirmSession('old-token')).toBe(true)
    localStorage.setItem('authToken', 'new-token')
    window.dispatchEvent(
      new StorageEvent('storage', {
        key: 'authToken',
        newValue: 'new-token',
        oldValue: 'old-token',
        storageArea: localStorage
      })
    )
    expect(userSession.token).toBe('new-token')
    expect(userSession.isAuth).toBe(false)
  })
})
