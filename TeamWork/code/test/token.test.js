const { expect } = require("chai");
const { loadFixture, time } = require("@nomicfoundation/hardhat-network-helpers");
const { E18, deployDex } = require("./helpers");

describe("TestToken (faucet)", function () {
  it("decimals theo tham số: TKA 18, TKC 6", async function () {
    const { tka, tkc } = await loadFixture(deployDex);
    expect(await tka.decimals()).to.equal(18n);
    expect(await tkc.decimals()).to.equal(6n);
  });

  it("faucet phát faucetAmount, rồi chặn tới hết thời gian chờ", async function () {
    const { tka, carol } = await loadFixture(deployDex);
    expect(await tka.nextFaucetAt(carol.address)).to.equal(0n);
    await expect(tka.connect(carol).faucet()).to.changeTokenBalance(tka, carol, 1000n * E18);
    const next = await tka.nextFaucetAt(carol.address);
    expect(next).to.equal(BigInt(await time.latest()) + 3600n);
    await expect(tka.connect(carol).faucet()).to.be.revertedWithCustomError(tka, "FaucetCooldown").withArgs(next);
    await time.increaseTo(next);
    expect(await tka.nextFaucetAt(carol.address)).to.equal(0n);
    await expect(tka.connect(carol).faucet()).to.changeTokenBalance(tka, carol, 1000n * E18);
  });
});
