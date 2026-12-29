// Kiểm thử bất biến ngẫu nhiên có seed cố định (đặc tả mục "Bất biến").
// Mặc định 20 seed × 200 thao tác; chạy nhanh hơn bằng INV_SEEDS / INV_STEPS.
// Thao tác: swap exact-in / exact-out (một và hai chặng), góp, rút, chuyển thẳng vào Pair, skim, sync,
// và swap đi rồi về. Sau mỗi bước kiểm sáu bất biến.
const { expect } = require("chai");
const { ethers } = require("hardhat");
const { loadFixture } = require("@nomicfoundation/hardhat-network-helpers");
const { E18, MAX, DEAD, MINIMUM_LIQUIDITY, deadline, deployDex, seedPool } = require("./helpers");

const SEEDS = Number(process.env.INV_SEEDS || 20);
const STEPS = Number(process.env.INV_STEPS || 200);
const EXPECTED_ERRORS = new Set([
  "InsufficientOutputAmount",
  "InsufficientInputAmount",
  "InsufficientLiquidity",
  "InsufficientLiquidityMinted",
  "InsufficientLiquidityBurned",
  "InsufficientAmount",
]);

/** mulberry32: PRNG 32 bit, cùng seed cho cùng dãy. */
function rng(seed) {
  let a = seed >>> 0;
  const next = () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const int = (lo, hi) => lo + Math.floor(next() * (hi - lo + 1)); // [lo, hi]
  const pick = (arr) => arr[int(0, arr.length - 1)];
  return { next, int, pick };
}

async function world() {
  const ctx = await deployDex();
  const U6 = 10n ** 6n;
  const ab = await seedPool(ctx, ctx.tka, ctx.tkb, 1000n * E18, 1000n * E18);
  const bc = await seedPool(ctx, ctx.tkb, ctx.tkc, 1000n * E18, 3000n * U6);
  for (const s of [ctx.alice, ctx.bob, ctx.carol]) {
    await ab.connect(s).approve(await ctx.router.getAddress(), MAX);
    await bc.connect(s).approve(await ctx.router.getAddress(), MAX);
  }
  return { ...ctx, ab, bc };
}

