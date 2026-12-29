// SPDX-License-Identifier: GPL-3.0
pragma solidity 0.8.24;

import {DexPair} from "./DexPair.sol";
import {IDexFactory} from "./interfaces/IDexFactory.sol";
import "./DexErrors.sol";

/// @title Tạo đúng một Pair cho mỗi cặp token và lưu sổ đăng ký
/// @notice Viết lại UniswapV2Factory. Không có owner, không nâng cấp được, không có phí giao thức.
contract DexFactory is IDexFactory {
    mapping(address => mapping(address => address)) public getPair;
    address[] public allPairs;

    function allPairsLength() external view returns (uint256) {
        return allPairs.length;
    }

    function createPair(address tokenA, address tokenB) external returns (address pair) {
        if (tokenA == tokenB) revert IdenticalAddresses();
        (address token0, address token1) = tokenA < tokenB ? (tokenA, tokenB) : (tokenB, tokenA);
        if (token0 == address(0)) revert ZeroAddress();
        if (getPair[token0][token1] != address(0)) revert PairExists();
        // CREATE2 (EIP-1014): địa chỉ Pair xác định trước từ cặp token.
        bytes32 salt = keccak256(abi.encodePacked(token0, token1));
        pair = address(new DexPair{salt: salt}());
        DexPair(pair).initialize(token0, token1);
        getPair[token0][token1] = pair;
        getPair[token1][token0] = pair;
        allPairs.push(pair);
        emit PairCreated(token0, token1, pair, allPairs.length);
    }
}
