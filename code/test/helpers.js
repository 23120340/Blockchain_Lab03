const { ethers } = require("hardhat");
const { time } = require("@nomicfoundation/hardhat-network-helpers");

const E18 = 10n ** 18n;
const MAX = ethers.MaxUint256;
const DEAD = "0x000000000000000000000000000000000000dEaD";
const MINIMUM_LIQUIDITY = 1000n;

/** Bản sao công thức của DexLibrary bằng bigint, để so khớp từng wei. */
const amountOut = (ain, rin, rout) => (ain * 997n * rout) / (rin * 1000n + ain * 997n);
const amountIn = (aout, rin, rout) => (rin * aout * 1000n) / ((rout - aout) * 997n) + 1n;
const sqrt = (v) => {
  if (v < 2n) return v;
  let x = v, y = (x + 1n) / 2n;
  while (y < x) { x = y; y = (x + v / x) / 2n; }
  return x;
};

async function deadline(seconds = 1200) {
  return BigInt(await time.latest()) + BigInt(seconds);
}

/** Factory, Router, ba token thử (18, 18, 6 số thập phân); mỗi ví thử có token và đã approve Router. */
async function deployDex() {
  const [owner, alice, bob, carol] = await ethers.getSigners();
  const factory = await (await ethers.getContractFactory("DexFactory")).deploy();
  const router = await (await ethers.getContractFactory("DexRouter")).deploy(await factory.getAddress());
  const Token = await ethers.getContractFactory("TestToken");
  const supply = 10n ** 12n * E18;
  const tka = await Token.deploy("Token A", "TKA", 18, 1000n * E18, 3600, supply);
  const tkb = await Token.deploy("Token B", "TKB", 18, 1000n * E18, 3600, supply);
  const tkc = await Token.deploy("Token C", "TKC", 6, 1000n * 10n ** 6n, 3600, 10n ** 18n * 10n ** 6n);
  for (const t of [tka, tkb, tkc]) {
    for (const s of [alice, bob, carol]) {
      await t.transfer(s.address, (await t.balanceOf(owner.address)) / 10n);
      await t.connect(s).approve(await router.getAddress(), MAX);
    }
    await t.approve(await router.getAddress(), MAX);
  }
  return { owner, alice, bob, carol, factory, router, tka, tkb, tkc };
}

async function pairOf(factory, a, b) {
  const addr = await factory.getPair(await a.getAddress(), await b.getAddress());
  return ethers.getContractAt("DexPair", addr);
}

/** Tạo pool và góp lần đầu qua Router; trả về Pair. */
async function seedPool(ctx, a, b, amountA, amountB, from = ctx.owner) {
  await ctx.router
    .connect(from)
    .addLiquidity(await a.getAddress(), await b.getAddress(), amountA, amountB, 0, 0, from.address, await deadline());
  return pairOf(ctx.factory, a, b);
}

/** Dự trữ (theo thứ tự a, b) của pool a/b. */
async function reservesOf(pair, a) {
  const [r0, r1] = await pair.getReserves();
  return (await pair.token0()) === (await a.getAddress()) ? [r0, r1] : [r1, r0];
}

module.exports = { E18, MAX, DEAD, MINIMUM_LIQUIDITY, amountOut, amountIn, sqrt, deadline, deployDex, pairOf, seedPool, reservesOf };
