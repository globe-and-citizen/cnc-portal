import type {
  ApproveTransactionParams,
  ExecuteTransactionParams,
  SafeExecutionResult,
  TransferFromSafeParams,
  UpdateSafeOwnersParams
} from '@/types/safe.mutation'
import { type QueryClient, useMutation, useQueryClient } from '@tanstack/vue-query'
import {
  buildOwnerManagementTransactions,
  buildTokenTransferData,
  executeSafeTransaction,
  extractTransactionHash,
  proposeSafeTransaction,
  waitForTransaction
} from '@/lib/safe/transactions'
import { getTxServiceUrl, transformToSafeMultisigResponse } from '@/utils/safe/model'
import { useChainId, useConnection } from '@wagmi/vue'
import externalApiClient from '@/lib/external.axios.ts'
import { getConnectedSigner } from '@/utils/wallet/address'
import { getTokenAddress } from '@/utils/tokens/metadata'
import { isAddress } from 'viem'
import { log } from '@/lib/logging'
import { safeKeys } from './safe.queries'
import { transferFromSafeSchema } from '@/types/safe.schemas'
import { useSafeSDK } from '@/composables/safe/useSafeSdk'

/** Refresh all Safe service reads and this wallet's on-chain balance groups. */
export function invalidateSafeQueries(client: QueryClient, safeAddress: string, chainId: number) {
  return Promise.all([
    client.invalidateQueries({ queryKey: safeKeys.all }),
    client.invalidateQueries({ queryKey: safeKeys.balance(safeAddress, chainId) })
  ])
}

// ============================================================================
// POST /api/v1/multisig-transactions/{safeTxHash}/confirmations/ - Approve
// ============================================================================

/**
 * Mutation: Approve a Safe transaction
 *
 * @endpoint POST {txService.url}/api/v1/multisig-transactions/{safeTxHash}/confirmations/
 * @pathParams { safeAddress: string, safeTxHash: string }
 * @queryParams { chainId: number }
 * @body none
 */
export function useApproveTransactionMutation() {
  const queryClient = useQueryClient()
  const { loadSafe } = useSafeSDK()

  return useMutation<void, Error, ApproveTransactionParams>({
    mutationFn: async (params: ApproveTransactionParams) => {
      const { pathParams, queryParams } = params
      const { safeAddress, safeTxHash } = pathParams

      if (!safeTxHash) {
        throw new Error('Missing Safe transaction hash')
      }

      const txServiceUrl = getTxServiceUrl(queryParams.chainId)

      // Load Safe SDK and sign the transaction hash
      const safeSdk = await loadSafe(safeAddress)
      const signature = await safeSdk.signHash(safeTxHash)

      // Post signature to transaction service
      await externalApiClient.post(
        `${txServiceUrl}/api/v1/multisig-transactions/${safeTxHash}/confirmations/`,
        { signature: signature.data }
      )
    },
    onSuccess: (_, variables) => {
      queryClient
        .invalidateQueries({ queryKey: safeKeys.transactions(variables.pathParams.safeAddress) })
        .catch((error) => log.error('Failed to refresh approved Safe transactions:', error))
    }
  })
}

// ============================================================================
// Execute Safe transaction - Mutation
// ============================================================================

/**
 * Mutation: Execute a Safe transaction
 *
 * @endpoint N/A - Execution via Safe SDK
 * @pathParams { safeAddress: string, safeTxHash: string }
 * @queryParams { chainId: number }
 * @body { transactionData: SafeTransaction }
 */
export function useExecuteTransactionMutation() {
  const queryClient = useQueryClient()
  const { loadSafe } = useSafeSDK()

  return useMutation<string, Error, ExecuteTransactionParams>({
    mutationFn: async (params: ExecuteTransactionParams) => {
      const { pathParams, body } = params
      const { safeAddress, safeTxHash } = pathParams
      const { transactionData } = body

      if (!safeTxHash) {
        throw new Error('Missing Safe transaction hash')
      }

      if (!transactionData) {
        throw new Error('Transaction data is required')
      }

      // Load Safe SDK instance
      const safeSdk = await loadSafe(safeAddress)

      // Transform and execute transaction
      const sdkTransactionData = transformToSafeMultisigResponse(transactionData)
      const txResponse = await safeSdk.executeTransaction(sdkTransactionData)
      const txHash = extractTransactionHash(txResponse)
      await waitForTransaction(txResponse)
      return txHash
    },
    onSuccess: async (_, variables) => {
      const chainId = variables.queryParams.chainId

      await invalidateSafeQueries(queryClient, variables.pathParams.safeAddress, chainId)
    }
  })
}

