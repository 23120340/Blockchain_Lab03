// SPDX-License-Identifier: GPL-3.0
pragma solidity 0.8.24;

// Custom error dùng chung cho Factory, Pair, Router và DexLibrary.
// Mỗi lỗi ứng một điều kiện kiểm tra (đặc tả mục "Sự kiện và lỗi").

// Factory, DexLibrary.sortTokens
error IdenticalAddresses();
error ZeroAddress();
error PairExists();
// Pair
error Forbidden();
error Locked();
error InsufficientLiquidityMinted();
error InsufficientLiquidityBurned();
error InsufficientOutputAmount();
error InsufficientInputAmount();
error InsufficientLiquidity();
error InvalidTo();
error K();
error Overflow();
error FlashSwapDisabled();
// DexLibrary
error InsufficientAmount();
error InvalidPath();
// Router
error Expired();
error InsufficientAAmount();
error InsufficientBAmount();
error ExcessiveInputAmount();
