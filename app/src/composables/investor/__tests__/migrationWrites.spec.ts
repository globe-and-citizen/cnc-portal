import { type ClaimArgs, useClaimMigrationMutation } from '../useClaimMigration'
import {
  MutationObserver,
  type MutationObserverOptions,
  QueryClient,
  useMutation
} from '@tanstack/vue-query'
import { type SetMigrationRootArgs, useSetMigrationRootMutation } from '../useSetMigrationRoot'
import {
  type SweepArgs,
  useCompleteMigrationMutation,
  useSweepMigrationMutation
} from '../useSweepMigration'
import { describe, expect, it, vi } from 'vitest'
import type { Address } from 'viem'
import { investorAbi } from '@/artifacts/abi/generated'
import { mockToast } from '@/tests/mocks'

const { write } = vi.hoisted(() => ({ write: vi.fn() }))
vi.mock('@/composables/contracts/useContractWritesV3', () => ({ executeContractWrite: write }))
const address = '0x1111111111111111111111111111111111111111'
const root = '0xabcd'

function mutation<Args>(register: () => unknown) {
  register()
  const options = vi.mocked(useMutation).mock.lastCall![0] as MutationObserverOptions<
    unknown,
    Error,
    Args
  >
  return new MutationObserver(
    new QueryClient({ defaultOptions: { mutations: { gcTime: 0 } } }),
    options
  )
}

describe('Investor migration writes', () => {
  it('returns the confirmed claim receipt and submits the exact proof and allocation', async () => {
    const receipt = { transactionHash: '0xc0ffee', status: 'success' }
    write.mockResolvedValue({ receipt })
    const claim = mutation<ClaimArgs>(useClaimMigrationMutation)
    expect(
      await claim.mutate({ investorAddress: address, amount: 123n, proof: ['0xab', '0xcd'] })
    ).toBe(receipt)
    expect(write).toHaveBeenCalledWith({
      address,
      abi: investorAbi,
      functionName: 'claim',
      args: [123n, ['0xab', '0xcd']]
    })
  })
  it('dispatches remaining holdings with their proofs, then closes the migration', async () => {
    const receipt = { transactionHash: '0xaabbcc', status: 'success' }
    write.mockResolvedValue({ receipt })
    const sweep = mutation<SweepArgs>(useSweepMigrationMutation)
    const args: SweepArgs = {
      investorAddress: address,
      holders: [address],
      amounts: [21n],
      proofs: [['0xac']]
    }
    expect(await sweep.mutate(args)).toBe(receipt)
    expect(write).toHaveBeenCalledWith({
      address,
      abi: investorAbi,
      functionName: 'bulkClaim',
      args: [args.holders, args.amounts, args.proofs]
    })
    const close = mutation<Address>(useCompleteMigrationMutation)
    expect(await close.mutate(address)).toBe(receipt)
    expect(write).toHaveBeenLastCalledWith({
      address,
      abi: investorAbi,
      functionName: 'completeMigration',
      args: []
    })
  })
  it.each([
    [1, '1 shareholder'],
    [2, '2 shareholders']
  ] as const)('announces a confirmed root for %i recipients', async (shareholderCount, label) => {
    write.mockResolvedValue({})
    const setRoot = mutation<SetMigrationRootArgs>(useSetMigrationRootMutation)
    expect(await setRoot.mutate({ investorAddress: address, root, shareholderCount })).toEqual({
      root,
      shareholderCount
    })
    expect(write).toHaveBeenCalledWith({
      address,
      abi: investorAbi,
      functionName: 'setMigrationRoot',
      args: [root]
    })
    expect(mockToast.add).toHaveBeenCalledWith({
      title: `Migration root set for ${label}`,
      color: 'success'
    })
  })
  it('honors silent mode and returns write failures to the caller', async () => {
    const setRoot = mutation<SetMigrationRootArgs>(() =>
      useSetMigrationRootMutation({ silent: true })
    )
    const args = { investorAddress: address, root, shareholderCount: 7 } as const
    write.mockResolvedValueOnce({})
    await setRoot.mutate(args)
    write.mockRejectedValueOnce(new Error('rejected'))
    await expect(setRoot.mutate(args)).rejects.toThrow('rejected')
    expect(mockToast.add).not.toHaveBeenCalled()
  })
})
