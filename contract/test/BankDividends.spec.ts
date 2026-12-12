import { expect } from 'chai'
import { ethers, initializeHardhat, loadFixture } from './hardhat-context.js'

before(initializeHardhat)

describe('Bank dividends', () => {
  async function deployFixture() {
    const [owner, first, second] = await ethers.getSigners()
    const officer = await ethers.deployContract('MockOfficer')
    const token = await ethers.deployContract('MockERC20', ['Dividend', 'DIV'])
    const tokenAddress = await token.getAddress()

    const bankImplementation = await ethers.deployContract('Bank')
    const bankBeacon = await ethers.deployContract('Beacon', [
      await bankImplementation.getAddress()
    ])
    await officer.deployBeaconProxy(
      await bankBeacon.getAddress(),
      bankImplementation.interface.encodeFunctionData('initialize', [
        [tokenAddress],
        owner.address
      ]),
      'Bank'
    )
    const bankAddress = await officer.findDeployedContract('Bank')
    const bank = await ethers.getContractAt('Bank', bankAddress)

    const investorImplementation = await ethers.deployContract('Investor')
    const investorBeacon = await ethers.deployContract('Beacon', [
      await investorImplementation.getAddress()
    ])
    await officer.deployBeaconProxy(
      await investorBeacon.getAddress(),
      investorImplementation.interface.encodeFunctionData('initialize', [
        'Shares',
        'SHER',
        owner.address
      ]),
      'Investor'
    )
    const investorAddress = await officer.findDeployedContract('Investor')
    const investor = await ethers.getContractAt('Investor', investorAddress)
    await investor.distributeMint([
      { shareholder: first.address, amount: 1n },
      { shareholder: second.address, amount: 2n }
    ])

    return {
      owner,
      first,
      second,
      bank,
      bankAddress,
      investor,
      investorAddress,
      token,
      tokenAddress,
      officer
    }
  }

  it('distributes the funded tokens by share balance with the rounding remainder paid to the final shareholder', async () => {
    const { bank, bankAddress, investor, investorAddress, token, tokenAddress, first, second } =
      await loadFixture(deployFixture)
    await token.mint(bankAddress, 15n)
    expect(await investor.getShareholders()).to.deep.equal([
      [first.address, 1n],
      [second.address, 2n]
    ])
    const distribution = bank.distributeTokenDividends(tokenAddress, 10n)
    await expect(distribution)
      .to.emit(bank, 'DividendDistributionTriggered')
      .withArgs(investorAddress, tokenAddress, 10n)
    await expect(distribution)
      .to.emit(investor, 'DividendDistributed')
      .withArgs(bankAddress, tokenAddress, 10n, 2n)
    expect(await token.balanceOf(first.address)).to.equal(3n)
    expect(await token.balanceOf(second.address)).to.equal(7n)
    expect(await token.balanceOf(investorAddress)).to.equal(0n)
    expect(await token.balanceOf(bankAddress)).to.equal(5n)
  })

  it('forwards native funds and assigns the full remainder when the first shareholder rounds to zero', async () => {
    const { owner, first, second, bank, bankAddress, investorAddress } =
      await loadFixture(deployFixture)
    await owner.sendTransaction({ to: bankAddress, value: 5n })
    const firstBefore = await ethers.provider.getBalance(first.address)
    const secondBefore = await ethers.provider.getBalance(second.address)
    await expect(bank.distributeNativeDividends(2n))
      .to.emit(bank, 'DividendDistributionTriggered')
      .withArgs(investorAddress, ethers.ZeroAddress, 2n)
    expect(await ethers.provider.getBalance(first.address)).to.equal(firstBefore)
    expect(await ethers.provider.getBalance(second.address)).to.equal(secondBefore + 2n)
    expect(await ethers.provider.getBalance(bankAddress)).to.equal(3n)
  })

  it('rejects empty, unsupported and unfunded dividend requests without moving funds', async () => {
    const { bank, bankAddress, token, tokenAddress, first } = await loadFixture(deployFixture)
    await token.mint(bankAddress, 5n)
    await expect(bank.distributeNativeDividends(0n)).to.be.revertedWithCustomError(
      bank,
      'Bank__ZeroAmount'
    )
    await expect(bank.distributeNativeDividends(1n))
      .to.be.revertedWithCustomError(bank, 'Bank__InsufficientBalance')
      .withArgs(1n, 0n)
    await expect(bank.distributeTokenDividends(first.address, 1n))
      .to.be.revertedWithCustomError(bank, 'Bank__UnsupportedToken')
      .withArgs(first.address)
    await expect(bank.distributeTokenDividends(tokenAddress, 0n)).to.be.revertedWithCustomError(
      bank,
      'Bank__ZeroAmount'
    )
    await expect(bank.distributeTokenDividends(tokenAddress, 6n))
      .to.be.revertedWithCustomError(bank, 'Bank__InsufficientBalance')
      .withArgs(6n, 5n)
    expect(await token.balanceOf(bankAddress)).to.equal(5n)
  })

  it('retains treasury funds when no Investor is registered', async () => {
    const { bank, bankAddress, token, tokenAddress, officer } = await loadFixture(deployFixture)
    await officer.setDeployedContract('Investor', ethers.ZeroAddress)
    await token.mint(bankAddress, 10n)
    await expect(bank.distributeTokenDividends(tokenAddress, 10n)).to.be.revertedWithCustomError(
      bank,
      'Bank__InvestorContractNotFound'
    )
    expect(await token.balanceOf(bankAddress)).to.equal(10n)
  })
})
