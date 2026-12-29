import { artifacts, deployScript } from "../rocketh/deploy.js";
import { parseEther } from "viem";

/**
 * Deploys RiggedRoll. The deployer stays the owner (the only one who can call withdraw)
 * unless FRONTEND_ADDRESS is set.
 */
export default deployScript(
  async env => {
    const { deployer } = env.namedAccounts;
    const diceGame = env.get("DiceGame");

    // Put your frontend wallet here if it is not the deployer
    const FRONTEND_ADDRESS: string = "";

    const riggedRoll = await env.deploy("RiggedRoll", {
      account: deployer,
      artifact: artifacts.RiggedRoll,
      args: [diceGame.address],
    });

    // riggedRoll() needs 0.002 ETH per roll and live networks have no faucet button, so send enough for the first one.
    const balance = BigInt(
      (await env.network.provider.request({
        method: "eth_getBalance",
        params: [riggedRoll.address, "latest"],
      })) as `0x${string}`,
    );
    if (balance === 0n) {
      await env.tx({ account: deployer, to: riggedRoll.address, value: parseEther("0.002") });
    }

    if (FRONTEND_ADDRESS) {
      await env.execute(riggedRoll, {
        functionName: "transferOwnership",
        args: [FRONTEND_ADDRESS as `0x${string}`],
        account: deployer,
      });
    }

    console.log("Deployed RiggedRoll Contract Address", riggedRoll.address);
  },
  { tags: ["RiggedRoll"] },
);
