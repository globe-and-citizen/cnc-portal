/**
 * E2E-only wagmi connector.
 *
 * Wraps a viem local account (Hardhat test account #0) so Playwright e2e
 * tests can drive wallet flows — connect, network switch and message
 * signing — without the MetaMask browser extension. Signing is performed
 * locally with the test private key, so the login (SIWE) flow needs no
 * running chain.
 *
 * This connector is registered only when `VITE_E2E === 'true'`
 * (see `wagmi.config.ts`); it is never used in dev or production builds.
 */
import {
  type Address,
  type Hex,
  SwitchChainError,
  UserRejectedRequestError,
  createWalletClient,
  http,
  numberToHex
} from 'viem'
import { createConnector } from '@wagmi/vue'
import { hardhat } from 'viem/chains'
import { privateKeyToAccount } from 'viem/accounts'

/** Hardhat's well-known account #0 — a public test key, safe to commit. */
const E2E_PRIVATE_KEY: Hex = '0xac0974bec39a17e36ba4a6b4d238ff944bacb478cbed5efcae784d7bf4f2ff80'
const PRIVATE_KEY_STORAGE_KEY = 'cnc-e2e-private-key'
const REJECT_NEXT_TRANSACTION_STORAGE_KEY = 'cnc-e2e-reject-next-transaction'
const REJECT_NEXT_SWITCH_STORAGE_KEY = 'cnc-e2e-reject-next-chain-switch'
const CHAIN_STORAGE_KEY = 'cnc-e2e-chain-id'

const storedChainId = (): number => {
  try {
    const value = Number(globalThis.localStorage?.getItem(CHAIN_STORAGE_KEY))
    if (Number.isSafeInteger(value) && value > 0) return value
  } catch {
    // A wallet without browser storage still starts on its actual test chain.
  }
  return hardhat.id
}

const configuredPrivateKey = (): Hex => {
  try {
    const value = globalThis.localStorage?.getItem(PRIVATE_KEY_STORAGE_KEY)
    return value && /^0x[0-9a-fA-F]{64}$/.test(value) ? (value as Hex) : E2E_PRIVATE_KEY
  } catch {
    return E2E_PRIVATE_KEY
  }
}

const consumeRejection = (key: string): boolean => {
  try {
    if (globalThis.localStorage?.getItem(key) !== 'true') {
      return false
    }
    globalThis.localStorage.removeItem(key)
    return true
  } catch {
    return false
  }
}

type RpcRequest = { method: string; params?: readonly unknown[] }

type RpcTransaction = {
  from?: string
  to?: Address
  data?: Hex
  value?: Hex
  gas?: Hex
  gasPrice?: Hex
  maxFeePerGas?: Hex
  maxPriorityFeePerGas?: Hex
  nonce?: Hex
}

const asBigInt = (value: Hex | undefined) => (value === undefined ? undefined : BigInt(value))

/** Falls back to a developer's regular local node when Playwright is not driving the build. */
const rpcUrl = (): string => import.meta.env.VITE_E2E_RPC_URL ?? 'http://127.0.0.1:8545'

