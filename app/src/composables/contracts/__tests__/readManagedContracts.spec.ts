import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { DeploymentContract } from '@/types/deployments'
import { readContract } from '@wagmi/core'
import { readManagedContracts } from '../readManagedContracts'

const CONTRACTS: DeploymentContract[] = [
  {
    address: '0x0000000000000000000000000000000000000001',
    type: 'Bank',
    deployer: '0x0000000000000000000000000000000000000011'
  },
  {
    address: '0x0000000000000000000000000000000000000002',
    type: 'Proposals',
    deployer: '0x0000000000000000000000000000000000000011'
  },
  {
    address: '0x0000000000000000000000000000000000000003',
    type: 'UnknownContract',
    deployer: '0x0000000000000000000000000000000000000011'
  }
]

const mockReadContract = vi.mocked(readContract)

describe('readManagedContracts pause capability reads', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mockReadContract.mockImplementation((_config, parameters) => {
      if (parameters.functionName === 'owner') {
        return Promise.resolve('0x0000000000000000000000000000000000000021')
      }
      if (parameters.functionName === 'paused') return Promise.resolve(false)
      return Promise.reject(new Error('Unexpected contract read'))
    })
  })

  it('[AC-US-CONTRACT-001-05] distinguishes active, unsupported, and unknown contracts', async () => {
    const result = await readManagedContracts(CONTRACTS, '2.0.1')

    expect(result?.map(({ pauseStatus }) => pauseStatus)).toEqual([
      'active',
      'not-supported',
      'unavailable'
    ])
    expect(
      mockReadContract.mock.calls.filter(([, parameters]) => parameters.functionName === 'paused')
    ).toHaveLength(1)
  })

  it('[AC-US-CONTRACT-001-05] preserves a verified paused state', async () => {
    mockReadContract.mockImplementation((_config, parameters) => {
      if (parameters.functionName === 'owner') {
        return Promise.resolve('0x0000000000000000000000000000000000000021')
      }
      if (parameters.functionName === 'paused') return Promise.resolve(true)
      return Promise.reject(new Error('Unexpected contract read'))
    })

    const result = await readManagedContracts([CONTRACTS[0]!], '2.0.1')

    expect(result?.[0]?.pauseStatus).toBe('paused')
  })

  it('[AC-US-CONTRACT-001-10] fails closed when a supported pause read fails', async () => {
    mockReadContract.mockImplementation((_config, parameters) => {
      if (parameters.functionName === 'owner') {
        return Promise.resolve('0x0000000000000000000000000000000000000021')
      }
      return Promise.reject(new Error('RPC unavailable'))
    })

    const result = await readManagedContracts([CONTRACTS[0]!], '2.0.1')

    expect(result?.[0]?.pauseStatus).toBe('unavailable')
  })

  it('[AC-US-CONTRACT-001-10] does not probe pause state for an unresolved generation', async () => {
    const result = await readManagedContracts([CONTRACTS[0]!], 'unknown')

    expect(result?.[0]?.pauseStatus).toBe('unavailable')
    expect(
      mockReadContract.mock.calls.filter(([, parameters]) => parameters.functionName === 'paused')
    ).toHaveLength(0)
  })
})
