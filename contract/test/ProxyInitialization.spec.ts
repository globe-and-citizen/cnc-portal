import { expect } from 'chai'
import { ethers, initializeHardhat, loadFixture } from './hardhat-context.js'

before(initializeHardhat)

describe('Beacon proxy initialization', () => {
  async function deployFixture() {
    const [owner] = await ethers.getSigners()
    const officer = await ethers.deployContract('MockOfficer')
    return { officer, owner }
  }

  it('requires a valid destination when constructing an Officer or an ad campaign manager', async () => {
    const officer = await ethers.getContractFactory('Officer')
    const adCampaign = await ethers.getContractFactory('AdCampaignManager')
    await expect(officer.deploy(ethers.ZeroAddress)).to.be.revertedWithCustomError(
      officer,
      'Officer__ZeroAddress'
    )
    await expect(adCampaign.deploy(1n, 1n, ethers.ZeroAddress)).to.be.revertedWithCustomError(
      adCampaign,
      'AdCampaignManager__ZeroAddress'
    )
  })

  it('rejects a zero token address when initializing the payroll token list', async () => {
    const { owner, officer } = await loadFixture(deployFixture)
    const payroll = await ethers.deployContract('CashRemunerationEIP712')
    const beacon = await ethers.deployContract('Beacon', [await payroll.getAddress()])
    const init = payroll.interface.encodeFunctionData('initialize', [
      owner.address,
      [ethers.ZeroAddress]
    ])
    await expect(
      officer.deployBeaconProxy(await beacon.getAddress(), init, 'CashRemunerationEIP712')
    ).to.be.revertedWithCustomError(payroll, 'CashRemunerationEIP712__ZeroAddress')
    expect(await officer.findDeployedContract('CashRemunerationEIP712')).to.equal(
      ethers.ZeroAddress
    )
  })

  it('rejects a board with an invalid founding owner', async () => {
    const { officer } = await loadFixture(deployFixture)
    const board = await ethers.deployContract('BoardOfDirectors')
    const beacon = await ethers.deployContract('Beacon', [await board.getAddress()])
    const init = board.interface.encodeFunctionData('initialize', [[ethers.ZeroAddress]])
    await expect(
      officer.deployBeaconProxy(await beacon.getAddress(), init, 'BoardOfDirectors')
    ).to.be.revertedWithCustomError(board, 'BoardOfDirectors__ZeroAddress')
    expect(await officer.findDeployedContract('BoardOfDirectors')).to.equal(ethers.ZeroAddress)
  })

  it('rejects an invalid Safe destination, multiplier or initial token', async () => {
    const { owner, officer } = await loadFixture(deployFixture)
    const router = await ethers.deployContract('SafeDepositRouter')
    const beacon = await ethers.deployContract('Beacon', [await router.getAddress()])
    for (const { safe, tokens, multiplier, error } of [
      {
        safe: ethers.ZeroAddress,
        tokens: [],
        multiplier: 1n,
        error: 'SafeDepositRouter__InvalidSafeAddress'
      },
      {
        safe: owner.address,
        tokens: [],
        multiplier: 0n,
        error: 'SafeDepositRouter__MultiplierTooLow'
      },
      {
        safe: owner.address,
        tokens: [ethers.ZeroAddress],
        multiplier: 1n,
        error: 'SafeDepositRouter__InvalidTokenAddress'
      }
    ]) {
      const init = router.interface.encodeFunctionData('initialize', [safe, tokens, multiplier])
      await expect(
        officer.deployBeaconProxy(await beacon.getAddress(), init, 'SafeDepositRouter')
      ).to.be.revertedWithCustomError(router, error)
    }
    expect(await officer.findDeployedContract('SafeDepositRouter')).to.equal(ethers.ZeroAddress)
  })

  it('requires a valid account owner and non-zero supported tokens in the Expense Account', async () => {
    const { owner, officer } = await loadFixture(deployFixture)
    const expense = await ethers.deployContract('ExpenseAccountEIP712')
    const beacon = await ethers.deployContract('Beacon', [await expense.getAddress()])
    const initializers = [
      expense.interface.encodeFunctionData('initialize', [ethers.ZeroAddress, []]),
      expense.interface.encodeFunctionData('initialize', [owner.address, [ethers.ZeroAddress]])
    ]
    for (const init of initializers) {
      await expect(
        officer.deployBeaconProxy(await beacon.getAddress(), init, 'ExpenseAccountEIP712')
      ).to.be.revertedWithCustomError(expense, 'ExpenseAccountEIP712__ZeroAddress')
    }
    expect(await officer.findDeployedContract('ExpenseAccountEIP712')).to.equal(ethers.ZeroAddress)
  })
})
