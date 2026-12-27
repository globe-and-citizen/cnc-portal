// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {ERC20} from "@openzeppelin/contracts/token/ERC20/ERC20.sol";

interface IDividendClaim {
  function claimUnpaidDividend(address token) external;
}

/**
 * @title MockDividendRecipient
 * @notice Test-only shareholder whose reaction to a native payment can be chosen.
 */
contract MockDividendRecipient {
  enum Mode {
    Accept,
    Reject,
    BurnGas,
    ReturnBomb,
    Reenter
  }

  Mode private s_mode;

  receive() external payable {
    if (s_mode == Mode.Reject) revert("rejected");
    if (s_mode == Mode.BurnGas) {
      while (true) {}
    }
    if (s_mode == Mode.ReturnBomb) {
      assembly {
        revert(0, 120000)
      }
    }
    if (s_mode == Mode.Reenter) IDividendClaim(msg.sender).claimUnpaidDividend(address(0));
  }

  function setMode(Mode mode) external {
    s_mode = mode;
  }

  function claim(address investor, address token) external {
    IDividendClaim(investor).claimUnpaidDividend(token);
  }
}

/**
 * @title MockBlocklistERC20
 * @notice Test-only token that refuses transfers to blocked addresses, like USDC.
 */
contract MockBlocklistERC20 is ERC20 {
  mapping(address account => bool blocked) private s_blocked;

  constructor() ERC20("Blocklist", "BLK") {}

  function mint(address to, uint256 amount) external {
    _mint(to, amount);
  }

  function setBlocked(address account, bool blocked) external {
    s_blocked[account] = blocked;
  }

  function _update(address from, address to, uint256 value) internal override {
    require(!s_blocked[to], "blocked");
    super._update(from, to, value);
  }
}
