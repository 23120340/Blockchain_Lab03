import { PairIcon } from "./TokenIcon";
import { fmt, pct } from "../lib/format";

// Vị thế thanh khoản của người dùng trong một pool: số LP, tỉ lệ LP / T, lượng hai token tương ứng.
export default function PositionCard({ pos, onRemove, style }) {
  const share = Number((pos.userLp * 1_000_000n) / pos.totalSupply) / 1_000_000;
  const amtA = (pos.userLp * pos.balA) / pos.totalSupply;
  const amtB = (pos.userLp * pos.balB) / pos.totalSupply;
  return (
    <div style={style} className="reveal glass rounded-2xl p-5 transition-all duration-300 hover:border-white/25">
      <div className="flex items-center justify-between gap-3">
        <span className="flex items-center gap-3 font-semibold">
          <PairIcon a={pos.a.symbol} b={pos.b.symbol} />
          {pos.a.symbol} / {pos.b.symbol}
        </span>
        <button onClick={() => onRemove(pos)} className="rounded-xl border border-white/15 px-3 py-1.5 text-sm font-semibold transition hover:border-white/40 hover:bg-white/8">
          Rút
        </button>
      </div>
      <dl className="mt-4 grid grid-cols-2 gap-3 text-sm">
        <div>
          <dt className="text-xs text-white/50">LP token</dt>
          <dd>{fmt(pos.userLp, 18, 6)}</dd>
        </div>
        <div>
          <dt className="text-xs text-white/50">Tỉ lệ sở hữu</dt>
          <dd>{pct(share, 4)}</dd>
        </div>
        <div>
          <dt className="text-xs text-white/50">{pos.a.symbol}</dt>
          <dd>{fmt(amtA, pos.a.decimals)}</dd>
        </div>
        <div>
          <dt className="text-xs text-white/50">{pos.b.symbol}</dt>
          <dd>{fmt(amtB, pos.b.decimals)}</dd>
        </div>
      </dl>
    </div>
  );
}
