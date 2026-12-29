// SPDX-License-Identifier: GPL-3.0
pragma solidity 0.8.24;

import {ERC20} from "@openzeppelin/contracts/token/ERC20/ERC20.sol";

/// @notice Token trả `false` thay vì revert khi bật cờ `failTransfers` (chỉ dùng cho kiểm thử).
contract FalseReturnToken is ERC20 {
    bool public failTransfers;

    constructor(uint256 supply) ERC20("False Return Token", "FRT") {
        _mint(msg.sender, supply);
    }

    function setFailTransfers(bool value) external {
        failTransfers = value;
    }

    function transfer(address to, uint256 value) public override returns (bool) {
        if (failTransfers) return false;
        return super.transfer(to, value);
    }
}
