import { ChevronRight } from "lucide-react";
import { PairIcon } from "./TokenIcon";
import { fmt, fmtNum, pct, ratio } from "../lib/format";

// Một dòng ở màn Pool: cặp, hai dự trữ, giá hai chiều, tổng LP, phần của người dùng.
export default function PoolRow({ pool, style }) {
  const { a, b, ra, rb, totalSupply, userLp } = pool;
  const share = totalSupply > 0n && userLp ? Number((userLp * 1_000_000n) / totalSupply) / 1_000_000 : 0;
  return (
    <a
      href={`#/pools/${pool.address}`}
      style={style}
      className="reveal glass group grid grid-cols-2 items-center gap-x-4 gap-y-3 rounded-2xl p-4 transition-all duration-300 ease-in-out hover:-translate-y-0.5 hover:border-white/25 md:grid-cols-[1.3fr_1.4fr_1.6fr_1fr_0.8fr_auto]"
    >
      <span className="col-span-2 flex items-center gap-3 font-semibold md:col-span-1">
        <PairIcon a={a.symbol} b={b.symbol} />
        {a.symbol} / {b.symbol}
      </span>
      <Cell label="Dự trữ">
        {fmt(ra, a.decimals, 2)} {a.symbol}
        <br />
        {fmt(rb, b.decimals, 2)} {b.symbol}
      </Cell>
      <Cell label="Giá">
        1 {a.symbol} = {fmtNum(ratio(rb, b.decimals, ra, a.decimals), 4)} {b.symbol}
        <br />1 {b.symbol} = {fmtNum(ratio(ra, a.decimals, rb, b.decimals), 4)} {a.symbol}
      </Cell>
      <Cell label="Tổng LP">{fmt(totalSupply, 18, 4)}</Cell>
      <Cell label="Phần của bạn">{userLp == null ? "—" : userLp > 0n ? pct(share) : "0%"}</Cell>
      <ChevronRight size={18} strokeWidth={1.75} className="hidden text-white/40 transition group-hover:translate-x-1 group-hover:text-white md:block" />
    </a>
  );
}

function Cell({ label, children }) {
  return (
    <span className="text-sm">
      <span className="block text-xs text-white/45 md:hidden">{label}</span>
      <span className="text-white/85">{children}</span>
    </span>
  );
}
