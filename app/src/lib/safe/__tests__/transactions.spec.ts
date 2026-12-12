import { type Address, encodeFunctionData, erc20Abi, zeroAddress } from 'viem'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import {
  buildOwnerManagementTransactions,
  buildTokenTransferData,
  executeSafeTransaction,
  extractTransactionHash,
  proposeSafeTransaction,
  waitForTransaction
} from '@/lib/safe/transactions'
import type { SafeSdkInstance } from '@/types/safe.mutation'
import externalApiClient from '@/lib/external.axios'

const LOWERCASE_SAFE_ADDRESS = '0x0557f280d9da274254e85ee70c2936694e494275'
const CHECKSUM_SAFE_ADDRESS = '0x0557F280D9DA274254e85Ee70c2936694e494275'

describe('proposeSafeTransaction', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('posts proposals under the checksum-normalized Safe address', async () => {
    const safeTransaction = {
      data: {
        to: zeroAddress,
        value: '0',
        data: '0x',
        operation: 0
      }
    }
    const safeSdk = {
      createTransaction: vi.fn().mockResolvedValue(safeTransaction),
      getTransactionHash: vi.fn().mockResolvedValue('0xsafe-tx-hash'),
      signHash: vi.fn().mockResolvedValue({ data: '0xsignature' }),
      getNonce: vi.fn().mockResolvedValue(4)
    } as unknown as SafeSdkInstance
    const post = vi.spyOn(externalApiClient, 'post').mockResolvedValue({ data: undefined })

    await proposeSafeTransaction({
      safeSdk,
      transactionData: [{ to: zeroAddress, value: '0', data: '0x', operation: 0 }],
      chainId: 137,
      safeAddress: LOWERCASE_SAFE_ADDRESS,
      signer: '0x1111111111111111111111111111111111111111' as Address
    })

    expect(post).toHaveBeenCalledWith(
      expect.stringContaining(`/safes/${CHECKSUM_SAFE_ADDRESS}/multisig-transactions/`),
      expect.objectContaining({ contractTransactionHash: '0xsafe-tx-hash' })
    )
  })
})

describe('building Safe transfers', () => {
  it('sends the exact native amount to the recipient without calldata', () => {
    expect(
      buildTokenTransferData({
        to: LOWERCASE_SAFE_ADDRESS,
        tokenId: 'native',
        tokenAddress: null,
        amount: '0.000000000000000001'
      })
    ).toEqual({ to: LOWERCASE_SAFE_ADDRESS, value: '1', data: '0x', operation: 0 })
  })

  it('sends an ERC20 call to the token contract with a recipient and base-unit amount', () => {
    const tokenAddress = '0x2222222222222222222222222222222222222222'
    vi.mocked(encodeFunctionData).mockReturnValueOnce('0x1234')
    const transfer = buildTokenTransferData({
      to: LOWERCASE_SAFE_ADDRESS,
      tokenId: 'usdc',
      tokenAddress,
      amount: '3.000001'
    })
    expect(encodeFunctionData).toHaveBeenCalledWith({
      abi: erc20Abi,
      functionName: 'transfer',
      args: [LOWERCASE_SAFE_ADDRESS, 3000001n]
    })
    expect(transfer).toEqual({ to: tokenAddress, value: '0', data: '0x1234', operation: 0 })
  })
})

