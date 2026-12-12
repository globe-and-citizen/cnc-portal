// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {TokenSupport} from "../contracts/base/TokenSupport.sol";

contract TokenRegistry is TokenSupport {}

contract TokenSupportTest {
  function testRegistryReflectsAdditionsAndRemovals() public {
    TokenRegistry registry = new TokenRegistry();
    address first = address(1);
    address second = address(2);
    registry.addTokenSupport(first);
    registry.addTokenSupport(second);
    registry.removeTokenSupport(first);

    address[] memory supported = registry.getSupportedTokens();
    require(supported.length == 1 && supported[0] == second, "remaining token");
    require(registry.isTokenSupported(second), "registered token");
    require(!registry.isTokenSupported(first), "removed token");
    require(registry.getSupportedTokenCount() == 1, "token count");
  }
}
