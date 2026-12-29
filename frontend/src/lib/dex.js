// Báo giá và chọn tuyến. Số lượng lấy từ hàm xem của Router (getAmountsOut / getAmountsIn) để giao diện
// và contract dùng chung một công thức; dự trữ chỉ dùng để tính giá giao ngay và price impact.
import { ZeroAddress } from "ethers";

/** Tuyến ứng viên: trực tiếp, và qua mỗi token trung gian trong danh sách. */
export function candidateRoutes(tokens, tin, tout) {
  const a = tin.address.toLowerCase();
  const b = tout.address.toLowerCase();
  const routes = [[tin, tout]];
  for (const t of tokens) {
    const m = t.address.toLowerCase();
    if (m !== a && m !== b) routes.push([tin, t, tout]);
  }
  return routes;
}

async function reservesAlong(factory, pairCache, route) {
  const hops = [];
  for (let i = 0; i < route.length - 1; i++) {
    const p = await pairCache.get(route[i].address, route[i + 1].address);
    if (!p) return null;
    const [r0, r1] = await p.contract.getReserves();
    const inIs0 = p.token0.toLowerCase() === route[i].address.toLowerCase();
    hops.push({ rin: inIs0 ? r0 : r1, rout: inIs0 ? r1 : r0, pair: p.address });
  }
  return hops;
}

/**
 * Price impact (không tính phí), tổng quát hóa công thức I của đặc tả cho nhiều chặng:
 * I = 1 − lượng ra thực / (lượng vào × Π(0,997 × y/x)). Một chặng: I = 997Δx / (1000x + 997Δx).
 */
export function priceImpact(amountIn, amountOut, hops) {
  let num = amountIn;
  let den = 1n;
  for (const h of hops) {
    num *= 997n * h.rout;
    den *= 1000n * h.rin;
  }
  if (num === 0n) return 0;
  const ideal = Number((num * 10n ** 18n) / den) / 1e18;
  const real = Number(amountOut);
  return Math.max(0, 1 - real / ideal);
}

/** Báo giá tốt nhất: nhiều đầu ra nhất (exact-in) hoặc tốn ít đầu vào nhất (exact-out). */
export async function bestQuote({ router, factory, pairCache, tokens, tin, tout, amount, exactIn }) {
  const routes = candidateRoutes(tokens, tin, tout);
  const results = await Promise.allSettled(
    routes.map(async (route) => {
      const path = route.map((t) => t.address);
      const amounts = exactIn ? await router.getAmountsOut(amount, path) : await router.getAmountsIn(amount, path);
      return { route, path, amounts: [...amounts] };
    })
  );
  const ok = results.filter((r) => r.status === "fulfilled").map((r) => r.value);
  if (!ok.length) {
    // Phân biệt "chưa có pool" với "có pool nhưng không đủ thanh khoản cho lượng này".
    const exists = await Promise.all(routes.map((r) => reservesAlong(factory, pairCache, r)));
    return { empty: true, hasRoute: exists.some((h) => h && h.every((x) => x.rin > 0n && x.rout > 0n)) };
  }
  ok.sort((x, y) => {
    if (exactIn) {
      const a = x.amounts.at(-1), b = y.amounts.at(-1);
      return a === b ? x.route.length - y.route.length : a > b ? -1 : 1;
    }
    const a = x.amounts[0], b = y.amounts[0];
    return a === b ? x.route.length - y.route.length : a < b ? -1 : 1;
  });
  const best = ok[0];
  const hops = await reservesAlong(factory, pairCache, best.route);
  best.amountIn = best.amounts[0];
  best.amountOut = best.amounts.at(-1);
  best.impact = hops ? priceImpact(best.amountIn, best.amountOut, hops) : 0;
  best.hops = hops;
  return best;
}

/** Cache địa chỉ Pair theo cặp token để không hỏi Factory lặp lại. */
export function makePairCache(factory, makePair) {
  const map = new Map();
  return {
    async get(a, b) {
      const key = [a.toLowerCase(), b.toLowerCase()].sort().join("-");
      if (!map.has(key)) {
        map.set(
          key,
          (async () => {
            const addr = await factory.getPair(a, b);
            if (addr === ZeroAddress) return null;
            const contract = makePair(addr);
            return { address: addr, contract, token0: await contract.token0() };
          })()
        );
      }
      const v = await map.get(key);
      if (!v) map.delete(key); // pool có thể được tạo sau, đừng nhớ kết quả "chưa có"
      return v;
    },
  };
}

/** Công thức LP (đặc tả mục "Thanh khoản"): lần đầu √(Δx·Δy) − 1000, sau đó min(Δx·T/x, Δy·T/y). */
export function lpToMint(amount0, amount1, reserve0, reserve1, totalSupply) {
  if (totalSupply === 0n) {
    const root = sqrt(amount0 * amount1);
    return root > 1000n ? root - 1000n : 0n;
  }
  if (reserve0 === 0n || reserve1 === 0n) return 0n;
  const a = (amount0 * totalSupply) / reserve0;
  const b = (amount1 * totalSupply) / reserve1;
  return a < b ? a : b;
}

export function sqrt(v) {
  if (v < 2n) return v;
  let x = v;
  let y = (x + 1n) / 2n;
  while (y < x) {
    x = y;
    y = (x + v / x) / 2n;
  }
  return x;
}

export const applySlippageDown = (v, bps) => (v * BigInt(10000 - bps)) / 10000n;
export const applySlippageUp = (v, bps) => (v * BigInt(10000 + bps)) / 10000n;
