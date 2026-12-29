// SPDX-License-Identifier: GPL-3.0
pragma solidity 0.8.24;

import {IDexPair} from "./interfaces/IDexPair.sol";

/// @title Oracle giá trung bình theo thời gian (mở rộng E2), một Pair, cửa sổ cố định
/// @notice Theo ExampleOracleSimple của Uniswap v2: đọc giá cộng dồn hai lần cách nhau ít nhất PERIOD giây.
/// Chỉ cung cấp TWAP; không bao giờ trả giá giao ngay (dễ bị thao túng trong một giao dịch).
contract DexTwapOracle {
    error PeriodNotElapsed();
    error NoReserves();
    error InvalidToken();

    uint256 public immutable PERIOD;
    IDexPair public immutable pair;
    address public immutable token0;
    address public immutable token1;

    uint256 public price0CumulativeLast;
    uint256 public price1CumulativeLast;
    uint32 public blockTimestampLast;
    /// @dev Giá trung bình dạng UQ112.112 (nhân 2^112).
    uint256 public price0Average;
    uint256 public price1Average;

    constructor(address pair_, uint256 period_) {
        pair = IDexPair(pair_);
        PERIOD = period_;
        token0 = pair.token0();
        token1 = pair.token1();
        (uint112 reserve0, uint112 reserve1,) = pair.getReserves();
        if (reserve0 == 0 || reserve1 == 0) revert NoReserves();
        (price0CumulativeLast, price1CumulativeLast, blockTimestampLast) = currentCumulativePrices();
    }

    /// @notice Giá cộng dồn tính tới khối hiện tại, kể cả khi Pair chưa được cập nhật trong khối này.
    function currentCumulativePrices()
        public
        view
        returns (uint256 price0Cumulative, uint256 price1Cumulative, uint32 blockTimestamp)
    {
        blockTimestamp = uint32(block.timestamp % 2 ** 32);
        price0Cumulative = pair.price0CumulativeLast();
        price1Cumulative = pair.price1CumulativeLast();
        (uint112 reserve0, uint112 reserve1, uint32 pairTimestampLast) = pair.getReserves();
        unchecked {
            if (pairTimestampLast != blockTimestamp) {
                uint32 timeElapsed = blockTimestamp - pairTimestampLast;
                price0Cumulative += ((uint256(reserve1) << 112) / reserve0) * timeElapsed;
                price1Cumulative += ((uint256(reserve0) << 112) / reserve1) * timeElapsed;
            }
        }
    }

    function update() external {
        (uint256 price0Cumulative, uint256 price1Cumulative, uint32 blockTimestamp) = currentCumulativePrices();
        uint32 timeElapsed;
        unchecked {
            timeElapsed = blockTimestamp - blockTimestampLast;
            if (timeElapsed < PERIOD) revert PeriodNotElapsed();
            price0Average = (price0Cumulative - price0CumulativeLast) / timeElapsed;
            price1Average = (price1Cumulative - price1CumulativeLast) / timeElapsed;
        }
        price0CumulativeLast = price0Cumulative;
        price1CumulativeLast = price1Cumulative;
        blockTimestampLast = blockTimestamp;
    }

    /// @notice Lượng token kia nhận được cho `amountIn` theo giá trung bình của cửa sổ gần nhất.
    function consult(address token, uint256 amountIn) external view returns (uint256 amountOut) {
        if (token == token0) return (price0Average * amountIn) >> 112;
        if (token != token1) revert InvalidToken();
        return (price1Average * amountIn) >> 112;
    }
}
