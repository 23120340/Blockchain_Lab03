// Đo gas từng thao tác chính trên một trạng thái cố định, cho bảng gas của báo cáo.
//   npx hardhat run scripts/gas-table.js
const { ethers } = require("hardhat");

async function main() {
  const [owner, user] = await ethers.getSigners();
  const E18 = 10n ** 18n;
  const factory = await ethers.deployContract("DexFactory");
  const router = await ethers.deployContract("DexRouter", [await factory.getAddress()]);
  const R = await router.getAddress();
  const T = await ethers.getContractFactory("TestToken");
  const toks = [];
  for (const s of ["TKA", "TKB", "TKC", "TKD"]) {
    const t = await T.deploy(s, s, 18, E18, 60, 10n ** 9n * E18);
    await t.transfer(user.address, 10n ** 6n * E18);
    await t.connect(user).approve(R, ethers.MaxUint256);
    await t.approve(R, ethers.MaxUint256);
    toks.push(await t.getAddress());
  }
  const [A, B, C, D] = toks;
  const dl = 2n ** 40n;
  const gas = async (label, p) => {
    const rc = await (await p).wait();
    console.log(`${label.padEnd(52)} ${rc.gasUsed.toString().padStart(9)}`);
  };
  await gas("addLiquidity, tạo pool mới (gồm createPair)", router.addLiquidity(A, B, 1000n * E18, 1000n * E18, 0, 0, owner.address, dl));
  await factory.createPair(C, D);
  await gas("addLiquidity, pool đã tạo nhưng rỗng (lần góp đầu)", router.addLiquidity(C, D, 1000n * E18, 1000n * E18, 0, 0, owner.address, dl));
  await router.addLiquidity(B, C, 1000n * E18, 1000n * E18, 0, 0, owner.address, dl);
  await gas("addLiquidity, pool đã có thanh khoản", router.connect(user).addLiquidity(A, B, 10n * E18, 10n * E18, 0, 0, user.address, dl));
  await gas("swapExactTokensForTokens, một chặng", router.connect(user).swapExactTokensForTokens(E18, 0, [A, B], user.address, dl));
  await gas("swapExactTokensForTokens, hai chặng", router.connect(user).swapExactTokensForTokens(E18, 0, [A, B, C], user.address, dl));
  await gas("swapTokensForExactTokens, một chặng", router.connect(user).swapTokensForExactTokens(E18, 2n * E18, [A, B], user.address, dl));
  const pair = await ethers.getContractAt("DexPair", await factory.getPair(A, B));
  await pair.connect(user).approve(R, ethers.MaxUint256);
  const lp = await pair.balanceOf(user.address);
  await gas("removeLiquidity (50% LP)", router.connect(user).removeLiquidity(A, B, lp / 2n, 0, 0, user.address, dl));
  const tk = await ethers.getContractAt("TestToken", A);
  await gas("TestToken.faucet", tk.connect(user).faucet());
}

main().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
