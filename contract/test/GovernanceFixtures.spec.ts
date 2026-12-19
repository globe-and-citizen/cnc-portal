import { expect } from 'chai'
import { ethers, initializeHardhat } from './hardhat-context.js'

before(initializeHardhat)

describe('governance test fixtures', () => {
  it('preserves board membership across initialization, additions, removals and replacement', async () => {
    const [first, second, third] = await ethers.getSigners()
    const board = await ethers.deployContract('MockBoardOfDirectors')
    await board.initialize([first.address, second.address])
    expect(await board.getBoardMembers()).to.deep.equal([first.address, second.address])

    await board.addMember(third.address)
    await expect(board.addMember(second.address)).to.be.revertedWith('Member already exists')
    await board.removeMember(second.address)
    expect(await board.getBoardOfDirectors()).to.deep.equal([first.address, third.address])
    expect(await board.isMember(second.address)).to.be.false
    await expect(board.removeMember(second.address)).to.be.revertedWith('Member not found')

    await board.setBoardOfDirectors([second.address])
    expect(await board.getBoardMembers()).to.deep.equal([second.address])
    expect(await board.isMember(second.address)).to.be.true
  })

  it('resolves the registered proxy, forwards its initialization and provides fee defaults', async () => {
    const [owner] = await ethers.getSigners()
    const officer = await ethers.deployContract('MockOfficer')
    const proposals = await ethers.deployContract('Proposals')
    const beacon = await ethers.deployContract('Beacon', [await proposals.getAddress()])
    await officer.deployBeaconProxy(await beacon.getAddress(), '0x', 'Proposals')
    const byName = await officer.findDeployedContract('Proposals')
    expect(await officer.getDeployedByType(ethers.id('Proposals'))).to.equal(byName)
    expect(await officer.getDeployedByType(ethers.id('Bank'))).to.equal(ethers.ZeroAddress)

    await officer.initializeUpgradeable(byName, await officer.getAddress())
    const proxy = await ethers.getContractAt('Proposals', byName)
    expect(await proxy.owner()).to.equal(await officer.getAddress())
    await officer.transferContractOwnership(byName, owner.address)
    expect(await proxy.owner()).to.equal(owner.address)

    expect(await officer.getFeeFor('BANK')).to.equal(0n)
    expect(await officer.getFeeCollector()).to.equal(await officer.getAddress())
  })

  it('accepts an ordinary deposit while the receiver fixture is idle', async () => {
    const [sender] = await ethers.getSigners()
    const receiver = await ethers.deployContract('MaliciousReentrancy')
    await expect(
      sender.sendTransaction({ to: await receiver.getAddress(), value: 1n })
    ).to.changeEtherBalance(ethers, receiver, 1n)
    expect(await receiver.getTarget()).to.equal(ethers.ZeroAddress)
  })
})
