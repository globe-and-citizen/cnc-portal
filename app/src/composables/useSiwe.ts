import { SwitchChainError, UserRejectedRequestError } from 'viem'
import { connect, getConnection, signMessage, switchChain } from '@wagmi/core'
import { getUser, getUserNonce } from '@/api/user.api'
import { useMutation, useQueryClient } from '@tanstack/vue-query'
import { AxiosError } from 'axios'
import { NETWORK } from '@/constant'
import { SiweMessage } from 'siwe'
import { config } from '@/wagmi.config'
import { log } from '@/lib/logging'
import router from '@/router'
import { siweAuth } from '@/api/auth.api'
import { useToast } from '@nuxt/ui/composables'
import { useUserSession } from '@/composables/useUserSession'
import { userKeys } from '@/queries/user.queries'

// The wagmi config narrows chainId to a union of its configured chain ids.
type AppChainId = (typeof config)['chains'][number]['id']

const TERMINAL_PROFILE_FAILURE_STATUSES = new Set([401, 403, 404])

/**
 * Distinct subclasses for the three places where the user can reject a wallet
 * prompt. Everything else (network failures, axios errors, viem errors) is
 * left untouched and bubbles natively — `onError` discriminates via `instanceof`.
 */
export class WalletConnectRejectedError extends Error {
  declare cause?: unknown
  constructor(cause?: unknown) {
    super('User rejected wallet connection')
    this.name = 'WalletConnectRejectedError'
    if (cause !== undefined) this.cause = cause
  }
}
export class ChainSwitchRejectedError extends Error {
  declare cause?: unknown
  constructor(cause?: unknown) {
    super('User rejected chain switch')
    this.name = 'ChainSwitchRejectedError'
    if (cause !== undefined) this.cause = cause
  }
}
export class SignatureRejectedError extends Error {
  declare cause?: unknown
  constructor(cause?: unknown) {
    super('User rejected SIWE signature')
    this.name = 'SignatureRejectedError'
    if (cause !== undefined) this.cause = cause
  }
}

/**
 * Re-tag a `UserRejectedRequestError` from a specific wallet op with a
 * dedicated subclass so `onError` can show a context-aware toast. Any other
 * error class is passed through unchanged.
 */
async function tagRejection<T>(
  p: Promise<T>,
  RejectionClass: new (cause: unknown) => Error
): Promise<T> {
  try {
    return await p
  } catch (err) {
    if (
      err instanceof UserRejectedRequestError ||
      (err as Error)?.name === 'UserRejectedRequestError'
    ) {
      throw new RejectionClass(err)
    }
    throw err
  }
}

/**
 * SIWE login as a TanStack mutation.
 *
 * `mutationFn` is a linear sequence of awaits with no per-step error tagging:
 * each error type already carries enough information to be routed by `onError`
 * (viem error classes for wallet failures, `AxiosError.config.url` for API
 * failures, and our 3 rejection subclasses for user-cancelled prompts).
 *
 * Wagmi is consumed via `@wagmi/core` (imperative) rather than `@wagmi/vue`
 * composables: SIWE is a one-shot orchestrated flow with no reactive UI need,
 * which keeps the function decoupled from the Vue lifecycle and makes mocking
 * trivial (a single `vi.mock('@wagmi/core', ...)` covers all wallet calls).
 * This mirrors the V3 pattern (`useContractWritesV3`) used for on-chain writes.
 */
