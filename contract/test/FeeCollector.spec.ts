import { ethers, initializeHardhat, upgrades } from './hardhat-context.js'
import { expect } from 'chai'
import type { FeeCollector, MockERC20 } from '../typechain-types/index.js'
import type { SignerWithAddress } from './hardhat-context.js'

before(initializeHardhat)

describe('FeeCollector', () => {
  let feeCollector: FeeCollector
  let owner: SignerWithAddress
  let user1: SignerWithAddress
  let user2: SignerWithAddress
  let mockUSDT: MockERC20
  let mockUSDC: MockERC20

  const ERRORS = {
    ZERO_ADDRESS: 'FeeCollector__ZeroAddress',
    EMPTY_TYPE: 'FeeCollector__EmptyContractType',
    INVALID_BPS: 'FeeCollector__InvalidBps',
    DUPLICATE_TYPE: 'FeeCollector__DuplicateContractType',
    TOKEN_SUPPORT_ZERO_ADDRESS: 'TokenSupport__ZeroAddress',
    TOKEN_ALREADY_SUPPORTED: 'TokenSupport__AlreadyAdded',
    TOKEN_NOT_SUPPORTED: 'FeeCollector__TokenNotSupported',
    TOKEN_SUPPORT_NOT_FOUND: 'TokenSupport__NotFound',
    AMOUNT_ZERO: 'FeeCollector__ZeroAmount',
    UNAUTHORIZED: 'OwnableUnauthorizedAccount'
  } as const

  const INITIAL_CONFIGS = [
    { contractType: 'BANK', feeBps: 50 }, // 0.5%
    { contractType: 'CASH_REMUNERATION', feeBps: 100 }, // 1%
    { contractType: 'EXPENSE_ACCOUNT', feeBps: 75 } // 0.75%
  ]

  async function deployMockTokens() {
    const MockToken = await ethers.getContractFactory('MockERC20')
    mockUSDT = (await MockToken.deploy('USDT', 'USDT')) as unknown as MockERC20
    mockUSDC = (await MockToken.deploy('USDC', 'USDC')) as unknown as MockERC20

    return [await mockUSDT.getAddress(), await mockUSDC.getAddress()]
  }

  async function deployFeeCollector(configs = INITIAL_CONFIGS, tokens: string[] = []) {
    const FeeCollectorFactory = await ethers.getContractFactory('FeeCollector')
    return (await upgrades.deployProxy(FeeCollectorFactory, [owner.address, configs, tokens], {
      initializer: 'initialize',
      unsafeAllow: ['constructor']
    })) as unknown as FeeCollector
  }

  describe('fee payments', () => {
    it('rejects invalid native and ERC20 fees without accepting funds', async () => {
      ;[owner, user1] = await ethers.getSigners()
      const [supported] = await deployMockTokens()
      feeCollector = await deployFeeCollector(INITIAL_CONFIGS, [supported])
      await expect(feeCollector.payFee('', { value: 1n })).to.be.revertedWithCustomError(
        feeCollector,
        ERRORS.EMPTY_TYPE
      )
      await expect(feeCollector.payFee('BANK')).to.be.revertedWithCustomError(
        feeCollector,
        ERRORS.AMOUNT_ZERO
      )
      await expect(feeCollector.payFeeToken('', supported, 1n)).to.be.revertedWithCustomError(
        feeCollector,
        ERRORS.EMPTY_TYPE
      )
      await expect(feeCollector.payFeeToken('BANK', user1.address, 1n))
        .to.be.revertedWithCustomError(feeCollector, ERRORS.TOKEN_NOT_SUPPORTED)
        .withArgs(user1.address)
      await expect(feeCollector.payFeeToken('BANK', supported, 0n)).to.be.revertedWithCustomError(
        feeCollector,
        ERRORS.AMOUNT_ZERO
      )
      expect(await feeCollector.getBalance()).to.equal(0n)
      expect(await feeCollector.getTokenBalance(supported)).to.equal(0n)
    })
  })

  describe('Initialization', () => {
    beforeEach(async () => {
      ;[owner, user1, user2] = await ethers.getSigners()
    })

    it('initializes the owner, balance, and fee configurations', async () => {
      feeCollector = await deployFeeCollector()

      expect(await feeCollector.owner()).to.equal(owner.address)
      expect(await feeCollector.getBalance()).to.equal(0)

      const configs = await feeCollector.getAllFeeConfigs()
      expect(configs.length).to.equal(3)
      expect(configs[0].contractType).to.equal('BANK')
      expect(configs[0].feeBps).to.equal(50)
      expect(configs[1].contractType).to.equal('CASH_REMUNERATION')
      expect(configs[1].feeBps).to.equal(100)
      expect(configs[2].contractType).to.equal('EXPENSE_ACCOUNT')
      expect(configs[2].feeBps).to.equal(75)
    })

    it('initializes with supported tokens', async () => {
      const tokenAddresses = await deployMockTokens()
      feeCollector = await deployFeeCollector(INITIAL_CONFIGS, tokenAddresses)

      expect(await feeCollector.isTokenSupported(tokenAddresses[0])).to.be.true
      expect(await feeCollector.isTokenSupported(tokenAddresses[1])).to.be.true
    })

    it('rejects zero address as owner', async () => {
      const FeeCollectorFactory = await ethers.getContractFactory('FeeCollector')
      const tempProxy = (await upgrades.deployProxy(FeeCollectorFactory, [owner.address, [], []], {
        initializer: 'initialize',
        unsafeAllow: ['constructor']
      })) as unknown as FeeCollector

      await expect(
        upgrades.deployProxy(FeeCollectorFactory, [ethers.ZeroAddress, INITIAL_CONFIGS, []], {
          initializer: 'initialize',
          unsafeAllow: ['constructor']
        })
      ).to.be.revertedWithCustomError(tempProxy, ERRORS.ZERO_ADDRESS)
    })

    it('rejects empty contract type', async () => {
      const invalidConfigs = [
        { contractType: '', feeBps: 50 },
        { contractType: 'BANK', feeBps: 100 }
      ]

      const FeeCollectorFactory = await ethers.getContractFactory('FeeCollector')
      const tempProxy = (await upgrades.deployProxy(FeeCollectorFactory, [owner.address, [], []], {
        initializer: 'initialize',
        unsafeAllow: ['constructor']
      })) as unknown as FeeCollector

      await expect(
        upgrades.deployProxy(FeeCollectorFactory, [owner.address, invalidConfigs, []], {
          initializer: 'initialize',
          unsafeAllow: ['constructor']
        })
      ).to.be.revertedWithCustomError(tempProxy, ERRORS.EMPTY_TYPE)
    })

    it('rejects invalid BPS (> 10000)', async () => {
      const invalidConfigs = [
        { contractType: 'BANK', feeBps: 50 },
        { contractType: 'INVALID', feeBps: 10001 } // Invalid: > 100%
      ]

      const FeeCollectorFactory = await ethers.getContractFactory('FeeCollector')
      const tempProxy = (await upgrades.deployProxy(FeeCollectorFactory, [owner.address, [], []], {
        initializer: 'initialize',
        unsafeAllow: ['constructor']
      })) as unknown as FeeCollector

      await expect(
        upgrades.deployProxy(FeeCollectorFactory, [owner.address, invalidConfigs, []], {
          initializer: 'initialize',
          unsafeAllow: ['constructor']
        })
      ).to.be.revertedWithCustomError(tempProxy, ERRORS.INVALID_BPS)
    })

    it('rejects duplicate contract types', async () => {
      const duplicateConfigs = [
        { contractType: 'BANK', feeBps: 50 },
        { contractType: 'BANK', feeBps: 100 } // Duplicate
      ]

      const FeeCollectorFactory = await ethers.getContractFactory('FeeCollector')
      const tempProxy = (await upgrades.deployProxy(FeeCollectorFactory, [owner.address, [], []], {
        initializer: 'initialize',
        unsafeAllow: ['constructor']
      })) as unknown as FeeCollector

      await expect(
        upgrades.deployProxy(FeeCollectorFactory, [owner.address, duplicateConfigs, []], {
          initializer: 'initialize',
          unsafeAllow: ['constructor']
        })
      ).to.be.revertedWithCustomError(tempProxy, ERRORS.DUPLICATE_TYPE)
    })

    it('rejects zero token address in initialization', async () => {
      const FeeCollectorFactory = await ethers.getContractFactory('FeeCollector')
      const tempProxy = (await upgrades.deployProxy(FeeCollectorFactory, [owner.address, [], []], {
        initializer: 'initialize',
        unsafeAllow: ['constructor']
      })) as unknown as FeeCollector

      await expect(
        upgrades.deployProxy(
          FeeCollectorFactory,
          [owner.address, INITIAL_CONFIGS, [ethers.ZeroAddress]],
          {
            initializer: 'initialize',
            unsafeAllow: ['constructor']
          }
        )
      ).to.be.revertedWithCustomError(tempProxy, ERRORS.ZERO_ADDRESS)
    })

    it('allows initialization with empty configs array', async () => {
      feeCollector = await deployFeeCollector([])

      expect(await feeCollector.owner()).to.equal(owner.address)
      const configs = await feeCollector.getAllFeeConfigs()
      expect(configs.length).to.equal(0)
    })

    it('does not allow reinitialization', async () => {
      feeCollector = await deployFeeCollector()

      await expect(feeCollector.initialize(owner.address, [], [])).to.be.revert(ethers)
    })

    it('accepts maximum valid BPS (10000 = 100%)', async () => {
      const maxBpsConfigs = [{ contractType: 'MAX_FEE', feeBps: 10000 }]

      feeCollector = await deployFeeCollector(maxBpsConfigs)

      expect(await feeCollector.getFeeFor('MAX_FEE')).to.equal(10000)
    })

    it('accepts zero BPS', async () => {
      const zeroBpsConfigs = [{ contractType: 'NO_FEE', feeBps: 0 }]

      feeCollector = await deployFeeCollector(zeroBpsConfigs)

      expect(await feeCollector.getFeeFor('NO_FEE')).to.equal(0)
    })
  })

  describe('Fee Configuration Queries', () => {
    beforeEach(async () => {
      ;[owner, user1, user2] = await ethers.getSigners()
      feeCollector = await deployFeeCollector()
    })

    it('returns correct fee for configured contract types', async () => {
      expect(await feeCollector.getFeeFor('BANK')).to.equal(50)
      expect(await feeCollector.getFeeFor('CASH_REMUNERATION')).to.equal(100)
      expect(await feeCollector.getFeeFor('EXPENSE_ACCOUNT')).to.equal(75)
    })

    it('returns zero for unconfigured contract types', async () => {
      expect(await feeCollector.getFeeFor('UNKNOWN_TYPE')).to.equal(0)
      expect(await feeCollector.getFeeFor('NON_EXISTENT')).to.equal(0)
    })

    it('returns every configured fee', async () => {
      const configs = await feeCollector.getAllFeeConfigs()

      expect(configs.length).to.equal(3)
      expect(configs[0].contractType).to.equal('BANK')
      expect(configs[0].feeBps).to.equal(50)
      expect(configs[1].contractType).to.equal('CASH_REMUNERATION')
      expect(configs[1].feeBps).to.equal(100)
      expect(configs[2].contractType).to.equal('EXPENSE_ACCOUNT')
      expect(configs[2].feeBps).to.equal(75)
    })

    it('handles case-sensitive contract type lookups', async () => {
      expect(await feeCollector.getFeeFor('BANK')).to.equal(50)
      expect(await feeCollector.getFeeFor('bank')).to.equal(0) // Different case
      expect(await feeCollector.getFeeFor('Bank')).to.equal(0) // Different case
    })

    it('returns empty array when no configs are set', async () => {
      const emptyFeeCollector = await deployFeeCollector([])
      const configs = await emptyFeeCollector.getAllFeeConfigs()

      expect(configs.length).to.equal(0)
    })
  })

  describe('Receiving Native Tokens', () => {
    beforeEach(async () => {
      ;[owner, user1, user2] = await ethers.getSigners()
      feeCollector = await deployFeeCollector()
    })

    it('accepts native token deposits via receive function', async () => {
      const depositAmount = ethers.parseEther('10')

      await expect(async () =>
        owner.sendTransaction({
          to: await feeCollector.getAddress(),
          value: depositAmount
        })
      ).to.changeEtherBalance(ethers, feeCollector, depositAmount)

      expect(await feeCollector.getBalance()).to.equal(depositAmount)
    })

    it('accepts multiple deposits from different addresses', async () => {
      const amount1 = ethers.parseEther('5')
      const amount2 = ethers.parseEther('3')
      const amount3 = ethers.parseEther('2')

      await user1.sendTransaction({
        to: await feeCollector.getAddress(),
        value: amount1
      })

      await user2.sendTransaction({
        to: await feeCollector.getAddress(),
        value: amount2
      })

      await owner.sendTransaction({
        to: await feeCollector.getAddress(),
        value: amount3
      })

      const totalAmount = amount1 + amount2 + amount3
      expect(await feeCollector.getBalance()).to.equal(totalAmount)
    })

    it('accepts zero value deposits', async () => {
      await owner.sendTransaction({
        to: await feeCollector.getAddress(),
        value: 0
      })

      expect(await feeCollector.getBalance()).to.equal(0)
    })

    it('tracks balance after multiple deposits', async () => {
      const deposits = [
        ethers.parseEther('1'),
        ethers.parseEther('2.5'),
        ethers.parseEther('0.1'),
        ethers.parseEther('5')
      ]

      let expectedTotal = 0n

      for (const amount of deposits) {
        await owner.sendTransaction({
          to: await feeCollector.getAddress(),
          value: amount
        })
        expectedTotal += amount
      }

      expect(await feeCollector.getBalance()).to.equal(expectedTotal)
    })
  })

  describe('Token Support Management', () => {
    beforeEach(async () => {
      ;[owner, user1, user2] = await ethers.getSigners()
      const supportedTokens = await deployMockTokens()
      feeCollector = await deployFeeCollector(INITIAL_CONFIGS, supportedTokens)
    })

    it('allows owner to add token support', async () => {
      const MockToken = await ethers.getContractFactory('MockERC20')
      const newToken = (await MockToken.deploy('DAI', 'DAI')) as unknown as MockERC20

      await expect(feeCollector.addTokenSupport(await newToken.getAddress()))
        .to.emit(feeCollector, 'TokenSupportAdded')
        .withArgs(await newToken.getAddress())

      expect(await feeCollector.isTokenSupported(await newToken.getAddress())).to.be.true
    })

    it('[AC-US-MICROPAYMENTS-003-05] rejects an already supported token', async () => {
      await expect(
        feeCollector.addTokenSupport(await mockUSDT.getAddress())
      ).to.be.revertedWithCustomError(feeCollector, ERRORS.TOKEN_ALREADY_SUPPORTED)
    })

    it('does not allow adding zero address token', async () => {
      await expect(feeCollector.addTokenSupport(ethers.ZeroAddress)).to.be.revertedWithCustomError(
        feeCollector,
        ERRORS.TOKEN_SUPPORT_ZERO_ADDRESS
      )
    })

    it('allows owner to remove token support', async () => {
      await expect(feeCollector.removeTokenSupport(await mockUSDT.getAddress()))
        .to.emit(feeCollector, 'TokenSupportRemoved')
        .withArgs(await mockUSDT.getAddress())

      expect(await feeCollector.isTokenSupported(await mockUSDT.getAddress())).to.be.false
    })

    it('[AC-US-MICROPAYMENTS-003-05] rejects removal of an unsupported token', async () => {
      const MockToken = await ethers.getContractFactory('MockERC20')
      const newToken = (await MockToken.deploy('DAI', 'DAI')) as unknown as MockERC20

      await expect(
        feeCollector.removeTokenSupport(await newToken.getAddress())
      ).to.be.revertedWithCustomError(feeCollector, ERRORS.TOKEN_SUPPORT_NOT_FOUND)
    })

    it('does not allow non-owner to manage token support', async () => {
      await expect(feeCollector.connect(user1).addTokenSupport(await mockUSDC.getAddress()))
        .to.be.revertedWithCustomError(feeCollector, ERRORS.UNAUTHORIZED)
        .withArgs(user1.address)

      await expect(feeCollector.connect(user1).removeTokenSupport(await mockUSDT.getAddress()))
        .to.be.revertedWithCustomError(feeCollector, ERRORS.UNAUTHORIZED)
        .withArgs(user1.address)
    })
  })

  describe('ERC20 Token Balances and Withdrawals', () => {
    beforeEach(async () => {
      ;[owner, user1, user2] = await ethers.getSigners()
      const supportedTokens = await deployMockTokens()
      feeCollector = await deployFeeCollector(INITIAL_CONFIGS, supportedTokens)
    })

    it('returns ERC20 balance for supported token', async () => {
      const amount = ethers.parseUnits('250', 6)
      await mockUSDT.mint(await feeCollector.getAddress(), amount)

      expect(await feeCollector.getTokenBalance(await mockUSDT.getAddress())).to.equal(amount)
    })

    it('reverts balance query for unsupported token', async () => {
      const MockToken = await ethers.getContractFactory('MockERC20')
      const unsupportedToken = (await MockToken.deploy(
        'UNSUPPORTED',
        'UNS'
      )) as unknown as MockERC20

      await expect(
        feeCollector.getTokenBalance(await unsupportedToken.getAddress())
      ).to.be.revertedWithCustomError(feeCollector, ERRORS.TOKEN_NOT_SUPPORTED)
    })

    it('[AC-US-MICROPAYMENTS-006-02] sweeps every supported ERC20 balance', async () => {
      const usdtAmount = ethers.parseUnits('100', 6)
      const usdcAmount = ethers.parseUnits('250', 6)
      await mockUSDT.mint(await feeCollector.getAddress(), usdtAmount)
      await mockUSDC.mint(await feeCollector.getAddress(), usdcAmount)

      const tx = feeCollector.withdraw()

      await expect(tx).to.changeTokenBalances(
        ethers,
        mockUSDT,
        [feeCollector, owner],
        [-usdtAmount, usdtAmount]
      )
      await expect(feeCollector.withdraw()).to.not.be.revert(ethers) // idempotent no-op after sweep
      expect(await mockUSDT.balanceOf(await feeCollector.getAddress())).to.equal(0)
      expect(await mockUSDC.balanceOf(await feeCollector.getAddress())).to.equal(0)
    })

    it('skips supported tokens with zero balance', async () => {
      const amount = ethers.parseUnits('10', 6)
      await mockUSDT.mint(await feeCollector.getAddress(), amount)
      // mockUSDC is supported but has zero balance — sweep should not move it
      const tx = feeCollector.withdraw()
      await expect(tx).to.changeTokenBalances(
        ethers,
        mockUSDT,
        [feeCollector, owner],
        [-amount, amount]
      )
      await expect(tx).to.changeTokenBalances(ethers, mockUSDC, [feeCollector, owner], [0n, 0n])
    })

    it('does not allow non-owner to trigger token sweep', async () => {
      const amount = ethers.parseUnits('10', 6)
      await mockUSDT.mint(await feeCollector.getAddress(), amount)

      await expect(feeCollector.connect(user1).withdraw())
        .to.be.revertedWithCustomError(feeCollector, ERRORS.UNAUTHORIZED)
        .withArgs(user1.address)
    })
  })

  describe('Withdrawals', () => {
    beforeEach(async () => {
      ;[owner, user1, user2] = await ethers.getSigners()
      const supportedTokens = await deployMockTokens()
      feeCollector = await deployFeeCollector(INITIAL_CONFIGS, supportedTokens)

      // Fund the contract with native
      await owner.sendTransaction({
        to: await feeCollector.getAddress(),
        value: ethers.parseEther('100')
      })
    })

    it('sweeps full native balance to owner when no beneficiary is set', async () => {
      const fullBalance = await feeCollector.getBalance()

      await expect(() => feeCollector.withdraw()).to.changeEtherBalance(ethers, owner, fullBalance)
      expect(await feeCollector.getBalance()).to.equal(0)
    })

    it('[AC-US-MICROPAYMENTS-006-02] sweeps native and token balances in one call', async () => {
      const usdtAmount = ethers.parseUnits('500', 6)
      const usdcAmount = ethers.parseUnits('750', 6)
      await mockUSDT.mint(await feeCollector.getAddress(), usdtAmount)
      await mockUSDC.mint(await feeCollector.getAddress(), usdcAmount)

      const fullNative = await feeCollector.getBalance()

      const tx = feeCollector.withdraw()
      await expect(tx).to.changeEtherBalance(ethers, owner, fullNative)
      await expect(tx).to.changeTokenBalances(
        ethers,
        mockUSDT,
        [feeCollector, owner],
        [-usdtAmount, usdtAmount]
      )
      await expect(tx).to.changeTokenBalances(
        ethers,
        mockUSDC,
        [feeCollector, owner],
        [-usdcAmount, usdcAmount]
      )

      expect(await feeCollector.getBalance()).to.equal(0)
      expect(await mockUSDT.balanceOf(await feeCollector.getAddress())).to.equal(0)
      expect(await mockUSDC.balanceOf(await feeCollector.getAddress())).to.equal(0)
    })

    it('routes the sweep to the fee beneficiary when set', async () => {
      await expect(feeCollector.setFeeBeneficiary(user2.address))
        .to.emit(feeCollector, 'FeeBeneficiaryUpdated')
        .withArgs(ethers.ZeroAddress, user2.address)

      const fullNative = await feeCollector.getBalance()
      const tx = feeCollector.withdraw()
      await expect(tx).to.changeEtherBalance(ethers, user2, fullNative)
      await expect(tx).to.emit(feeCollector, 'Withdrawn').withArgs(user2.address, fullNative)
    })

    it('[AC-US-MICROPAYMENTS-004-02] falls back to owner when beneficiary is cleared', async () => {
      await feeCollector.setFeeBeneficiary(user2.address)
      expect(await feeCollector.getFeeBeneficiary()).to.equal(user2.address)
      await feeCollector.setFeeBeneficiary(ethers.ZeroAddress)
      expect(await feeCollector.getFeeBeneficiary()).to.equal(ethers.ZeroAddress)

      const fullNative = await feeCollector.getBalance()
      await expect(() => feeCollector.withdraw()).to.changeEtherBalance(ethers, owner, fullNative)
    })

    it('[AC-US-MICROPAYMENTS-006-04] rejects a non-owner withdrawal', async () => {
      await expect(feeCollector.connect(user1).withdraw())
        .to.be.revertedWithCustomError(feeCollector, ERRORS.UNAUTHORIZED)
        .withArgs(user1.address)
    })

    it('[AC-US-MICROPAYMENTS-004-04] rejects a non-owner beneficiary change', async () => {
      await expect(feeCollector.connect(user1).setFeeBeneficiary(user2.address))
        .to.be.revertedWithCustomError(feeCollector, ERRORS.UNAUTHORIZED)
        .withArgs(user1.address)
    })

    it('[AC-US-MICROPAYMENTS-006-06] is a no-op when every balance is zero', async () => {
      const emptyFeeCollector = await deployFeeCollector()
      await expect(emptyFeeCollector.withdraw()).to.not.be.revert(ethers)
      expect(await emptyFeeCollector.getBalance()).to.equal(0)
    })
  })

  describe('Balance Tracking', () => {
    beforeEach(async () => {
      ;[owner, user1, user2] = await ethers.getSigners()
      feeCollector = await deployFeeCollector()
    })

    it('reports a zero balance after a full sweep', async () => {
      // Initial deposit
      await owner.sendTransaction({
        to: await feeCollector.getAddress(),
        value: ethers.parseEther('50')
      })

      expect(await feeCollector.getBalance()).to.equal(ethers.parseEther('50'))

      // Additional deposit
      await user1.sendTransaction({
        to: await feeCollector.getAddress(),
        value: ethers.parseEther('30')
      })

      expect(await feeCollector.getBalance()).to.equal(ethers.parseEther('80'))

      // Full sweep
      await feeCollector.withdraw()

      expect(await feeCollector.getBalance()).to.equal(0)
    })

    it('matches contract balance with getBalance()', async () => {
      const depositAmount = ethers.parseEther('25')

      await owner.sendTransaction({
        to: await feeCollector.getAddress(),
        value: depositAmount
      })

      const contractBalance = await ethers.provider.getBalance(await feeCollector.getAddress())
      const reportedBalance = await feeCollector.getBalance()

      expect(reportedBalance).to.equal(contractBalance)
      expect(reportedBalance).to.equal(depositAmount)
    })
  })

  describe('Reentrancy Protection', () => {
    beforeEach(async () => {
      ;[owner, user1, user2] = await ethers.getSigners()
      feeCollector = await deployFeeCollector()
    })

    it('prevents reentrancy attacks on withdraw', async () => {
      // Deploy a malicious contract that attempts reentrancy
      const MaliciousContract = await ethers.getContractFactory('MaliciousReentrancy')
      const malicious = await MaliciousContract.deploy()

      // Fund the fee collector
      await owner.sendTransaction({
        to: await feeCollector.getAddress(),
        value: ethers.parseEther('10')
      })

      // Transfer ownership to malicious contract so withdraw passes onlyOwner
      await feeCollector.transferOwnership(await malicious.getAddress())

      // Attempt reentrancy attack. The outer withdraw call triggers a native
      // transfer to the malicious owner, whose receive() re-enters withdraw.
      // The re-entrant call reverts via nonReentrant, causing the native
      // transfer (.call) to return false, which surfaces as WithdrawalFailed.
      await expect(malicious.attack(await feeCollector.getAddress())).to.be.revertedWithCustomError(
        feeCollector,
        'FeeCollector__WithdrawalFailed'
      )
    })
  })

  describe('Edge Cases', () => {
    beforeEach(async () => {
      ;[owner, user1, user2] = await ethers.getSigners()
    })

    it('handles large number of fee configurations', async () => {
      const largeConfigs = Array.from({ length: 50 }, (_, i) => ({
        contractType: `TYPE_${i}`,
        feeBps: (i * 10) % 10000
      }))

      feeCollector = await deployFeeCollector(largeConfigs)

      const configs = await feeCollector.getAllFeeConfigs()
      expect(configs.length).to.equal(50)

      expect(await feeCollector.getFeeFor('TYPE_0')).to.equal(0)
      expect(await feeCollector.getFeeFor('TYPE_10')).to.equal(100)
      expect(await feeCollector.getFeeFor('TYPE_49')).to.equal(490)
    })

    it('handles very small wei amounts', async () => {
      feeCollector = await deployFeeCollector()

      const smallAmount = 1n // 1 wei

      await owner.sendTransaction({
        to: await feeCollector.getAddress(),
        value: smallAmount
      })

      expect(await feeCollector.getBalance()).to.equal(smallAmount)

      await feeCollector.withdraw()
      expect(await feeCollector.getBalance()).to.equal(0)
    })

    it('handles contract type with special characters', async () => {
      const specialConfigs = [
        { contractType: 'TYPE-WITH-DASH', feeBps: 50 },
        { contractType: 'TYPE_WITH_UNDERSCORE', feeBps: 100 },
        { contractType: 'TYPE.WITH.DOT', feeBps: 150 }
      ]

      feeCollector = await deployFeeCollector(specialConfigs)

      expect(await feeCollector.getFeeFor('TYPE-WITH-DASH')).to.equal(50)
      expect(await feeCollector.getFeeFor('TYPE_WITH_UNDERSCORE')).to.equal(100)
      expect(await feeCollector.getFeeFor('TYPE.WITH.DOT')).to.equal(150)
    })

    it('handles very long contract type names', async () => {
      const longTypeName = 'A'.repeat(100)
      const longTypeConfigs = [{ contractType: longTypeName, feeBps: 200 }]

      feeCollector = await deployFeeCollector(longTypeConfigs)

      expect(await feeCollector.getFeeFor(longTypeName)).to.equal(200)
    })
  })

  describe('Ownership Transfer', () => {
    beforeEach(async () => {
      ;[owner, user1, user2] = await ethers.getSigners()
      feeCollector = await deployFeeCollector()

      // Fund the contract
      await owner.sendTransaction({
        to: await feeCollector.getAddress(),
        value: ethers.parseEther('50')
      })
    })

    it('allows new owner to withdraw after ownership transfer', async () => {
      await feeCollector.transferOwnership(user1.address)

      const fullBalance = await feeCollector.getBalance()

      await expect(() => feeCollector.connect(user1).withdraw()).to.changeEtherBalance(
        ethers,
        user1,
        fullBalance
      )
    })

    it('does not allow previous owner to withdraw after transfer', async () => {
      await feeCollector.transferOwnership(user1.address)

      await expect(feeCollector.connect(owner).withdraw())
        .to.be.revertedWithCustomError(feeCollector, ERRORS.UNAUTHORIZED)
        .withArgs(owner.address)
    })
  })

  describe('Fee Configuration Management (setFee)', () => {
    beforeEach(async () => {
      ;[owner, user1, user2] = await ethers.getSigners()
      feeCollector = await deployFeeCollector()
    })

    it('allows owner to add a new fee config', async () => {
      await expect(feeCollector.setFee('NEW_TYPE', 123))
        .to.emit(feeCollector, 'FeeConfigUpdated')
        .withArgs('NEW_TYPE', 123)

      expect(await feeCollector.getFeeFor('NEW_TYPE')).to.equal(123)
      const configs = await feeCollector.getAllFeeConfigs()
      expect(configs.length).to.equal(4)
    })

    it('allows owner to update an existing fee config', async () => {
      await expect(feeCollector.setFee('BANK', 999))
        .to.emit(feeCollector, 'FeeConfigUpdated')
        .withArgs('BANK', 999)

      expect(await feeCollector.getFeeFor('BANK')).to.equal(999)
      const configs = await feeCollector.getAllFeeConfigs()
      expect(configs.length).to.equal(3)
    })

    it('does not allow non-owner to set fee', async () => {
      await expect(feeCollector.connect(user1).setFee('BANK', 100))
        .to.be.revertedWithCustomError(feeCollector, ERRORS.UNAUTHORIZED)
        .withArgs(user1.address)
    })

    it('rejects empty contract type', async () => {
      await expect(feeCollector.setFee('', 100)).to.be.revertedWithCustomError(
        feeCollector,
        ERRORS.EMPTY_TYPE
      )
    })

    it('rejects invalid BPS (> 10000)', async () => {
      await expect(feeCollector.setFee('BANK', 10001)).to.be.revertedWithCustomError(
        feeCollector,
        ERRORS.INVALID_BPS
      )
    })
  })
})
