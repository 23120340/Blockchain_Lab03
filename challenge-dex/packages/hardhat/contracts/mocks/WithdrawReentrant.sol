// SPDX-License-Identifier: MIT
pragma solidity 0.8.20;

import "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import "../DEX.sol";

/// @dev CHỈ DÙNG CHO KIỂM THỬ. Góp thanh khoản, rồi khi nhận ETH từ withdraw() thì gọi lại ethToToken().
contract WithdrawReentrant {
    DEX public immutable dex;
    uint256 public swapEth;
    uint256 public ethReserveSeen;
    uint256 public tokenReserveSeen;

    constructor(DEX _dex) payable {
        dex = _dex;
    }

    function join(uint256 ethAmount) external {
        dex.token().approve(address(dex), type(uint256).max);
        dex.deposit{ value: ethAmount }();
    }

    function attack(uint256 _swapEth) external {
        swapEth = _swapEth;
        dex.withdraw(dex.getLiquidity(address(this)));
    }

    receive() external payable {
        if (swapEth == 0) return;
        uint256 amount = swapEth;
        swapEth = 0;
        ethReserveSeen = address(dex).balance;
        tokenReserveSeen = dex.token().balanceOf(address(dex));
        dex.ethToToken{ value: amount }();
    }
}