export function e2eMockConnector() {
  const account = privateKeyToAccount(configuredPrivateKey())
  const walletClient = createWalletClient({ account, chain: hardhat, transport: http(rpcUrl()) })

  return createConnector((config) => {
    // The E2E wallet represents a browser wallet whose test account was already
    // approved. Starting authorized prevents Wagmi's initial reconnect from
    // racing the SIWE login and replacing its newly-established connection.
    let connected = true
    let currentChainId = storedChainId()

    const setChainId = (chainId: number) => {
      currentChainId = chainId
      try {
        globalThis.localStorage?.setItem(CHAIN_STORAGE_KEY, String(chainId))
      } catch {
        // Storage availability must not prevent changing the test wallet network.
      }
    }

    const switchNetwork = (chainId: number) => {
      if (consumeRejection(REJECT_NEXT_SWITCH_STORAGE_KEY)) {
        throw new UserRejectedRequestError(new Error('E2E network switch rejected'))
      }
      const chain = config.chains.find((c) => c.id === chainId)
      if (!chain) throw new SwitchChainError(new Error(`Chain ${chainId} is not configured`))
      setChainId(chainId)
      config.emitter.emit('change', { chainId })
      return chain
    }

    const provider = {
      async request({ method, params = [] }: RpcRequest): Promise<unknown> {
        switch (method) {
          case 'eth_chainId':
            return numberToHex(currentChainId)
          case 'eth_accounts':
          case 'eth_requestAccounts':
            return [account.address]
          case 'personal_sign': {
            const [data] = params as [Hex]
            return account.signMessage({ message: { raw: data } })
          }
          case 'eth_sign': {
            const [, data] = params as [Address, Hex]
            return account.signMessage({ message: { raw: data } })
          }
          case 'eth_signTypedData_v4': {
            const [, typedData] = params as [string, string]
            return account.signTypedData(JSON.parse(typedData))
          }
          case 'wallet_switchEthereumChain': {
            const [request] = params as [{ chainId: Hex }]
            switchNetwork(Number(request.chainId))
            return null
          }
          case 'eth_sendTransaction':
          case 'wallet_sendTransaction': {
            if (consumeRejection(REJECT_NEXT_TRANSACTION_STORAGE_KEY)) {
              throw new UserRejectedRequestError(new Error('E2E wallet request rejected'))
            }
            const [request] = params as [RpcTransaction]
            if (!request || request.from?.toLowerCase() !== account.address.toLowerCase()) {
              throw new Error('e2eMockConnector can send transactions only from its test account')
            }

            // Wagmi treats this connector as a JSON-RPC wallet and therefore
            // asks it for `eth_sendTransaction`. Sign with the local Hardhat
            // account, then broadcast the raw transaction to the E2E node.
            return walletClient.sendTransaction({
              account,
              ...(request.to ? { to: request.to } : {}),
              ...(request.data ? { data: request.data } : {}),
              ...(request.value ? { value: asBigInt(request.value) } : {})
            })
          }
          default:
            // Every read (`eth_call`, `eth_getCode`, `eth_estimateGas`, …) goes
            // straight to the E2E node, as an injected wallet would forward it.
            return walletClient.request({ method, params } as never)
        }
      }
    }

    // Safe Protocol Kit consumes the browser's EIP-1193 provider directly,
    // whereas Wagmi obtains this connector through `getProvider`. Mirror the
    // E2E-only provider on `window` so Safe writes exercise the same SDK path
    // as an injected wallet without requiring a browser extension.
    ;(globalThis as typeof globalThis & { ethereum?: typeof provider }).ethereum = provider

    return {
      id: 'e2e-mock',
      name: 'E2E Mock Wallet',
      type: 'mock',
      connect({ chainId }: { chainId?: number } = {}) {
        connected = true
        if (chainId) setChainId(chainId)
        // `as never` matches wagmi's own mock connector: the connector type
        // expects a `withCapabilities`-conditional account shape we don't use.
        return Promise.resolve({ accounts: [account.address] as never, chainId: currentChainId })
      },
      disconnect() {
        connected = false
        return Promise.resolve()
      },
      getAccounts() {
        return Promise.resolve([account.address] as const)
      },
      getChainId() {
        return Promise.resolve(currentChainId)
      },
      getProvider() {
        return Promise.resolve(provider)
      },
      isAuthorized() {
        return Promise.resolve(connected)
      },
      switchChain({ chainId }: { chainId: number }) {
        return new Promise<(typeof config.chains)[number]>((resolve) => {
          resolve(switchNetwork(chainId))
        })
      },
      onAccountsChanged() {},
      onChainChanged(chainId: string) {
        setChainId(Number(chainId))
      },
      onDisconnect() {
        connected = false
        config.emitter.emit('disconnect')
      }
    }
  })
}
