// SPDX-License-Identifier: GPL-3.0
pragma solidity 0.8.24;

import {ERC20} from "@openzeppelin/contracts/token/ERC20/ERC20.sol";

/// @notice Token độc có hook kiểu ERC-777: mỗi lần chuyển tiền, gọi ngược `target` với `data`
/// (chỉ dùng cho kiểm thử chống vào lại). Lỗi của lời gọi ngược được ném lên nguyên vẹn.
contract ReentrantToken is ERC20 {
    address public target;
    bytes public data;
    bool private inHook;

    constructor(uint256 supply) ERC20("Reentrant Token", "EVIL") {
        _mint(msg.sender, supply);
    }

    function arm(address target_, bytes calldata data_) external {
        target = target_;
        data = data_;
    }

    function _update(address from, address to, uint256 value) internal override {
        super._update(from, to, value);
        if (target != address(0) && !inHook) {
            inHook = true;
            (bool ok, bytes memory ret) = target.call(data);
            inHook = false;
            if (!ok) {
                assembly {
                    revert(add(ret, 32), mload(ret))
                }
            }
        }
    }
}
