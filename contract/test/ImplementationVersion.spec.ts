import { expect } from 'chai'
import hre from 'hardhat'
import { assertImplementationVersion } from '../scripts/lib/implementation-version.js'

describe('Compiled release version gate', () => {
  it('exposes the implementation versions consumed by the release tooling', async () => {
    const connection = await hre.network.create('hardhat')
    try {
      const [owner] = await connection.ethers.getSigners()
      const releases: Record<string, string> = {
        Bank: '2.0.0',
        BoardOfDirectors: '2.0.0',
        CashRemunerationEIP712: '2.0.1',
        Elections: '2.0.0',
        ExpenseAccountEIP712: '2.0.2',
        FeeCollector: '2.0.0',
        FixedReturn: '3.0.0',
        Investor: '2.0.1',
        Proposals: '2.0.0',
        SafeDepositRouter: '2.0.0',
        Vesting: '2.0.0'
      }
      for (const [contract, version] of Object.entries(releases)) {
        await assertImplementationVersion(connection, contract, version)
      }
      await assertImplementationVersion(connection, 'Officer', '2.0.1', [owner.address])
      await assertImplementationVersion(connection, 'AdCampaignManager', '2.0.0', [
        1n,
        1n,
        owner.address
      ])
    } finally {
      await connection.close()
    }
  })

  it('rejects mismatched candidate versions before a production connection is opened', async () => {
    const connection = await hre.network.create('hardhat')
    try {
      await assertImplementationVersion(connection, 'ExpenseAccountEIP712', '2.0.2')
      await expect(
        assertImplementationVersion(connection, 'ExpenseAccountEIP712', '2.0.1')
      ).to.be.rejectedWith('release requires 2.0.1')
      const live = { networkConfig: { type: 'http' } } as unknown as typeof connection
      await expect(
        assertImplementationVersion(live, 'ExpenseAccountEIP712', '2.0.2')
      ).to.be.rejectedWith('require a simulated network')
    } finally {
      await connection.close()
    }
  })
})
