import type { Action, ActionResponse } from '@/types'
import { describe, expect, it } from 'vitest'
import { formatPendingBodActionsForContract, resolveBodActionParty } from '../bodActions'
import type { Address } from 'viem'

const contractAddress = '0x0000000000000000000000000000000000000001' as Address
const userAddress = '0x0000000000000000000000000000000000000002' as Address

const makeAction = (description: string, id = 1): Action => ({
  id,
  actionId: id,
  targetAddress: contractAddress,
  description,
  userAddress,
  isExecuted: false,
  data: '0x',
  teamId: 1
})

describe('formatPendingBodActionsForContract', () => {
  it('returns an empty list while the action payload has no data', () => {
    const incompleteResponse = {} as ActionResponse

    expect(formatPendingBodActionsForContract('0xContract', incompleteResponse, [])).toEqual([])
  })

  it('formats a valid action description from its validated shape', () => {
    const actions: ActionResponse = {
      success: true,
      data: [makeAction(JSON.stringify({ title: 'Transfer ownership', text: 'Move ownership.' }))],
      total: 1
    }

    expect(formatPendingBodActionsForContract(contractAddress, actions, [])).toMatchObject([
      { title: 'Transfer ownership', description: 'Move ownership.' }
    ])
  })

  it('keeps malformed actions discoverable without blocking the remaining list', () => {
    const actions: ActionResponse = {
      success: true,
      data: [
        makeAction('not JSON', 1),
        makeAction(JSON.stringify({ title: 'Missing text' }), 2),
        makeAction(JSON.stringify({ title: 'Valid action', text: 'Still renders.' }), 3)
      ],
      total: 3
    }

    expect(formatPendingBodActionsForContract(contractAddress, actions, [])).toMatchObject([
      {
        title: 'Action details unavailable',
        description: 'The action description could not be read.'
      },
      {
        title: 'Action details unavailable',
        description: 'The action description could not be read.'
      },
      { title: 'Valid action', description: 'Still renders.' }
    ])
  })
})

describe('board action parties', () => {
  it('identifies team contracts and the board before looking up the member', () => {
    const contracts = [
      { type: 'Bank' as const, address: contractAddress, deployer: userAddress, admins: [] }
    ]
    const members = [{ name: 'Ada', address: userAddress }]
    expect(resolveBodActionParty(contractAddress, members, '', contracts)).toEqual({
      name: 'Bank',
      address: contractAddress
    })
    expect(resolveBodActionParty(contractAddress, members, contractAddress)).toEqual({
      name: 'Board of Directors',
      address: contractAddress
    })
    expect(resolveBodActionParty(userAddress, members)).toEqual(members[0])
  })
})

it('preserves pending rows with a missing description and a recorded submission date', () => {
  const action = {
    ...makeAction(''),
    description: null,
    createdAt: '2026-01-10T12:00:00Z'
  } as unknown as Action
  const rows = formatPendingBodActionsForContract(
    contractAddress,
    { success: true, data: [action], total: 1 },
    []
  )
  expect(rows).toHaveLength(1)
  expect(rows[0]?.title).toBe('Action details unavailable')
  expect(rows[0]?.dateCreated).toContain('2026')
})
