import { expect } from 'chai'
import { ethers, initializeHardhat } from './hardhat-context.js'
import type { SignerWithAddress } from './hardhat-context.js'

import { AbiCoder } from 'ethers'

// Shared with backend/src/services/__tests__/merkleParity.test.ts — both sides
// are pinned to the same bytes rather than to each other's idea of the format.
import goldenVector from './fixtures/investor-migration-merkle.json' with { type: 'json' }

before(initializeHardhat)

// --- Minimal Merkle helper (sorted-pair hashing, compatible with OpenZeppelin
// MerkleProof.verify). Leaf encoding mirrors the contract:
// keccak256(bytes.concat(keccak256(abi.encode(address, uint256)))).
const abi = AbiCoder.defaultAbiCoder()

function leafOf(account: string, amount: bigint): string {
  return ethers.keccak256(ethers.keccak256(abi.encode(['address', 'uint256'], [account, amount])))
}

function hashPair(a: string, b: string): string {
  return BigInt(a) < BigInt(b)
    ? ethers.keccak256(ethers.concat([a, b]))
    : ethers.keccak256(ethers.concat([b, a]))
}

function buildLayers(leaves: string[]): string[][] {
  const layers: string[][] = [leaves]
  let layer = leaves
  while (layer.length > 1) {
    const next: string[] = []
    for (let i = 0; i < layer.length; i += 2) {
      next.push(i + 1 === layer.length ? layer[i] : hashPair(layer[i], layer[i + 1]))
    }
    layers.push(next)
    layer = next
  }
  return layers
}

function proofOf(layers: string[][], index: number): string[] {
  const proof: string[] = []
  let idx = index
  for (let l = 0; l < layers.length - 1; l++) {
    const sibling = idx ^ 1
    if (sibling < layers[l].length) proof.push(layers[l][sibling])
    idx = Math.floor(idx / 2)
  }
  return proof
}

type Entry = { account: string; amount: bigint }

function buildTree(entries: Entry[]) {
  const leaves = entries.map((e) => leafOf(e.account, e.amount))
  const layers = buildLayers(leaves)
  return {
    root: layers[layers.length - 1][0],
    proof: (i: number) => proofOf(layers, i)
  }
}

async function deployFixture() {
  const [owner, addr1, addr2, addr3, bankSigner] = await ethers.getSigners()

  const MockOfficerFactory = await ethers.getContractFactory('MockOfficer')
  const mockOfficer = await MockOfficerFactory.deploy()

  const InvestorFactory = await ethers.getContractFactory('Investor')
  const investorImpl = await InvestorFactory.deploy()

  const BeaconFactory = await ethers.getContractFactory('Beacon')
  const beacon = await BeaconFactory.deploy(await investorImpl.getAddress())

  const initData = investorImpl.interface.encodeFunctionData('initialize', [
    'Bitcoin',
    'BTC',
    owner.address
  ])

  const investorAddress = await mockOfficer.deployBeaconProxy.staticCall(
    await beacon.getAddress(),
    initData,
    'Investor'
  )
  await mockOfficer.deployBeaconProxy(await beacon.getAddress(), initData, 'Investor')

  const investor = await ethers.getContractAt('Investor', investorAddress)
  await mockOfficer.setDeployedContract('Bank', bankSigner.address)

  return { investor, mockOfficer, owner, addr1, addr2, addr3, bankSigner }
}

