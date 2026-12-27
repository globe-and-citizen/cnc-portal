import { expect } from 'chai'
import { ethers, initializeHardhat, loadFixture, time, upgrades } from './hardhat-context.js'
import type { ExpenseAccountEIP712 } from '../typechain-types/index.js'
import type { SignerWithAddress } from './hardhat-context.js'
import type { AddressLike } from 'ethers'

before(initializeHardhat)

describe('ExpenseAccountEIP712V2', function () {
  let owner: SignerWithAddress
  let approvedAddress: SignerWithAddress
  let recipient: SignerWithAddress
  let other: SignerWithAddress

  async function deployExpenseAccountFixture() {
    ;[owner, approvedAddress, recipient, other] = await ethers.getSigners()

    const USDT = await ethers.getContractFactory('MockERC20')
    const usdt = await USDT.deploy('USDT', 'USDT')
    await usdt.waitForDeployment()

    const USDC = await ethers.getContractFactory('MockERC20')
    const usdc = await USDC.deploy('USDC', 'USDC')
    await usdc.waitForDeployment()

    // Deploy through a proxy; the implementation's constructor now calls
    // `_disableInitializers()`, so `initialize` can only be invoked on a proxy.
    const ExpenseAccount = await ethers.getContractFactory('ExpenseAccountEIP712')
    const expenseAccount = (await upgrades.deployProxy(
      ExpenseAccount,
      [owner.address, [await usdt.getAddress(), await usdc.getAddress()]],
      { initializer: 'initialize', unsafeAllow: ['constructor'] }
    )) as unknown as ExpenseAccountEIP712
    await expenseAccount.waitForDeployment()

    // Fund the contract with native tokens
    await owner.sendTransaction({
      to: await expenseAccount.getAddress(),
      value: ethers.parseEther('10')
    })

    // Fund contract with ERC20 tokens
    await usdt.mint(await expenseAccount.getAddress(), ethers.parseEther('10000'))
    await usdc.mint(await expenseAccount.getAddress(), ethers.parseEther('10000'))

    return {
      expenseAccount,
      owner,
      approvedAddress,
      recipient,
      other,
      usdt,
      usdc
    }
  }

  interface CreateBudgetLimitParams {
    amount?: bigint
    frequencyType?: number
    customFrequency?: bigint | number
    startDate?: number
    endDate?: number
    tokenAddress?: string
    approvedAddress: AddressLike
  }

  interface SignatureDomainOverrides {
    chainId?: bigint
    verifyingContract?: string
  }

  function createBudgetLimit({
    amount = ethers.parseEther('1000'),
    frequencyType = 3, // Monthly
    customFrequency = 0n,
    startDate = Math.floor(Date.now() / 1000) - 86400, // Started yesterday
    endDate = Math.floor(Date.now() / 1000) + 30 * 86400, // Ends in 30 days
    tokenAddress = ethers.ZeroAddress, // Native token by default
    approvedAddress
  }: CreateBudgetLimitParams) {
    return {
      amount,
      frequencyType,
      customFrequency,
      startDate,
      endDate,
      tokenAddress,
      approvedAddress
    }
  }

  async function createSignature(
    owner: SignerWithAddress,
    budgetLimit: Record<string, unknown>,
    expenseAccount: ExpenseAccountEIP712,
    domainOverrides: SignatureDomainOverrides = {}
  ) {
    const domain = {
      name: 'CNCExpenseAccount',
      version: '1',
      chainId: domainOverrides.chainId ?? (await ethers.provider.getNetwork()).chainId,
      verifyingContract: domainOverrides.verifyingContract ?? (await expenseAccount.getAddress())
    }

    const types = {
      BudgetLimit: [
        { name: 'amount', type: 'uint256' },
        { name: 'frequencyType', type: 'uint8' },
        { name: 'customFrequency', type: 'uint256' },
        { name: 'startDate', type: 'uint256' },
        { name: 'endDate', type: 'uint256' },
        { name: 'tokenAddress', type: 'address' },
        { name: 'approvedAddress', type: 'address' }
      ]
    }

    const signature = await owner.signTypedData(domain, types, budgetLimit)
    return signature
  }

  describe('Deployment', function () {
    it('sets the right owner', async function () {
      const { expenseAccount, owner } = await loadFixture(deployExpenseAccountFixture)
      expect(await expenseAccount.owner()).to.equal(owner.address)
    })

    it('initializes supported tokens', async function () {
      const { expenseAccount, usdt, usdc } = await loadFixture(deployExpenseAccountFixture)
      expect(await expenseAccount.isTokenSupported(await usdt.getAddress())).to.equal(true)
      expect(await expenseAccount.isTokenSupported(await usdc.getAddress())).to.equal(true)
    })
  })

  describe('transfer funding', () => {
    for (const asset of ['native', 'token'] as const) {
      it(`preserves the allowance when ${asset} funds are insufficient`, async () => {
        const { expenseAccount, owner, approvedAddress, recipient, usdc } = await loadFixture(
          deployExpenseAccountFixture
        )
        const account = await expenseAccount.getAddress()
        const tokenAddress = asset === 'token' ? await usdc.getAddress() : ethers.ZeroAddress
        const available =
          asset === 'token'
            ? await usdc.balanceOf(account)
            : await ethers.provider.getBalance(account)
        const amount = available + 1n
        const limit = createBudgetLimit({
          amount,
          tokenAddress,
          approvedAddress: approvedAddress.address
        })
        const signature = await createSignature(owner, limit, expenseAccount)
        const hash = ethers.keccak256(signature)
        expect(await expenseAccount.validateTransfer(limit, amount, hash)).to.equal(true)
        const transfer = expenseAccount
          .connect(approvedAddress)
          .transfer(recipient.address, amount, limit, signature)
        if (asset === 'token') {
          await expect(transfer)
            .to.be.revertedWithCustomError(
              expenseAccount,
              'ExpenseAccountEIP712__InsufficientTokenBalance'
            )
            .withArgs(tokenAddress, amount, available)
        } else {
          await expect(transfer)
            .to.be.revertedWithCustomError(
              expenseAccount,
              'ExpenseAccountEIP712__InsufficientNativeBalance'
            )
            .withArgs(amount, available)
        }
        expect((await expenseAccount.getExpenseBalance(hash)).totalWithdrawn).to.equal(0n)
      })
    }
  })

  describe('Native Token Transfers', function () {
    it('transfers native tokens with valid signature', async function () {
      const { expenseAccount, owner, approvedAddress, recipient } = await loadFixture(
        deployExpenseAccountFixture
      )

      const budgetLimit = createBudgetLimit({
        amount: ethers.parseEther('1'),
        approvedAddress: approvedAddress.address
      })

      const signature = await createSignature(owner, budgetLimit, expenseAccount)

      const initialBalance = await ethers.provider.getBalance(recipient.address)

      await expect(
        expenseAccount
          .connect(approvedAddress)
          .transfer(recipient.address, ethers.parseEther('0.5'), budgetLimit, signature)
      ).to.emit(expenseAccount, 'Transfer')

      const finalBalance = await ethers.provider.getBalance(recipient.address)
      expect(finalBalance - initialBalance).to.equal(ethers.parseEther('0.5'))
    })

    it('allows multiple transfers within monthly budget', async function () {
      const { expenseAccount, owner, approvedAddress, recipient } = await loadFixture(
        deployExpenseAccountFixture
      )

      const budgetLimit = createBudgetLimit({
        amount: ethers.parseEther('1'),
        approvedAddress: approvedAddress.address
      })

      const signature = await createSignature(owner, budgetLimit, expenseAccount)

      // First transfer
      await expenseAccount
        .connect(approvedAddress)
        .transfer(recipient.address, ethers.parseEther('0.3'), budgetLimit, signature)

      // Second transfer in same period
      await expenseAccount
        .connect(approvedAddress)
        .transfer(recipient.address, ethers.parseEther('0.3'), budgetLimit, signature)

      // Check total withdrawn
      const signatureHash = ethers.keccak256(signature)
      const expenseBalance = await expenseAccount.getExpenseBalance(signatureHash)
      expect(expenseBalance.totalWithdrawn).to.equal(ethers.parseEther('0.6'))
    })

    it('resets monthly budget for new period', async function () {
      const { expenseAccount, owner, approvedAddress, recipient } = await loadFixture(
        deployExpenseAccountFixture
      )

      // Use future dates to avoid timestamp issues
      const startDate = Date.UTC(2030, 0, 1, 0, 0, 0) / 1000 // Jan 1, 2030
      const endDate = Date.UTC(2030, 2, 1, 0, 0, 0) / 1000 // Mar 1, 2030 (2 months later)

      const budgetLimit = createBudgetLimit({
        amount: ethers.parseEther('1'),
        startDate: startDate,
        endDate: endDate, // Explicitly set endDate to be after startDate
        approvedAddress: approvedAddress.address
      })

      const signature = await createSignature(owner, budgetLimit, expenseAccount)
      const signatureHash = ethers.keccak256(signature)

      // Set time to start date
      await time.setNextBlockTimestamp(startDate)

      // Use full budget in current period
      await expenseAccount
        .connect(approvedAddress)
        .transfer(recipient.address, ethers.parseEther('1'), budgetLimit, signature)

      // Try to transfer more in same period - should fail
      await expect(
        expenseAccount
          .connect(approvedAddress)
          .transfer(recipient.address, ethers.parseEther('0.1'), budgetLimit, signature)
      ).to.be.revertedWithCustomError(
        expenseAccount,
        'ExpenseAccountEIP712__AmountExceedsPeriodBudget'
      )

      // Check that we're tracking the correct period
      const expenseBalance = await expenseAccount.getExpenseBalance(signatureHash)
      const currentPeriod = await expenseAccount.getCurrentPeriod(budgetLimit)
      expect(expenseBalance.lastWithdrawnPeriod).to.equal(currentPeriod)
    })

    it('[AC-US-ACCOUNTS-EXP-002-04] enforces the remaining recurring budget', async function () {
      const { expenseAccount, owner, approvedAddress, recipient } = await loadFixture(
        deployExpenseAccountFixture
      )

      // Use future dates to avoid timestamp conflicts
      const mondayTimestamp = Date.UTC(2030, 0, 7, 0, 0, 0) / 1000 // Jan 7, 2030 (Monday)
      const endDate = Date.UTC(2030, 0, 28, 0, 0, 0) / 1000 // Jan 28, 2030

      const budgetLimit = createBudgetLimit({
        amount: ethers.parseEther('1'),
        frequencyType: 2, // Weekly
        startDate: mondayTimestamp,
        endDate: endDate,
        approvedAddress: approvedAddress.address
      })

      const signature = await createSignature(owner, budgetLimit, expenseAccount)

      // Set time to Monday
      await time.setNextBlockTimestamp(mondayTimestamp)

      // First transfer - 0.6 ETH
      await expenseAccount
        .connect(approvedAddress)
        .transfer(recipient.address, ethers.parseEther('0.6'), budgetLimit, signature)

      // Second transfer - 0.4 ETH (total 1.0 ETH - at limit)
      await expenseAccount
        .connect(approvedAddress)
        .transfer(recipient.address, ethers.parseEther('0.4'), budgetLimit, signature)

      // Third transfer in same week - should fail (exceeds weekly budget)
      await expect(
        expenseAccount
          .connect(approvedAddress)
          .transfer(recipient.address, ethers.parseEther('0.1'), budgetLimit, signature)
      ).to.be.revertedWithCustomError(
        expenseAccount,
        'ExpenseAccountEIP712__AmountExceedsPeriodBudget'
      )

      // Move to next Monday (new week)
      const nextMonday = Date.UTC(2030, 0, 14, 0, 0, 0) / 1000 // Jan 14, 2030
      await time.setNextBlockTimestamp(nextMonday)

      // Should be able to transfer again in new week (budget resets)
      await expenseAccount
        .connect(approvedAddress)
        .transfer(recipient.address, ethers.parseEther('0.5'), budgetLimit, signature)
    })
  })

  describe('ERC20 Token Transfers', function () {
    it('transfers USDT with valid signature', async function () {
      const { expenseAccount, owner, approvedAddress, recipient, usdt } = await loadFixture(
        deployExpenseAccountFixture
      )

      const budgetLimit = createBudgetLimit({
        amount: ethers.parseEther('500'),
        tokenAddress: await usdt.getAddress(),
        approvedAddress: approvedAddress.address
      })

      const signature = await createSignature(owner, budgetLimit, expenseAccount)

      const initialBalance = await usdt.balanceOf(recipient.address)

      await expect(
        expenseAccount
          .connect(approvedAddress)
          .transfer(recipient.address, ethers.parseEther('100'), budgetLimit, signature)
      ).to.emit(expenseAccount, 'TokenTransfer')

      const finalBalance = await usdt.balanceOf(recipient.address)
      expect(finalBalance - initialBalance).to.equal(ethers.parseEther('100'))
    })

    it('transfers USDC with valid signature', async function () {
      const { expenseAccount, owner, approvedAddress, recipient, usdc } = await loadFixture(
        deployExpenseAccountFixture
      )

      const budgetLimit = createBudgetLimit({
        amount: ethers.parseEther('300'),
        tokenAddress: await usdc.getAddress(),
        approvedAddress: approvedAddress.address
      })

      const signature = await createSignature(owner, budgetLimit, expenseAccount)

      await expect(
        expenseAccount
          .connect(approvedAddress)
          .transfer(recipient.address, ethers.parseEther('150'), budgetLimit, signature)
      ).to.emit(expenseAccount, 'TokenTransfer')
    })

    it('transfers tokens that do not return a boolean', async function () {
      const { expenseAccount, owner, approvedAddress, recipient } = await loadFixture(
        deployExpenseAccountFixture
      )
      const NoReturnToken = await ethers.getContractFactory('MockNoReturnERC20')
      const noReturnToken = await NoReturnToken.deploy()
      const tokenAddress = await noReturnToken.getAddress()
      const amount = ethers.parseEther('100')

      await expenseAccount.addTokenSupport(tokenAddress)
      await noReturnToken.mint(await expenseAccount.getAddress(), amount)

      const budgetLimit = createBudgetLimit({
        amount,
        tokenAddress,
        approvedAddress: approvedAddress.address
      })
      const signature = await createSignature(owner, budgetLimit, expenseAccount)

      await expenseAccount
        .connect(approvedAddress)
        .transfer(recipient.address, amount, budgetLimit, signature)

      expect(await noReturnToken.balanceOf(recipient.address)).to.equal(amount)
    })
  })

  describe('Validation', function () {
    it('[AC-US-ACCOUNTS-EXP-001-05] rejects an approval signed for another contract or network', async function () {
      const { expenseAccount, owner, approvedAddress, recipient, other } = await loadFixture(
        deployExpenseAccountFixture
      )
      const budgetLimit = createBudgetLimit({ approvedAddress: approvedAddress.address })
      const { chainId } = await ethers.provider.getNetwork()

      const wrongContractSignature = await createSignature(owner, budgetLimit, expenseAccount, {
        verifyingContract: other.address
      })
      const wrongNetworkSignature = await createSignature(owner, budgetLimit, expenseAccount, {
        chainId: chainId + 1n
      })

      for (const signature of [wrongContractSignature, wrongNetworkSignature]) {
        await expect(
          expenseAccount
            .connect(approvedAddress)
            .transfer(recipient.address, ethers.parseEther('0.5'), budgetLimit, signature)
        ).to.be.revertedWithCustomError(expenseAccount, 'ExpenseAccountEIP712__SignerNotAuthorized')
      }
    })

    it('rejects transfer with unsupported token', async function () {
      const { expenseAccount, owner, approvedAddress, recipient } = await loadFixture(
        deployExpenseAccountFixture
      )

      // Create a mock unsupported token
      const UnsupportedToken = await ethers.getContractFactory('MockERC20')
      const unsupportedToken = await UnsupportedToken.deploy('UNSUPPORTED', 'UNSPT')
      await unsupportedToken.waitForDeployment()

      // Fund the contract with the unsupported token
      await unsupportedToken.mint(await expenseAccount.getAddress(), ethers.parseEther('1000'))

      const budgetLimit = createBudgetLimit({
        amount: ethers.parseEther('100'),
        tokenAddress: await unsupportedToken.getAddress(), // Use unsupported token
        approvedAddress: approvedAddress.address
      })

      const signature = await createSignature(owner, budgetLimit, expenseAccount)

      await expect(
        expenseAccount
          .connect(approvedAddress)
          .transfer(recipient.address, ethers.parseEther('50'), budgetLimit, signature)
      ).to.be.revertedWithCustomError(expenseAccount, 'ExpenseAccountEIP712__TokenNotSupported')
    })

    for (const [frequencyType, label] of [
      [0, 'one-time'],
      [2, 'weekly']
    ] as const) {
      it(`[AC-US-ACCOUNTS-EXP-003-05] rejects a disabled ${label} approval without moving funds`, async function () {
        const { expenseAccount, owner, approvedAddress, recipient, usdc } = await loadFixture(
          deployExpenseAccountFixture
        )
        const budgetLimit = createBudgetLimit({
          amount: ethers.parseEther('1'),
          frequencyType,
          tokenAddress: await usdc.getAddress(),
          approvedAddress: approvedAddress.address
        })
        const signature = await createSignature(owner, budgetLimit, expenseAccount)
        const signatureHash = ethers.keccak256(signature)
        const amount = ethers.parseEther('0.25')

        if (frequencyType === 2) {
          await expenseAccount
            .connect(approvedAddress)
            .transfer(recipient.address, amount, budgetLimit, signature)
        }

        await expenseAccount.deactivateApproval(signatureHash)
        const recipientBefore = await usdc.balanceOf(recipient.address)
        const contractBefore = await usdc.balanceOf(await expenseAccount.getAddress())
        const usageBefore = await expenseAccount.getExpenseBalance(signatureHash)
        expect(usageBefore.state).to.equal(2)

        await expect(
          expenseAccount
            .connect(approvedAddress)
            .transfer(recipient.address, amount, budgetLimit, signature)
        ).to.be.revertedWithCustomError(expenseAccount, 'ExpenseAccountEIP712__ApprovalInactive')

        expect(await usdc.balanceOf(recipient.address)).to.equal(recipientBefore)
        expect(await usdc.balanceOf(await expenseAccount.getAddress())).to.equal(contractBefore)
        const usageAfter = await expenseAccount.getExpenseBalance(signatureHash)
        expect(usageAfter.state).to.equal(usageBefore.state)
        expect(usageAfter.totalWithdrawn).to.equal(usageBefore.totalWithdrawn)

        await expenseAccount.activateApproval(signatureHash)
        await expenseAccount
          .connect(approvedAddress)
          .transfer(recipient.address, amount, budgetLimit, signature)
        expect(await usdc.balanceOf(recipient.address)).to.equal(recipientBefore + amount)
      })
    }

    it('[AC-US-ACCOUNTS-EXP-003-06] preserves signed limits and expiry after reactivation', async function () {
      const { expenseAccount, owner, approvedAddress, recipient } = await loadFixture(
        deployExpenseAccountFixture
      )
      const currentTime = await time.latest()
      const budgetLimit = createBudgetLimit({
        amount: ethers.parseEther('1'),
        frequencyType: 1,
        startDate: currentTime - 60,
        endDate: currentTime + 3600,
        approvedAddress: approvedAddress.address
      })
      const signature = await createSignature(owner, budgetLimit, expenseAccount)
      const signatureHash = ethers.keccak256(signature)

      await expenseAccount
        .connect(approvedAddress)
        .transfer(recipient.address, ethers.parseEther('0.4'), budgetLimit, signature)
      await expenseAccount.deactivateApproval(signatureHash)
      await expenseAccount.activateApproval(signatureHash)

      await expenseAccount
        .connect(approvedAddress)
        .transfer(recipient.address, ethers.parseEther('0.6'), budgetLimit, signature)

      await expect(
        expenseAccount
          .connect(approvedAddress)
          .transfer(recipient.address, 1n, budgetLimit, signature)
      ).to.be.revertedWithCustomError(
        expenseAccount,
        'ExpenseAccountEIP712__AmountExceedsPeriodBudget'
      )

      await time.increaseTo(budgetLimit.endDate + 1)
      await expect(
        expenseAccount
          .connect(approvedAddress)
          .transfer(recipient.address, 1n, budgetLimit, signature)
      ).to.be.revertedWithCustomError(expenseAccount, 'ExpenseAccountEIP712__ApprovalExpired')
    })

    it('[AC-US-ACCOUNTS-EXP-002-05] rejects a transfer from a recipient outside the approval', async function () {
      const { expenseAccount, owner, approvedAddress, recipient, other } = await loadFixture(
        deployExpenseAccountFixture
      )

      const budgetLimit = createBudgetLimit({
        approvedAddress: approvedAddress.address
      })

      const signature = await createSignature(owner, budgetLimit, expenseAccount)

      await expect(
        expenseAccount
          .connect(other)
          .transfer(recipient.address, ethers.parseEther('0.5'), budgetLimit, signature)
      ).to.be.revertedWithCustomError(expenseAccount, 'ExpenseAccountEIP712__SpenderNotApproved')
    })

    it('[AC-US-ACCOUNTS-EXP-002-11] rejects transfer with invalid signature', async function () {
      const { expenseAccount, approvedAddress, recipient, other } = await loadFixture(
        deployExpenseAccountFixture
      )

      const budgetLimit = createBudgetLimit({
        approvedAddress: approvedAddress.address
      })

      const invalidSignature = await createSignature(other, budgetLimit, expenseAccount) // Signed by wrong person

      await expect(
        expenseAccount
          .connect(approvedAddress)
          .transfer(recipient.address, ethers.parseEther('0.5'), budgetLimit, invalidSignature)
      ).to.be.revertedWithCustomError(expenseAccount, 'ExpenseAccountEIP712__SignerNotAuthorized')
    })

    it('[AC-US-ACCOUNTS-EXP-002-10] rejects a transfer outside the approval date range', async function () {
      const { expenseAccount, owner, approvedAddress, recipient } = await loadFixture(
        deployExpenseAccountFixture
      )

      const currentTime = await time.latest()

      // Test case 1: Approval not yet active (before start date)
      // Use a timestamp far in the future
      const farFuture = currentTime + 365 * 86400 // 1 year from now
      const futureBudgetLimit = createBudgetLimit({
        startDate: farFuture,
        endDate: farFuture + 30 * 86400,
        approvedAddress: approvedAddress.address
      })

      const futureSignature = await createSignature(owner, futureBudgetLimit, expenseAccount)

      await expect(
        expenseAccount
          .connect(approvedAddress)
          .transfer(recipient.address, ethers.parseEther('0.5'), futureBudgetLimit, futureSignature)
      ).to.be.revertedWithCustomError(expenseAccount, 'ExpenseAccountEIP712__ApprovalNotActive')

      // Test case 2: Approval expired (after end date)
      // Use a timestamp far in the past
      const farPast = Date.UTC(2020, 0, 1, 0, 0, 0, 0) / 1000 // Jan 1, 2020
      const pastBudgetLimit = createBudgetLimit({
        startDate: farPast,
        endDate: farPast + 30 * 86400, // Ended long ago
        approvedAddress: approvedAddress.address
      })

      const pastSignature = await createSignature(owner, pastBudgetLimit, expenseAccount)

      await expect(
        expenseAccount
          .connect(approvedAddress)
          .transfer(recipient.address, ethers.parseEther('0.5'), pastBudgetLimit, pastSignature)
      ).to.be.revertedWithCustomError(expenseAccount, 'ExpenseAccountEIP712__ApprovalExpired')
    })

    it('rejects transfer exceeding single withdrawal limit', async function () {
      const { expenseAccount, owner, approvedAddress, recipient } = await loadFixture(
        deployExpenseAccountFixture
      )

      const budgetLimit = createBudgetLimit({
        amount: ethers.parseEther('1'),
        approvedAddress: approvedAddress.address
      })

      const signature = await createSignature(owner, budgetLimit, expenseAccount)

      await expect(
        expenseAccount
          .connect(approvedAddress)
          .transfer(recipient.address, ethers.parseEther('1.5'), budgetLimit, signature)
      ).to.be.revertedWithCustomError(
        expenseAccount,
        'ExpenseAccountEIP712__AmountExceedsBudgetLimit'
      )
    })

    it('rejects one-time transfer exceeding total budget', async function () {
      const { expenseAccount, owner, approvedAddress, recipient } = await loadFixture(
        deployExpenseAccountFixture
      )

      const budgetLimit = createBudgetLimit({
        amount: ethers.parseEther('1'),
        frequencyType: 0, // OneTime
        approvedAddress: approvedAddress.address
      })

      const signature = await createSignature(owner, budgetLimit, expenseAccount)

      // Second transfer exceeding total
      await expect(
        expenseAccount
          .connect(approvedAddress)
          .transfer(recipient.address, ethers.parseEther('1.1'), budgetLimit, signature)
      ).to.be.revertedWithCustomError(
        expenseAccount,
        'ExpenseAccountEIP712__AmountExceedsBudgetLimit'
      )
    })

    /**
     * Covers:
     * - [AC-US-ACCOUNTS-EXP-002-06]
     * - [AC-US-ACCOUNTS-EXP-002-10]
     */
    it('rejects a second transfer from an exhausted one-time approval', async function () {
      const { expenseAccount, owner, approvedAddress, recipient } = await loadFixture(
        deployExpenseAccountFixture
      )

      const budgetLimit = createBudgetLimit({
        amount: ethers.parseEther('1'),
        frequencyType: 0, // OneTime
        approvedAddress: approvedAddress.address
      })

      const signature = await createSignature(owner, budgetLimit, expenseAccount)

      // First transfer - should work
      await expenseAccount
        .connect(approvedAddress)
        .transfer(recipient.address, ethers.parseEther('0.5'), budgetLimit, signature)

      // Second transfer - should fail even if within budget amount
      await expect(
        expenseAccount
          .connect(approvedAddress)
          .transfer(recipient.address, ethers.parseEther('0.5'), budgetLimit, signature)
      ).to.be.revertedWithCustomError(
        expenseAccount,
        'ExpenseAccountEIP712__OneTimeBudgetAlreadyUsed'
      )
    })
  })

  describe('Period Calculations', function () {
    it('calculates daily periods', async function () {
      const { expenseAccount } = await loadFixture(deployExpenseAccountFixture)

      // Use future date to avoid epoch issues
      const startDate = Date.UTC(2030, 0, 1, 0, 0, 0) / 1000 // Jan 1, 2030

      const budgetLimit = createBudgetLimit({
        frequencyType: 1, // Daily
        startDate: startDate,
        approvedAddress: approvedAddress.address
      })

      // 1 day after start = period 1
      const period = await expenseAccount.getPeriod(budgetLimit, startDate + 86400)
      expect(period).to.equal(1)
    })

    it('calculates weekly periods', async function () {
      const { expenseAccount } = await loadFixture(deployExpenseAccountFixture)

      // Use a known Monday in the future
      const mondayTimestamp = Date.UTC(2030, 0, 7, 0, 0, 0) / 1000 // Jan 7, 2030 (Monday)

      const budgetLimit = createBudgetLimit({
        frequencyType: 2, // Weekly
        startDate: mondayTimestamp,
        approvedAddress: approvedAddress.address
      })

      // 7 days after start = period 1
      const period = await expenseAccount.getPeriod(budgetLimit, mondayTimestamp + 604800)
      expect(period).to.equal(1)
    })

    it('calculates monthly periods', async function () {
      const { expenseAccount } = await loadFixture(deployExpenseAccountFixture)

      // Use future dates
      const startDate = Date.UTC(2030, 0, 1, 0, 0, 0) / 1000 // Jan 1, 2030

      const budgetLimit = createBudgetLimit({
        frequencyType: 3, // Monthly
        startDate: startDate,
        approvedAddress: approvedAddress.address
      })

      // March 1, 2030 should be period 2 (Jan=0, Feb=1, Mar=2)
      const march1Timestamp = Date.UTC(2030, 2, 1, 0, 0, 0) / 1000 // Mar 1, 2030
      const period = await expenseAccount.getPeriod(budgetLimit, march1Timestamp)
      expect(period).to.equal(2)
    })
  })

  describe('EIP-712 Replay Protection', function () {
    it('rejects replay of a one-time signed budget after it has been fully consumed', async function () {
      const { expenseAccount, owner, approvedAddress, recipient } = await loadFixture(
        deployExpenseAccountFixture
      )

      const budgetLimit = createBudgetLimit({
        amount: ethers.parseEther('1'),
        frequencyType: 0, // OneTime
        approvedAddress: approvedAddress.address
      })

      const signature = await createSignature(owner, budgetLimit, expenseAccount)
      const signatureHash = ethers.keccak256(signature)

      // First withdrawal — succeeds
      await expenseAccount
        .connect(approvedAddress)
        .transfer(recipient.address, ethers.parseEther('1'), budgetLimit, signature)

      // State reflects the one-time budget was consumed
      const balance = await expenseAccount.getExpenseBalance(signatureHash)
      expect(balance.totalWithdrawn).to.equal(ethers.parseEther('1'))

      // Second attempt reusing the exact same (budgetLimit, signature) pair must revert
      // with the OneTimeBudgetAlreadyUsed custom error (replay protection for one-time budgets).
      await expect(
        expenseAccount
          .connect(approvedAddress)
          .transfer(recipient.address, ethers.parseEther('1'), budgetLimit, signature)
      ).to.be.revertedWithCustomError(
        expenseAccount,
        'ExpenseAccountEIP712__OneTimeBudgetAlreadyUsed'
      )
    })

    it('rejects replay of a consumed one-time budget even for a tiny amount', async function () {
      const { expenseAccount, owner, approvedAddress, recipient } = await loadFixture(
        deployExpenseAccountFixture
      )

      const budgetLimit = createBudgetLimit({
        amount: ethers.parseEther('5'),
        frequencyType: 0, // OneTime
        approvedAddress: approvedAddress.address
      })

      const signature = await createSignature(owner, budgetLimit, expenseAccount)

      // Use only a portion — the one-time budget is still considered consumed.
      await expenseAccount
        .connect(approvedAddress)
        .transfer(recipient.address, ethers.parseEther('0.01'), budgetLimit, signature)

      // Any replay of the same signature/budget pair fails.
      await expect(
        expenseAccount
          .connect(approvedAddress)
          .transfer(recipient.address, 1n, budgetLimit, signature)
      ).to.be.revertedWithCustomError(
        expenseAccount,
        'ExpenseAccountEIP712__OneTimeBudgetAlreadyUsed'
      )
    })
  })
})
