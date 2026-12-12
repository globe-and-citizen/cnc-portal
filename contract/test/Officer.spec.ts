import { parseUnits } from 'ethers'
import { expect } from 'chai'
import { ethers, initializeHardhat, upgrades } from './hardhat-context.js'
import type { SignerWithAddress } from './hardhat-context.js'
import {
  Bank__factory,
  BoardOfDirectors__factory,
  ExpenseAccountEIP712__factory,
  Elections__factory,
  Proposals__factory,
  Investor__factory,
  SafeDepositRouter__factory
} from '../typechain-types/index.js'
import type { Beacon, FeeCollector, MockERC20, Officer } from '../typechain-types/index.js'

before(initializeHardhat)

describe('Officer Contract', function () {
  let officer: Officer
  let bankAccount: Bank__factory
  let investor: Investor__factory
  let electionsContract: Elections__factory
  let expenseAccount: ExpenseAccountEIP712__factory
  let proposalsContract: Proposals__factory
  let safeDepositRouter: SafeDepositRouter__factory
  let feeCollector: FeeCollector
  let bankAccountBeacon: Beacon
  let investorBeacon: Beacon
  let electionsBeacon: Beacon
  let expenseAccountBeacon: Beacon
  let proposalsBeacon: Beacon
  let safeDepositRouterBeacon: Beacon
  let boardOfDirectors: BoardOfDirectors__factory
  let bodBeacon: Beacon
  let owner: SignerWithAddress
  let addr1: SignerWithAddress
  let addr2: SignerWithAddress
  let addr3: SignerWithAddress
  let mockUSDT: MockERC20
  let mockUSDC: MockERC20
  let supportedTokenAddresses: string[]

  async function deployOfficerInstance(
    beaconConfigs: { beaconType: string; beaconAddress: string }[] = [],
    deployments: { contractType: string; initializerData: string }[] = [],
    isDeployAllContracts = false
  ) {
    // Deploy Officer through a proxy; the implementation's constructor now calls
    // `_disableInitializers()`, so `initialize` can only be invoked on a proxy.
    const OfficerFactory = await ethers.getContractFactory('Officer')
    const instance = (await upgrades.deployProxy(
      OfficerFactory,
      [await owner.getAddress(), beaconConfigs, deployments, isDeployAllContracts],
      {
        initializer: 'initialize',
        constructorArgs: [await feeCollector.getAddress()],
        unsafeAllow: ['constructor', 'state-variable-immutable']
      }
    )) as unknown as Officer
    await instance.waitForDeployment()
    return instance
  }

  beforeEach(async function () {
    ;[owner, addr1, addr2, addr3] = await ethers.getSigners()

    const MockToken = await ethers.getContractFactory('MockERC20')
    mockUSDT = (await MockToken.deploy('USDT', 'USDT')) as unknown as MockERC20
    mockUSDC = (await MockToken.deploy('USDC', 'USDC')) as unknown as MockERC20
    supportedTokenAddresses = [await mockUSDT.getAddress(), await mockUSDC.getAddress()]

    const FeeCollector = await ethers.getContractFactory('FeeCollector')
    feeCollector = (await upgrades.deployProxy(
      FeeCollector,
      [owner.address, [], supportedTokenAddresses],
      {
        initializer: 'initialize',
        unsafeAllow: ['constructor']
      }
    )) as unknown as FeeCollector

    // Deploy implementation contracts
    bankAccount = await ethers.getContractFactory('Bank')
    bankAccountBeacon = (await upgrades.deployBeacon(bankAccount, {
      unsafeAllow: ['constructor']
    })) as unknown as Beacon

    investor = await ethers.getContractFactory('Investor')
    investorBeacon = (await upgrades.deployBeacon(investor, {
      unsafeAllow: ['constructor']
    })) as unknown as Beacon

    electionsContract = await ethers.getContractFactory('Elections')
    electionsBeacon = (await upgrades.deployBeacon(electionsContract, {
      unsafeAllow: ['constructor']
    })) as unknown as Beacon

    boardOfDirectors = await ethers.getContractFactory('BoardOfDirectors')
    bodBeacon = (await upgrades.deployBeacon(boardOfDirectors, {
      unsafeAllow: ['constructor']
    })) as unknown as Beacon

    expenseAccount = await ethers.getContractFactory('ExpenseAccountEIP712')
    expenseAccountBeacon = (await upgrades.deployBeacon(expenseAccount, {
      unsafeAllow: ['constructor']
    })) as unknown as Beacon

    proposalsContract = await ethers.getContractFactory('Proposals')
    proposalsBeacon = (await upgrades.deployBeacon(proposalsContract, {
      unsafeAllow: ['constructor']
    })) as unknown as Beacon

    //  ADD: Deploy SafeDepositRouter beacon
    safeDepositRouter = await ethers.getContractFactory('SafeDepositRouter')
    safeDepositRouterBeacon = (await upgrades.deployBeacon(safeDepositRouter, {
      unsafeAllow: ['constructor']
    })) as unknown as Beacon

    // Deploy Officer contract
    officer = await deployOfficerInstance()

    // Configure beacons
    await officer.connect(owner).configureBeacon('Bank', await bankAccountBeacon.getAddress())
    await officer.connect(owner).configureBeacon('Investor', await investorBeacon.getAddress())
    await officer.connect(owner).configureBeacon('Elections', await electionsBeacon.getAddress())
    await officer.connect(owner).configureBeacon('BoardOfDirectors', await bodBeacon.getAddress())
    await officer
      .connect(owner)
      .configureBeacon('ExpenseAccountEIP712', await expenseAccountBeacon.getAddress())
    //  ADD: Configure SafeDepositRouter beacon
    await officer
      .connect(owner)
      .configureBeacon('SafeDepositRouter', await safeDepositRouterBeacon.getAddress())
  })

  describe('Contract Deployment', () => {
    it('deploys contracts via BeaconProxy', async function () {
      const electionsInitData = electionsContract.interface.encodeFunctionData('initialize', [
        owner.address
      ])

      const bankInitData = bankAccount.interface.encodeFunctionData('initialize', [
        [],
        owner.address
      ])

      const investorInitData = investor.interface.encodeFunctionData('initialize', [
        'Bitcoin',
        'BTC',
        owner.address
      ])

      const expenseInitData = expenseAccount.interface.encodeFunctionData('initialize', [
        owner.address,
        supportedTokenAddresses
      ])

      //  ADD: SafeDepositRouter initialization data
      const safeDepositRouterInitData = safeDepositRouter.interface.encodeFunctionData(
        'initialize',
        [
          // owner
          addr1.address, // safeAddress (using addr1 as placeholder)
          [await mockUSDC.getAddress(), await mockUSDT.getAddress()],
          parseUnits('1', 6) // multiplier
        ]
      )

      await expect(
        officer.connect(owner).deployBeaconProxy('Elections', electionsInitData)
      ).to.emit(officer, 'ElectionsDeployed')

      const deployedContracts = await officer.getTeam()
      expect(deployedContracts.length).to.equal(2)
      expect(deployedContracts[0].contractType).to.equal('Elections')
      expect(deployedContracts[0].contractAddress).to.not.equal(ethers.ZeroAddress)

      await expect(officer.connect(owner).deployBeaconProxy('Bank', bankInitData)).to.emit(
        officer,
        'BankDeployed'
      )

      await expect(
        officer.connect(owner).deployBeaconProxy('ExpenseAccountEIP712', expenseInitData)
      ).to.emit(officer, 'ExpenseAccountEIP712Deployed')

      await expect(officer.connect(owner).deployBeaconProxy('Investor', investorInitData)).to.emit(
        officer,
        'InvestorDeployed'
      )

      //  ADD: Deploy SafeDepositRouter
      await expect(
        officer.connect(owner).deployBeaconProxy('SafeDepositRouter', safeDepositRouterInitData)
      ).to.emit(officer, 'SafeDepositRouterDeployed')
    })

    it('restricts deployment to owners and founders', async function () {
      const initData = bankAccount.interface.encodeFunctionData('initialize', [[], owner.address])

      // Test unauthorized access
      await expect(
        officer.connect(addr3).deployBeaconProxy('Bank', initData)
      ).to.be.revertedWithCustomError(officer, 'Officer__NotOwnerOrInitializing')

      // Test authorized access (founder)
      await expect(officer.connect(owner).deployBeaconProxy('Bank', initData)).to.emit(
        officer,
        'BankDeployed'
      )
    })

    it('fails when deploying proxy for unknown contract type', async function () {
      const initData = bankAccount.interface.encodeFunctionData('initialize', [[], owner.address])

      // Using a new contract type that hasn't been configured
      const newContractType = 'NewBankType'

      // Verify beacon doesn't exist yet
      expect(await officer.getContractBeacon(newContractType)).to.equal(ethers.ZeroAddress)

      // Attempt to deploy proxy with new contract type should fail
      await expect(officer.connect(owner).deployBeaconProxy(newContractType, initData))
        .to.be.revertedWithCustomError(officer, 'Officer__BeaconNotConfigured')
        .withArgs(newContractType)
    })
  })

  describe('Access Control', () => {
    it('transfers ownership', async function () {
      await expect(officer.connect(owner).transferOwnership(addr1.address))
        .to.emit(officer, 'OwnershipTransferred')
        .withArgs(owner.address, addr1.address)

      expect(await officer.owner()).to.equal(addr1.address)
    })

    it('pauses and unpause', async function () {
      await officer.connect(owner).pause()
      expect(await officer.paused()).to.be.true

      await officer.connect(owner).unpause()
      expect(await officer.paused()).to.be.false
    })

    it('restricts pause/unpause to owners', async function () {
      await expect(officer.connect(addr3).pause()).to.be.revertedWithCustomError(
        officer,
        'Officer__Unauthorized'
      )

      await expect(officer.connect(addr3).unpause()).to.be.revertedWithCustomError(
        officer,
        'Officer__Unauthorized'
      )
    })
  })

  describe('FeeCollector Integration', () => {
    it('reports supported fee collector tokens', async function () {
      const MockToken = await ethers.getContractFactory('MockERC20')
      const unsupportedToken = await MockToken.deploy('DAI', 'DAI')

      expect(await officer.isFeeCollectorToken(supportedTokenAddresses[0])).to.equal(true)
      expect(await officer.isFeeCollectorToken(supportedTokenAddresses[1])).to.equal(true)
      expect(await officer.isFeeCollectorToken(await unsupportedToken.getAddress())).to.equal(false)
      expect(await officer.isFeeCollectorToken(ethers.ZeroAddress)).to.equal(false)
    })
  })

  describe('Initialization and Beacon Configuration', () => {
    it('rejects beacon configs with zero address', async function () {
      const invalidConfig = [
        {
          beaconType: 'TestBeacon',
          beaconAddress: ethers.ZeroAddress
        }
      ]

      await expect(deployOfficerInstance(invalidConfig, [], false)).to.be.revertedWithCustomError(
        officer,
        'Officer__ZeroAddress'
      )
    })

    it('rejects beacon configs with empty type', async function () {
      const invalidConfig = [
        {
          beaconType: '',
          beaconAddress: addr1.address
        }
      ]

      await expect(deployOfficerInstance(invalidConfig, [], false)).to.be.revertedWithCustomError(
        officer,
        'Officer__EmptyBeaconType'
      )
    })

    it('rejects duplicate beacon types in config', async function () {
      const duplicateConfigs = [
        {
          beaconType: 'TestBeacon',
          beaconAddress: addr1.address
        },
        {
          beaconType: 'TestBeacon', // Duplicate type
          beaconAddress: addr2.address
        }
      ]

      await expect(deployOfficerInstance(duplicateConfigs, [], false))
        .to.be.revertedWithCustomError(officer, 'Officer__DuplicateBeaconType')
        .withArgs('TestBeacon')
    })

    it('initializes with valid beacon configs', async function () {
      const validConfigs = [
        {
          beaconType: 'TestBeacon1',
          beaconAddress: addr1.address
        },
        {
          beaconType: 'TestBeacon2',
          beaconAddress: addr2.address
        }
      ]

      const officerContract = await deployOfficerInstance(validConfigs, [], false)

      expect(await officerContract.getContractBeacon('TestBeacon1')).to.equal(addr1.address)
      expect(await officerContract.getContractBeacon('TestBeacon2')).to.equal(addr2.address)
    })

    it('[AC-US-CONTRACT-005-11] initializes the Investor authority boundary during one-transaction deployment', async function () {
      const bankBeaconAddr = await bankAccountBeacon.getAddress()
      const electionsBeaconAddr = await electionsBeacon.getAddress()
      const bodBeaconAddr = await bodBeacon.getAddress()
      const proposalsBeaconAddr = await proposalsBeacon.getAddress()
      const investorBeaconAddr = await investorBeacon.getAddress()
      const safeDepositRouterBeaconAddr = await safeDepositRouterBeacon.getAddress()

      const validConfigs = [
        {
          beaconType: 'Bank',
          beaconAddress: bankBeaconAddr
        },
        {
          beaconType: 'Elections',
          beaconAddress: electionsBeaconAddr
        },
        {
          beaconType: 'BoardOfDirectors',
          beaconAddress: bodBeaconAddr
        },
        {
          beaconType: 'Proposals',
          beaconAddress: proposalsBeaconAddr
        },
        {
          beaconType: 'Investor',
          beaconAddress: investorBeaconAddr
        },
        //  ADD: SafeDepositRouter beacon config
        {
          beaconType: 'SafeDepositRouter',
          beaconAddress: safeDepositRouterBeaconAddr
        }
      ]

      const electionsInitData = electionsContract.interface.encodeFunctionData('initialize', [
        owner.address
      ])
      const proposalsInitData = proposalsContract.interface.encodeFunctionData('initialize', [
        owner.address
      ])
      const bankInitData = bankAccount.interface.encodeFunctionData('initialize', [
        [],
        owner.address
      ])
      const investorInitData = investor.interface.encodeFunctionData('initialize', [
        'Bitcoin',
        'BTC',
        ethers.ZeroAddress // Will be set to owner by Officer
      ])
      //  ADD: SafeDepositRouter init data
      const safeDepositRouterInitData = safeDepositRouter.interface.encodeFunctionData(
        'initialize',
        [
          // owner - will be transferred by Officer
          addr1.address, // safeAddress
          [await mockUSDC.getAddress(), await mockUSDT.getAddress()],
          parseUnits('1', 6) // multiplier
        ]
      )

      const deployments = [
        {
          contractType: 'Bank',
          initializerData: bankInitData
        },
        {
          contractType: 'Elections',
          initializerData: electionsInitData
        },
        {
          contractType: 'Proposals',
          initializerData: proposalsInitData
        },
        {
          contractType: 'Investor',
          initializerData: investorInitData
        },
        // ✅ ADD: SafeDepositRouter deployment
        {
          contractType: 'SafeDepositRouter',
          initializerData: safeDepositRouterInitData
        }
      ]

      const officerContract = await deployOfficerInstance(validConfigs, deployments, true)

      const deployedContracts = await officerContract.getDeployedContracts()

      // Verify all contracts deployed (Bank, Elections, BoardOfDirectors, Proposals, Investor, SafeDepositRouter)
      expect(deployedContracts.length).to.equal(6)

      expect(deployedContracts[0].contractType).to.equal('Bank')
      expect(deployedContracts[0].contractAddress).to.not.equal(ethers.ZeroAddress)

      expect(deployedContracts[1].contractType).to.equal('Elections')
      expect(deployedContracts[1].contractAddress).to.not.equal(ethers.ZeroAddress)

      expect(deployedContracts[2].contractType).to.equal('BoardOfDirectors')
      expect(deployedContracts[2].contractAddress).to.not.equal(ethers.ZeroAddress)

      expect(deployedContracts[3].contractType).to.equal('Proposals')
      expect(deployedContracts[3].contractAddress).to.not.equal(ethers.ZeroAddress)

      expect(deployedContracts[4].contractType).to.equal('Investor')
      expect(deployedContracts[4].contractAddress).to.not.equal(ethers.ZeroAddress)

      //  ADD: Verify SafeDepositRouter deployment
      expect(deployedContracts[5].contractType).to.equal('SafeDepositRouter')
      expect(deployedContracts[5].contractAddress).to.not.equal(ethers.ZeroAddress)

      // Verify Elections is wired to Officer for BoardOfDirectors lookup
      const electionsInstance = await ethers.getContractAt(
        'Elections',
        deployedContracts[1].contractAddress
      )
      expect(await electionsInstance.getOfficerAddress()).to.equal(
        await officerContract.getAddress()
      )

      //  ADD: Verify SafeDepositRouter has MINTER_ROLE
      const investorInstance = await ethers.getContractAt(
        'Investor',
        deployedContracts[4].contractAddress
      )
      const minterRole = await investorInstance.MINTER_ROLE()
      const hasMinterRole = await investorInstance.hasRole(
        minterRole,
        deployedContracts[5].contractAddress
      )
      expect(hasMinterRole).to.be.true

      const adminRole = await investorInstance.DEFAULT_ADMIN_ROLE()
      expect(await investorInstance.owner()).to.equal(owner.address)
      expect(await investorInstance.hasRole(adminRole, owner.address)).to.equal(true)
      expect(await investorInstance.hasRole(minterRole, owner.address)).to.equal(true)
      expect(
        await investorInstance.hasRole(adminRole, await officerContract.getAddress())
      ).to.equal(false)
      expect(
        await investorInstance.hasRole(minterRole, await officerContract.getAddress())
      ).to.equal(false)
    })

    it('does not deploy contracts during initialization when isDeployAllContracts is false', async function () {
      const validConfigs = [
        {
          beaconType: 'Bank',
          beaconAddress: await bankAccountBeacon.getAddress()
        },
        {
          beaconType: 'Elections',
          beaconAddress: await electionsBeacon.getAddress()
        }
      ]

      const electionsInitData = electionsContract.interface.encodeFunctionData('initialize', [
        owner.address
      ])

      const bankInitData = bankAccount.interface.encodeFunctionData('initialize', [
        [],
        owner.address
      ])

      const deployments = [
        {
          contractType: 'Bank',
          initializerData: bankInitData
        },
        {
          contractType: 'Elections',
          initializerData: electionsInitData
        }
      ]

      const officerContract = await deployOfficerInstance(validConfigs, deployments, false)

      const deployedContracts = await officerContract.getDeployedContracts()
      expect(deployedContracts.length).to.equal(0) // No contracts should be deployed
    })
  })

  describe('Batch Contract Deployment', () => {
    it('deploys multiple contracts in a single transaction', async function () {
      const electionsInitData = electionsContract.interface.encodeFunctionData('initialize', [
        owner.address
      ])

      const bankInitData = bankAccount.interface.encodeFunctionData('initialize', [
        [],
        owner.address
      ])

      //  ADD: SafeDepositRouter init data
      const safeDepositRouterInitData = safeDepositRouter.interface.encodeFunctionData(
        'initialize',
        [
          // owner
          addr1.address, // safeAddress
          [await mockUSDC.getAddress(), await mockUSDT.getAddress()],
          parseUnits('1', 6) // multiplier
        ]
      )

      const deployments = [
        {
          contractType: 'Bank',
          initializerData: bankInitData
        },
        {
          contractType: 'Elections',
          initializerData: electionsInitData
        },
        //  ADD: SafeDepositRouter deployment
        {
          contractType: 'SafeDepositRouter',
          initializerData: safeDepositRouterInitData
        }
      ]

      // Deploy contracts
      const tx = await officer.connect(owner).deployAllContracts(deployments)
      await tx.wait()

      // Verify deployments
      const deployedContracts = await officer.getTeam()

      // Should have 4 contracts (Bank, Elections, BoardOfDirectors, SafeDepositRouter)
      expect(deployedContracts.length).to.equal(4)

      expect(deployedContracts[0].contractType).to.equal('Bank')
      expect(deployedContracts[0].contractAddress).to.not.equal(ethers.ZeroAddress)

      expect(deployedContracts[1].contractType).to.equal('Elections')
      expect(deployedContracts[1].contractAddress).to.not.equal(ethers.ZeroAddress)

      expect(deployedContracts[2].contractType).to.equal('BoardOfDirectors')
      expect(deployedContracts[2].contractAddress).to.not.equal(ethers.ZeroAddress)

      //  ADD: Verify SafeDepositRouter
      expect(deployedContracts[3].contractType).to.equal('SafeDepositRouter')
      expect(deployedContracts[3].contractAddress).to.not.equal(ethers.ZeroAddress)

      // Verify Elections is wired to Officer for BoardOfDirectors lookup
      const electionsInstance = await ethers.getContractAt(
        'Elections',
        deployedContracts[1].contractAddress
      )
      expect(await electionsInstance.getOfficerAddress()).to.equal(await officer.getAddress())
    })

    it('fails when deploying with empty contract type', async function () {
      const deployments = [
        {
          contractType: '',
          initializerData: '0x12345678'
        }
      ]

      await expect(
        officer.connect(owner).deployAllContracts(deployments)
      ).to.be.revertedWithCustomError(officer, 'Officer__EmptyContractType')
    })

    it('fails when deploying with empty initializer data', async function () {
      const deployments = [
        {
          contractType: 'Bank',
          initializerData: '0x'
        }
      ]

      await expect(officer.connect(owner).deployAllContracts(deployments))
        .to.be.revertedWithCustomError(officer, 'Officer__MissingInitializerData')
        .withArgs('Bank')
    })

    it('fails when deploying unconfigured contract type', async function () {
      const deployments = [
        {
          contractType: 'NonExistentContract',
          initializerData: '0x12345678'
        }
      ]

      await expect(officer.connect(owner).deployAllContracts(deployments))
        .to.be.revertedWithCustomError(officer, 'Officer__BeaconNotConfigured')
        .withArgs('NonExistentContract')
    })

    it('restricts batch deployment to owners and founders', async function () {
      const electionsInitData = electionsContract.interface.encodeFunctionData('initialize', [
        owner.address
      ])
      const deployments = [
        {
          contractType: 'Elections',
          initializerData: electionsInitData
        }
      ]

      await expect(
        officer.connect(addr3).deployAllContracts(deployments)
      ).to.be.revertedWithCustomError(officer, 'Officer__NotOwnerOrInitializing')
    })
  })

  describe('Contract Type Management', () => {
    it('requires board deployment through Elections for both single and batch deployment', async () => {
      const init = boardOfDirectors.interface.encodeFunctionData('initialize', [[owner.address]])
      await expect(
        officer.deployBeaconProxy('BoardOfDirectors', init)
      ).to.be.revertedWithCustomError(officer, 'Officer__BodMustBeDeployedViaElections')
      await expect(
        officer.deployAllContracts([{ contractType: 'BoardOfDirectors', initializerData: init }])
      ).to.be.revertedWithCustomError(officer, 'Officer__BodMustBeDeployedViaElections')
      expect(await officer.getBodContract()).to.equal(ethers.ZeroAddress)
    })

    it('tracks configured contract types', async function () {
      const types = await officer.getConfiguredContractTypes()
      expect(await officer.getContractTypes()).to.deep.equal(types)
      expect(types).to.have.lengthOf(6)
      expect(types).to.include('Bank')
      expect(types).to.include('Elections')
      expect(types).to.include('BoardOfDirectors')
      expect(types).to.include('ExpenseAccountEIP712')
      expect(types).to.include('Investor')
      expect(types).to.include('SafeDepositRouter')
    })

    it('adds new contract type only when configuring new beacon', async function () {
      const initialTypes = await officer.getConfiguredContractTypes()
      const initialLength = initialTypes.length

      // Reconfigure existing beacon
      await officer.connect(owner).configureBeacon('Bank', addr1.address)
      let types = await officer.getConfiguredContractTypes()
      expect(types.length).to.equal(initialLength)

      // Configure new beacon
      await officer.connect(owner).configureBeacon('NewContractType', addr2.address)
      types = await officer.getConfiguredContractTypes()
      expect(types.length).to.equal(initialLength + 1)
      expect(types).to.include('NewContractType')
    })
  })

  describe('Deployed Contracts Management', () => {
    it('returns empty array when no contracts are deployed', async function () {
      const deployedContracts = await officer.getDeployedContracts()
      expect(deployedContracts).to.be.empty
    })

    it('returns all deployed contracts with their types', async function () {
      const electionsInitData = electionsContract.interface.encodeFunctionData('initialize', [
        owner.address
      ])
      const bankInitData = bankAccount.interface.encodeFunctionData('initialize', [
        [],
        owner.address
      ])

      // Deploy Elections contract (this will also auto-deploy BoardOfDirectors)
      await officer.connect(owner).deployBeaconProxy('Elections', electionsInitData)

      // Deploy Bank contract
      await officer.connect(owner).deployBeaconProxy('Bank', bankInitData)

      const deployedContracts = await officer.getDeployedContracts()

      expect(deployedContracts.length).to.equal(3)

      expect(deployedContracts[0].contractType).to.equal('Elections')
      expect(deployedContracts[0].contractAddress).to.not.equal(ethers.ZeroAddress)

      expect(deployedContracts[1].contractType).to.equal('BoardOfDirectors')
      expect(deployedContracts[1].contractAddress).to.not.equal(ethers.ZeroAddress)

      expect(deployedContracts[2].contractType).to.equal('Bank')
      expect(deployedContracts[2].contractAddress).to.not.equal(ethers.ZeroAddress)
    })

    it('maintains contract order as they are deployed', async function () {
      const initData = bankAccount.interface.encodeFunctionData('initialize', [[], owner.address])

      // Deploy three Bank contracts
      await officer.connect(owner).deployBeaconProxy('Bank', initData)
      await officer.connect(owner).deployBeaconProxy('Bank', initData)
      await officer.connect(owner).deployBeaconProxy('Bank', initData)

      const deployedContracts = await officer.getDeployedContracts()

      expect(deployedContracts.length).to.equal(3)
      deployedContracts.forEach((contract) => {
        expect(contract.contractType).to.equal('Bank')
        expect(contract.contractAddress).to.not.equal(ethers.ZeroAddress)
      })

      expect(deployedContracts[0].contractAddress).to.not.equal(
        deployedContracts[1].contractAddress
      )
      expect(deployedContracts[1].contractAddress).to.not.equal(
        deployedContracts[2].contractAddress
      )
      expect(deployedContracts[0].contractAddress).to.not.equal(
        deployedContracts[2].contractAddress
      )
    })

    it('returns same data as getTeam for deployed contracts', async function () {
      const electionsInitData = electionsContract.interface.encodeFunctionData('initialize', [
        owner.address
      ])
      await officer.connect(owner).deployBeaconProxy('Elections', electionsInitData)

      const deployedContracts = await officer.getDeployedContracts()
      const teamDeployedContracts = await officer.getTeam()

      expect(deployedContracts.length).to.equal(teamDeployedContracts.length)
      expect(deployedContracts[0].contractType).to.equal(teamDeployedContracts[0].contractType)
      expect(deployedContracts[0].contractAddress).to.equal(
        teamDeployedContracts[0].contractAddress
      )
    })
  })

  //  ADD: SafeDepositRouter-specific tests
  describe('SafeDepositRouter Integration', () => {
    it('deploys SafeDepositRouter with correct initial state', async function () {
      const investorInitData = investor.interface.encodeFunctionData('initialize', [
        'Bitcoin',
        'BTC',
        ethers.ZeroAddress
      ])

      // Initialize with ethers.ZeroAddress as owner - Officer becomes owner via msg.sender
      const safeDepositRouterInitData = safeDepositRouter.interface.encodeFunctionData(
        'initialize',
        [
          addr1.address, // safeAddress
          [await mockUSDC.getAddress(), await mockUSDT.getAddress()],
          parseUnits('1', 6) // multiplier (1.0x in 6-decimal fixed-point = 1000000)
        ]
      )

      // Deploy Investor first
      await officer.connect(owner).deployBeaconProxy('Investor', investorInitData)

      // Deploy SafeDepositRouter
      await officer.connect(owner).deployBeaconProxy('SafeDepositRouter', safeDepositRouterInitData)

      const deployedContracts = await officer.getDeployedContracts()
      const safeDepositRouterAddress = deployedContracts.find(
        (c) => c.contractType === 'SafeDepositRouter'
      )?.contractAddress

      expect(safeDepositRouterAddress).to.not.equal(ethers.ZeroAddress)

      // Verify SafeDepositRouter contract
      const safeDepositRouterInstance = await ethers.getContractAt(
        'SafeDepositRouter',
        safeDepositRouterAddress!
      )

      expect(await safeDepositRouterInstance.getSafeAddress()).to.equal(addr1.address)
      // ✅ FIX: Compare with the actual fixed-point value (1.0x = 1000000 in 6 decimals)
      expect(await safeDepositRouterInstance.getMultiplier()).to.equal(parseUnits('1', 6))
      expect(await safeDepositRouterInstance.getDepositsEnabled()).to.equal(false) // Disabled by default
    })

    it('does not auto-grant MINTER_ROLE when using deployAllContracts directly', async function () {
      const investorInitData = investor.interface.encodeFunctionData('initialize', [
        'Bitcoin',
        'BTC',
        ethers.ZeroAddress
      ])

      // Initialize with ethers.ZeroAddress - Officer becomes owner
      const safeDepositRouterInitData = safeDepositRouter.interface.encodeFunctionData(
        'initialize',
        [
          // Officer becomes owner
          addr1.address, // safeAddress
          [await mockUSDC.getAddress()],
          parseUnits('1', 6) // multiplier
        ]
      )

      const deployments = [
        {
          contractType: 'Investor',
          initializerData: investorInitData
        },
        {
          contractType: 'SafeDepositRouter',
          initializerData: safeDepositRouterInitData
        }
      ]

      await officer.connect(owner).deployAllContracts(deployments)

      const deployedContracts = await officer.getDeployedContracts()
      const investorAddress = deployedContracts.find(
        (c) => c.contractType === 'Investor'
      )?.contractAddress
      const safeDepositRouterAddress = deployedContracts.find(
        (c) => c.contractType === 'SafeDepositRouter'
      )?.contractAddress

      const investorInstance = await ethers.getContractAt('Investor', investorAddress!)
      const minterRole = await investorInstance.MINTER_ROLE()

      const hasMinterRole = await investorInstance.hasRole(minterRole, safeDepositRouterAddress!)
      expect(hasMinterRole).to.be.false
    })

    it('keeps SafeDepositRouter ownership on Officer when deployed via deployBeaconProxy', async function () {
      const investorInitData = investor.interface.encodeFunctionData('initialize', [
        'Bitcoin',
        'BTC',
        ethers.ZeroAddress
      ])

      const safeDepositRouterInitData = safeDepositRouter.interface.encodeFunctionData(
        'initialize',
        [
          // owner - will be transferred
          addr1.address, // safeAddress
          [await mockUSDC.getAddress()],
          parseUnits('1', 6) // multiplier
        ]
      )

      await officer.connect(owner).deployBeaconProxy('Investor', investorInitData)
      await officer.connect(owner).deployBeaconProxy('SafeDepositRouter', safeDepositRouterInitData)

      const deployedContracts = await officer.getDeployedContracts()
      const safeDepositRouterAddress = deployedContracts.find(
        (c) => c.contractType === 'SafeDepositRouter'
      )?.contractAddress

      const safeDepositRouterInstance = await ethers.getContractAt(
        'SafeDepositRouter',
        safeDepositRouterAddress!
      )

      expect(await safeDepositRouterInstance.owner()).to.equal(await officer.getAddress())
    })

    it('sets officer address on SafeDepositRouter during deployment', async function () {
      const investorInitData = investor.interface.encodeFunctionData('initialize', [
        'Bitcoin',
        'BTC',
        ethers.ZeroAddress
      ])

      const safeDepositRouterInitData = safeDepositRouter.interface.encodeFunctionData(
        'initialize',
        [
          addr1.address, // safeAddress
          [await mockUSDC.getAddress()],
          parseUnits('1', 6) // multiplier
        ]
      )

      await officer.connect(owner).deployBeaconProxy('Investor', investorInitData)
      await officer.connect(owner).deployBeaconProxy('SafeDepositRouter', safeDepositRouterInitData)

      const deployedContracts = await officer.getDeployedContracts()
      const safeDepositRouterAddress = deployedContracts.find(
        (c) => c.contractType === 'SafeDepositRouter'
      )?.contractAddress

      const safeDepositRouterInstance = await ethers.getContractAt(
        'SafeDepositRouter',
        safeDepositRouterAddress!
      )

      expect(await safeDepositRouterInstance.getOfficerAddress()).to.equal(
        await officer.getAddress()
      )
    })

    it('preserves the SafeDepositRouter deployment order', async function () {
      const investorInitData = investor.interface.encodeFunctionData('initialize', [
        'Bitcoin',
        'BTC',
        ethers.ZeroAddress
      ])

      const safeDepositRouterInitData = safeDepositRouter.interface.encodeFunctionData(
        'initialize',
        [
          addr1.address, // safeAddress
          [await mockUSDC.getAddress()],
          parseUnits('1', 6) // multiplier
        ]
      )

      await officer.connect(owner).deployBeaconProxy('SafeDepositRouter', safeDepositRouterInitData)
      await officer.connect(owner).deployBeaconProxy('Investor', investorInitData)

      const deployedContracts = await officer.getDeployedContracts()
      const safeDepositRouterAddress = deployedContracts.find(
        (c) => c.contractType === 'SafeDepositRouter'
      )?.contractAddress

      const safeDepositRouterInstance = await ethers.getContractAt(
        'SafeDepositRouter',
        safeDepositRouterAddress!
      )

      expect(await safeDepositRouterInstance.getOfficerAddress()).to.equal(
        await officer.getAddress()
      )
      expect(await safeDepositRouterInstance.owner()).to.equal(await officer.getAddress())
    })
  })
})