describe('building Safe owner changes', () => {
  const ownerToAdd = '0x1111111111111111111111111111111111111111'
  const ownerToRemove = '0x2222222222222222222222222222222222222222'
  const add = { to: zeroAddress, value: '0', data: '0xaa' }
  const remove = { to: zeroAddress, value: '0', data: '0xbb', operation: 1 }

  function ownerSdk() {
    return {
      createAddOwnerTx: vi.fn().mockResolvedValue({ data: add }),
      createRemoveOwnerTx: vi.fn().mockResolvedValue({ data: remove }),
      createChangeThresholdTx: vi.fn().mockResolvedValue({ data: add })
    }
  }

  it('builds additions before removals and applies the selected threshold to each', async () => {
    const sdk = ownerSdk()
    await expect(
      buildOwnerManagementTransactions({
        safeSdk: sdk as unknown as SafeSdkInstance,
        ownersToAdd: [ownerToAdd],
        ownersToRemove: [ownerToRemove],
        newThreshold: 3,
        currentThreshold: 2
      })
    ).resolves.toEqual([{ ...add, operation: 0 }, remove])
    expect(sdk.createAddOwnerTx).toHaveBeenCalledWith({ ownerAddress: ownerToAdd, threshold: 3 })
    expect(sdk.createRemoveOwnerTx).toHaveBeenCalledWith({
      ownerAddress: ownerToRemove,
      threshold: 3
    })
    expect(sdk.createChangeThresholdTx).not.toHaveBeenCalled()
  })

  it('keeps the current threshold on removal when no new threshold is supplied', async () => {
    const sdk = ownerSdk()
    sdk.createRemoveOwnerTx.mockResolvedValue({ data: add })
    await expect(
      buildOwnerManagementTransactions({
        safeSdk: sdk as unknown as SafeSdkInstance,
        ownersToAdd: [],
        ownersToRemove: [ownerToRemove],
        currentThreshold: 2
      })
    ).resolves.toEqual([{ ...add, operation: 0 }])
    expect(sdk.createRemoveOwnerTx).toHaveBeenCalledWith({
      ownerAddress: ownerToRemove,
      threshold: 2
    })
  })

  it('adds a single threshold operation only when a standalone change is requested', async () => {
    const sdk = ownerSdk()
    const owners = {
      safeSdk: sdk as unknown as SafeSdkInstance,
      ownersToAdd: [],
      ownersToRemove: [],
      currentThreshold: 2
    }
    await expect(buildOwnerManagementTransactions(owners)).resolves.toEqual([])
    expect(sdk.createChangeThresholdTx).not.toHaveBeenCalled()
    await expect(buildOwnerManagementTransactions({ ...owners, newThreshold: 1 })).resolves.toEqual(
      [{ ...add, operation: 0 }]
    )
    expect(sdk.createChangeThresholdTx).toHaveBeenCalledWith(1)
  })
})

describe('Safe execution receipts', () => {
  it.each([undefined, 'pending', { hash: 42, wait: false }])(
    'falls back to the root hash when the nested response has no hash',
    (transactionResponse) => {
      expect(extractTransactionHash({ hash: '0xabc', transactionResponse })).toBe('0xabc')
    }
  )

  it('rejects a missing hash', () => {
    expect(() => extractTransactionHash({ hash: '', transactionResponse: {} })).toThrow(
      'Transaction hash not found in response'
    )
  })

  it('waits for confirmation and returns the execution hash from the nested receipt', async () => {
    const wait = vi.fn().mockResolvedValue(undefined)
    const transactionData = [{ to: zeroAddress, value: '2', data: '0x', operation: 0 }]
    const safeTransaction = { data: transactionData[0] }
    const sdk = {
      createTransaction: vi.fn().mockResolvedValue(safeTransaction),
      executeTransaction: vi.fn().mockResolvedValue({
        hash: '0xouter',
        transactionResponse: { hash: '0xinner', wait }
      })
    }
    await expect(
      executeSafeTransaction({ safeSdk: sdk as unknown as SafeSdkInstance, transactionData })
    ).resolves.toBe('0xinner')
    expect(sdk.createTransaction).toHaveBeenCalledWith({ transactions: transactionData })
    expect(sdk.executeTransaction).toHaveBeenCalledWith(safeTransaction)
    expect(wait).toHaveBeenCalledOnce()
  })

  it('finishes without waiting when the response contains only the hash', async () => {
    await expect(
      waitForTransaction({ hash: '0xabc', transactionResponse: undefined })
    ).resolves.toBeUndefined()
  })

  it('propagates a failed confirmation', async () => {
    const failure = new Error('Transaction reverted')
    const wait = vi.fn().mockRejectedValue(failure)
    await expect(waitForTransaction({ hash: '0xabc', transactionResponse: { wait } })).rejects.toBe(
      failure
    )
  })
})
