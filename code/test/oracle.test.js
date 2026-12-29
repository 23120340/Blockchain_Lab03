// Mở rộng E2: oracle giá trung bình theo thời gian (TWAP).
const { expect } = require("chai");
const { ethers, network } = require("hardhat");
const { loadFixture, time, mine } = require("@nomicfoundation/hardhat-network-helpers");
const { E18, deadline, deployDex, seedPool } = require("./helpers");

const Q112 = 2n ** 112n;
const addr = (c) => c.getAddress();

async function pool() {
  const ctx = await deployDex();
  const pair = await seedPool(ctx, ctx.tka, ctx.tkb, 1000n * E18, 4000n * E18);
  return { ...ctx, pair };
}

describe("Oracle TWAP (E2)", function () {
  it("giá cộng dồn tăng đúng giá × thời gian, dạng UQ112.112", async function () {
    const { pair, router, tka, tkb, alice } = await loadFixture(pool);
    const [r0, r1, ts] = await pair.getReserves();
    const c0 = await pair.price0CumulativeLast();
    const c1 = await pair.price1CumulativeLast();
    await time.setNextBlockTimestamp(ts + 100n);
    await router.connect(alice).swapExactTokensForTokens(E18, 0, [await addr(tka), await addr(tkb)], alice.address, ts + 1000n);
    expect((await pair.price0CumulativeLast()) - c0).to.equal(((r1 * Q112) / r0) * 100n);
    expect((await pair.price1CumulativeLast()) - c1).to.equal(((r0 * Q112) / r1) * 100n);
  });

  it("swap đẩy giá rồi swap ngược trong cùng một khối không đưa giá bị đẩy vào giá cộng dồn", async function () {
    const { pair, router, tka, tkb, bob } = await loadFixture(pool);
    const [r0, r1, ts] = await pair.getReserves();
    const c0 = await pair.price0CumulativeLast();
    const [A, B] = [await addr(tka), await addr(tkb)];
    const d = await deadline(3600);

    await network.provider.send("evm_setAutomine", [false]);
    try {
      // Kẻ tấn công mua 500 TKA-giá-trị (50% dự trữ) rồi bán lại ngay, cả hai trong một khối.
      const [, got] = await router.getAmountsOut(500n * E18, [A, B]);
      const tx1 = await router.connect(bob).swapExactTokensForTokens(500n * E18, 0, [A, B], bob.address, d);
      const tx2 = await router.connect(bob).swapExactTokensForTokens(got, 0, [B, A], bob.address, d);
      await time.setNextBlockTimestamp(ts + 60n);
      await mine();
      const [rc1, rc2] = await Promise.all([tx1.wait(), tx2.wait()]);
      expect(rc1.blockNumber).to.equal(rc2.blockNumber);
    } finally {
      await network.provider.send("evm_setAutomine", [true]);
    }
    // Chỉ giá TRƯỚC giao dịch đầu tiên của khối (r1/r0) được cộng, nhân 60 giây.
    expect((await pair.price0CumulativeLast()) - c0).to.equal(((r1 * Q112) / r0) * 60n);
  });

  describe("DexTwapOracle", function () {
    async function withOracle() {
      const ctx = await pool();
      const oracle = await (await ethers.getContractFactory("DexTwapOracle")).deploy(await addr(ctx.pair), 3600);
      return { ...ctx, oracle };
    }

    it("update trước khi hết PERIOD → PeriodNotElapsed; sau PERIOD trả TWAP", async function () {
      const { oracle, pair, tka, tkb } = await loadFixture(withOracle);
      await expect(oracle.update()).to.be.revertedWithCustomError(oracle, "PeriodNotElapsed");
      await time.increase(3600);
      await oracle.update();
      // Giá không đổi trong cửa sổ: 1 TKA = 4 TKB.
      expect(await oracle.consult(await addr(tka), 10n * E18)).to.equal(40n * E18);
      void pair;
      expect(await oracle.consult(await addr(tkb), 40n * E18)).to.be.closeTo(10n * E18, 10n);
      await expect(oracle.consult(ethers.ZeroAddress, 1n)).to.be.revertedWithCustomError(oracle, "InvalidToken");
    });

    it("TWAP là trung bình theo thời gian: nửa cửa sổ giá p1, nửa cửa sổ giá p2", async function () {
      const { oracle, router, tka, tkb, alice, pair } = await loadFixture(withOracle);
      const [b0, b1, ts0] = await pair.getReserves();
      const before = (b1 * Q112) / b0;
      const startCum = await oracle.price0CumulativeLast();
      const start = await oracle.blockTimestampLast();
      await time.setNextBlockTimestamp(BigInt(start) + 1800n);
      await router.connect(alice).swapExactTokensForTokens(100n * E18, 0, [await addr(tka), await addr(tkb)], alice.address, ts0 + 100000n);
      await time.setNextBlockTimestamp(BigInt(start) + 3600n);
      await oracle.update();
      const avg = await oracle.price0Average();
      // 1800 giây ở giá trước swap, 1800 giây ở giá sau swap.
      const [r0, r1] = await pair.getReserves();
      const after = (r1 * Q112) / r0;
      expect(avg).to.equal((before * 1800n + after * 1800n) / 3600n);
      expect(await oracle.price0CumulativeLast()).to.equal(startCum + before * 1800n + after * 1800n);
    });

    it("pool rỗng → NoReserves", async function () {
      const ctx = await loadFixture(deployDex);
      await ctx.factory.createPair(await addr(ctx.tka), await addr(ctx.tkc));
      const p = await ctx.factory.getPair(await addr(ctx.tka), await addr(ctx.tkc));
      const Oracle = await ethers.getContractFactory("DexTwapOracle");
      await expect(Oracle.deploy(p, 60)).to.be.revertedWithCustomError(Oracle, "NoReserves");
    });
  });
});
