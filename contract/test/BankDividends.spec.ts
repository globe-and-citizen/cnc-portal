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

  it('completes native payouts around a failing shareholder and keeps the owed share out of reach of Bank', async () => {
    const { owner, first, bank, bankAddress, investor, investorAddress } =
      await loadFixture(deployFixture)
    const recipient = await ethers.deployContract('MockDividendRecipient')
    const recipientAddress = await recipient.getAddress()
    await recipient.setMode(1)
    await investor.individualMint(recipientAddress, 1n)
    await owner.sendTransaction({ to: bankAddress, value: 1000n })

    await expect(bank.distributeNativeDividends(100n)).to.changeEtherBalance(ethers, first, 25n)
    await bank.distributeNativeDividends(200n)
    await bank.transfer(first.address, 700n)
    expect(await ethers.provider.getBalance(bankAddress)).to.equal(0n)
    expect(await ethers.provider.getBalance(investorAddress)).to.equal(75n)

    await recipient.setMode(0)
    await recipient.claim(investorAddress, ethers.ZeroAddress)
    expect(await ethers.provider.getBalance(recipientAddress)).to.equal(75n)
    expect(await ethers.provider.getBalance(investorAddress)).to.equal(0n)
  })

  it('keeps debts separate per token and claimable after Bank drops the token or the shares move', async () => {
    const { first, second, bank, bankAddress, investor, investorAddress } =
      await loadFixture(deployFixture)
    const tokenA = await ethers.deployContract('MockBlocklistERC20')
    const tokenB = await ethers.deployContract('MockBlocklistERC20')
    const [addressA, addressB] = [await tokenA.getAddress(), await tokenB.getAddress()]
    for (const [token, address, amount] of [
      [tokenA, addressA, 30n],
      [tokenB, addressB, 60n]
    ] as const) {
      await bank.addTokenSupport(address)
      await token.mint(bankAddress, amount)
      await token.setBlocked(first.address, true)
      await bank.distributeTokenDividends(address, amount)
    }

    await investor.connect(first).transfer(second.address, 1n)
    await bank.removeTokenSupport(addressA)
    await tokenA.setBlocked(first.address, false)
    await expect(
      investor.connect(second).claimUnpaidDividend(addressA)
    ).to.be.revertedWithCustomError(investor, 'Investor__ZeroAmount')
    await investor.connect(first).claimUnpaidDividend(addressA)
    expect(await tokenA.balanceOf(first.address)).to.equal(10n)
    expect(await tokenA.balanceOf(investorAddress)).to.equal(0n)

    await expect(investor.connect(first).claimUnpaidDividend(addressB)).to.revert(ethers)
    expect(await investor.getUnpaidDividend(addressB, first.address)).to.equal(20n)
    expect(await tokenB.balanceOf(investorAddress)).to.equal(20n)
  })

  it('pays tokens that return no value instead of recording a failed payment', async () => {
    const { first, bank, bankAddress, investor } = await loadFixture(deployFixture)
    const token = await ethers.deployContract('MockNoReturnERC20')
    const tokenAddress = await token.getAddress()
    await bank.addTokenSupport(tokenAddress)
    await token.mint(bankAddress, 9n)
    await bank.distributeTokenDividends(tokenAddress, 9n)
    expect(await token.balanceOf(first.address)).to.equal(3n)
    expect(await investor.getUnpaidDividend(tokenAddress, first.address)).to.equal(0n)
  })

  it('never records a debt for a healthy shareholder when the caller supplies too little gas', async () => {
    const { owner, first, second, bank, bankAddress, investor } = await loadFixture(deployFixture)
    const recipient = await ethers.deployContract('MockDividendRecipient')
    const recipientAddress = await recipient.getAddress()
    await investor.individualMint(recipientAddress, 1n)
    await owner.sendTransaction({ to: bankAddress, value: 100_000n })

    let completed = 0
    let reverted = 0
    for (let gasLimit = 90_000n; gasLimit <= 330_000n; gasLimit += 10_000n) {
      try {
        await (await bank.distributeNativeDividends(400n, { gasLimit })).wait()
        completed++
      } catch {
        reverted++
      }
    }
    expect(completed).to.be.greaterThan(0)
    expect(reverted).to.be.greaterThan(0)
    for (const shareholder of [first.address, second.address, recipientAddress]) {
      expect(await investor.getUnpaidDividend(ethers.ZeroAddress, shareholder)).to.equal(0n)
    }
  })
})
