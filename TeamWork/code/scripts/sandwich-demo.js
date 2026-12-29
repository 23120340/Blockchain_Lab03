// Demo tấn công kẹp (sandwich) và tác dụng của dung sai trượt giá.
//   npx hardhat run scripts/sandwich-demo.js
// Chạy trên mạng Hardhat trong tiến trình, tự triển khai DEX mới (không đụng deployments/).
// Mempool của Hardhat xếp giao dịch theo phí ưu tiên, nên kẻ tấn công đọc giao dịch đang chờ của nạn nhân,
// gửi lệnh mua trả phí cao hơn (chạy trước) và lệnh bán trả phí thấp hơn (chạy sau), rồi cả ba vào cùng một khối.
const hre = require("hardhat");
const { fmt } = require("./lib");

const { ethers, network } = hre;
const E18 = 10n ** 18n;
const gwei = (n) => ethers.parseUnits(String(n), "gwei");

async function round(label, toleranceBps) {
  const [owner, victim, attacker] = await ethers.getSigners();
  const factory = await ethers.deployContract("DexFactory");
  const router = await ethers.deployContract("DexRouter", [await factory.getAddress()]);
  const Token = await ethers.getContractFactory("TestToken");
  const tka = await Token.deploy("Token A", "TKA", 18, E18, 60, 10n ** 9n * E18);
  const tkb = await Token.deploy("Token B", "TKB", 18, E18, 60, 10n ** 9n * E18);
  const R = await router.getAddress();
  const [A, B] = [await tka.getAddress(), await tkb.getAddress()];
  for (const s of [owner, victim, attacker]) {
    if (s !== owner) {
      await tka.transfer(s.address, 1000n * E18);
      await tkb.transfer(s.address, 1000n * E18);
    }
    await tka.connect(s).approve(R, ethers.MaxUint256);
    await tkb.connect(s).approve(R, ethers.MaxUint256);
  }
  const dl = Math.floor(Date.now() / 1000) + 10 * 365 * 86400;
  await router.addLiquidity(A, B, 1000n * E18, 1000n * E18, 0, 0, owner.address, dl);

  console.log(`\n=== ${label}: pool 1000 TKA / 1000 TKB, nạn nhân đổi 10 TKA, dung sai ${Number(toleranceBps) / 100}% ===`);
  const [, quoted] = await router.getAmountsOut(10n * E18, [A, B]);
  const minOut = (quoted * (10000n - toleranceBps)) / 10000n;
  console.log(`Báo giá cho nạn nhân: ${fmt(quoted)} TKB; amountOutMin = ${fmt(minOut)} TKB`);

  const a0 = await tka.balanceOf(attacker.address);
  let afterFront = 0n;
  const v0 = await tkb.balanceOf(victim.address);
  await network.provider.send("evm_setAutomine", [false]);
  try {
    const fee = (tip) => ({ maxPriorityFeePerGas: gwei(tip), maxFeePerGas: gwei(100), gasLimit: 300000 });
    const vtx = await router
      .connect(victim)
      .swapExactTokensForTokens(10n * E18, minOut, [A, B], victim.address, dl, fee(2));
    console.log(`Nạn nhân gửi giao dịch ${vtx.hash.slice(0, 10)}… (phí ưu tiên 2 gwei), đang chờ trong mempool`);

    // Kẻ tấn công soi mempool, giải mã giao dịch đang chờ.
    const pending = await network.provider.send("eth_getBlockByNumber", ["pending", true]);
    const seen = pending.transactions.find((t) => t.hash === vtx.hash);
    const decoded = router.interface.parseTransaction({ data: seen.input });
    console.log(`Kẻ tấn công thấy: ${decoded.name}(amountIn = ${fmt(decoded.args[0])}, amountOutMin = ${fmt(decoded.args[1])})`);

    const X = 50n * E18;
    const [, got] = await router.getAmountsOut(X, [A, B]);
    const pair = await ethers.getContractAt("DexPair", await factory.getPair(A, B));
    const [r0, r1] = await pair.getReserves();
    const [rA, rB] = (await pair.token0()) === A ? [r0, r1] : [r1, r0];
    afterFront = await router.getAmountOut(10n * E18, rA + X, rB - got);
    const front = await router.connect(attacker).swapExactTokensForTokens(X, 0, [A, B], attacker.address, dl, fee(10));
    const back = await router.connect(attacker).swapExactTokensForTokens(got, 0, [B, A], attacker.address, dl, fee(1));
    console.log("Kẻ tấn công gửi lệnh mua 50 TKA (phí 10 gwei) và lệnh bán lại (phí 1 gwei)");
    await network.provider.send("evm_mine");
  } finally {
    await network.provider.send("evm_setAutomine", [true]);
  }

  const block = await ethers.provider.getBlock("latest", true);
  console.log(`Khối ${block.number}: thứ tự giao dịch`);
  for (const h of block.transactions) {
    const rc = await ethers.provider.getTransactionReceipt(h);
    const who = rc.from === victim.address ? "nạn nhân  " : rc.from === attacker.address ? "kẻ tấn công" : rc.from;
    console.log(`  ${who}  ${rc.status === 1 ? "thành công" : "REVERT"}`);
    if (rc.status !== 1) {
      console.log(`      sau lệnh chạy trước, 10 TKA chỉ đổi được ${fmt(afterFront)} TKB < amountOutMin → InsufficientOutputAmount`);
    }
  }
  const received = (await tkb.balanceOf(victim.address)) - v0;
  const profit = (await tka.balanceOf(attacker.address)) - a0;
  if (received > 0n) {
    console.log(`Nạn nhân nhận ${fmt(received)} TKB, ít hơn báo giá ${fmt(quoted - received)} TKB (${((Number(quoted - received) * 100) / Number(quoted)).toFixed(2)}%)`);
  } else {
    console.log("Nạn nhân không mất gì ngoài phí gas: giao dịch bị hủy");
  }
  console.log(`Kẻ tấn công ${profit >= 0n ? "lãi" : "lỗ"} ${fmt(profit < 0n ? -profit : profit)} TKA`);
}

async function main() {
  if (network.name !== "hardhat") throw new Error("Chạy trên mạng hardhat trong tiến trình: npx hardhat run scripts/sandwich-demo.js");
  await round("Lượt 1", 50n);
  await round("Lượt 2", 5000n);
}

main().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
