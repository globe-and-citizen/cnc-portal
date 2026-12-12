import { expect } from 'chai'
import { ethers, initializeHardhat, loadFixture } from './hardhat-context.js'

before(initializeHardhat)

for (const accountName of ['CashRemunerationEIP712', 'ExpenseAccountEIP712'] as const) {
  describe(`${accountName} treasury withdrawals`, () => {
    async function deployFixture() {
      const [owner, bank, outsider] = await ethers.getSigners()
      const fundedToken = await ethers.deployContract('MockERC20', ['Funded', 'FND'])
      const emptyToken = await ethers.deployContract('MockERC20', ['Empty', 'EMP'])
      const tokens = [await emptyToken.getAddress(), await fundedToken.getAddress()]
      const officer = await ethers.deployContract('MockOfficer')
      const implementation = await ethers.deployContract(accountName)
      const beacon = await ethers.deployContract('Beacon', [await implementation.getAddress()])
      const initialize = implementation.interface.encodeFunctionData('initialize', [
        owner.address,
        tokens
      ])
      await officer.deployBeaconProxy(await beacon.getAddress(), initialize, accountName)
      const accountAddress = await officer.findDeployedContract(accountName)
      const account =
        accountName === 'CashRemunerationEIP712'
          ? await ethers.getContractAt('CashRemunerationEIP712', accountAddress)
          : await ethers.getContractAt('ExpenseAccountEIP712', accountAddress)
      return { account, accountAddress, bank, fundedToken, officer, outsider, owner }
    }

    it('sweeps native currency and funded supported tokens into the registered Bank', async () => {
      const { account, accountAddress, bank, fundedToken, officer, owner } =
        await loadFixture(deployFixture)
      await officer.setDeployedContract('Bank', bank.address)
      await fundedToken.mint(accountAddress, 25n)
      await owner.sendTransaction({ to: accountAddress, value: 10n })
      const bankBalance = await ethers.provider.getBalance(bank.address)
      const withdrawal = account.ownerWithdrawAllToBank()
      await expect(withdrawal)
        .to.emit(account, 'OwnerTreasuryWithdrawNative')
        .withArgs(owner.address, 10n)
      await expect(withdrawal)
        .to.emit(account, 'OwnerTreasuryWithdrawToken')
        .withArgs(owner.address, await fundedToken.getAddress(), 25n)
      expect(await ethers.provider.getBalance(bank.address)).to.equal(bankBalance + 10n)
      expect(await fundedToken.balanceOf(bank.address)).to.equal(25n)
      expect(await ethers.provider.getBalance(accountAddress)).to.equal(0n)
      expect(await fundedToken.balanceOf(accountAddress)).to.equal(0n)
      const emptyWithdrawal = account.ownerWithdrawAllToBank()
      await expect(emptyWithdrawal).not.to.emit(account, 'OwnerTreasuryWithdrawNative')
      await expect(emptyWithdrawal).not.to.emit(account, 'OwnerTreasuryWithdrawToken')
    })

    it('preserves funds when the bank is missing or the caller is not the owner', async () => {
      const { account, accountAddress, bank, fundedToken, officer, outsider } =
        await loadFixture(deployFixture)
      await fundedToken.mint(accountAddress, 25n)
      await expect(account.ownerWithdrawAllToBank()).to.be.revertedWithCustomError(
        account,
        accountName + '__BankContractNotFound'
      )
      await officer.setDeployedContract('Bank', bank.address)
      await expect(account.connect(outsider).ownerWithdrawAllToBank())
        .to.be.revertedWithCustomError(account, 'OwnableUnauthorizedAccount')
        .withArgs(outsider.address)
      expect(await fundedToken.balanceOf(accountAddress)).to.equal(25n)
    })
  })
}