describe('Investor — Merkle-pull migration', () => {
  let investor: Awaited<ReturnType<typeof deployFixture>>['investor']
  let addr1: SignerWithAddress
  let addr2: SignerWithAddress
  let addr3: SignerWithAddress
  let bankSigner: SignerWithAddress
  let entries: Entry[]
  let tree: ReturnType<typeof buildTree>

  beforeEach(async () => {
    ;({ investor, addr1, addr2, addr3, bankSigner } = await deployFixture())
    entries = [
      { account: addr1.address, amount: 100n },
      { account: addr2.address, amount: 50n },
      { account: addr3.address, amount: 25n }
    ]
    tree = buildTree(entries)
  })

  describe('setMigrationRoot', () => {
    it('sets the root and emits', async () => {
      await expect(investor.setMigrationRoot(tree.root))
        .to.emit(investor, 'MigrationRootSet')
        .withArgs(tree.root)
      expect(await investor.getMigrationRoot()).to.equal(tree.root)
    })

    it('reverts for a non-owner', async () => {
      await expect(
        investor.connect(addr1).setMigrationRoot(tree.root)
      ).to.be.revertedWithCustomError(investor, 'OwnableUnauthorizedAccount')
    })
  })

  describe('authority lifecycle', () => {
    /**
     * Covers:
     * - [AC-US-SHER-004-03]
     * - [AC-US-SHER-004-06]
     * - [AC-US-SHER-009-06]
     */
    it('[AC-US-CONTRACT-002-11] transfers ownership and human roles atomically', async () => {
      const { investor, owner, addr1: successor, addr2: technicalMinter } = await deployFixture()
      const minterRole = await investor.MINTER_ROLE()
      const adminRole = await investor.DEFAULT_ADMIN_ROLE()

      await investor.grantRole(minterRole, technicalMinter.address)
      await expect(investor.transferOwnership(successor.address))
        .to.emit(investor, 'OwnershipTransferred')
        .withArgs(owner.address, successor.address)

      expect(await investor.owner()).to.equal(successor.address)
      expect(await investor.hasRole(adminRole, successor.address)).to.equal(true)
      expect(await investor.hasRole(minterRole, successor.address)).to.equal(true)
      expect(await investor.hasRole(adminRole, owner.address)).to.equal(false)
      expect(await investor.hasRole(minterRole, owner.address)).to.equal(false)
      expect(await investor.hasRole(minterRole, technicalMinter.address)).to.equal(true)

      await expect(investor.individualMint(technicalMinter.address, 1n))
        .to.be.revertedWithCustomError(investor, 'AccessControlUnauthorizedAccount')
        .withArgs(owner.address, minterRole)

      await expect(investor.connect(successor).individualMint(successor.address, 1n))
        .to.emit(investor, 'Minted')
        .withArgs(successor.address, 1n)
    })

    it('[AC-US-SHER-009-04] lets the successor administer minter permissions', async () => {
      const { investor, addr1: successor, addr2: delegatedMinter } = await deployFixture()
      const minterRole = await investor.MINTER_ROLE()

      await investor.transferOwnership(successor.address)
      await investor.connect(successor).grantRole(minterRole, delegatedMinter.address)
      expect(await investor.hasRole(minterRole, delegatedMinter.address)).to.equal(true)

      await investor.connect(successor).revokeRole(minterRole, delegatedMinter.address)
      expect(await investor.hasRole(minterRole, delegatedMinter.address)).to.equal(false)
    })

    it('[AC-US-SHER-009-05] rejects minter administration by a non-administrator', async () => {
      const { investor, addr1: nonAdministrator, addr2: delegatedMinter } = await deployFixture()
      const adminRole = await investor.DEFAULT_ADMIN_ROLE()
      const minterRole = await investor.MINTER_ROLE()

      await expect(
        investor.connect(nonAdministrator).grantRole(minterRole, delegatedMinter.address)
      )
        .to.be.revertedWithCustomError(investor, 'AccessControlUnauthorizedAccount')
        .withArgs(nonAdministrator.address, adminRole)
    })

    it('preserves the current owner roles when transferring to the same address', async () => {
      const { investor, owner } = await deployFixture()
      const minterRole = await investor.MINTER_ROLE()
      const adminRole = await investor.DEFAULT_ADMIN_ROLE()

      await investor.transferOwnership(owner.address)

      expect(await investor.owner()).to.equal(owner.address)
      expect(await investor.hasRole(adminRole, owner.address)).to.equal(true)
      expect(await investor.hasRole(minterRole, owner.address)).to.equal(true)
    })

    it('rejects ownership renunciation so role authority cannot outlive ownership', async () => {
      const { investor } = await deployFixture()

      await expect(investor.renounceOwnership()).to.be.revertedWithCustomError(
        investor,
        'Investor__OwnershipRenunciationDisabled'
      )
    })

    it('prevents the current owner from losing either human authority role', async () => {
      const { investor, owner } = await deployFixture()
      const minterRole = await investor.MINTER_ROLE()
      const adminRole = await investor.DEFAULT_ADMIN_ROLE()

      await expect(investor.revokeRole(minterRole, owner.address))
        .to.be.revertedWithCustomError(investor, 'Investor__OwnerRoleRequired')
        .withArgs(minterRole)
      await expect(investor.renounceRole(adminRole, owner.address))
        .to.be.revertedWithCustomError(investor, 'Investor__OwnerRoleRequired')
        .withArgs(adminRole)
    })

    it('lets delegated minters renounce their own role', async () => {
      const { investor, addr1: delegatedMinter } = await deployFixture()
      const minterRole = await investor.MINTER_ROLE()

      await investor.grantRole(minterRole, delegatedMinter.address)
      await investor.connect(delegatedMinter).renounceRole(minterRole, delegatedMinter.address)

      expect(await investor.hasRole(minterRole, delegatedMinter.address)).to.equal(false)
    })
  })

  describe('claim', () => {
    it('[AC-US-SHER-006-02] mints the caller snapshot balance against a valid proof', async () => {
      await investor.setMigrationRoot(tree.root)
      await expect(investor.connect(addr1).claim(100n, tree.proof(0)))
        .to.emit(investor, 'MigrationClaimed')
        .withArgs(addr1.address, 100n)
      expect(await investor.balanceOf(addr1.address)).to.equal(100n)
      expect(await investor.getMigrationClaimed(addr1.address)).to.equal(true)
    })

    it('[AC-US-SHER-006-03] rejects a claim when the migration root is unavailable', async () => {
      await expect(
        investor.connect(addr1).claim(100n, tree.proof(0))
      ).to.be.revertedWithCustomError(investor, 'Investor__MigrationRootNotSet')
    })

    it('[AC-US-SHER-006-04] rejects an invalid Merkle proof', async () => {
      await investor.setMigrationRoot(tree.root)
      await expect(
        investor.connect(addr1).claim(100n, tree.proof(1))
      ).to.be.revertedWithCustomError(investor, 'Investor__InvalidProof')
    })

    it('reverts on a tampered amount', async () => {
      await investor.setMigrationRoot(tree.root)
      await expect(
        investor.connect(addr1).claim(999n, tree.proof(0))
      ).to.be.revertedWithCustomError(investor, 'Investor__InvalidProof')
    })

    it('[AC-US-SHER-006-04] rejects a repeated claim', async () => {
      await investor.setMigrationRoot(tree.root)
      await investor.connect(addr1).claim(100n, tree.proof(0))
      await expect(
        investor.connect(addr1).claim(100n, tree.proof(0))
      ).to.be.revertedWithCustomError(investor, 'Investor__AlreadyMigrated')
    })
  })

  describe('bulkClaim (owner sweep)', () => {
    it('[AC-US-SHER-007-01] mints unclaimed holders and skips already-claimed ones', async () => {
      await investor.setMigrationRoot(tree.root)
      await investor.connect(addr1).claim(100n, tree.proof(0))

      await investor.bulkClaim(
        [addr1.address, addr2.address, addr3.address],
        [100n, 50n, 25n],
        [tree.proof(0), tree.proof(1), tree.proof(2)]
      )

      expect(await investor.balanceOf(addr1.address)).to.equal(100n) // not double-minted
      expect(await investor.balanceOf(addr2.address)).to.equal(50n)
      expect(await investor.balanceOf(addr3.address)).to.equal(25n)
      expect(await investor.totalSupply()).to.equal(175n)
    })

    it('reverts on mismatched array lengths', async () => {
      await investor.setMigrationRoot(tree.root)
      await expect(
        investor.bulkClaim([addr1.address], [100n, 50n], [tree.proof(0)])
      ).to.be.revertedWithCustomError(investor, 'Investor__LengthMismatch')
    })

    /**
     * Covers:
     * - [AC-US-SHER-007-05]
     * - [AC-US-SHER-007-06]
     */
    it('rejects migration settlement by a non-owner', async () => {
      await investor.setMigrationRoot(tree.root)
      await expect(
        investor.connect(addr1).bulkClaim([addr2.address], [50n], [tree.proof(1)])
      ).to.be.revertedWithCustomError(investor, 'OwnableUnauthorizedAccount')
      await expect(investor.connect(addr1).completeMigration()).to.be.revertedWithCustomError(
        investor,
        'OwnableUnauthorizedAccount'
      )
    })
  })

  describe('completeMigration', () => {
    /**
     * Covers:
     * - [AC-US-SHER-006-08]
     * - [AC-US-SHER-007-03]
     */
    it('closes claims once migration completes', async () => {
      await investor.setMigrationRoot(tree.root)
      await investor.connect(addr1).claim(100n, tree.proof(0))
      expect(await investor.isMigrationComplete()).to.equal(false)
      await expect(investor.completeMigration()).to.emit(investor, 'MigrationCompleted')
      expect(await investor.isMigrationComplete()).to.equal(true)
      await expect(investor.setMigrationRoot(tree.root)).to.be.revertedWithCustomError(
        investor,
        'Investor__MigrationAlreadyComplete'
      )

      await expect(investor.connect(addr2).claim(50n, tree.proof(1))).to.be.revertedWithCustomError(
        investor,
        'Investor__MigrationAlreadyComplete'
      )
    })
  })

  describe('dividend freeze during migration', () => {
    it('[AC-US-SHER-002-08] freezes dividends during migration and restores them on completion', async () => {
      await investor.setMigrationRoot(tree.root)
      await investor.connect(addr1).claim(100n, tree.proof(0))

      await expect(
        investor.connect(bankSigner).distributeNativeDividends(100n, { value: 100n })
      ).to.be.revertedWithCustomError(investor, 'Investor__DividendsFrozenDuringMigration')

      await investor.completeMigration()

      await expect(
        investor.connect(bankSigner).distributeNativeDividends(100n, { value: 100n })
      ).to.emit(investor, 'DividendDistributed')
    })
  })

  describe('dividend funding', () => {
    it('requires the registered Bank and a funded distribution with outstanding shares', async () => {
      const token = await ethers.deployContract('MockERC20', ['Dividend', 'DIV'])
      const tokenAddress = await token.getAddress()
      await expect(investor.connect(addr1).distributeTokenDividends(tokenAddress, 1n))
        .to.be.revertedWithCustomError(investor, 'Investor__NotBank')
        .withArgs(addr1.address)
      const fromBank = investor.connect(bankSigner)
      await expect(
        fromBank.distributeTokenDividends(ethers.ZeroAddress, 1n)
      ).to.be.revertedWithCustomError(investor, 'Investor__ZeroAddress')
      await expect(
        fromBank.distributeTokenDividends(tokenAddress, 0n)
      ).to.be.revertedWithCustomError(investor, 'Investor__ZeroAmount')
      await expect(
        fromBank.distributeTokenDividends(tokenAddress, 1n)
      ).to.be.revertedWithCustomError(investor, 'Investor__NoTokensMinted')
      await expect(fromBank.distributeNativeDividends(0n)).to.be.revertedWithCustomError(
        investor,
        'Investor__ZeroAmount'
      )
      await expect(fromBank.distributeNativeDividends(2n, { value: 1n }))
        .to.be.revertedWithCustomError(investor, 'Investor__InvalidNativeFunding')
        .withArgs(2n, 1n)
      await expect(
        fromBank.distributeNativeDividends(2n, { value: 2n })
      ).to.be.revertedWithCustomError(investor, 'Investor__NoTokensMinted')
      await investor.individualMint(addr1.address, 1n)
      await expect(fromBank.distributeTokenDividends(tokenAddress, 1n))
        .to.be.revertedWithCustomError(investor, 'Investor__InsufficientFundedTokenBalance')
        .withArgs(tokenAddress, 1n, 0n)
    })
  })

  describe('undeliverable dividends', () => {
    const Mode = { Accept: 0, Reject: 1, BurnGas: 2, ReturnBomb: 3, Reenter: 4 }
    const NATIVE = '0x0000000000000000000000000000000000000000'

    async function deployRecipient(mode: number) {
      const recipient = await ethers.deployContract('MockDividendRecipient')
      await recipient.setMode(mode)
      return { recipient, address: await recipient.getAddress() }
    }

    for (const mode of ['Reject', 'BurnGas', 'ReturnBomb'] as const) {
      it(`pays everyone else when a recipient fails with ${mode}`, async () => {
        const { address } = await deployRecipient(Mode[mode])
        await investor.individualMint(address, 1n)
        await investor.individualMint(addr1.address, 3n)

        const round = investor.connect(bankSigner).distributeNativeDividends(100n, { value: 100n })
        await expect(round).to.changeEtherBalance(ethers, addr1, 75n)
        await expect(round)
          .to.emit(investor, 'DividendPaymentFailed')
          .withArgs(address, NATIVE, 25n, 'Transfer failed')
        await expect(round)
          .to.emit(investor, 'DividendDistributed')
          .withArgs(bankSigner.address, NATIVE, 100n, 2n)
        expect(await investor.getUnpaidDividend(NATIVE, address)).to.equal(25n)
      })
    }

    it('keeps a round affordable with many hostile recipients', async () => {
      const holders = []
      for (let i = 0; i < 40; i++) {
        const { address } = await deployRecipient(i % 2 ? Mode.BurnGas : Mode.ReturnBomb)
        holders.push({ shareholder: address, amount: 1n })
      }
      await investor.distributeMint([...holders, { shareholder: addr1.address, amount: 40n }])

      const tx = await investor
        .connect(bankSigner)
        .distributeNativeDividends(80n, { value: 80n, gasLimit: 5_000_000n })
      await expect(tx).to.changeEtherBalance(ethers, addr1, 40n)
    })

    it('credits the last shareholder with the rounding remainder', async () => {
      const { address } = await deployRecipient(Mode.Reject)
      await investor.individualMint(addr1.address, 2n)
      await investor.individualMint(address, 1n)
      await investor.connect(bankSigner).distributeNativeDividends(100n, { value: 100n })
      expect(await investor.getUnpaidDividend(NATIVE, address)).to.equal(34n)
    })

    it('lets the shareholder claim the accumulated amount once', async () => {
      const { recipient, address } = await deployRecipient(Mode.Reject)
      const investorAddress = await investor.getAddress()
      await investor.individualMint(address, 1n)
      await investor.connect(bankSigner).distributeNativeDividends(10n, { value: 10n })
      await investor.connect(bankSigner).distributeNativeDividends(5n, { value: 5n })

      await expect(recipient.claim(investorAddress, NATIVE))
        .to.be.revertedWithCustomError(investor, 'Investor__NativeTransferFailed')
        .withArgs(address)
      expect(await investor.getUnpaidDividend(NATIVE, address)).to.equal(15n)

      await recipient.setMode(Mode.Accept)
      await expect(recipient.claim(investorAddress, NATIVE))
        .to.emit(investor, 'DividendPaid')
        .withArgs(address, NATIVE, 15n)
      expect(await ethers.provider.getBalance(address)).to.equal(15n)
      expect(await ethers.provider.getBalance(investorAddress)).to.equal(0n)
      await expect(recipient.claim(investorAddress, NATIVE)).to.be.revertedWithCustomError(
        investor,
        'Investor__ZeroAmount'
      )
    })

    it('blocks a reentrant claim', async () => {
      const { recipient, address } = await deployRecipient(Mode.Reject)
      await investor.individualMint(address, 1n)
      await investor.connect(bankSigner).distributeNativeDividends(10n, { value: 10n })
      await recipient.setMode(Mode.Reenter)
      await expect(
        recipient.claim(await investor.getAddress(), NATIVE)
      ).to.be.revertedWithCustomError(investor, 'Investor__NativeTransferFailed')
      expect(await investor.getUnpaidDividend(NATIVE, address)).to.equal(10n)
    })

    it('rejects claims from anyone without a credit, and while paused', async () => {
      const { recipient, address } = await deployRecipient(Mode.Reject)
      await investor.individualMint(address, 1n)
      await investor.connect(bankSigner).distributeNativeDividends(10n, { value: 10n })
      await expect(
        investor.connect(addr2).claimUnpaidDividend(NATIVE)
      ).to.be.revertedWithCustomError(investor, 'Investor__ZeroAmount')
      await recipient.setMode(Mode.Accept)
      await investor.pause()
      await expect(
        recipient.claim(await investor.getAddress(), NATIVE)
      ).to.be.revertedWithCustomError(investor, 'EnforcedPause')
    })

    it('credits a blocklisted token holder and reserves the money from later rounds', async () => {
      const token = await ethers.deployContract('MockBlocklistERC20')
      const tokenAddress = await token.getAddress()
      const investorAddress = await investor.getAddress()
      const fromBank = investor.connect(bankSigner)
      await investor.individualMint(addr1.address, 1n)
      await investor.individualMint(addr2.address, 1n)
      await token.setBlocked(addr1.address, true)

      await token.mint(investorAddress, 10n)
      await expect(fromBank.distributeTokenDividends(tokenAddress, 10n))
        .to.emit(investor, 'DividendPaymentFailed')
        .withArgs(addr1.address, tokenAddress, 5n, 'Transfer failed')
      expect(await token.balanceOf(addr2.address)).to.equal(5n)

      await expect(fromBank.distributeTokenDividends(tokenAddress, 5n))
        .to.be.revertedWithCustomError(investor, 'Investor__InsufficientFundedTokenBalance')
        .withArgs(tokenAddress, 10n, 5n)

      await token.setBlocked(addr1.address, false)
      await investor.connect(addr1).claimUnpaidDividend(tokenAddress)
      expect(await token.balanceOf(addr1.address)).to.equal(5n)
      expect(await token.balanceOf(investorAddress)).to.equal(0n)
    })
  })

  describe('pausable transfers', () => {
    it('blocks transfers while paused', async () => {
      await investor.setMigrationRoot(tree.root)
      await investor.connect(addr1).claim(100n, tree.proof(0))

      await investor.pause()
      await expect(
        investor.connect(addr1).transfer(addr2.address, 10n)
      ).to.be.revertedWithCustomError(investor, 'EnforcedPause')

      await investor.unpause()
      await investor.connect(addr1).transfer(addr2.address, 10n)
      expect(await investor.balanceOf(addr2.address)).to.equal(10n)
    })
  })

  describe('burn', () => {
    it('lets a holder burn their own shares', async () => {
      await investor.setMigrationRoot(tree.root)
      await investor.connect(addr1).claim(100n, tree.proof(0))

      await investor.connect(addr1).burn(40n)
      expect(await investor.balanceOf(addr1.address)).to.equal(60n)
      expect(await investor.totalSupply()).to.equal(60n)
    })
  })
})

