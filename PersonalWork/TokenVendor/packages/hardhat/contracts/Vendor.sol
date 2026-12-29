pragma solidity 0.8.20; //Do not change the solidity version as it negatively impacts submission grading
// SPDX-License-Identifier: MIT

import "@openzeppelin/contracts/access/Ownable.sol";
import "./YourToken.sol";

contract Vendor is Ownable {
    /////////////////
    /// Errors //////
    /////////////////

    error InvalidEthAmount();
    error InsufficientVendorTokenBalance(uint256 available, uint256 required);
    error EthTransferFailed(address to, uint256 amount);
    error InvalidTokenAmount();
    error InsufficientVendorEthBalance(uint256 available, uint256 required);

    //////////////////////
    /// State Variables //
    //////////////////////

    YourToken public immutable yourToken;
    uint256 public constant tokensPerEth = 100;

    ////////////////
    /// Events /////
    ////////////////

    event BuyTokens(address indexed buyer, uint256 amountOfETH, uint256 amountOfTokens);
    event SellTokens(address indexed seller, uint256 amountOfTokens, uint256 amountOfETH);

    ///////////////////
    /// Constructor ///
    ///////////////////

    constructor(address tokenAddress) Ownable(msg.sender) {
        yourToken = YourToken(tokenAddress);
    }

    ///////////////////
    /// Functions /////
    ///////////////////

    /// @notice Buy GLD at a fixed rate. Both ETH and GLD use 18 decimals, so no extra scaling is needed.
    function buyTokens() external payable {
        if (msg.value == 0) revert InvalidEthAmount();

        uint256 amountOfTokens = msg.value * tokensPerEth;
        uint256 vendorBalance = yourToken.balanceOf(address(this));
        if (vendorBalance < amountOfTokens) revert InsufficientVendorTokenBalance(vendorBalance, amountOfTokens);

        yourToken.transfer(msg.sender, amountOfTokens);
        emit BuyTokens(msg.sender, msg.value, amountOfTokens);
    }

    /// @notice Send all ETH held by the Vendor to the owner.
    function withdraw() public onlyOwner {
        uint256 amount = address(this).balance;
        (bool success, ) = owner().call{ value: amount }("");
        if (!success) revert EthTransferFailed(owner(), amount);
    }

    /// @notice Sell GLD back to the Vendor. The seller must approve the Vendor first.
    function sellTokens(uint256 amount) public {
        if (amount == 0) revert InvalidTokenAmount();

        uint256 amountOfETH = amount / tokensPerEth;
        uint256 vendorEthBalance = address(this).balance;
        if (vendorEthBalance < amountOfETH) revert InsufficientVendorEthBalance(vendorEthBalance, amountOfETH);

        // Take the tokens before sending ETH, so a reentrant call cannot sell the same tokens twice
        yourToken.transferFrom(msg.sender, address(this), amount);

        (bool success, ) = msg.sender.call{ value: amountOfETH }("");
        if (!success) revert EthTransferFailed(msg.sender, amountOfETH);

        emit SellTokens(msg.sender, amount, amountOfETH);
    }
}
