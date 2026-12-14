import { ethers, initializeHardhat, upgrades } from './hardhat-context.js'
import { expect } from 'chai'
import type { SignerWithAddress } from './hardhat-context.js'
import type { CashRemunerationEIP712, MockERC20 } from '../typechain-types/index.js'

before(initializeHardhat)

describe('CashRemuneration*** (EIP712)', () => {
  let cashRemunerationProxy: CashRemunerationEIP712
  let mockUSDC: MockERC20
  let mockUSDT: MockERC20

  const deployContract = async (employer: SignerWithAddress) => {
    // Deploy mock tokens first
    const MockToken = await ethers.getContractFactory('MockERC20')
    mockUSDC = await MockToken.deploy('USDC', 'USDC')
    mockUSDT = await MockToken.deploy('USDT', 'USDT')

    const CashRemunerationImplementation = await ethers.getContractFactory('CashRemunerationEIP712')
    cashRemunerationProxy = (await upgrades.deployProxy(
      CashRemunerationImplementation,
      [employer.address, [await mockUSDC.getAddress()]],
      { initializer: 'initialize', unsafeAllow: ['constructor'] }
    )) as unknown as CashRemunerationEIP712
  }

  describe('Initialization', () => {
    let employer: SignerWithAddress

    before(async () => {
      ;[employer] = await ethers.getSigners()
      await deployContract(employer)
    })

    it('initializes with correct owner', async () => {
      expect(await cashRemunerationProxy.owner()).to.equal(employer.address)
    })

    it('initializes with USDC as supported token', async () => {
      const usdcAddress = await mockUSDC.getAddress()
      expect(await cashRemunerationProxy.isTokenSupported(usdcAddress)).to.be.true
    })

    it('rejects zero address for USDC', async () => {
      const CashRemunerationImplementation =
        await ethers.getContractFactory('CashRemunerationEIP712')
      await expect(
        upgrades.deployProxy(
          CashRemunerationImplementation,
          [employer.address, [ethers.ZeroAddress]],
          { initializer: 'initialize', unsafeAllow: ['constructor'] }
        )
      ).to.be.revertedWithCustomError(cashRemunerationProxy, 'CashRemunerationEIP712__ZeroAddress')
    })

    it('prevents reinitialization', async () => {
      await expect(
        cashRemunerationProxy.initialize(employer.address, [await mockUSDC.getAddress()])
      ).to.be.revertedWithCustomError(cashRemunerationProxy, 'InvalidInitialization')
    })
  })

  describe('As CNC Company Founder', () => {
    let employer: SignerWithAddress
    let employee: SignerWithAddress
    let imposter: SignerWithAddress
    const DOMAIN_NAME = 'CashRemuneration'
    const DOMAIN_VERSION = '1'
    let chainId: bigint
    let verifyingContract: string
    let domain: {
      name: string
      version: string
      chainId: bigint
      verifyingContract: string
    }
    let types: {
      [key: string]: Array<{ name: string; type: string }>
    }

    context('I want to deploy my Cash Remuneration Smart Contract', () => {
      before(async () => {
        ;[employer, employee, imposter] = await ethers.getSigners()
        await deployContract(employer)
        chainId = (await ethers.provider.getNetwork()).chainId
        verifyingContract = await cashRemunerationProxy.getAddress()

        domain = {
          name: DOMAIN_NAME,
          version: DOMAIN_VERSION,
          chainId,
          verifyingContract
        }

        types = {
          Wage: [
            { name: 'hourlyRate', type: 'uint256' },
            { name: 'tokenAddress', type: 'address' }
          ],
          WageClaim: [
            { name: 'employeeAddress', type: 'address' },
            { name: 'minutesWorked', type: 'uint16' },
            { name: 'wages', type: 'Wage[]' },
            { name: 'date', type: 'uint256' }
          ]
        }

        mockUSDC.mint(verifyingContract, ethers.parseUnits('1000000', 6))
      })

      it('Then I become the employer of the contract', async () => {
        expect(await cashRemunerationProxy.owner()).to.eq(await employer.getAddress())
      })

      it('[AC-US-PAYROLL-003-03] Then I can deposit into the cash remuneration contract', async () => {
        const amount = ethers.parseEther('5000')
        const tx = await employer.sendTransaction({
          to: await cashRemunerationProxy.getAddress(),
          value: amount
        })

        await expect(tx).to.changeEtherBalance(ethers, cashRemunerationProxy, amount)
        await expect(tx)
          .to.emit(cashRemunerationProxy, 'Deposited')
          .withArgs(employer.address, amount)
      })

      it('[AC-US-PAYROLL-003-04] credits a supported ERC-20 sent directly from a wallet', async () => {
        const amount = ethers.parseUnits('12', 18)
        const before = await mockUSDC.balanceOf(verifyingContract)
        await mockUSDC.mint(employer.address, amount)
        await mockUSDC.connect(employer).transfer(verifyingContract, amount)

        expect(await mockUSDC.balanceOf(verifyingContract)).to.equal(before + amount)
      })

      it('Then I can get the contract balance', async () => {
        const balance = await cashRemunerationProxy.getBalance()
        expect(balance).to.be.equal(ethers.parseEther('5000'))
      })

      it('Then I can add and remove supported tokens', async () => {
        await expect(cashRemunerationProxy.addTokenSupport(await mockUSDT.getAddress()))
          .to.emit(cashRemunerationProxy, 'TokenSupportAdded')
          .withArgs(await mockUSDT.getAddress())
        expect(
          await cashRemunerationProxy.isTokenSupported(await mockUSDT.getAddress())
        ).to.be.equal(true)
        await expect(cashRemunerationProxy.removeTokenSupport(await mockUSDT.getAddress()))
          .to.emit(cashRemunerationProxy, 'TokenSupportRemoved')
          .withArgs(await mockUSDT.getAddress())
        expect(
          await cashRemunerationProxy.isTokenSupported(await mockUSDT.getAddress())
        ).to.be.equal(false)
      })

      it('Then I can authorise an employee to withdraw their wage', async () => {
        const wageClaim = {
          employeeAddress: employee.address,
          minutesWorked: 300,
          wages: [
            {
              hourlyRate: ethers.parseEther('10'),
              tokenAddress: ethers.ZeroAddress
            },
            {
              hourlyRate: BigInt(20 * 1e6),
              tokenAddress: await mockUSDC.getAddress()
            }
          ],
          date: Math.floor(Date.now() / 1000)
        }

        const signature = await employer.signTypedData(domain, types, wageClaim)
        const sigHash = ethers.keccak256(signature)
        const tx = await cashRemunerationProxy.connect(employee).withdraw(wageClaim, signature)
        const receipt = await tx.wait()

        console.log(`\t    Gas used: ${receipt?.gasUsed.toString()}`)

        const amount = (BigInt(wageClaim.minutesWorked) * wageClaim.wages[0].hourlyRate) / 60n
        const amountUSDC = (BigInt(wageClaim.minutesWorked) * wageClaim.wages[1].hourlyRate) / 60n

        await expect(tx).to.changeEtherBalance(ethers, employee, amount)
        await expect(tx)
          .to.emit(cashRemunerationProxy, 'Withdraw')
          .withArgs(employee.address, amount)
        await expect(tx)
          .to.emit(cashRemunerationProxy, 'WithdrawToken')
          .withArgs(employee.address, await mockUSDC.getAddress(), amountUSDC)
        const paidWageClaim = await cashRemunerationProxy.getPaidWageClaim(sigHash)
        expect(paidWageClaim).to.be.equal(true)
      })

      it('leaves an unfunded token wage claim available after a rejected withdrawal', async () => {
        const token = await mockUSDC.getAddress()
        const available = await mockUSDC.balanceOf(await cashRemunerationProxy.getAddress())
        const amount = available + 1n
        const claim = {
          employeeAddress: employee.address,
          minutesWorked: 60,
          wages: [{ hourlyRate: amount, tokenAddress: token }],
          date: Math.floor(Date.now() / 1000)
        }
        const signature = await employer.signTypedData(domain, types, claim)
        await expect(cashRemunerationProxy.connect(employee).withdraw(claim, signature))
          .to.be.revertedWithCustomError(
            cashRemunerationProxy,
            'CashRemunerationEIP712__InsufficientTokenBalance'
          )
          .withArgs(token, amount, available)
        expect(await cashRemunerationProxy.getPaidWageClaim(ethers.keccak256(signature))).to.equal(
          false
        )
      })

      it('Then I can pay a token that does not return a boolean', async () => {
        const NoReturnToken = await ethers.getContractFactory('MockNoReturnERC20')
        const noReturnToken = await NoReturnToken.deploy()
        const tokenAddress = await noReturnToken.getAddress()
        const amount = 20n

        await cashRemunerationProxy.addTokenSupport(tokenAddress)
        await noReturnToken.mint(await cashRemunerationProxy.getAddress(), amount)

        const wageClaim = {
          employeeAddress: employee.address,
          minutesWorked: 60,
          wages: [{ hourlyRate: amount, tokenAddress }],
          date: Math.floor(Date.now() / 1000)
        }
        const signature = await employer.signTypedData(domain, types, wageClaim)

        await cashRemunerationProxy.connect(employee).withdraw(wageClaim, signature)

        expect(await noReturnToken.balanceOf(employee.address)).to.equal(amount)
      })

      describe("Then a user can't transfer if;", () => {
        it('the signer is not the contract employer', async () => {
          const wageClaim = {
            employeeAddress: employee.address,
            minutesWorked: 300,
            wages: [
              {
                hourlyRate: ethers.parseEther('10'),
                tokenAddress: ethers.ZeroAddress
              },
              {
                hourlyRate: BigInt(20 * 1e6),
                tokenAddress: await mockUSDC.getAddress()
              }
            ],
            date: Math.floor(Date.now() / 1000)
          }

          const signature = await imposter.signTypedData(domain, types, wageClaim)

          await expect(
            cashRemunerationProxy.connect(employee).withdraw(wageClaim, signature)
          ).to.be.revertedWithCustomError(
            cashRemunerationProxy,
            'CashRemunerationEIP712__UnauthorizedAccess'
          )
        })
        it('[AC-US-PAYROLL-010-08] the withdrawer is not the approved user', async () => {
          const wageClaim = {
            employeeAddress: employee.address,
            minutesWorked: 300,
            wages: [
              {
                hourlyRate: ethers.parseEther('10'),
                tokenAddress: ethers.ZeroAddress
              },
              {
                hourlyRate: BigInt(20 * 1e6),
                tokenAddress: await mockUSDC.getAddress()
              }
            ],
            date: Math.floor(Date.now() / 1000)
          }

          const signature = await employer.signTypedData(domain, types, wageClaim)

          await expect(
            cashRemunerationProxy.connect(imposter).withdraw(wageClaim, signature)
          ).to.be.revertedWithCustomError(
            cashRemunerationProxy,
            'CashRemunerationEIP712__NotClaimOwner'
          )
        })
        it('[AC-US-PAYROLL-010-12] the wage has already been paid', async () => {
          const wageClaim = {
            employeeAddress: employee.address,
            minutesWorked: 100,
            wages: [
              {
                hourlyRate: ethers.parseEther('10'),
                tokenAddress: ethers.ZeroAddress
              },
              {
                hourlyRate: BigInt(20 * 1e6),
                tokenAddress: await mockUSDC.getAddress()
              }
            ],
            date: Math.floor(Date.now() / 1000)
          }

          const signature = await employer.signTypedData(domain, types, wageClaim)
          const sigHash = ethers.keccak256(signature)
          const tx = await cashRemunerationProxy.connect(employee).withdraw(wageClaim, signature)
          const amount = (BigInt(wageClaim.minutesWorked) * wageClaim.wages[0].hourlyRate) / 60n

          await expect(tx).to.changeEtherBalance(ethers, employee, amount)
          await expect(tx)
            .to.emit(cashRemunerationProxy, 'Withdraw')
            .withArgs(employee.address, amount)
          const paidWageClaim = await cashRemunerationProxy.getPaidWageClaim(sigHash)
          expect(paidWageClaim).to.be.equal(true)

          await expect(
            cashRemunerationProxy.connect(employee).withdraw(wageClaim, signature)
          ).to.be.revertedWithCustomError(
            cashRemunerationProxy,
            'CashRemunerationEIP712__WageAlreadyPaid'
          )
        })
        it('[AC-US-PAYROLL-010-15] the wage amount exceeds the contract balance', async () => {
          const wageClaim = {
            employeeAddress: employee.address,
            minutesWorked: 300,
            wages: [
              {
                hourlyRate: ethers.parseEther('1000'),
                tokenAddress: ethers.ZeroAddress
              },
              {
                hourlyRate: BigInt(20 * 1e6),
                tokenAddress: await mockUSDC.getAddress()
              }
            ],
            date: Math.floor(Date.now() / 1000) + 2
          }

          const signature = await employer.signTypedData(domain, types, wageClaim)

          await expect(
            cashRemunerationProxy.connect(employee).withdraw(wageClaim, signature)
          ).to.be.revert(ethers)
        })
        it('[AC-US-PAYROLL-010-14] rejects a claim that contains an unsupported token', async () => {
          const unsupportedTokenAddress = await mockUSDT.getAddress()
          const wageClaim = {
            employeeAddress: employee.address,
            minutesWorked: 60,
            wages: [
              { hourlyRate: ethers.parseUnits('5', 6), tokenAddress: unsupportedTokenAddress }
            ],
            date: Math.floor(Date.now() / 1000) + 4
          }
          const signature = await employer.signTypedData(domain, types, wageClaim)

          await expect(cashRemunerationProxy.connect(employee).withdraw(wageClaim, signature))
            .to.be.revertedWithCustomError(
              cashRemunerationProxy,
              'CashRemunerationEIP712__TokenNotSupported'
            )
            .withArgs(unsupportedTokenAddress)
        })

        it('[AC-US-PAYROLL-010-16] the contract is paused', async () => {
          await expect(cashRemunerationProxy.pause())
            .to.emit(cashRemunerationProxy, 'Paused')
            .withArgs(employer.address)

          const wageClaim = {
            employeeAddress: employee.address,
            minutesWorked: 300,
            wages: [
              {
                hourlyRate: ethers.parseEther('10'),
                tokenAddress: ethers.ZeroAddress
              },
              {
                hourlyRate: BigInt(20 * 1e6),
                tokenAddress: await mockUSDC.getAddress()
              }
            ],
            date: Math.floor(Date.now() / 1000) + 3
          }

          const signature = await employer.signTypedData(domain, types, wageClaim)

          await expect(
            cashRemunerationProxy.connect(employee).withdraw(wageClaim, signature)
          ).to.be.revertedWithCustomError(cashRemunerationProxy, 'EnforcedPause')
        })

        it('Then I can unpause the account', async () => {
          await expect(cashRemunerationProxy.unpause())
            .to.emit(cashRemunerationProxy, 'Unpaused')
            .withArgs(employer.address)
        })
      })
    })
  })

  describe('EIP-712 Replay Protection', () => {
    let employer: SignerWithAddress
    let employee: SignerWithAddress
    let chainId: bigint
    let verifyingContract: string
    let domain: {
      name: string
      version: string
      chainId: bigint
      verifyingContract: string
    }
    let types: {
      [key: string]: Array<{ name: string; type: string }>
    }

    beforeEach(async () => {
      ;[employer, employee] = await ethers.getSigners()
      await deployContract(employer)
      chainId = (await ethers.provider.getNetwork()).chainId
      verifyingContract = await cashRemunerationProxy.getAddress()

      domain = {
        name: 'CashRemuneration',
        version: '1',
        chainId,
        verifyingContract
      }

      types = {
        Wage: [
          { name: 'hourlyRate', type: 'uint256' },
          { name: 'tokenAddress', type: 'address' }
        ],
        WageClaim: [
          { name: 'employeeAddress', type: 'address' },
          { name: 'minutesWorked', type: 'uint16' },
          { name: 'wages', type: 'Wage[]' },
          { name: 'date', type: 'uint256' }
        ]
      }

      // Fund the contract
      await employer.sendTransaction({
        to: await cashRemunerationProxy.getAddress(),
        value: ethers.parseEther('100')
      })
    })

    it('prevents replay of a valid signature (same wage claim used twice)', async () => {
      const wageClaim = {
        employeeAddress: employee.address,
        minutesWorked: 30,
        wages: [
          {
            hourlyRate: ethers.parseEther('1'),
            tokenAddress: ethers.ZeroAddress
          }
        ],
        date: Math.floor(Date.now() / 1000)
      }

      const signature = await employer.signTypedData(domain, types, wageClaim)
      const sigHash = ethers.keccak256(signature)

      // First invocation succeeds
      await cashRemunerationProxy.connect(employee).withdraw(wageClaim, signature)
      expect(await cashRemunerationProxy.getPaidWageClaim(sigHash)).to.equal(true)

      // Second invocation with same signature must revert with WageAlreadyPaid
      await expect(cashRemunerationProxy.connect(employee).withdraw(wageClaim, signature))
        .to.be.revertedWithCustomError(
          cashRemunerationProxy,
          'CashRemunerationEIP712__WageAlreadyPaid'
        )
        .withArgs(sigHash)
    })

    it('prevents replay even across intermediate valid calls', async () => {
      // First claim
      const wageClaimA = {
        employeeAddress: employee.address,
        minutesWorked: 30,
        wages: [{ hourlyRate: ethers.parseEther('1'), tokenAddress: ethers.ZeroAddress }],
        date: Math.floor(Date.now() / 1000)
      }
      const sigA = await employer.signTypedData(domain, types, wageClaimA)

      // Second distinct claim (different date)
      const wageClaimB = {
        employeeAddress: employee.address,
        minutesWorked: 40,
        wages: [{ hourlyRate: ethers.parseEther('1'), tokenAddress: ethers.ZeroAddress }],
        date: Math.floor(Date.now() / 1000) + 10
      }
      const sigB = await employer.signTypedData(domain, types, wageClaimB)

      await cashRemunerationProxy.connect(employee).withdraw(wageClaimA, sigA)
      await cashRemunerationProxy.connect(employee).withdraw(wageClaimB, sigB)

      // Reusing the first signature must still fail
      await expect(
        cashRemunerationProxy.connect(employee).withdraw(wageClaimA, sigA)
      ).to.be.revertedWithCustomError(
        cashRemunerationProxy,
        'CashRemunerationEIP712__WageAlreadyPaid'
      )

      // Reusing the second signature must also fail
      await expect(
        cashRemunerationProxy.connect(employee).withdraw(wageClaimB, sigB)
      ).to.be.revertedWithCustomError(
        cashRemunerationProxy,
        'CashRemunerationEIP712__WageAlreadyPaid'
      )
    })
  })
})
