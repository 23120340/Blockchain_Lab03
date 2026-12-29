import { parseEther } from "viem";
import { artifacts, deployScript } from "../rocketh/deploy.js";

/**
 * Deploys "Balloons" and "DEX".
 *
 * On localhost, the deployer is a test account that is already funded.
 *
 * To deploy to a live network (e.g. `yarn deploy --network sepolia`), create a deployer account
 * with `yarn generate`, fund it, and check its balance with `yarn account`.
 */
export default deployScript(
  async ({ deploy, execute, read, namedAccounts, network }) => {
    const { deployer } = namedAccounts;

    const balloons = await deploy("Balloons", {
      account: deployer,
      artifact: artifacts.Balloons,
      args: [],
    });

    const dex = await deploy("DEX", {
      account: deployer,
      artifact: artifacts.DEX,
      args: [balloons.address],
    });

    // Mạng cục bộ dùng 5 ETH + 5 BAL như đề. Testnet mồi ít hơn vì ETH thử khó xin.
    // Đổi được bằng biến môi trường (hoặc packages/hardhat/.env): DEX_INIT_ETH, DEX_INIT_BAL, FRONTEND_ADDRESS.
    const isLocal = network.chain.id === 31337;
    const initEth = parseEther(process.env.DEX_INIT_ETH || (isLocal ? "5" : "0.01"));
    const initBal = parseEther(process.env.DEX_INIT_BAL || (isLocal ? "5" : "10"));

    // CHECKPOINT 2: gửi 10 BAL cho ví dùng trên web. Mặc định ở mạng cục bộ là tài khoản thử #1 của Hardhat.
    const frontendAddress =
      process.env.FRONTEND_ADDRESS || (isLocal ? "0x70997970C51812dc3A010C7d01b50e0d17dc79C8" : undefined);

    // Chạy lại script trên pool đã mồi thì bỏ qua, vì init() chỉ gọi được một lần.
    const totalLiquidity = await read(dex, { functionName: "totalLiquidity" });
    if (totalLiquidity > 0n) {
      console.log("DEX đã có thanh khoản, bỏ qua bước gửi BAL và init.");
      return;
    }

    if (frontendAddress) {
      await execute(balloons, {
        functionName: "transfer",
        args: [frontendAddress as `0x${string}`, parseEther("10")],
        account: deployer,
      });
    }

    // CHECKPOINT 3: mồi thanh khoản ngay khi triển khai.
    console.log("Approving DEX (" + dex.address + ") to take Balloons from main account...");
    await execute(balloons, { functionName: "approve", args: [dex.address, initBal], account: deployer });
    console.log("INIT exchange...");
    await execute(dex, { functionName: "init", args: [initBal], value: initEth, account: deployer });
  },
  // Tags are useful if you have multiple deploy files and only want to run one of them.
  // e.g. yarn deploy --tags DEX
  { tags: ["Balloons", "DEX"] },
);
