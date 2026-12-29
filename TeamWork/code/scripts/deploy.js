// Triển khai toàn bộ DEX lên một mạng và ghi địa chỉ ra deployments/<network>.json.
//   npx hardhat run scripts/deploy.js --network localhost
//   npx hardhat run scripts/deploy.js --network sepolia
// Gồm: DexFactory, DexRouter, ba token thử (TKA, TKB 18 số thập phân; TKC 6 số thập phân),
// hai pool có thanh khoản mồi (TKA/TKB và TKB/TKC, không có TKA/TKC để demo swap hai chặng),
// và DexTwapOracle cho pool TKA/TKB (mở rộng E2).
const hre = require("hardhat");
const { writeDeployment, exportAbis, fmt } = require("./lib");

const { ethers, network } = hre;

// Tham số đề xuất (đặc tả mục "Câu hỏi nhóm cần chốt"): mỗi lần faucet 1000 token, chờ 10 phút.
const FAUCET_COOLDOWN = 10 * 60;
const TOKENS = [
  { name: "Token A", symbol: "TKA", decimals: 18 },
  { name: "Token B", symbol: "TKB", decimals: 18 },
  { name: "Token C (6 số thập phân)", symbol: "TKC", decimals: 6 },
];
// Thanh khoản mồi: 1 TKA = 2 TKB, 1 TKB = 4 TKC.
const SEED = [
  ["TKA", "TKB", "10000", "20000"],
  ["TKB", "TKC", "20000", "80000"],
];
const TWAP_PERIOD = 10 * 60;

async function main() {
  const [deployer] = await ethers.getSigners();
  const { chainId } = await ethers.provider.getNetwork();
  console.log(`Mạng ${network.name} (chainId ${chainId}), người triển khai ${deployer.address}`);
  console.log(`  số dư ETH: ${fmt(await ethers.provider.getBalance(deployer.address))}`);
  const wait = async (txOrContract) => {
    if (txOrContract.waitForDeployment) return txOrContract.waitForDeployment();
    return txOrContract.wait();
  };

  const startBlock = await ethers.provider.getBlockNumber();
  const factory = await ethers.deployContract("DexFactory");
  await wait(factory);
  const router = await ethers.deployContract("DexRouter", [await factory.getAddress()]);
  await wait(router);
  console.log(`DexFactory ${await factory.getAddress()}\nDexRouter  ${await router.getAddress()}`);

  const tokens = {};
  for (const t of TOKENS) {
    const unit = 10n ** BigInt(t.decimals);
    const args = [t.name, t.symbol, t.decimals, 1000n * unit, FAUCET_COOLDOWN, 1_000_000n * unit];
    const c = await ethers.deployContract("TestToken", args);
    await wait(c);
    tokens[t.symbol] = { contract: c, ...t, args };
    console.log(`${t.symbol.padEnd(10)} ${await c.getAddress()}`);
  }

  const routerAddr = await router.getAddress();
  const deadline = () => Math.floor(Date.now() / 1000) + 3600;
  const pairs = [];
  for (const [a, b, amountA, amountB] of SEED) {
    const ta = tokens[a], tb = tokens[b];
    const amtA = ethers.parseUnits(amountA, ta.decimals);
    const amtB = ethers.parseUnits(amountB, tb.decimals);
    await wait(await ta.contract.approve(routerAddr, amtA));
    await wait(await tb.contract.approve(routerAddr, amtB));
    await wait(
      await router.addLiquidity(await ta.contract.getAddress(), await tb.contract.getAddress(), amtA, amtB, amtA, amtB, deployer.address, deadline())
    );
    const pair = await factory.getPair(await ta.contract.getAddress(), await tb.contract.getAddress());
    const p = await ethers.getContractAt("DexPair", pair);
    pairs.push({ address: pair, token0: await p.token0(), token1: await p.token1(), label: `${a}/${b}` });
    console.log(`Pool ${a}/${b}  ${pair}  (${amountA} ${a} + ${amountB} ${b})`);
  }

  const oracle = await ethers.deployContract("DexTwapOracle", [pairs[0].address, TWAP_PERIOD]);
  await wait(oracle);
  console.log(`DexTwapOracle (TKA/TKB, cửa sổ ${TWAP_PERIOD} s) ${await oracle.getAddress()}`);

  const data = {
    network: network.name,
    chainId: Number(chainId),
    deployer: deployer.address,
    deployedAt: new Date().toISOString(),
    startBlock,
    contracts: {
      DexFactory: await factory.getAddress(),
      DexRouter: routerAddr,
      DexTwapOracle: await oracle.getAddress(),
    },
    // Tham số constructor, để chạy `npx hardhat verify` trên Sepolia.
    constructorArgs: {
      DexRouter: [await factory.getAddress()],
      DexTwapOracle: [pairs[0].address, TWAP_PERIOD],
    },
    tokens: await Promise.all(
      Object.values(tokens).map(async (t) => ({
        address: await t.contract.getAddress(),
        name: t.name,
        symbol: t.symbol,
        decimals: t.decimals,
        constructorArgs: t.args.map(String),
      }))
    ),
    pairs,
  };
  if (network.name === "hardhat") {
    console.log("Mạng hardhat trong tiến trình (chạy thử): không ghi deployments/. Dùng --network localhost hoặc sepolia.");
    return;
  }
  console.log(`Đã ghi ${writeDeployment(data)}`);
  const abiDir = await exportAbis();
  if (abiDir) console.log(`Đã xuất ABI sang ${abiDir}`);
}

main().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