// ============================================================================
// Update Safe owners - Mutation
// ============================================================================

/**
 * Mutation: Update Safe owners (add/remove owners, update threshold)
 *
 * @endpoint N/A - Safe SDK + Transaction Service
 * @pathParams { safeAddress: string }
 * @queryParams { chainId: number }
 * @body { ownersToAdd?, ownersToRemove?, newThreshold?, shouldPropose? }
 */
export function useUpdateSafeOwnersMutation() {
  const chainId = useChainId()
  const connection = useConnection()
  const queryClient = useQueryClient()
  const { loadSafe } = useSafeSDK()

  return useMutation<string, Error, UpdateSafeOwnersParams>({
    mutationFn: async (params: UpdateSafeOwnersParams) => {
      const { pathParams, body } = params
      const { safeAddress } = pathParams
      const { ownersToAdd = [], ownersToRemove = [], newThreshold, shouldPropose = true } = body

      if (ownersToAdd.length === 0 && ownersToRemove.length === 0 && newThreshold === undefined) {
        throw new Error('No owner management operations specified')
      }

      // Validate all addresses
      for (const owner of [...ownersToAdd, ...ownersToRemove]) {
        if (!isAddress(owner)) {
          throw new Error(`Invalid owner address: ${String(owner)}`)
        }
      }

      // Load Safe SDK instance
      const safeSdk = await loadSafe(safeAddress)
      const currentThreshold = await safeSdk.getThreshold()

      const transactionData = await buildOwnerManagementTransactions({
        safeSdk,
        ownersToAdd,
        ownersToRemove,
        newThreshold,
        currentThreshold
      })

      if (transactionData.length === 0) {
        throw new Error('No owner management operations specified')
      }

      if (shouldPropose) {
        return proposeSafeTransaction({
          safeSdk,
          transactionData,
          chainId: chainId.value,
          safeAddress,
          signer: getConnectedSigner(connection)
        })
      }

      return executeSafeTransaction({
        safeSdk,
        transactionData
      })
    },
    onSuccess: (_, { pathParams: { safeAddress } }) => {
      Promise.all([
        queryClient.invalidateQueries({ queryKey: safeKeys.info(safeAddress) }),
        queryClient.invalidateQueries({ queryKey: safeKeys.transactions(safeAddress) })
      ]).catch((error) => log.error('Failed to refresh Safe owners and transactions:', error))
    }
  })
}

// ============================================================================
// Transfer from Safe - Mutation
// ============================================================================

/**
 * Mutation: Transfer tokens or native currency from a Safe
 *
 * @endpoint N/A - Safe SDK + Transaction Service
 * @pathParams { safeAddress: string }
 * @queryParams none
 * @body { options: SafeTransferOptions }
 */
export function useTransferFromSafeMutation() {
  const chainId = useChainId()
  const connection = useConnection()
  const queryClient = useQueryClient()
  const { loadSafe } = useSafeSDK()

  return useMutation<SafeExecutionResult, Error, TransferFromSafeParams>({
    mutationFn: async (payload) => {
      const parsedPayload = transferFromSafeSchema.parse(payload)
      const { safeAddress: parsedSafeAddress } = parsedPayload.pathParams
      const { options: parsedOptions } = parsedPayload.body
      const { to, amount, tokenId = 'native' } = parsedOptions
      const tokenAddress = getTokenAddress(tokenId) ?? null
      const safeSdk = await loadSafe(parsedSafeAddress)
      const threshold = await safeSdk.getThreshold()

      // Use existing builder utility
      const transactionData = buildTokenTransferData({
        to,
        amount,
        tokenAddress,
        tokenId
      })

      if (threshold >= 2) {
        const hash = await proposeSafeTransaction({
          safeSdk,
          transactionData: [transactionData],
          chainId: chainId.value,
          safeAddress: parsedSafeAddress,
          signer: getConnectedSigner(connection)
        })
        return { hash, executed: false }
      }

      const hash = await executeSafeTransaction({
        safeSdk,
        transactionData: [transactionData]
      })
      return { hash, executed: true }
    },
    onSuccess: async (result, variables) => {
      // Pending transactions (needed for proposals when threshold >= 2)
      await queryClient.invalidateQueries({
        queryKey: safeKeys.transactions(variables.pathParams.safeAddress)
      })

      if (!result.executed) {
        return
      }

      await invalidateSafeQueries(queryClient, variables.pathParams.safeAddress, chainId.value)
    }
  })
}
