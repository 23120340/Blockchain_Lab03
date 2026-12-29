import { useDex } from "./dex-context";
import { useAsync } from "./hooks";

/** Thông tin token theo địa chỉ: lấy từ danh sách, nếu không có thì đọc trên chuỗi. */
export async function tokenInfo(dex, address) {
  const t = dex.tokens.find((x) => x.address.toLowerCase() === address.toLowerCase());
  if (t) return t;
  const c = dex.makeToken(address);
  const [symbol, name, decimals] = await Promise.all([c.symbol().catch(() => "?"), c.name().catch(() => "?"), c.decimals().catch(() => 18n)]);
  return { address, symbol, name, decimals: Number(decimals), official: false };
}

/** Đọc một Pair: hai token (a = token0, b = token1), dự trữ, số dư thực, tổng LP, LP của người dùng. */
export async function loadPool(dex, address) {
  const pair = dex.makePair(address);
  const [t0, t1] = await Promise.all([pair.token0(), pair.token1()]);
  const [a, b, reserves, totalSupply, userLp] = await Promise.all([
    tokenInfo(dex, t0),
    tokenInfo(dex, t1),
    pair.getReserves(),
    pair.totalSupply(),
    dex.account ? pair.balanceOf(dex.account) : Promise.resolve(null),
  ]);
  const [balA, balB] = await Promise.all([dex.makeToken(t0).balanceOf(address), dex.makeToken(t1).balanceOf(address)]);
  return { address, pair, a, b, ra: reserves[0], rb: reserves[1], balA, balB, totalSupply, userLp, lastUpdate: Number(reserves[2]) };
}

/** Mọi pool trong Factory (allPairs), đọc song song. */
export function usePools() {
  const dex = useDex();
  return useAsync(
    async () => {
      if (!dex.factory) return [];
      const n = Number(await dex.factory.allPairsLength());
      const addrs = await Promise.all([...Array(n).keys()].map((i) => dex.factory.allPairs(i)));
      return Promise.all(addrs.map((a) => loadPool(dex, a)));
    },
    [dex.factory, dex.account, dex.tokens],
    []
  );
}
