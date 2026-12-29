// SPDX-License-Identifier: GPL-3.0
pragma solidity 0.8.24;

import {ERC20} from "@openzeppelin/contracts/token/ERC20/ERC20.sol";

/// @title Token thử nghiệm có vòi phát (faucet)
/// @notice Chỉ dùng trên mạng thử: ai cũng nhận được `faucetAmount` mỗi `faucetCooldown` giây.
contract TestToken is ERC20 {
    error FaucetCooldown(uint256 availableAt);

    uint8 private immutable _decimals;
    uint256 public immutable faucetAmount;
    uint256 public immutable faucetCooldown;
    mapping(address => uint256) public lastFaucetAt;

    constructor(
        string memory name_,
        string memory symbol_,
        uint8 decimals_,
        uint256 faucetAmount_,
        uint256 faucetCooldown_,
        uint256 initialSupply_
    ) ERC20(name_, symbol_) {
        _decimals = decimals_;
        faucetAmount = faucetAmount_;
        faucetCooldown = faucetCooldown_;
        _mint(msg.sender, initialSupply_);
    }

    function decimals() public view override returns (uint8) {
        return _decimals;
    }

    /// @notice Thời điểm (giây) mà `account` được nhận lần tiếp theo; 0 nếu nhận được ngay.
    function nextFaucetAt(address account) public view returns (uint256) {
        uint256 last = lastFaucetAt[account];
        if (last == 0) return 0;
        uint256 next = last + faucetCooldown;
        return next > block.timestamp ? next : 0;
    }

    function faucet() external {
        uint256 next = nextFaucetAt(msg.sender);
        if (next != 0) revert FaucetCooldown(next);
        lastFaucetAt[msg.sender] = block.timestamp;
        _mint(msg.sender, faucetAmount);
    }
}
