// Mỗi dòng của bảng "Bảo mật và rủi ro" trong đặc tả có ít nhất một ca ở đây
// (trừ hai dòng kiểm thủ công trên giao diện: tranh chấp approve, token giả).
// Dòng "Thao túng giá dùng làm oracle" nằm ở oracle.test.js (mở rộng E2);
// dòng "Làm tròn sai chiều" nằm ở invariants.test.js.
const { expect } = require("chai");
const { ethers } = require("hardhat");
const { loadFixture, time } = require("@nomicfoundation/hardhat-network-helpers");
const { E18, MAX, DEAD, MINIMUM_LIQUIDITY, amountOut, deadline, deployDex, pairOf, seedPool } = require("./helpers");

const addr = (c) => c.getAddress();

describe("Kịch bản tấn công", function () {
  it("Vào lại: token có hook gọi ngược vào Pair khi đang chuyển tiền → revert Locked", async function () {
    const ctx = await loadFixture(deployDex);
    const evil = await (await ethers.getContractFactory("ReentrantToken")).deploy(10n ** 9n * E18);
    await evil.approve(await addr(ctx.router), MAX);
    const pair = await seedPool(ctx, evil, ctx.tkb, 1000n * E18, 1000n * E18);
    const path = [await addr(ctx.tkb), await addr(evil)];

    // Hook gọi lại swap (rút token ra lần nữa) và sync trong lúc Pair đang chuyển EVIL cho người nhận.
    const evilIs0 = (await pair.token0()) === (await addr(evil));
    const steal = pair.interface.encodeFunctionData("swap", [evilIs0 ? 1n : 0n, evilIs0 ? 0n : 1n, ctx.owner.address, "0x"]);
    await evil.arm(await addr(pair), steal);
    await expect(
      ctx.router.connect(ctx.alice).swapExactTokensForTokens(10n * E18, 0, path, ctx.alice.address, await deadline())
    ).to.be.revertedWithCustomError(pair, "Locked");

    await evil.arm(await addr(pair), pair.interface.encodeFunctionData("sync"));
    await expect(
      ctx.router.connect(ctx.alice).swapExactTokensForTokens(10n * E18, 0, path, ctx.alice.address, await deadline())
    ).to.be.revertedWithCustomError(pair, "Locked");

    // Tháo hook thì giao dịch bình thường chạy được: lỗi ở trên đúng là do khóa chống vào lại.
    await evil.arm(ethers.ZeroAddress, "0x");
    await expect(
      ctx.router.connect(ctx.alice).swapExactTokensForTokens(10n * E18, 0, path, ctx.alice.address, await deadline())
    ).not.to.be.reverted;
  });

  describe("Chạy trước và kẹp (sandwich)", function () {
    async function sandwich(toleranceBps) {
      const ctx = await deployDex();
      const { router, tka, tkb, alice: victim, bob: attacker } = ctx;
      await seedPool(ctx, tka, tkb, 1000n * E18, 1000n * E18);
      const path = [await addr(tka), await addr(tkb)];
      // Nạn nhân báo giá cho 10 TKA, đặt amountOutMin theo dung sai.
      const [, quoted] = await router.getAmountsOut(10n * E18, path);
      const minOut = (quoted * (10000n - toleranceBps)) / 10000n;
      // Kẻ tấn công thấy giao dịch trong mempool và mua trước 50 TKA.
      const a0 = await tka.balanceOf(attacker.address);
      const [, got] = await router.getAmountsOut(50n * E18, path);
      await router.connect(attacker).swapExactTokensForTokens(50n * E18, 0, path, attacker.address, await deadline());
      return { ...ctx, router, tka, tkb, victim, attacker, path, quoted, minOut, a0, got };
    }

    it("dung sai 0,5%: giao dịch nạn nhân revert InsufficientOutputAmount", async function () {
      const { router, victim, path, minOut } = await sandwich(50n);
      await expect(
        router.connect(victim).swapExactTokensForTokens(10n * E18, minOut, path, victim.address, await deadline())
      ).to.be.revertedWithCustomError(router, "InsufficientOutputAmount");
    });

    it("dung sai 50%: giao dịch khớp, nạn nhân nhận ít hơn báo giá, kẻ tấn công bán lại có lãi", async function () {
      const { router, tka, tkb, victim, attacker, path, quoted, minOut, a0, got } = await sandwich(5000n);
      const b0 = await tkb.balanceOf(victim.address);
      await router.connect(victim).swapExactTokensForTokens(10n * E18, minOut, path, victim.address, await deadline());
      const received = (await tkb.balanceOf(victim.address)) - b0;
      expect(received).to.be.lessThan(quoted);
      expect((quoted - received) * 100n / quoted).to.be.greaterThanOrEqual(9n); // thiệt khoảng 9,2%
      await router.connect(attacker).swapExactTokensForTokens(got, 0, [path[1], path[0]], attacker.address, await deadline());
      expect(await tka.balanceOf(attacker.address)).to.be.greaterThan(a0);
    });
  });

  it("Thổi giá LP token: tặng lớn rồi góp nhỏ → revert InsufficientLiquidityMinted thay vì mất tiền im lặng", async function () {
    const ctx = await loadFixture(deployDex);
    const { router, factory, tka, tkb, bob: attacker, alice: victim } = ctx;
    const [A, B] = [await addr(tka), await addr(tkb)];
    // Kẻ tấn công góp tối thiểu rồi tặng 1000 TKA + 1000 TKB thẳng vào Pair.
    await router.connect(attacker).addLiquidity(A, B, 2000n, 2000n, 0, 0, attacker.address, await deadline());
    const pair = await pairOf(factory, tka, tkb);
    expect(await pair.balanceOf(DEAD)).to.equal(MINIMUM_LIQUIDITY);
    await tka.connect(attacker).transfer(await addr(pair), 1000n * E18);
    await tkb.connect(attacker).transfer(await addr(pair), 1000n * E18);
    await pair.sync();
    // T = 2000, dự trữ ≈ 1000e18: một đơn vị LP đáng ~0,5 token. Góp 1e17 sẽ được 0 LP.
    await expect(
      router.connect(victim).addLiquidity(A, B, 10n ** 17n, 10n ** 17n, 0, 0, victim.address, await deadline())
    ).to.be.revertedWithCustomError(pair, "InsufficientLiquidityMinted");
    // Muốn thổi giá, kẻ tấn công phải mất phần tặng chia cho cả 1000 LP bị khóa ở 0x…dEaD.
    const lp = await pair.balanceOf(attacker.address);
    await pair.connect(attacker).approve(await addr(router), lp);
    const [gotA] = await router.connect(attacker).removeLiquidity.staticCall(A, B, lp, 0, 0, attacker.address, await deadline());
    expect(gotA).to.be.lessThan(1000n * E18);
    expect(1000n * E18 - gotA).to.be.greaterThan(499n * E18); // mất gần nửa phần tặng
  });

  describe("Token không chuẩn", function () {
    it("token không trả bool (kiểu USDT) vẫn góp, swap, rút được", async function () {
      const ctx = await loadFixture(deployDex);
      const nrt = await (await ethers.getContractFactory("NoReturnToken")).deploy(10n ** 9n * E18);
      await nrt.approve(await addr(ctx.router), MAX);
      const pair = await seedPool(ctx, nrt, ctx.tkb, 1000n * E18, 1000n * E18);
      const path = [await addr(nrt), await addr(ctx.tkb)];
      await ctx.router.swapExactTokensForTokens(10n * E18, 1n, path, ctx.owner.address, await deadline());
      await ctx.router.swapExactTokensForTokens(10n * E18, 1n, [path[1], path[0]], ctx.owner.address, await deadline());
      const lp = await pair.balanceOf(ctx.owner.address);
      await pair.approve(await addr(ctx.router), lp);
      await ctx.router.removeLiquidity(path[0], path[1], lp, 1n, 1n, ctx.owner.address, await deadline());
      expect(await pair.balanceOf(ctx.owner.address)).to.equal(0n);
    });

    it("token trả false → revert SafeERC20FailedOperation", async function () {
      const ctx = await loadFixture(deployDex);
      const frt = await (await ethers.getContractFactory("FalseReturnToken")).deploy(10n ** 9n * E18);
      await frt.approve(await addr(ctx.router), MAX);
      const pair = await seedPool(ctx, frt, ctx.tkb, 1000n * E18, 1000n * E18);
      await frt.setFailTransfers(true);
      await expect(
        ctx.router.swapExactTokensForTokens(10n * E18, 0, [await addr(ctx.tkb), await addr(frt)], ctx.owner.address, await deadline())
      ).to.be.revertedWithCustomError(pair, "SafeERC20FailedOperation").withArgs(await addr(frt));
    });
  });

  it("Gọi thẳng Pair: token chuyển vào ở giao dịch trước bị người khác skim mất", async function () {
    const ctx = await loadFixture(deployDex);
    const { tka, tkb, alice, bob } = ctx;
    const pair = await seedPool(ctx, tka, tkb, 1000n * E18, 1000n * E18);
    await tka.connect(alice).transfer(await addr(pair), 10n * E18); // giao dịch 1 của alice
    const before = await tka.balanceOf(bob.address);
    await pair.connect(bob).skim(bob.address); // bob chen vào trước giao dịch 2
    expect((await tka.balanceOf(bob.address)) - before).to.equal(10n * E18);
    // Hoặc bob swap lấy luôn phần chênh của alice.
    await tka.connect(alice).transfer(await addr(pair), 10n * E18);
    const out = amountOut(10n * E18, 1000n * E18, 1000n * E18);
    const aIs0 = (await pair.token0()) === (await addr(tka));
    const b0 = await tkb.balanceOf(bob.address);
    await pair.connect(bob).swap(aIs0 ? 0n : out, aIs0 ? out : 0n, bob.address, "0x");
    expect((await tkb.balanceOf(bob.address)) - b0).to.equal(out);
  });

  describe("Tràn số", function () {
    async function hugePool(supply) {
      const ctx = await deployDex();
      const Token = await ethers.getContractFactory("TestToken");
      const big = await Token.deploy("Big", "BIG", 18, 1n, 1, supply);
      await big.approve(await addr(ctx.router), MAX);
      const pair = await seedPool(ctx, big, ctx.tkb, 1000n * E18, 1000n * E18);
      return { ...ctx, big, pair };
    }
    const MAX112 = 2n ** 112n - 1n;

    it("tặng để số dư vừa vượt 2^112 − 1 → swap và sync revert Overflow; skim gỡ được", async function () {
      const { big, pair, tkb, router, owner } = await hugePool(2n ** 113n);
      await big.transfer(await addr(pair), MAX112 - 1000n * E18 + 1n); // số dư = 2^112
      await expect(pair.sync()).to.be.revertedWithCustomError(pair, "Overflow");
      // Swap đưa BIG vào làm số dư BIG càng vượt giới hạn → _update revert Overflow.
      const bigIn = [await addr(big), await addr(tkb)];
      await expect(
        router.swapExactTokensForTokens(1n * E18, 0, bigIn, owner.address, await deadline())
      ).to.be.revertedWithCustomError(pair, "Overflow");
      await pair.skim(owner.address);
      await expect(pair.sync()).not.to.be.reverted;
      await expect(router.swapExactTokensForTokens(1n * E18, 0, bigIn, owner.address, await deadline())).not.to.be.reverted;
    });

    it("đúng 2^112 − 1 thì sync vẫn chạy", async function () {
      const { big, pair } = await hugePool(2n ** 113n);
      await big.transfer(await addr(pair), MAX112 - 1000n * E18);
      await expect(pair.sync()).not.to.be.reverted;
    });

    it("số dư lớn tới mức phép nhân kiểm tra k tràn → Panic 0x11 trước cả Overflow", async function () {
      const { big, pair, tkb, router, owner } = await hugePool(2n ** 200n);
      await big.transfer(await addr(pair), 2n ** 199n);
      await expect(
        router.swapExactTokensForTokens(1n * E18, 0, [await addr(tkb), await addr(big)], owner.address, await deadline())
      ).to.be.revertedWithPanic(0x11);
    });
  });

  it("Lệch timestamp: time.increase qua hạn → revert Expired", async function () {
    const ctx = await loadFixture(deployDex);
    await seedPool(ctx, ctx.tka, ctx.tkb, 1000n * E18, 1000n * E18);
    const d = BigInt(await time.latest()) + 20n * 60n; // hạn chót 20 phút
    await time.increase(20 * 60 + 1);
    await expect(
      ctx.router.connect(ctx.alice).swapExactTokensForTokens(E18, 0, [await addr(ctx.tka), await addr(ctx.tkb)], ctx.alice.address, d)
    ).to.be.revertedWithCustomError(ctx.router, "Expired");
  });
});
