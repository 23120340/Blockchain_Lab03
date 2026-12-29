import { artifacts, deployScript } from "../rocketh/deploy.js";
import { parseEther, formatEther } from "viem";

/**
 * Deploys a contract named "DiceGame" using the deployer account.
 *
 * On localhost, the deployer is a test account that is already funded.
 *
 * To deploy to a live network (e.g. `yarn deploy --network sepolia`), create a deployer account
 * with `yarn generate`, fund it, and check its balance with `yarn account`.
 */
export default deployScript(
  async env => {
    const { deployer } = env.namedAccounts;

    const diceGame = await env.deploy("DiceGame", {
      account: deployer,
      artifact: artifacts.DiceGame,
      args: [],
    });

    // env.deploy ignores `value`; fund the contract separately (DiceGame has receive()).
    // Testnet ETH is scarce, so live networks get less. Skip it when the contract already holds ETH.
    const isLocal = env.name === "default" || env.name === "localhost";
    const getBalance = async () =>
      BigInt(
        (await env.network.provider.request({
          method: "eth_getBalance",
          params: [diceGame.address, "latest"],
        })) as `0x${string}`,
      );

    if ((await getBalance()) === 0n) {
      await env.tx({
        account: deployer,
        to: diceGame.address,
        value: parseEther(isLocal ? "0.05" : "0.015"),
      });
    }

    console.log("Deployed Dice Game Contract Address", diceGame.address);
    console.log("Deployed Dice Game Contract Balance", formatEther(await getBalance()));
  },
  { tags: ["DiceGame"] },
);
