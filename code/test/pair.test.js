const { expect } = require("chai");
const { ethers } = require("hardhat");
const { loadFixture } = require("@nomicfoundation/hardhat-network-helpers");
const { E18, DEAD, MINIMUM_LIQUIDITY, amountOut, sqrt, deployDex } = require("./helpers");

/** Pair A/B tạo qua Factory, chưa có thanh khoản; t0/t1 là hai token theo thứ tự của Pair. */
async function emptyPair() {
  const ctx = await deployDex();
  await ctx.factory.createPair(await ctx.tka.getAddress(), await ctx.tkb.getAddress());
  const pair = await ethers.getContractAt(
    "DexPair",
    await ctx.factory.getPair(await ctx.tka.getAddress(), await ctx.tkb.getAddress())
  );
  const t0 = (await pair.token0()) === (await ctx.tka.getAddress()) ? ctx.tka : ctx.tkb;
  const t1 = t0 === ctx.tka ? ctx.tkb : ctx.tka;
  return { ...ctx, pair, t0, t1 };
}

/** Pair 1000e18 / 1000e18 do owner góp. */
async function seededPair() {
  const ctx = await emptyPair();
  const p = await ctx.pair.getAddress();
  await ctx.t0.transfer(p, 1000n * E18);
  await ctx.t1.transfer(p, 1000n * E18);
  await ctx.pair.mint(ctx.owner.address);
  return ctx;
}