export function useSiweMutation() {
  const toast = useToast()
  const userSession = useUserSession()
  const queryClient = useQueryClient()
  const isTerminalProfileFailure = (err: unknown) => {
    if (!(err instanceof AxiosError)) return false

    const url = err.config?.url ?? ''
    const status = err.response?.status
    return (
      url.includes('user') &&
      status !== undefined &&
      TERMINAL_PROFILE_FAILURE_STATUSES.has(status) &&
      err.config?.headers.get('Authorization') === `Bearer ${userSession.token}`
    )
  }

  // Connector is owned by `wagmi.config.ts` (e2e mock in tests, `injected()`
  // for browser-installed wallets in dev/prod).
  const connector = config.connectors[0]
  const networkChainId = parseInt(NETWORK.chainId) as AppChainId

  return useMutation({
    mutationFn: async () => {
      if (!getConnection(config).isConnected) {
        await tagRejection(
          connect(config, { connector, chainId: networkChainId }),
          WalletConnectRejectedError
        )
      }

      await tagRejection(switchChain(config, { chainId: networkChainId }), ChainSwitchRejectedError)

      // Post-switch the connection is guaranteed `status: 'connected'` →
      // `address` and `chainId` are non-nullable.
      const { address, chainId } = getConnection(config)
      if (!address || chainId === undefined) {
        throw new WalletConnectRejectedError(new Error('No active connection after switch'))
      }

      // Retry on transient failures (serverless cold starts, brief upstream
      // blips) is handled centrally by the axios response interceptor in
      // `app/src/lib/axios.ts` — no need to wrap call sites.
      const { nonce } = await getUserNonce(address)

      const message = new SiweMessage({
        address,
        statement: 'Sign in with Ethereum to the app.',
        nonce,
        chainId,
        uri: window.location.origin,
        domain: window.location.origin,
        version: '1'
      }).prepareMessage()

      const signature = await tagRejection(signMessage(config, { message }), SignatureRejectedError)

      const { accessToken } = await siweAuth({ message, signature })
      userSession.setSessionToken(accessToken)

      const user = await getUser(address, accessToken)
      return { user, accessToken }
    },
    onSuccess: ({ user, accessToken }) => {
      if (userSession.token !== accessToken) return

      userSession.setAddress(user.address || '')
      if (userSession.confirmSession(accessToken)) {
        queryClient.setQueryData(userKeys.detail(user.address), user)
        router.push('/teams').catch((error) => log.error('Failed to navigate after sign-in', error))
      }
    },
    onError: (err) => {
      log.error('siwe error', err)

      // Only terminal profile failures invalidate the newly-issued session.
      // Transport failures and transient server errors remain recoverable and
      // must not reset the user's wallet session.
      if (isTerminalProfileFailure(err)) {
        userSession.clearSession()
      }

      // 1. User-rejected prompts — each step has its own subclass.
      if (err instanceof WalletConnectRejectedError) {
        return toast.add({
          title:
            'Wallet connection rejected: You need to connect your wallet to use the CNC Portal.',
          color: 'error'
        })
      }
      if (err instanceof ChainSwitchRejectedError) {
        return toast.add({
          title:
            'Network switch rejected: You need to switch to the correct network to use the CNC Portal',
          color: 'error'
        })
      }
      if (err instanceof SignatureRejectedError) {
        return toast.add({
          title: 'Message sign rejected: You need to sign the message to Sign in the CNC Portal',
          color: 'error'
        })
      }

      // 2. Technical wallet failures.
      if (err instanceof SwitchChainError) {
        return toast.add({ title: 'Something went wrong: Failed switch network', color: 'error' })
      }
      if (err?.name === 'ProviderNotFoundError') {
        return toast.add({
          title:
            'No wallet detected: You need to install a wallet like metamask to use the CNC Portal',
          color: 'error'
        })
      }

      // 3. API failures — routed by endpoint.
      if (err instanceof AxiosError) {
        const url = err.config?.url ?? ''
        if (url.includes('nonce')) {
          return toast.add({ title: 'Failed to fetch nonce', color: 'error' })
        }
        if (url.includes('siwe') || url.includes('auth')) {
          return toast.add({ title: 'Failed to get authentication token', color: 'error' })
        }
        if (url.includes('user')) {
          return toast.add({ title: 'Failed to fetch user data', color: 'error' })
        }
      }

      // 4. Fallback.
      toast.add({ title: 'Something went wrong: Failed to sign in', color: 'error' })
    }
  })
}
