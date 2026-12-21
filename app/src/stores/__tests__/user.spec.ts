import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

vi.unmock('@/composables/useSession')
import { queryClient } from '@/queries/queryClient'
import { useSession } from '@/composables/useSession'

describe('shared session', () => {
  const address = '0x123456789'
  beforeEach(() => {
    useSession().clearSession()
    localStorage.clear()
  })
  afterEach(() => {
    useSession().clearSession()
    vi.useRealTimers()
  })

  it('shares state and requires confirmation for the exact token', () => {
    const session = useSession()
    session.setAddress(address)
    session.setSessionToken('stored-token')
    expect(useSession().isAuth).toBe(false)
    expect(session.confirmSession('different-token')).toBe(false)
    expect(session.confirmSession('stored-token')).toBe(true)
    expect(useSession().isAuth).toBe(true)
    session.setSessionToken('new-token')
    expect(session.isAuth).toBe(false)
  })

  it('clears the session when the confirmed JWT expires', () => {
    vi.useFakeTimers()
    const exp = Math.floor(Date.now() / 1000) + 60
    const token = `header.${btoa(JSON.stringify({ exp })).replace(/=+$/, '')}.signature`
    const session = useSession()
    session.setAddress(address)
    session.setSessionToken(token)
    expect(session.confirmSession(token)).toBe(true)
    vi.advanceTimersByTime(exp * 1000 - Date.now())
    expect(session.isAuth).toBe(false)
    expect(localStorage.getItem('authToken')).toBeNull()
    expect(session.address).toBe('')
  })

  it('invalidates verification when the address changes', () => {
    const session = useSession()
    session.setAddress(address)
    session.setSessionToken('stored-token')
    expect(session.confirmSession('stored-token')).toBe(true)
    session.setAddress('0x987654321')
    expect(session.isAuth).toBe(false)
  })

  it('removes cached data when a session token changes', () => {
    const session = useSession()
    session.setSessionToken('old-token')
    queryClient.setQueryData(['private-data'], { owner: 'old-user' })
    session.setSessionToken('new-token')
    expect(queryClient.getQueryData(['private-data'])).toBeUndefined()
  })

  it('invalidates a confirmed session when another tab changes its token', () => {
    const session = useSession()
    session.setAddress(address)
    session.setSessionToken('old-token')
    expect(session.confirmSession('old-token')).toBe(true)
    localStorage.setItem('authToken', 'new-token')
    window.dispatchEvent(
      new StorageEvent('storage', {
        key: 'authToken',
        newValue: 'new-token',
        oldValue: 'old-token',
        storageArea: localStorage
      })
    )
    expect(session.token).toBe('new-token')
    expect(session.isAuth).toBe(false)
  })
})
