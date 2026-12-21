import { AxiosError, AxiosHeaders } from 'axios'
import { SwitchChainError, UserRejectedRequestError } from 'viem'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { flushPromises } from '@vue/test-utils'

vi.unmock('@/composables/useUserSession')

vi.mock('@/router', () => ({
  default: { push: vi.fn() }
}))
vi.mock('@/api/user.api', () => ({
  getUserNonce: vi.fn(),
  getUser: vi.fn()
}))
vi.mock('@/api/auth.api', () => ({
  siweAuth: vi.fn()
}))
import * as authApi from '@/api/auth.api'
import * as userApi from '@/api/user.api'
import * as wagmiCore from '@wagmi/core'
import {
  ChainSwitchRejectedError,
  SignatureRejectedError,
  WalletConnectRejectedError,
  useSiweMutation
} from '@/composables/useSiwe'
import { mockLog, smartUseMutation, useMutationFn } from '@/tests/mocks'
import { mockToast } from '@/tests/mocks/store.mock'
import router from '@/router'
import { useUserSession } from '@/composables/useUserSession'

const mockRouterPush = vi.mocked(router.push)
const ADDRESS = '0x1234567890123456789012345678901234567890'

const makeAxiosError = (url: string, status?: number) => {
  const err = new AxiosError('boom')
  err.config = { url, headers: new AxiosHeaders({ Authorization: 'Bearer jwt.token' }) }
  if (status !== undefined) {
    err.response = { status } as AxiosError['response']
  }
  return err
}

const connectedReturn = {
  address: ADDRESS,
  addresses: [ADDRESS],
  chain: undefined,
  chainId: 1,
  connector: {} as never,
  isConnected: true,
  isConnecting: false,
  isDisconnected: false,
  isReconnecting: false,
  status: 'connected'
} as unknown as ReturnType<typeof wagmiCore.getConnection>

const disconnectedReturn = {
  address: undefined,
  addresses: undefined,
  chain: undefined,
  chainId: undefined,
  connector: undefined,
  isConnected: false,
  isConnecting: false,
  isDisconnected: true,
  isReconnecting: false,
  status: 'disconnected'
} as unknown as ReturnType<typeof wagmiCore.getConnection>

