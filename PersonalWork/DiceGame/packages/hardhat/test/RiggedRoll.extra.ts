import { network } from "hardhat";
import { expect } from "chai";
import type { DiceGame, RiggedRoll } from "../types/ethers-contracts/index.js";

// Extra cases the official suite does not cover.
describe("RiggedRoll: extra checks", function () {
  async function setup() {
    const { ethers, networkHelpers } = await network.create();
    const [owner, other] = await ethers.getSigners();
    const diceGame = (await (await ethers.getContractFactory("DiceGame")).deploy()) as unknown as DiceGame;
    const rigged = (await (
      await ethers.getContractFactory("contracts/RiggedRoll.sol:RiggedRoll")
    ).deploy(await diceGame.getAddress())) as unknown as RiggedRoll;
    await owner.sendTransaction({ to: await diceGame.getAddress(), value: ethers.parseEther("0.015") });
    await owner.sendTransaction({ to: await rigged.getAddress(), value: ethers.parseEther("0.004") });
    return { ethers, networkHelpers, owner, other, diceGame, rigged };
  }

  it("only the owner can withdraw", async function () {
    const { other, rigged } = await setup();
    await expect(rigged.connect(other).withdraw(other.address, 1n)).to.be.revertedWithCustomError(
      rigged,
      "OwnableUnauthorizedAccount",
    );
  });

  it("every roll it makes is a win, and the testnet funding covers repeated wins", async function () {
    const { ethers, networkHelpers, diceGame, rigged } = await setup();
    const address = await rigged.getAddress();
    let wins = 0;
    for (let i = 0; i < 200 && wins < 5; i++) {
      try {
        await rigged.riggedRoll();
        wins++;
      } catch {
        await networkHelpers.mine();
      }
    }
    expect(wins).to.equal(5);
    expect((await diceGame.queryFilter(diceGame.filters.Roll())).length).to.equal(5);
    expect((await diceGame.queryFilter(diceGame.filters.Winner())).length).to.equal(5);
    expect(await ethers.provider.getBalance(address)).to.be.gt(ethers.parseEther("0.004"));
  });
});
