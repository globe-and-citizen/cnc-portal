// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {SafeDepositRouter} from "../contracts/SafeDepositRouter.sol";
import {Beacon} from "../contracts/beacons/Beacon.sol";
import {UserBeaconProxy} from "../contracts/beacons/UserBeaconProxy.sol";

contract TokenMetadataStub {
  uint8 public immutable decimals;

  constructor(uint8 precision) {
    decimals = precision;
  }
}

contract SafeDepositRouterDecimalsTest {
  address private investor;

  function findDeployedContract(string calldata contractType) external view returns (address) {
    require(keccak256(bytes(contractType)) == keccak256("Investor"), "expected share token");
    return investor;
  }

  function deployRouter(
    uint8 depositDecimals,
    uint8 shareDecimals
  ) private returns (SafeDepositRouter, address) {
    investor = address(new TokenMetadataStub(shareDecimals));
    address[] memory supported = new address[](1);
    supported[0] = address(new TokenMetadataStub(depositDecimals));
    Beacon beacon = new Beacon(address(new SafeDepositRouter()));
    bytes memory init = abi.encodeCall(
      SafeDepositRouter.initialize,
      (address(this), supported, 2 * 10 ** uint256(shareDecimals))
    );
    return (SafeDepositRouter(address(new UserBeaconProxy(address(beacon), init))), supported[0]);
  }

  function testConvertsDepositsToHigherSharePrecision() public {
    (SafeDepositRouter router, address token) = deployRouter(6, 18);
    require(router.calculateCompensation(token, 1_500_000) == 3 ether, "normalized quote");
  }

  function testRoundsDownWhenDepositsHaveHigherPrecisionThanShares() public {
    (SafeDepositRouter router, address token) = deployRouter(18, 6);
    require(router.calculateCompensation(token, 1.5 ether + 999) == 3_000_000, "rounded quote");
  }
}