/** Lỗi revert hợp lệ (ví dụ lượng quá nhỏ làm tròn về 0) thì bỏ qua; lỗi khác làm test hỏng. */
async function attempt(fn) {
  try {
    const tx = await fn();
    return await tx.wait();
  } catch (e) {
    const name = (String(e.message).match(/custom error '(\w+)\(/) || [])[1];
    if (EXPECTED_ERRORS.has(name)) return null;
    throw e;
  }
}

describe("Bất biến (kiểm thử ngẫu nhiên)", function () {
  this.timeout(0);

  for (let seed = 1; seed <= SEEDS; seed++) {
    it(`seed ${seed}: ${STEPS} thao tác không vi phạm bất biến nào`, async function () {
      const w = await loadFixture(world);
      const { router, tka, tkb, tkc, ab, bc } = w;
      const R = rng(seed);
      const actors = [w.alice, w.bob, w.carol];
      const tokens = { A: tka, B: tkb, C: tkc };
      const addrOf = {
        A: await tka.getAddress(),
        B: await tkb.getAddress(),
        C: await tkc.getAddress(),
      };
      const routerAddr = await router.getAddress();
      const pools = [
        { pair: ab, x: "A", y: "B", addr: await ab.getAddress() },
        { pair: bc, x: "B", y: "C", addr: await bc.getAddress() },
      ];
      for (const p of pools) {
        p.t0 = (await p.pair.token0()) === addrOf[p.x] ? p.x : p.y;
        p.t1 = p.t0 === p.x ? p.y : p.x;
        p.dirty = false;
        p.dead = await p.pair.balanceOf(DEAD);
      }
      const poolOf = (u, v) => pools.find((p) => (p.x === u && p.y === v) || (p.x === v && p.y === u));
      const reserveOf = async (p, sym) => {
        const [r0, r1] = await p.pair.getReserves();
        return sym === p.t0 ? r0 : r1;
      };
      const paths = [["A", "B"], ["B", "A"], ["B", "C"], ["C", "B"], ["A", "B", "C"], ["C", "B", "A"]];
      /** Lượng theo dự trữ R: phần lớn 0,01%–30%, đôi khi rất nhỏ (soi làm tròn), đôi khi rất lớn. */
      const sizeOf = (r) => {
        const m = R.next();
        if (m < 0.2) return BigInt(R.int(1, 1_000_000));
        if (m < 0.9) return (r * BigInt(R.int(1, 3000))) / 10000n;
        return (r * BigInt(R.int(3000, 9000))) / 10000n;
      };
      const kOf = async (p) => {
        const [r0, r1] = await p.pair.getReserves();
        return r0 * r1;
      };
      const routerBalances = async () =>
        Promise.all([tka, tkb, tkc, ab, bc].map((t) => t.balanceOf(routerAddr)));

      const ctx = (step, op) => `seed ${seed}, bước ${step}, thao tác ${op}`;
      const counts = {};

      for (let step = 1; step <= STEPS; step++) {
        const who = R.pick(actors);
        const op = R.pick(["swapIn", "swapIn", "swapOut", "swapOut", "add", "remove", "donate", "skim", "sync", "roundtrip"]);
        counts[op] = (counts[op] || 0) + 1;
        const kBefore = await Promise.all(pools.map(kOf));
        const routerBefore = await routerBalances();
        let touched = [];
        let viaRouter = false;
        let isSwap = false;

        if (op === "swapIn" || op === "swapOut") {
          const path = R.pick(paths);
          const hops = path.slice(1).map((s, i) => poolOf(path[i], s));
          viaRouter = isSwap = true;
          const p = path.map((s) => addrOf[s]);
          let ok;
          if (op === "swapIn") {
            const amount = sizeOf(await reserveOf(hops[0], path[0]));
            ok = await attempt(() => router.connect(who).swapExactTokensForTokens(amount, 0, p, who.address, deadline()));
          } else {
            const last = hops[hops.length - 1];
            const r = await reserveOf(last, path[path.length - 1]);
            const amount = (r * BigInt(R.int(1, 5000))) / 10000n;
            ok = await attempt(() => router.connect(who).swapTokensForExactTokens(amount, MAX, p, who.address, deadline()));
          }
          if (ok) touched = hops;
        } else if (op === "add") {
          const pool = R.pick(pools);
          viaRouter = true;
          const ax = sizeOf(await reserveOf(pool, pool.x));
          const ay = sizeOf(await reserveOf(pool, pool.y));
          const ok = await attempt(() =>
            router.connect(who).addLiquidity(addrOf[pool.x], addrOf[pool.y], ax, ay, 0, 0, who.address, deadline())
          );
          if (ok) touched = [pool];
        } else if (op === "remove") {
          const pool = R.pick(pools);
          const lp = await pool.pair.balanceOf(who.address);
          if (lp > 0n) {
            viaRouter = true;
            const L = (lp * BigInt(R.int(1, 100))) / 100n || lp;
            const T = await pool.pair.totalSupply();
            const balX = await tokens[pool.x].balanceOf(pool.addr);
            const balY = await tokens[pool.y].balanceOf(pool.addr);
            const gx0 = await tokens[pool.x].balanceOf(who.address);
            const gy0 = await tokens[pool.y].balanceOf(who.address);
            const ok = await attempt(() =>
              router.connect(who).removeLiquidity(addrOf[pool.x], addrOf[pool.y], L, 0, 0, who.address, deadline())
            );
            if (ok) {
              touched = [pool];
              // Bất biến 4: rút L LP không nhận quá L/T số dư mỗi token.
              const gx = (await tokens[pool.x].balanceOf(who.address)) - gx0;
              const gy = (await tokens[pool.y].balanceOf(who.address)) - gy0;
              expect(gx * T, ctx(step, op) + " (bất biến 4, token x)").to.be.lessThanOrEqual(L * balX);
              expect(gy * T, ctx(step, op) + " (bất biến 4, token y)").to.be.lessThanOrEqual(L * balY);
            }
          }
        } else if (op === "donate") {
          const pool = R.pick(pools);
          const sym = R.pick([pool.x, pool.y]);
          const amt = sizeOf(await reserveOf(pool, sym)) / 10n + 1n;
          await tokens[sym].connect(who).transfer(pool.addr, amt);
          pool.dirty = true;
        } else if (op === "skim" || op === "sync") {
          const pool = R.pick(pools);
          touched = [pool];
          await (op === "skim" ? pool.pair.connect(who).skim(who.address) : pool.pair.connect(who).sync());
        } else if (op === "roundtrip") {
          const pool = R.pick(pools);
          touched = [pool];
          viaRouter = isSwap = true;
          // Bất biến 5 chỉ áp dụng khi số dư Pair bằng dự trữ: gỡ phần tặng trước.
          await pool.pair.connect(w.owner).skim(w.owner.address);
          const [u, v] = R.next() < 0.5 ? [pool.x, pool.y] : [pool.y, pool.x];
          const X = sizeOf(await reserveOf(pool, u));
          const u0 = await tokens[u].balanceOf(who.address);
          const v0 = await tokens[v].balanceOf(who.address);
          const first = await attempt(() =>
            router.connect(who).swapExactTokensForTokens(X, 0, [addrOf[u], addrOf[v]], who.address, deadline())
          );
          if (first) {
            const got = (await tokens[v].balanceOf(who.address)) - v0;
            await attempt(() =>
              router.connect(who).swapExactTokensForTokens(got, 0, [addrOf[v], addrOf[u]], who.address, deadline())
            );
            const u1 = await tokens[u].balanceOf(who.address);
            expect(u1, ctx(step, op) + " (bất biến 5)").to.be.lessThanOrEqual(u0);
          }
        }

        for (const p of touched) p.dirty = false;
        for (let i = 0; i < pools.length; i++) {
          const p = pools[i];
          const [r0, r1] = await p.pair.getReserves();
          const b0 = await tokens[p.t0].balanceOf(p.addr);
          const b1 = await tokens[p.t1].balanceOf(p.addr);
          // Bất biến 2: số dư ≥ dự trữ; bằng nhau ngay sau mỗi lời gọi Pair.
          expect(b0 >= r0 && b1 >= r1, ctx(step, op) + " (bất biến 2, số dư ≥ dự trữ)").to.equal(true);
          if (!p.dirty) {
            expect([b0, b1], ctx(step, op) + " (bất biến 2, số dư = dự trữ)").to.deep.equal([r0, r1]);
          }
          // Bất biến 1: k không giảm sau mỗi swap.
          if (isSwap && touched.includes(p)) {
            expect(r0 * r1, ctx(step, op) + " (bất biến 1)").to.be.greaterThanOrEqual(kBefore[i]);
          }
          // Bất biến 3: 0x…dEaD giữ ít nhất 1000 LP và không bao giờ giảm.
          const dead = await p.pair.balanceOf(DEAD);
          expect(dead, ctx(step, op) + " (bất biến 3)").to.be.greaterThanOrEqual(MINIMUM_LIQUIDITY);
          expect(dead, ctx(step, op) + " (bất biến 3)").to.be.greaterThanOrEqual(p.dead);
          p.dead = dead;
        }
        // Bất biến 6: số dư token của Router không đổi qua mỗi lời gọi Router.
        if (viaRouter) {
          expect(await routerBalances(), ctx(step, op) + " (bất biến 6)").to.deep.equal(routerBefore);
        }
      }
      // Mỗi loại thao tác đều chạy ít nhất một lần (khi đủ bước).
      if (STEPS >= 100) expect(Object.keys(counts).length).to.equal(8);
    });
  }
});
