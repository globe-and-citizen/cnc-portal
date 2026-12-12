import { type Address, zeroAddress } from 'viem'
import { type Ref, ref, unref } from 'vue'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { mockTeamStore, mockWagmiCore } from '@/tests/mocks'
import { electionsAbi } from '@/artifacts/abi/generated'
import { useQuery } from '@tanstack/vue-query'
import { useReadContract } from '@wagmi/vue'

const reads = await vi.importActual<typeof import('../reads')>('../reads')
const deployment = '0x1111111111111111111111111111111111111111'
const alice = '0x2222222222222222222222222222222222222222'
const bob = '0x3333333333333333333333333333333333333333'
const address = ref<Address>()

function lastRead() {
  return vi.mocked(useReadContract).mock.lastCall![0] as {
    address: Ref<Address | undefined>
    abi: readonly unknown[]
    functionName: string
    args?: Ref<unknown>[]
    query: { enabled: Ref<boolean> }
  }
}

describe('Elections read targets', () => {
  beforeEach(() => {
    address.value = undefined
    mockTeamStore.getContractAddressByType.mockImplementation((type) =>
      type === 'Elections' ? (address.value ?? '') : ''
    )
  })

  it.each([
    ['owner', reads.useElectionsOwner],
    ['getNextElectionId', reads.useElectionsNextElectionId]
  ] as const)('waits for the team Elections deployment before reading %s', (name, read) => {
    read()
    const options = lastRead()
    expect(options.query.enabled.value).toBe(false)
    address.value = deployment
    expect(options.address.value).toBe(deployment)
    expect(options.abi).toBe(electionsAbi)
    expect(options.functionName).toBe(name)
    expect(options.query.enabled.value).toBe(true)
  })

  it.each([
    ['getElection', reads.useElectionsGetElection],
    ['getVoteCount', reads.useElectionsGetVoteCount],
    ['getElectionCandidates', reads.useElectionsGetCandidates],
    ['getElectionEligibleVoters', reads.useElectionsGetEligibleVoters],
    ['getElectionWinners', reads.useElectionsGetWinners]
  ] as const)('follows the selected election id for %s', (name, read) => {
    address.value = deployment
    const id = ref(0n)
    read(id)
    const options = lastRead()
    expect(options.functionName).toBe(name)
    expect(options.query.enabled.value).toBe(false)
    id.value = 4n
    expect(options.args?.map(unref)).toEqual([4n])
    expect(options.query.enabled.value).toBe(true)
  })

  it.each([
    ['hasVoted', reads.useElectionsHasVoted],
    ['getVoterChoice', reads.useElectionsGetVoterChoice]
  ] as const)('gates %s on a resolved election and voter', (name, read) => {
    const id = ref(0n)
    const voter = ref<Address>()
    address.value = deployment
    read(id, voter)
    const options = lastRead()
    expect(options.functionName).toBe(name)
    expect(options.query.enabled.value).toBe(false)
    expect(options.args?.map(unref)).toEqual([0n, zeroAddress])
    id.value = 7n
    expect(options.query.enabled.value).toBe(false)
    voter.value = alice
    expect(options.args?.map(unref)).toEqual([7n, alice])
    expect(options.query.enabled.value).toBe(true)
  })

  it('keys the vote counts by deployment, election and all candidates and retains zero votes', async () => {
    const candidates = ref<Address[]>()
    reads.useElectionsGetCandidateVoteCounts(4n, candidates)
    const query = vi.mocked(useQuery).mock.lastCall![0] as unknown as {
      queryKey: Ref<unknown[]>
      enabled: Ref<boolean>
      queryFn: () => Promise<Record<string, bigint>>
    }
    expect(query.enabled.value).toBe(false)
    await expect(query.queryFn()).resolves.toEqual({})
    expect(mockWagmiCore.readContract).not.toHaveBeenCalled()
    address.value = deployment
    expect(query.enabled.value).toBe(false)
    candidates.value = [alice, bob]
    expect(query.enabled.value).toBe(true)
    expect(query.queryKey.value).toEqual([
      'electionCandidateVoteCounts',
      { address: deployment, electionId: '4', candidates: [alice, bob] }
    ])
    mockWagmiCore.readContract.mockResolvedValueOnce(3n).mockResolvedValueOnce(0n)
    await expect(query.queryFn()).resolves.toEqual({ [alice]: 3n, [bob]: 0n })
    for (const candidate of [alice, bob]) {
      expect(mockWagmiCore.readContract).toHaveBeenCalledWith(expect.anything(), {
        abi: electionsAbi,
        functionName: 'getVoteCounts',
        address: deployment,
        args: [4n, candidate]
      })
    }
  })
})