describe("DexPair", function () {
  it("initialize chỉ Factory gọi được", async function () {
    const { pair, tka, tkb } = await loadFixture(emptyPair);
    await expect(pair.initialize(await tka.getAddress(), await tkb.getAddress())).to.be.revertedWithCustomError(
      pair,
      "Forbidden"
    );
  });

  it("LP token là ERC-20 tên DEX-LP, 18 số thập phân", async function () {
    const { pair } = await loadFixture(emptyPair);
    expect(await pair.symbol()).to.equal("DEX-LP");
    expect(await pair.decimals()).to.equal(18n);
    expect(await pair.MINIMUM_LIQUIDITY()).to.equal(1000n);
  });

  describe("mint", function () {
    it("lần đầu: √(Δx·Δy) − 1000, khóa 1000 LP ở 0x…dEaD, phát Transfer, Sync, Mint", async function () {
      const { pair, t0, t1, owner } = await loadFixture(emptyPair);
      const p = await pair.getAddress();
      await t0.transfer(p, 1n * E18);
      await t1.transfer(p, 4n * E18);
      const expected = 2n * E18 - MINIMUM_LIQUIDITY;
      await expect(pair.mint(owner.address))
        .to.emit(pair, "Transfer")
        .withArgs(ethers.ZeroAddress, DEAD, MINIMUM_LIQUIDITY)
        .and.to.emit(pair, "Transfer")
        .withArgs(ethers.ZeroAddress, owner.address, expected)
        .and.to.emit(pair, "Sync")
        .withArgs(1n * E18, 4n * E18)
        .and.to.emit(pair, "Mint")
        .withArgs(owner.address, 1n * E18, 4n * E18);
      expect(await pair.totalSupply()).to.equal(2n * E18);
      expect(await pair.balanceOf(DEAD)).to.equal(MINIMUM_LIQUIDITY);
      expect(await pair.balanceOf(owner.address)).to.equal(expected);
      const [r0, r1, ts] = await pair.getReserves();
      expect([r0, r1]).to.deep.equal([1n * E18, 4n * E18]);
      expect(ts).to.be.greaterThan(0n);
    });

    it("lần sau: min(Δx·T/x, Δy·T/y)", async function () {
      const { pair, t0, t1, alice } = await loadFixture(seededPair);
      const p = await pair.getAddress();
      await t0.connect(alice).transfer(p, 10n * E18);
      await t1.connect(alice).transfer(p, 30n * E18); // lệch tỉ lệ: phía token0 quyết định
      await pair.connect(alice).mint(alice.address);
      expect(await pair.balanceOf(alice.address)).to.equal(10n * E18);
    });

    it("revert InsufficientLiquidityMinted khi √(Δx·Δy) ≤ 1000 hoặc số LP bằng 0", async function () {
      const { pair, t0, t1, owner } = await loadFixture(emptyPair);
      const p = await pair.getAddress();
      await t0.transfer(p, 1000n);
      await t1.transfer(p, 1000n);
      await expect(pair.mint(owner.address)).to.be.revertedWithCustomError(pair, "InsufficientLiquidityMinted");
      await t0.transfer(p, 1n * E18);
      await t1.transfer(p, 1n * E18);
      await pair.mint(owner.address);
      await t0.transfer(p, 1n); // 1 wei token0, 0 token1 → min(…, 0) = 0
      await expect(pair.mint(owner.address)).to.be.revertedWithCustomError(pair, "InsufficientLiquidityMinted");
    });
  });

  describe("burn", function () {
    it("trả token theo số dư thực, phát Burn và Sync", async function () {
      const { pair, t0, t1, owner, alice } = await loadFixture(seededPair);
      const p = await pair.getAddress();
      const lp = 100n * E18;
      await pair.transfer(p, lp);
      const T = await pair.totalSupply();
      const want0 = (lp * 1000n * E18) / T;
      const want1 = (lp * 1000n * E18) / T;
      const [a0, a1] = [await t0.balanceOf(alice.address), await t1.balanceOf(alice.address)];
      await expect(pair.burn(alice.address))
        .to.emit(pair, "Burn")
        .withArgs(owner.address, want0, want1, alice.address)
        .and.to.emit(pair, "Sync")
        .withArgs(1000n * E18 - want0, 1000n * E18 - want1);
      expect((await t0.balanceOf(alice.address)) - a0).to.equal(want0);
      expect((await t1.balanceOf(alice.address)) - a1).to.equal(want1);
      expect(await pair.totalSupply()).to.equal(T - lp);
    });

    it("tính theo số dư thực: token tặng vào pool được chia cho người rút", async function () {
      const { pair, t0, owner, alice } = await loadFixture(seededPair);
      const p = await pair.getAddress();
      await t0.transfer(p, 100n * E18); // tặng, chưa sync
      const T = await pair.totalSupply();
      const lp = T / 2n;
      await pair.transfer(p, lp);
      const before = await t0.balanceOf(alice.address);
      await pair.burn(alice.address);
      expect((await t0.balanceOf(alice.address)) - before).to.equal((lp * 1100n * E18) / T);
      void owner;
    });

    it("revert InsufficientLiquidityBurned khi không có LP trong Pair", async function () {
      const { pair, owner } = await loadFixture(seededPair);
      await expect(pair.burn(owner.address)).to.be.revertedWithCustomError(pair, "InsufficientLiquidityBurned");
    });
  });

  describe("swap", function () {
    it("token0 → token1 đúng getAmountOut, phát Swap và Sync", async function () {
      const { pair, t0, t1, owner, alice } = await loadFixture(seededPair);
      const p = await pair.getAddress();
      const ain = 10n * E18;
      const out = amountOut(ain, 1000n * E18, 1000n * E18);
      await t0.transfer(p, ain);
      const before = await t1.balanceOf(alice.address);
      await expect(pair.swap(0, out, alice.address, "0x"))
        .to.emit(pair, "Swap")
        .withArgs(owner.address, ain, 0n, 0n, out, alice.address)
        .and.to.emit(pair, "Sync")
        .withArgs(1010n * E18, 1000n * E18 - out);
      expect((await t1.balanceOf(alice.address)) - before).to.equal(out);
    });

    it("token1 → token0 đúng getAmountOut", async function () {
      const { pair, t0, t1, owner, alice } = await loadFixture(seededPair);
      const p = await pair.getAddress();
      const ain = 25n * E18;
      const out = amountOut(ain, 1000n * E18, 1000n * E18);
      await t1.transfer(p, ain);
      await expect(pair.swap(out, 0, alice.address, "0x"))
        .to.emit(pair, "Swap")
        .withArgs(owner.address, 0n, ain, out, 0n, alice.address);
      const [r0, r1] = await pair.getReserves();
      expect(r0).to.equal(1000n * E18 - out);
      expect(r1).to.equal(1025n * E18);
      void t0;
    });

    it("k tăng sau swap (phí ở lại pool)", async function () {
      const { pair, t0, alice } = await loadFixture(seededPair);
      const [a0, a1] = await pair.getReserves();
      await t0.transfer(await pair.getAddress(), 10n * E18);
      await pair.swap(0, amountOut(10n * E18, a0, a1), alice.address, "0x");
      const [b0, b1] = await pair.getReserves();
      expect(b0 * b1).to.be.greaterThan(a0 * a1);
    });

    it("revert InsufficientOutputAmount, InsufficientLiquidity, InvalidTo, InsufficientInputAmount, K, FlashSwapDisabled", async function () {
      const { pair, t0, t1, alice } = await loadFixture(seededPair);
      const p = await pair.getAddress();
      await expect(pair.swap(0, 0, alice.address, "0x")).to.be.revertedWithCustomError(pair, "InsufficientOutputAmount");
      await expect(pair.swap(1000n * E18, 0, alice.address, "0x")).to.be.revertedWithCustomError(
        pair,
        "InsufficientLiquidity"
      );
      await expect(pair.swap(0, 1000n * E18, alice.address, "0x")).to.be.revertedWithCustomError(
        pair,
        "InsufficientLiquidity"
      );
      await expect(pair.swap(1n, 0, await t0.getAddress(), "0x")).to.be.revertedWithCustomError(pair, "InvalidTo");
      await expect(pair.swap(0, 1n, await t1.getAddress(), "0x")).to.be.revertedWithCustomError(pair, "InvalidTo");
      await expect(pair.swap(0, 1n, alice.address, "0x")).to.be.revertedWithCustomError(pair, "InsufficientInputAmount");
      await t0.transfer(p, 10n * E18);
      const out = amountOut(10n * E18, 1000n * E18, 1000n * E18);
      await expect(pair.swap(0, out + 1n, alice.address, "0x")).to.be.revertedWithCustomError(pair, "K");
      await expect(pair.swap(0, out, alice.address, "0x01")).to.be.revertedWithCustomError(pair, "FlashSwapDisabled");
    });
  });

  describe("skim và sync", function () {
    it("skim chuyển phần vượt dự trữ cho người nhận, dự trữ giữ nguyên", async function () {
      const { pair, t0, t1, alice } = await loadFixture(seededPair);
      const p = await pair.getAddress();
      await t0.transfer(p, 5n * E18);
      await t1.transfer(p, 7n * E18);
      const b0 = await t0.balanceOf(alice.address);
      const b1 = await t1.balanceOf(alice.address);
      await pair.skim(alice.address);
      expect((await t0.balanceOf(alice.address)) - b0).to.equal(5n * E18);
      expect((await t1.balanceOf(alice.address)) - b1).to.equal(7n * E18);
      const [r0, r1] = await pair.getReserves();
      expect([r0, r1]).to.deep.equal([1000n * E18, 1000n * E18]);
      expect(await t0.balanceOf(p)).to.equal(r0);
    });

    it("sync ép dự trữ bằng số dư thực, phát Sync", async function () {
      const { pair, t0 } = await loadFixture(seededPair);
      await t0.transfer(await pair.getAddress(), 5n * E18);
      await expect(pair.sync()).to.emit(pair, "Sync").withArgs(1005n * E18, 1000n * E18);
    });
  });

  it("số mẫu căn bậc hai: helper khớp Math.sqrt làm tròn xuống", async function () {
    expect(sqrt(2n * E18 * 200n * E18)).to.equal(20n * E18);
    expect(sqrt(15n)).to.equal(3n);
  });
});
