// SPDX-License-Identifier: MIT
pragma solidity 0.8.20; // Do not change the solidity version as it negatively impacts submission grading

import "./FundingRecipient.sol";

/// @title CrowdFund
/// @notice Gọi vốn có hạn chót: đủ ngưỡng thì chuyển hết cho FundingRecipient, không đủ thì mọi người rút lại tiền.
contract CrowdFund {
    /////////////////
    /// Errors //////
    /////////////////

    error NotOpenToWithdraw();
    error WithdrawTransferFailed(address to, uint256 amount);
    error TooEarly(uint256 deadline, uint256 currentTimestamp);
    error AlreadyCompleted();
    error AlreadyOpenToWithdraw();

    //////////////////////
    /// State Variables //
    //////////////////////

    FundingRecipient public fundingRecipient;

    /// @notice Số ETH mỗi người đã góp và chưa rút.
    mapping(address => uint256) public balances;

    /// @notice Bật khi hết hạn mà chưa đủ ngưỡng.
    bool public openToWithdraw;

    /// @notice Hạn chót. Đề dùng 30 giây khi thử trên máy và gợi ý 2 giờ cho testnet.
    uint256 public deadline = block.timestamp + 2 hours;

    uint256 public constant threshold = 1 ether;

    ////////////////
    /// Events /////
    ////////////////

    // Không đặt tên tham số vì trang /contributions đọc theo vị trí.
    event Contribution(address, uint256);

    ///////////////////
    /// Modifiers /////
    ///////////////////

    /// @dev Gọi vốn thành công rồi thì khóa mọi thao tác, để ETH gửi muộn không bị kẹt lại.
    modifier notCompleted() {
        if (fundingRecipient.completed()) revert AlreadyCompleted();
        _;
    }

    ///////////////////
    /// Constructor ///
    ///////////////////

    constructor(address fundingRecipientAddress) {
        fundingRecipient = FundingRecipient(fundingRecipientAddress);
    }

    ///////////////////
    /// Functions /////
    ///////////////////

    /// @notice Góp ETH vào quỹ.
    function contribute() public payable notCompleted {
        balances[msg.sender] += msg.value;
        emit Contribution(msg.sender, msg.value);
    }

    /// @notice Rút lại toàn bộ phần đã góp khi gọi vốn thất bại.
    function withdraw() public notCompleted {
        if (!openToWithdraw) revert NotOpenToWithdraw();

        // Xóa số dư trước khi gửi ETH để chặn tấn công gọi lại (reentrancy).
        uint256 balance = balances[msg.sender];
        balances[msg.sender] = 0;

        (bool success, ) = msg.sender.call{ value: balance }("");
        if (!success) revert WithdrawTransferFailed(msg.sender, balance);
    }

    /// @notice Chốt kết quả sau hạn chót. Ai cũng gọi được, nhưng chỉ một lần.
    function execute() public notCompleted {
        if (block.timestamp <= deadline) revert TooEarly(deadline, block.timestamp);
        // Đã chốt là thất bại thì không đổi lại được, nếu không tiền của người chưa kịp rút có thể bị chuyển đi.
        if (openToWithdraw) revert AlreadyOpenToWithdraw();

        if (address(this).balance >= threshold) {
            fundingRecipient.complete{ value: address(this).balance }();
        } else {
            openToWithdraw = true;
        }
    }

    /// @notice ETH gửi thẳng vào contract cũng được tính là góp.
    receive() external payable {
        contribute();
    }

    ////////////////////////
    /// View Functions /////
    ////////////////////////

    /// @notice Số giây còn lại, bằng 0 khi đã hết hạn.
    function timeLeft() public view returns (uint256) {
        return deadline > block.timestamp ? deadline - block.timestamp : 0;
    }
}
