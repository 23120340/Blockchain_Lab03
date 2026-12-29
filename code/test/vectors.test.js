// Bảy ca số mẫu ở mục "Toán học AMM" của đặc tả, so khớp đến từng wei.
const { expect } = require("chai");
const { ethers } = require("hardhat");
const { loadFixture } = require("@nomicfoundation/hardhat-network-helpers");
const { E18, DEAD, MINIMUM_LIQUIDITY, deadline, deployDex, pairOf } = require("./helpers");

async function pairWith(ctx, amountA, amountB) {
  const { factory, tka, tkb, owner } = ctx;
  await factory.createPair(await tka.getAddress(), await tkb.getAddress());
  const pair = await pairOf(factory, tka, tkb);
  const p = await pair.getAddress();
  if (amountA > 0n) {
    await tka.transfer(p, amountA);
    await tkb.transfer(p, amountB);
    await pair.mint(owner.address);
  }
  const aIs0 = (await pair.token0()) === (await tka.getAddress());
  return { pair, aIs0 };
}

describe("Bộ số mẫu", function () {
  it("1. Swap exact-in: getAmountOut(10e18, 1000e18, 1000e18) = 9871580343970612988", async function () {
    const { router } = await loadFixture(deployDex);
    expect(await router.getAmountOut(10n * E18, 1000n * E18, 1000n * E18)).to.equal(9871580343970612988n);
  });

  it("2. Đi ngược: getAmountIn(9871580343970612988, 1000e18, 1000e18) = 10e18", async function () {
    const { router } = await loadFixture(deployDex);
    expect(await router.getAmountIn(9871580343970612988n, 1000n * E18, 1000n * E18)).to.equal(10n * E18);
  });

  it("3. Swap exact-out: getAmountIn(10e18, 1000e18, 1000e18) = 10131404313951956881", async function () {
    const { router } = await loadFixture(deployDex);
    expect(await router.getAmountIn(10n * E18, 1000n * E18, 1000n * E18)).to.equal(10131404313951956881n);
  });

  it("4. Bất biến: nạp 10e18, đòi 9871580343970612989 → revert K; đòi …988 thì được", async function () {
    const ctx = await loadFixture(deployDex);
    const { pair, aIs0 } = await pairWith(ctx, 1000n * E18, 1000n * E18);
    await ctx.tka.transfer(await pair.getAddress(), 10n * E18);
    const out = (v) => (aIs0 ? [0n, v] : [v, 0n]);
    await expect(pair.swap(...out(9871580343970612989n), ctx.alice.address, "0x")).to.be.revertedWithCustomError(pair, "K");
    await expect(pair.swap(...out(9871580343970612988n), ctx.alice.address, "0x")).not.to.be.reverted;
  });

  it("5. Góp lần đầu 2e18 + 200e18: T = 20e18, người góp nhận 20e18 − 1000, 1000 bị khóa", async function () {
    const ctx = await loadFixture(deployDex);
    const { pair } = await pairWith(ctx, 2n * E18, 200n * E18);
    expect(await pair.totalSupply()).to.equal(20n * E18);
    expect(await pair.balanceOf(ctx.owner.address)).to.equal(20n * E18 - MINIMUM_LIQUIDITY);
    expect(await pair.balanceOf(DEAD)).to.equal(MINIMUM_LIQUIDITY);
  });

  it("6. Góp tiếp: pool 1000e18 / 4000e18, T = 2000e18; góp 100e18 + 400e18 → L = 200e18", async function () {
    const ctx = await loadFixture(deployDex);
    const { pair } = await pairWith(ctx, 1000n * E18, 4000n * E18);
    expect(await pair.totalSupply()).to.equal(2000n * E18);
    const p = await pair.getAddress();
    await ctx.tka.connect(ctx.alice).transfer(p, 100n * E18);
    await ctx.tkb.connect(ctx.alice).transfer(p, 400n * E18);
    await pair.connect(ctx.alice).mint(ctx.alice.address);
    expect(await pair.balanceOf(ctx.alice.address)).to.equal(200n * E18);
  });

  it("7. Góp lệch: chuyển thẳng 100e18 + 500e18 → L vẫn 200e18; qua Router chỉ 400e18 TKB được chuyển", async function () {
    const ctx = await loadFixture(deployDex);
    const { pair } = await pairWith(ctx, 1000n * E18, 4000n * E18);
    const p = await pair.getAddress();
    await ctx.tka.connect(ctx.alice).transfer(p, 100n * E18);
    await ctx.tkb.connect(ctx.alice).transfer(p, 500n * E18);
    await pair.connect(ctx.alice).mint(ctx.alice.address);
    expect(await pair.balanceOf(ctx.alice.address)).to.equal(200n * E18);

    // Cùng trạng thái ban đầu, đi qua Router.
    const ctx2 = await loadFixture(deployDex);
    const { pair: pair2 } = await pairWith(ctx2, 1000n * E18, 4000n * E18);
    const before = await ctx2.tkb.balanceOf(ctx2.bob.address);
    await ctx2.router
      .connect(ctx2.bob)
      .addLiquidity(await ctx2.tka.getAddress(), await ctx2.tkb.getAddress(), 100n * E18, 500n * E18, 0, 0, ctx2.bob.address, await deadline());
    expect(before - (await ctx2.tkb.balanceOf(ctx2.bob.address))).to.equal(400n * E18);
    expect(await pair2.balanceOf(ctx2.bob.address)).to.equal(200n * E18);
    void ethers;
  });
});