describe('useSiweMutation', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    useUserSession().clearSession()
    useMutationFn.mockImplementation(smartUseMutation)
    mockRouterPush.mockResolvedValue(undefined)
    vi.mocked(wagmiCore.getConnection).mockReturnValue(connectedReturn)
    vi.mocked(wagmiCore.connect).mockResolvedValue(undefined as never)
    vi.mocked(wagmiCore.switchChain).mockResolvedValue(undefined as never)
    vi.mocked(wagmiCore.signMessage).mockResolvedValue('0xsignature')
    vi.mocked(userApi.getUserNonce).mockResolvedValue({ nonce: 'abcdef1234567890' })
    vi.mocked(authApi.siweAuth).mockResolvedValue({ accessToken: 'jwt.token' })
    vi.mocked(userApi.getUser).mockResolvedValue({
      address: ADDRESS,
      name: 'Alice',
      nonce: 'abcdef1234567890',
      imageUrl: 'https://example.com/a.png'
    })
  })

  afterEach(() => {
    localStorage.removeItem('authToken')
    vi.clearAllMocks()
  })

  it('[AC-US-AUTH-001-01] runs the full SIWE flow and redirects on success', async () => {
    const { mutateAsync } = useSiweMutation()
    await mutateAsync()
    await flushPromises()

    expect(wagmiCore.connect).not.toHaveBeenCalled() // already connected
    expect(wagmiCore.switchChain).toHaveBeenCalled()
    expect(userApi.getUserNonce).toHaveBeenCalledWith(ADDRESS)
    expect(wagmiCore.signMessage).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({ message: expect.stringContaining('Sign in with Ethereum') })
    )
    expect(authApi.siweAuth).toHaveBeenCalledWith({
      message: expect.any(String),
      signature: '0xsignature'
    })
    expect(userApi.getUser).toHaveBeenCalledWith(ADDRESS, 'jwt.token')
    expect(mockRouterPush).toHaveBeenCalledWith('/teams')
  })

  it('keeps the confirmed session when navigation fails', async () => {
    const error = new Error('Navigation failed')
    mockRouterPush.mockRejectedValueOnce(error)
    const { mutateAsync } = useSiweMutation()

    await mutateAsync()
    await flushPromises()

    expect(localStorage.getItem('authToken')).toBe('jwt.token')
    expect(mockLog.error).toHaveBeenCalledWith('Failed to navigate after sign-in', error)
  })

  it('[AC-US-AUTH-001-04] binds the wallet address, nonce, chain, domain, URI and version', async () => {
    const { mutateAsync } = useSiweMutation()
    await mutateAsync()
    await flushPromises()

    const authRequest = vi.mocked(authApi.siweAuth).mock.calls[0]?.[0]
    expect(authRequest?.message).toContain(ADDRESS)
    expect(authRequest?.message).toContain(window.location.host)
    expect(authRequest?.message).toContain(`URI: ${window.location.origin}`)
    expect(authRequest?.message).toContain('Version: 1')
    expect(authRequest?.message).toContain('Chain ID: 1')
    expect(authRequest?.message).toContain('Nonce: abcdef1234567890')
  })

  it('[AC-US-AUTH-001-03] calls connect first when the wallet is not yet connected', async () => {
    // First read sees disconnected; reads after `connect()` see connected.
    vi.mocked(wagmiCore.getConnection)
      .mockReturnValueOnce(disconnectedReturn)
      .mockReturnValue(connectedReturn)
    const { mutateAsync } = useSiweMutation()
    await mutateAsync()
    expect(wagmiCore.connect).toHaveBeenCalled()
  })

  /**
   * Covers:
   * - [AC-US-AUTH-001-14]
   * - [AC-US-AUTH-001-16]
   */
  it('throws WalletConnectRejectedError and toasts when user rejects connection', async () => {
    vi.mocked(wagmiCore.getConnection).mockReturnValue(disconnectedReturn)
    vi.mocked(wagmiCore.connect).mockRejectedValueOnce(
      new UserRejectedRequestError(new Error('rejected'))
    )
    const { mutateAsync } = useSiweMutation()
    await expect(mutateAsync()).rejects.toBeInstanceOf(WalletConnectRejectedError)
    expect(localStorage.getItem('authToken')).toBeNull()
    expect(mockRouterPush).not.toHaveBeenCalled()
    expect(mockToast.add).toHaveBeenCalledWith(
      expect.objectContaining({ title: expect.stringContaining('Wallet connection rejected') })
    )
  })

  /**
   * Covers:
   * - [AC-US-AUTH-001-14]
   * - [AC-US-AUTH-001-16]
   */
  it('throws ChainSwitchRejectedError and toasts when user rejects chain switch', async () => {
    vi.mocked(wagmiCore.switchChain).mockRejectedValueOnce(
      new UserRejectedRequestError(new Error('rejected'))
    )
    const { mutateAsync } = useSiweMutation()
    await expect(mutateAsync()).rejects.toBeInstanceOf(ChainSwitchRejectedError)
    expect(localStorage.getItem('authToken')).toBeNull()
    expect(mockRouterPush).not.toHaveBeenCalled()
    expect(mockToast.add).toHaveBeenCalledWith(
      expect.objectContaining({ title: expect.stringContaining('Network switch rejected') })
    )
  })

  it('toasts "Failed switch network" on a non-rejection SwitchChainError', async () => {
    vi.mocked(wagmiCore.switchChain).mockRejectedValueOnce(
      new SwitchChainError(new Error('rpc down'))
    )
    const { mutateAsync } = useSiweMutation()
    await expect(mutateAsync()).rejects.toBeInstanceOf(SwitchChainError)
    expect(mockToast.add).toHaveBeenCalledWith(
      expect.objectContaining({ title: expect.stringContaining('Failed switch network') })
    )
  })

  it('[AC-US-AUTH-001-14] keeps the user signed out when the wallet provider is unavailable', async () => {
    vi.mocked(wagmiCore.getConnection).mockReturnValue(disconnectedReturn)
    vi.mocked(wagmiCore.connect).mockRejectedValueOnce(
      Object.assign(new Error('Missing provider'), { name: 'ProviderNotFoundError' })
    )
    const { mutateAsync } = useSiweMutation()

    await expect(mutateAsync()).rejects.toThrow('Missing provider')
    expect(localStorage.getItem('authToken')).toBeNull()
    expect(mockRouterPush).not.toHaveBeenCalled()
  })

  it('[AC-US-AUTH-001-16] toasts "Failed to fetch nonce" when the nonce request fails', async () => {
    vi.mocked(userApi.getUserNonce).mockRejectedValue(makeAxiosError('/api/user/nonce'))
    const { mutateAsync } = useSiweMutation()
    await expect(mutateAsync()).rejects.toBeInstanceOf(AxiosError)
    expect(mockToast.add).toHaveBeenCalledWith(
      expect.objectContaining({ title: 'Failed to fetch nonce' })
    )
  })

  /**
   * Covers:
   * - [AC-US-AUTH-001-14]
   * - [AC-US-AUTH-001-16]
   */
  it('throws SignatureRejectedError when user rejects the wallet signature prompt', async () => {
    vi.mocked(wagmiCore.signMessage).mockRejectedValueOnce(
      new UserRejectedRequestError(new Error('rejected'))
    )
    const { mutateAsync } = useSiweMutation()
    await expect(mutateAsync()).rejects.toBeInstanceOf(SignatureRejectedError)
    expect(localStorage.getItem('authToken')).toBeNull()
    expect(mockRouterPush).not.toHaveBeenCalled()
    expect(mockToast.add).toHaveBeenCalledWith(
      expect.objectContaining({ title: expect.stringContaining('Message sign rejected') })
    )
  })

  it('[AC-US-AUTH-001-16] toasts "Failed to get authentication token" when /auth/siwe fails', async () => {
    vi.mocked(authApi.siweAuth).mockRejectedValueOnce(makeAxiosError('/api/auth/siwe'))
    const { mutateAsync } = useSiweMutation()
    await expect(mutateAsync()).rejects.toBeInstanceOf(AxiosError)
    expect(mockToast.add).toHaveBeenCalledWith(
      expect.objectContaining({ title: 'Failed to get authentication token' })
    )
  })

  it('[AC-US-AUTH-001-18] keeps the issued access token after a recoverable profile network failure', async () => {
    const disconnect = vi.spyOn(wagmiCore, 'disconnect').mockResolvedValue(undefined)
    vi.mocked(userApi.getUser).mockRejectedValueOnce(makeAxiosError('/api/user/profile'))
    const { mutateAsync } = useSiweMutation()
    await expect(mutateAsync()).rejects.toBeInstanceOf(AxiosError)
    expect(localStorage.getItem('authToken')).toBe('jwt.token')
    expect(disconnect).not.toHaveBeenCalled()
    disconnect.mockRestore()
    expect(mockRouterPush).not.toHaveBeenCalled()
    expect(mockToast.add).toHaveBeenCalledWith(
      expect.objectContaining({ title: 'Failed to fetch user data' })
    )
  })

  it.each([401, 403, 404])(
    '[AC-US-AUTH-001-17] removes the issued access token after a %s profile failure',
    async (status) => {
      vi.mocked(userApi.getUser).mockRejectedValueOnce(makeAxiosError('/api/user/profile', status))
      const { mutateAsync } = useSiweMutation()
      await expect(mutateAsync()).rejects.toBeInstanceOf(AxiosError)
      expect(localStorage.getItem('authToken')).toBeNull()
      expect(mockToast.add).toHaveBeenCalledWith(
        expect.objectContaining({ title: 'Failed to fetch user data' })
      )
    }
  )

  it('falls back to a generic toast on unknown errors', async () => {
    vi.mocked(userApi.getUser).mockRejectedValueOnce(new Error('mystery'))
    const { mutateAsync } = useSiweMutation()
    await expect(mutateAsync()).rejects.toThrow('mystery')
    expect(mockToast.add).toHaveBeenCalledWith(
      expect.objectContaining({ title: expect.stringContaining('Failed to sign in') })
    )
  })

  it('rejection error classes expose the original cause', () => {
    const cause = new Error('underlying')
    expect(new WalletConnectRejectedError(cause).cause).toBe(cause)
    expect(new ChainSwitchRejectedError(cause).cause).toBe(cause)
    expect(new SignatureRejectedError(cause).cause).toBe(cause)
  })
})
