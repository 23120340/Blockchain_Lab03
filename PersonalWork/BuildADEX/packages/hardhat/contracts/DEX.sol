// SPDX-License-Identifier: MIT
pragma solidity 0.8.20; //Do not change the solidity version as it negatively impacts submission grading

import "@openzeppelin/contracts/token/ERC20/IERC20.sol";

/// @title DEX
/// @notice Sàn AMM tối giản đổi ETH ↔ $BAL theo công thức x * y = k, phí 0,3% trả cho người góp thanh khoản.
/// @dev Dự trữ luôn đọc trực tiếp từ số dư của contract, không lưu biến riêng.
contract DEX {
    /////////////////
    /// Errors //////
    /////////////////

    error DexAlreadyInitialized();
    error TokenTransferFailed();
    error InvalidEthAmount();
    error InvalidTokenAmount();
    error InsufficientTokenBalance(uint256 available, uint256 required);
    error InsufficientTokenAllowance(uint256 available, uint256 required);
    error EthTransferFailed(address to, uint256 amount);
    error InsufficientLiquidity(uint256 available, uint256 required);

    //////////////////////
    /// State Variables //
    //////////////////////

    IERC20 public immutable token;

    /// @notice Tổng số phần thanh khoản (LPT) đang lưu hành.
    uint256 public totalLiquidity;

    /// @notice Số LPT của từng người góp.
    mapping(address => uint256) public liquidity;

    ////////////////
    /// Events /////
    ////////////////

    event EthToTokenSwap(address swapper, uint256 tokenOutput, uint256 ethInput);
    event TokenToEthSwap(address swapper, uint256 tokensInput, uint256 ethOutput);
    event LiquidityProvided(address liquidityProvider, uint256 liquidityMinted, uint256 ethInput, uint256 tokensInput);
    event LiquidityRemoved(
        address liquidityRemover,
        uint256 liquidityWithdrawn,
        uint256 tokensOutput,
        uint256 ethOutput
    );

    ///////////////////
    /// Constructor ///
    ///////////////////

    constructor(address tokenAddr) {
        token = IERC20(tokenAddr);
    }

    ///////////////////
    /// Functions /////
    ///////////////////

    /// @notice Mồi thanh khoản lần đầu, chỉ gọi được một lần. Cần approve $BAL trước.
    /// @param tokens Lượng $BAL góp cùng với ETH gửi kèm.
    function init(uint256 tokens) public payable returns (uint256 initialLiquidity) {
        if (totalLiquidity != 0) revert DexAlreadyInitialized();

        // ETH vào contract trước khi thân hàm chạy, nên số dư đã gồm msg.value.
        initialLiquidity = address(this).balance;
        totalLiquidity = initialLiquidity;
        liquidity[msg.sender] = initialLiquidity;

        if (!token.transferFrom(msg.sender, address(this), tokens)) revert TokenTransferFailed();
    }

    /// @notice Tính lượng y nhận được khi đưa vào xInput, đã trừ phí 0,3% trên đầu vào.
    function price(uint256 xInput, uint256 xReserves, uint256 yReserves) public pure returns (uint256 yOutput) {
        uint256 xInputWithFee = xInput * 997;
        uint256 numerator = xInputWithFee * yReserves;
        uint256 denominator = (xReserves * 1000) + xInputWithFee;
        return numerator / denominator;
    }

    /// @notice Số LPT của một địa chỉ.
    function getLiquidity(address lp) public view returns (uint256 lpLiquidity) {
        return liquidity[lp];
    }

    /// @notice Đổi ETH gửi kèm lấy $BAL.
    function ethToToken() public payable returns (uint256 tokenOutput) {
        if (msg.value == 0) revert InvalidEthAmount();

        // Dự trữ trước giao dịch: phải bỏ phần ETH vừa gửi vào.
        uint256 ethReserve = address(this).balance - msg.value;
        uint256 tokenReserve = token.balanceOf(address(this));
        tokenOutput = price(msg.value, ethReserve, tokenReserve);

        if (!token.transfer(msg.sender, tokenOutput)) revert TokenTransferFailed();
        emit EthToTokenSwap(msg.sender, tokenOutput, msg.value);
    }

    /// @notice Đổi $BAL lấy ETH. Cần approve $BAL trước.
    function tokenToEth(uint256 tokenInput) public returns (uint256 ethOutput) {
        if (tokenInput == 0) revert InvalidTokenAmount();
        _checkTokenFunds(tokenInput);

        uint256 tokenReserve = token.balanceOf(address(this));
        ethOutput = price(tokenInput, tokenReserve, address(this).balance);

        if (!token.transferFrom(msg.sender, address(this), tokenInput)) revert TokenTransferFailed();
        _sendEth(ethOutput);
        emit TokenToEthSwap(msg.sender, tokenInput, ethOutput);
    }

    /// @notice Góp thanh khoản: gửi ETH, contract tự kéo lượng $BAL đúng tỉ lệ pool. Cần approve $BAL trước.
    function deposit() public payable returns (uint256 tokensDeposited) {
        if (msg.value == 0) revert InvalidEthAmount();

        uint256 ethReserve = address(this).balance - msg.value;
        uint256 tokenReserve = token.balanceOf(address(this));

        // Phép chia làm tròn xuống, nên cộng 1 wei để người góp không bao giờ góp thiếu $BAL.
        tokensDeposited = ((msg.value * tokenReserve) / ethReserve) + 1;
        _checkTokenFunds(tokensDeposited);

        uint256 liquidityMinted = (msg.value * totalLiquidity) / ethReserve;
        liquidity[msg.sender] += liquidityMinted;
        totalLiquidity += liquidityMinted;

        if (!token.transferFrom(msg.sender, address(this), tokensDeposited)) revert TokenTransferFailed();
        emit LiquidityProvided(msg.sender, liquidityMinted, msg.value, tokensDeposited);
    }

    /// @notice Rút thanh khoản: đốt `amount` LPT, nhận lại ETH và $BAL theo tỉ lệ.
    function withdraw(uint256 amount) public returns (uint256 ethAmount, uint256 tokenAmount) {
        uint256 available = liquidity[msg.sender];
        if (available < amount) revert InsufficientLiquidity(available, amount);

        ethAmount = (amount * address(this).balance) / totalLiquidity;
        tokenAmount = (amount * token.balanceOf(address(this))) / totalLiquidity;

        liquidity[msg.sender] = available - amount;
        totalLiquidity -= amount;

        // Chuyển $BAL trước, ETH sau cùng. Gửi ETH trao quyền chạy cho người nhận; nếu lúc đó $BAL chưa
        // rời pool thì họ có thể gọi lại ethToToken() với tỉ giá lệch và lấy tiền của người góp khác.
        if (!token.transfer(msg.sender, tokenAmount)) revert TokenTransferFailed();
        _sendEth(ethAmount);
        emit LiquidityRemoved(msg.sender, amount, tokenAmount, ethAmount);
    }

    /// @dev Kiểm người gọi đủ số dư và đã approve đủ $BAL.
    function _checkTokenFunds(uint256 required) private view {
        uint256 bal = token.balanceOf(msg.sender);
        if (bal < required) revert InsufficientTokenBalance(bal, required);
        uint256 allowed = token.allowance(msg.sender, address(this));
        if (allowed < required) revert InsufficientTokenAllowance(allowed, required);
    }

    function _sendEth(uint256 amount) private {
        (bool sent, ) = msg.sender.call{ value: amount }("");
        if (!sent) revert EthTransferFailed(msg.sender, amount);
    }
}
