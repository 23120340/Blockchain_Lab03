const { expect } = require("chai");
const { ethers } = require("hardhat");
const { loadFixture, time } = require("@nomicfoundation/hardhat-network-helpers");
const { E18, MINIMUM_LIQUIDITY, amountOut, amountIn, sqrt, deadline, deployDex, pairOf, seedPool, reservesOf } =
  require("./helpers");

const U6 = 10n ** 6n;

/** Hai pool A/B = 1000/1000 và B/C = 1000 TKB / 2000 TKC (TKC 6 số thập phân); không có pool A/C. */
async function twoPools() {
  const ctx = await deployDex();
  const ab = await seedPool(ctx, ctx.tka, ctx.tkb, 1000n * E18, 1000n * E18);
  const bc = await seedPool(ctx, ctx.tkb, ctx.tkc, 1000n * E18, 2000n * U6);
  return { ...ctx, ab, bc };
}

const addr = (c) => c.getAddress();

describe("DexRouter", function () {
  describe("addLiquidity", function () {
    it("pool mới: tạo Pair, lấy nguyên lượng mong muốn, LP = √(Δx·Δy) − 1000", async function () {
      const ctx = await loadFixture(deployDex);
      const { router, factory, tka, tkb, alice } = ctx;
      const args = [await addr(tka), await addr(tkb), 2n * E18, 200n * E18, 0, 0, alice.address, await deadline()];
      const [a, b, l] = await router.connect(alice).addLiquidity.staticCall(...args);
      expect([a, b, l]).to.deep.equal([2n * E18, 200n * E18, 20n * E18 - MINIMUM_LIQUIDITY]);
      const before = await tka.balanceOf(alice.address);
      await expect(router.connect(alice).addLiquidity(...args)).to.emit(factory, "PairCreated");
      expect(before - (await tka.balanceOf(alice.address))).to.equal(2n * E18);
      const pair = await pairOf(factory, tka, tkb);
      expect(await pair.balanceOf(alice.address)).to.equal(20n * E18 - MINIMUM_LIQUIDITY);
    });

    it("pool đã có Pair nhưng rỗng: vẫn lấy nguyên lượng mong muốn", async function () {
      const { router, factory, tka, tkb, alice } = await loadFixture(deployDex);
      await factory.createPair(await addr(tka), await addr(tkb));
      await router
        .connect(alice)
        .addLiquidity(await addr(tka), await addr(tkb), 3n * E18, 12n * E18, 0, 0, alice.address, await deadline());
      expect(await reservesOf(await pairOf(factory, tka, tkb), tka)).to.deep.equal([3n * E18, 12n * E18]);
    });

    it("pool cũ, B thừa: chỉ chuyển lượng B tối ưu theo quote", async function () {
      const { router, ab, tka, tkb, bob } = await loadFixture(twoPools);
      const before = await tkb.balanceOf(bob.address);
      const [a, b, l] = await router
        .connect(bob)
        .addLiquidity.staticCall(await addr(tka), await addr(tkb), 100n * E18, 150n * E18, 0, 0, bob.address, await deadline());
      expect([a, b, l]).to.deep.equal([100n * E18, 100n * E18, 100n * E18]);
      await router
        .connect(bob)
        .addLiquidity(await addr(tka), await addr(tkb), 100n * E18, 150n * E18, 0, 0, bob.address, await deadline());
      expect(before - (await tkb.balanceOf(bob.address))).to.equal(100n * E18);
      expect(await ab.balanceOf(bob.address)).to.equal(100n * E18);
    });

    it("pool cũ, A thừa: chỉ chuyển lượng A tối ưu", async function () {
      const { router, tka, tkb, bob } = await loadFixture(twoPools);
      const [a, b] = await router
        .connect(bob)
        .addLiquidity.staticCall(await addr(tka), await addr(tkb), 150n * E18, 50n * E18, 0, 0, bob.address, await deadline());
      expect([a, b]).to.deep.equal([50n * E18, 50n * E18]);
    });

    it("revert InsufficientBAmount / InsufficientAAmount khi lượng tối ưu dưới mức tối thiểu", async function () {
      const { router, tka, tkb, bob } = await loadFixture(twoPools);
      const [A, B] = [await addr(tka), await addr(tkb)];
      await expect(
        router.connect(bob).addLiquidity(A, B, 100n * E18, 150n * E18, 0, 101n * E18, bob.address, await deadline())
      ).to.be.revertedWithCustomError(router, "InsufficientBAmount");
      await expect(
        router.connect(bob).addLiquidity(A, B, 150n * E18, 50n * E18, 51n * E18, 0, bob.address, await deadline())
      ).to.be.revertedWithCustomError(router, "InsufficientAAmount");
    });
  });

  describe("removeLiquidity", function () {
    it("rút 50% LP, nhận đúng phần tỉ lệ, Router không giữ token", async function () {
      const { router, ab, tka, tkb, owner } = await loadFixture(twoPools);
      const lp = (await ab.balanceOf(owner.address)) / 2n;
      const T = await ab.totalSupply();
      const want = (lp * 1000n * E18) / T;
      await ab.approve(await addr(router), lp);
      await expect(
        router.removeLiquidity(await addr(tka), await addr(tkb), lp, want, want, owner.address, await deadline())
      ).to.changeTokenBalances(tka, [owner, router], [want, 0n]);
      expect(await ab.balanceOf(await addr(router))).to.equal(0n);
    });

    it("trả (amountA, amountB) theo thứ tự tham số, kể cả khi tokenA là token1", async function () {
      const { router, bc, tkb, tkc, owner } = await loadFixture(twoPools);
      const lp = (await bc.balanceOf(owner.address)) / 4n;
      await bc.approve(await addr(router), lp);
      const T = await bc.totalSupply();
      const [c, b] = await router.removeLiquidity.staticCall(
        await addr(tkc), await addr(tkb), lp, 0, 0, owner.address, await deadline()
      );
      expect(c).to.equal((lp * 2000n * U6) / T);
      expect(b).to.equal((lp * 1000n * E18) / T);
      // Chiều ngược lại: thứ tự kết quả đổi theo thứ tự tham số, bất kể token nào là token0.
      const [b2, c2] = await router.removeLiquidity.staticCall(
        await addr(tkb), await addr(tkc), lp, 0, 0, owner.address, await deadline()
      );
      expect([b2, c2]).to.deep.equal([b, c]);
      // amountAMin áp cho đúng token A: đặt mức tối thiểu cho TKC bằng lượng TKB sẽ revert.
      await expect(
        router.removeLiquidity(await addr(tkc), await addr(tkb), lp, b, 0, owner.address, await deadline())
      ).to.be.revertedWithCustomError(router, "InsufficientAAmount");
    });

    it("revert InsufficientAAmount / InsufficientBAmount; InvalidPath khi chưa có pool", async function () {
      const { router, ab, tka, tkb, tkc, owner } = await loadFixture(twoPools);
      const lp = (await ab.balanceOf(owner.address)) / 2n;
      await ab.approve(await addr(router), lp);
      const T = await ab.totalSupply();
      const want = (lp * 1000n * E18) / T;
      const [A, B] = [await addr(tka), await addr(tkb)];
      await expect(router.removeLiquidity(A, B, lp, want + 1n, 0, owner.address, await deadline())).to.be.revertedWithCustomError(
        router,
        "InsufficientAAmount"
      );
      await expect(router.removeLiquidity(A, B, lp, 0, want + 1n, owner.address, await deadline())).to.be.revertedWithCustomError(
        router,
        "InsufficientBAmount"
      );
      await expect(router.removeLiquidity(A, await addr(tkc), 1, 0, 0, owner.address, await deadline())).to.be.revertedWithCustomError(
        router,
        "InvalidPath"
      );
    });
  });

  describe("swap", function () {
    it("exact-in một chặng: nhận đúng getAmountOut", async function () {
      const { router, tka, tkb, alice } = await loadFixture(twoPools);
      const out = amountOut(10n * E18, 1000n * E18, 1000n * E18);
      const path = [await addr(tka), await addr(tkb)];
      await expect(router.connect(alice).swapExactTokensForTokens(10n * E18, out, path, alice.address, await deadline()))
        .to.changeTokenBalances(tkb, [alice, router], [out, 0n]);
    });

    it("exact-in hai chặng A → B → C: B đi thẳng từ Pair A/B sang Pair B/C", async function () {
      const { router, ab, bc, tka, tkb, tkc, alice } = await loadFixture(twoPools);
      const path = [await addr(tka), await addr(tkb), await addr(tkc)];
      const b = amountOut(10n * E18, 1000n * E18, 1000n * E18);
      const c = amountOut(b, 1000n * E18, 2000n * U6);
      expect(await router.getAmountsOut(10n * E18, path)).to.deep.equal([10n * E18, b, c]);
      const before = await tkc.balanceOf(alice.address);
      await expect(router.connect(alice).swapExactTokensForTokens(10n * E18, c, path, alice.address, await deadline()))
        .to.emit(ab, "Swap")
        .withArgs(await addr(router), ...((await ab.token0()) === path[0] ? [10n * E18, 0n, 0n, b] : [0n, 10n * E18, b, 0n]), await addr(bc))
        .and.to.emit(bc, "Swap");
      expect((await tkc.balanceOf(alice.address)) - before).to.equal(c);
      expect(await tkb.balanceOf(await addr(router))).to.equal(0n);
      expect(await reservesOf(bc, tkb)).to.deep.equal([1000n * E18 + b, 2000n * U6 - c]);
    });

    it("exact-out một chặng và hai chặng: trả đúng getAmountsIn, nhận đúng lượng yêu cầu", async function () {
      const { router, tka, tkb, tkc, alice } = await loadFixture(twoPools);
      const path1 = [await addr(tka), await addr(tkb)];
      const need1 = amountIn(10n * E18, 1000n * E18, 1000n * E18);
      await expect(
        router.connect(alice).swapTokensForExactTokens(10n * E18, need1, path1, alice.address, await deadline())
      ).to.changeTokenBalances(tka, [alice], [-need1]);

      const path2 = [await addr(tka), await addr(tkb), await addr(tkc)];
      const amounts = await router.getAmountsIn(5n * U6, path2);
      await expect(
        router.connect(alice).swapTokensForExactTokens(5n * U6, amounts[0], path2, alice.address, await deadline())
      ).to.changeTokenBalances(tkc, [alice], [5n * U6]);
    });

    it("revert InsufficientOutputAmount khi lượng nhận < amountOutMin", async function () {
      const { router, tka, tkb, alice } = await loadFixture(twoPools);
      const out = amountOut(10n * E18, 1000n * E18, 1000n * E18);
      await expect(
        router.connect(alice).swapExactTokensForTokens(10n * E18, out + 1n, [await addr(tka), await addr(tkb)], alice.address, await deadline())
      ).to.be.revertedWithCustomError(router, "InsufficientOutputAmount");
    });

    it("revert ExcessiveInputAmount khi lượng đưa vào > amountInMax", async function () {
      const { router, tka, tkb, alice } = await loadFixture(twoPools);
      const need = amountIn(10n * E18, 1000n * E18, 1000n * E18);
      await expect(
        router.connect(alice).swapTokensForExactTokens(10n * E18, need - 1n, [await addr(tka), await addr(tkb)], alice.address, await deadline())
      ).to.be.revertedWithCustomError(router, "ExcessiveInputAmount");
    });

    it("path sai: một phần tử → InvalidPath; không có pool → InsufficientLiquidity; trùng token → IdenticalAddresses", async function () {
      const { router, tka, tkb, tkc, alice } = await loadFixture(twoPools);
      const [A, B, C] = [await addr(tka), await addr(tkb), await addr(tkc)];
      const d = await deadline();
      await expect(router.connect(alice).swapExactTokensForTokens(1n * E18, 0, [A], alice.address, d)).to.be.revertedWithCustomError(router, "InvalidPath");
      await expect(router.connect(alice).swapTokensForExactTokens(1n, E18, [A], alice.address, d)).to.be.revertedWithCustomError(router, "InvalidPath");
      await expect(router.getAmountsOut(1n, [A])).to.be.revertedWithCustomError(router, "InvalidPath");
      await expect(router.getAmountsIn(1n, [])).to.be.revertedWithCustomError(router, "InvalidPath");
      await expect(router.connect(alice).swapExactTokensForTokens(1n * E18, 0, [A, C], alice.address, d)).to.be.revertedWithCustomError(router, "InsufficientLiquidity");
      await expect(router.getAmountsOut(1n, [A, A])).to.be.revertedWithCustomError(router, "IdenticalAddresses");
      await expect(router.getAmountsOut(1n, [A, ethers.ZeroAddress])).to.be.revertedWithCustomError(router, "ZeroAddress");
      void B;
    });
  });

  describe("deadline", function () {
    it("mọi hàm ghi revert Expired khi block.timestamp > deadline", async function () {
      const { router, ab, tka, tkb, alice, owner } = await loadFixture(twoPools);
      const [A, B] = [await addr(tka), await addr(tkb)];
      const d = BigInt(await time.latest()) + 60n;
      await time.increase(120);
      await expect(router.connect(alice).addLiquidity(A, B, E18, E18, 0, 0, alice.address, d)).to.be.revertedWithCustomError(router, "Expired");
      await ab.approve(await addr(router), E18);
      await expect(router.removeLiquidity(A, B, E18, 0, 0, owner.address, d)).to.be.revertedWithCustomError(router, "Expired");
      await expect(router.connect(alice).swapExactTokensForTokens(E18, 0, [A, B], alice.address, d)).to.be.revertedWithCustomError(router, "Expired");
      await expect(router.connect(alice).swapTokensForExactTokens(E18, 2n * E18, [A, B], alice.address, d)).to.be.revertedWithCustomError(router, "Expired");
    });

    it("đúng hạn (block.timestamp == deadline) vẫn chạy", async function () {
      const { router, tka, tkb, alice } = await loadFixture(twoPools);
      const d = BigInt(await time.latest()) + 10n;
      await time.setNextBlockTimestamp(d);
      await expect(router.connect(alice).swapExactTokensForTokens(E18, 0, [await addr(tka), await addr(tkb)], alice.address, d)).not.to.be.reverted;
    });
  });

  describe("hàm xem", function () {
    it("quote và các lỗi InsufficientAmount, InsufficientLiquidity", async function () {
      const { router } = await loadFixture(deployDex);
      expect(await router.quote(100n, 1000n, 4000n)).to.equal(400n);
      await expect(router.quote(0, 1, 1)).to.be.revertedWithCustomError(router, "InsufficientAmount");
      await expect(router.quote(1, 0, 1)).to.be.revertedWithCustomError(router, "InsufficientLiquidity");
      await expect(router.quote(1, 1, 0)).to.be.revertedWithCustomError(router, "InsufficientLiquidity");
    });

    it("getAmountOut / getAmountIn kiểm tra đầu vào", async function () {
      const { router } = await loadFixture(deployDex);
      await expect(router.getAmountOut(0, 1, 1)).to.be.revertedWithCustomError(router, "InsufficientInputAmount");
      await expect(router.getAmountOut(1, 0, 1)).to.be.revertedWithCustomError(router, "InsufficientLiquidity");
      await expect(router.getAmountIn(0, 1, 1)).to.be.revertedWithCustomError(router, "InsufficientOutputAmount");
      await expect(router.getAmountIn(1, 1, 0)).to.be.revertedWithCustomError(router, "InsufficientLiquidity");
      await expect(router.getAmountIn(10, 100, 10)).to.be.revertedWithCustomError(router, "InsufficientLiquidity");
    });

    it("helper bigint khớp contract trên nhiều cỡ lệnh", async function () {
      const { router } = await loadFixture(deployDex);
      for (const [a, x, y] of [[1n, 10n ** 6n, 10n ** 9n], [123456789n, 10n ** 21n, 7n * 10n ** 20n], [5n * E18, 10n ** 24n, 3n]]) {
        expect(await router.getAmountOut(a, x, y)).to.equal(amountOut(a, x, y));
      }
      expect(await router.getAmountIn(999n, 10n ** 6n, 10n ** 9n)).to.equal(amountIn(999n, 10n ** 6n, 10n ** 9n));
      expect(sqrt(4n)).to.equal(2n);
    });
  });
});