// The suite above builds its own tree, so it only ever proves the contract is
// self-consistent. In production the root and proofs come from the backend
// (backend/src/services/merkleSnapshotService.ts), which built them with
// unsorted pairs while MerkleProof.verify hashes pairs commutatively — every
// claim reverted past two shareholders and no test could see it. This block
// replays the backend's real output against the real contract.
describe('Investor — backend Merkle parity (golden vector)', () => {
  const holders = goldenVector.shareholders.map((s) => s.shareholder)
  const amounts = goldenVector.shareholders.map((s) => BigInt(s.amount))
  const proofs = holders.map((holder) => goldenVector.proofs[holder.toLowerCase()])

  it('accepts a root and proofs produced by the backend snapshot service', async () => {
    const { investor } = await deployFixture()
    await investor.setMigrationRoot(goldenVector.root)

    await investor.bulkClaim(holders, amounts, proofs)

    for (let i = 0; i < holders.length; i++) {
      expect(await investor.balanceOf(holders[i])).to.equal(amounts[i])
    }
    expect(await investor.totalSupply()).to.equal(amounts.reduce((sum, a) => sum + a, 0n))
  })

  it('still rejects a tampered amount under the backend root', async () => {
    const { investor } = await deployFixture()
    await investor.setMigrationRoot(goldenVector.root)

    // Guards against a vacuous pass: the root must really be verified, not
    // merely stored.
    await expect(
      investor.bulkClaim([holders[0]], [amounts[0] + 1n], [proofs[0]])
    ).to.be.revertedWithCustomError(investor, 'Investor__InvalidProof')
  })
})
