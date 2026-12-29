// Xác minh mã nguồn mọi contract của một lần triển khai trên Etherscan.
//   npx hardhat run scripts/verify.js --network sepolia
// Đọc địa chỉ và tham số constructor từ deployments/<network>.json; contract đã xác minh thì bỏ qua.
const hre = require("hardhat");
const { readDeployment } = require("./lib");

async function verify(address, constructorArguments, contract) {
  try {
    await hre.run("verify:verify", { address, constructorArguments, contract });
    console.log(`✓ ${contract} ${address}`);
  } catch (e) {
    if (/already verified/i.test(e.message)) console.log(`= ${contract} ${address} (đã xác minh)`);
    else console.log(`✗ ${contract} ${address}: ${e.message.split("\n")[0]}`);
  }
}

async function main() {
  if (hre.network.name === "hardhat" || hre.network.name === "localhost") throw new Error("Chỉ dùng cho testnet: --network sepolia");
  const d = readDeployment();
  await verify(d.contracts.DexFactory, [], "contracts/DexFactory.sol:DexFactory");
  await verify(d.contracts.DexRouter, d.constructorArgs.DexRouter, "contracts/DexRouter.sol:DexRouter");
  await verify(d.contracts.DexTwapOracle, d.constructorArgs.DexTwapOracle, "contracts/DexTwapOracle.sol:DexTwapOracle");
  for (const t of d.tokens) await verify(t.address, t.constructorArgs, "contracts/test/TestToken.sol:TestToken");
  // Pair do Factory tạo bằng CREATE2, không có tham số constructor.
  for (const p of d.pairs) await verify(p.address, [], "contracts/DexPair.sol:DexPair");
}

main().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
