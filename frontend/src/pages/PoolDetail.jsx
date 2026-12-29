import { useState } from "react";
import { ArrowLeft, ArrowLeftRight, ExternalLink } from "lucide-react";
import GlassCard from "../components/GlassCard";
import PriceChart from "../components/PriceChart";
import { PairIcon } from "../components/TokenIcon";
import { useDex } from "../lib/dex-context";
import { useAsync } from "../lib/hooks";
import { loadPool } from "../lib/pools";
import { explorerAddress, explorerTx } from "../lib/config";
import { fmt, fmtNum, pct, ratio, short, timeAgo } from "../lib/format";

// Trang chi tiết pool: số liệu, biểu đồ giá (E6) và các sự kiện Swap / Mint / Burn gần nhất.
export default function PoolDetail({ address }) {
  const dex = useDex();
  const { dep, readProvider, chainId } = dex;
  const [invert, setInvert] = useState(false);

  const data = useAsync(
    async () => {
      if (!dex.factory || !readProvider) return null;
      const pool = await loadPool(dex, address);
      const from = dep?.startBlock || 0;
      const [swaps, mints, burns, syncs] = await Promise.all(
        ["Swap", "Mint", "Burn", "Sync"].map((n) => pool.pair.queryFilter(pool.pair.filters[n](), from))
      );
      const blocks = new Map();
      const ts = async (n) => {
        if (!blocks.has(n)) blocks.set(n, readProvider.getBlock(n).then((b) => b.timestamp));
        return blocks.get(n);
      };
      // Giá sau mỗi swap: Sync phát ngay trước Swap trong cùng giao dịch.
      const syncByTx = new Map(syncs.map((s) => [s.transactionHash, s]));
      const points = [];
      for (const s of swaps) {
        const sy = syncByTx.get(s.transactionHash);
        if (!sy) continue;
        points.push({ t: await ts(s.blockNumber), r0: sy.args[0], r1: sy.args[1] });
      }
      // Điểm đầu: giá lúc góp lần đầu.
      const firstSync = syncs[0];
      if (firstSync) points.unshift({ t: await ts(firstSync.blockNumber), r0: firstSync.args[0], r1: firstSync.args[1] });
      const events = [
        ...swaps.map((e) => ({ kind: "Swap", e })),
        ...mints.map((e) => ({ kind: "Mint", e })),
        ...burns.map((e) => ({ kind: "Burn", e })),
      ]
        .sort((x, y) => y.e.blockNumber - x.e.blockNumber || y.e.index - x.e.index)
        .slice(0, 25);
      for (const ev of events) ev.time = await ts(ev.e.blockNumber);
      return { pool, points, events };
    },
    [address, dex.factory, dep, dex.account]
  );

  const d = data.data;
  if (!d) {
    return (
      <div className="mx-auto max-w-6xl">
        <Back />
        <GlassCard className="p-10 text-center text-sm text-white/55">{data.error ? "Không đọc được pool này." : "Đang tải…"}</GlassCard>
      </div>
    );
  }
  const { pool, points, events } = d;
  const { a, b } = pool;
  const [base, quoteT] = invert ? [b, a] : [a, b];
  const chartPoints = points.map((p) => ({
    t: p.t,
    price: invert ? ratio(p.r0, a.decimals, p.r1, b.decimals) : ratio(p.r1, b.decimals, p.r0, a.decimals),
  }));
  const addrLink = explorerAddress(chainId, pool.address);
  const share = pool.userLp && pool.totalSupply > 0n ? Number((pool.userLp * 1_000_000n) / pool.totalSupply) / 1_000_000 : 0;

  return (
    <div className="mx-auto max-w-6xl">
      <Back />
      <div className="mb-5 flex flex-wrap items-center gap-4">
        <PairIcon a={a.symbol} b={b.symbol} size={36} />
        <h1 className="text-5xl">
          {a.symbol} / {b.symbol}
        </h1>
        <span className="font-mono text-xs text-white/45">
          {addrLink ? (
            <a href={addrLink} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 hover:text-white">
              {short(pool.address)} <ExternalLink size={12} />
            </a>
          ) : (
            pool.address
          )}
        </span>
      </div>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-[minmax(0,1fr)_320px]">
        <GlassCard className="page-enter p-5">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="text-2xl">Giá theo thời gian</h2>
            <button onClick={() => setInvert((v) => !v)} className="flex items-center gap-1.5 rounded-xl border border-white/12 px-3 py-1.5 text-xs font-medium transition hover:bg-white/8">
              <ArrowLeftRight size={14} strokeWidth={1.75} /> {quoteT.symbol} / {base.symbol}
            </button>
          </div>
          <PriceChart points={chartPoints} unit={`${quoteT.symbol} cho 1 ${base.symbol}`} />
        </GlassCard>

        <GlassCard className="page-enter space-y-3 p-5 text-sm">
          <Stat k={`Dự trữ ${a.symbol}`} v={fmt(pool.ra, a.decimals, 4)} />
          <Stat k={`Dự trữ ${b.symbol}`} v={fmt(pool.rb, b.decimals, 4)} />
          <Stat k={`1 ${a.symbol}`} v={`${fmtNum(ratio(pool.rb, b.decimals, pool.ra, a.decimals))} ${b.symbol}`} />
          <Stat k={`1 ${b.symbol}`} v={`${fmtNum(ratio(pool.ra, a.decimals, pool.rb, b.decimals))} ${a.symbol}`} />
          <Stat k="k = x · y" v={fmtNum(ratio(pool.ra * pool.rb, a.decimals + b.decimals, 1n, 0), 2)} />
          <Stat k="Tổng LP" v={fmt(pool.totalSupply, 18, 4)} />
          {pool.userLp != null && <Stat k="Phần của bạn" v={`${fmt(pool.userLp, 18, 4)} LP · ${pct(share, 4)}`} />}
          <a href="#/swap" className="mt-2 block rounded-xl bg-white py-2.5 text-center font-semibold text-[#05070d] transition hover:shadow-[0_0_30px_-8px_rgba(255,255,255,0.7)]">
            Swap
          </a>
          <a href="#/liquidity" className="block rounded-xl border border-white/15 py-2.5 text-center font-semibold transition hover:bg-white/8">
            Thêm thanh khoản
          </a>
        </GlassCard>
      </div>

      <GlassCard className="page-enter mt-5 overflow-x-auto p-5">
        <h2 className="mb-3 text-2xl">Sự kiện gần nhất</h2>
        <table className="w-full min-w-[560px] text-left text-sm">
          <thead className="text-xs text-white/45">
            <tr>
              <th className="py-2 font-medium">Loại</th>
              <th className="py-2 font-medium">Chi tiết</th>
              <th className="py-2 font-medium">Người nhận</th>
              <th className="py-2 text-right font-medium">Thời gian</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-white/6">
            {events.map(({ kind, e, time }) => {
              const link = explorerTx(chainId, e.transactionHash);
              let detail, to;
              if (kind === "Swap") {
                const [, i0, i1, o0, o1, rcpt] = e.args;
                detail = i0 > 0n ? `${fmt(i0, a.decimals, 4)} ${a.symbol} → ${fmt(o1, b.decimals, 4)} ${b.symbol}` : `${fmt(i1, b.decimals, 4)} ${b.symbol} → ${fmt(o0, a.decimals, 4)} ${a.symbol}`;
                to = rcpt;
              } else if (kind === "Mint") {
                detail = `+ ${fmt(e.args[1], a.decimals, 4)} ${a.symbol} + ${fmt(e.args[2], b.decimals, 4)} ${b.symbol}`;
              } else {
                detail = `− ${fmt(e.args[1], a.decimals, 4)} ${a.symbol} − ${fmt(e.args[2], b.decimals, 4)} ${b.symbol}`;
                to = e.args[3];
              }
              return (
                <tr key={`${e.transactionHash}-${e.index}`}>
                  <td className="py-2.5">
                    <span className="rounded-full border border-white/15 px-2 py-0.5 text-xs">{kind === "Swap" ? "Swap" : kind === "Mint" ? "Góp" : "Rút"}</span>
                  </td>
                  <td className="py-2.5">{detail}</td>
                  <td className="py-2.5 font-mono text-xs text-white/55">{to ? short(to) : "—"}</td>
                  <td className="py-2.5 text-right text-xs text-white/55">
                    {link ? (
                      <a href={link} target="_blank" rel="noreferrer" className="hover:text-white">
                        {timeAgo(time)}
                      </a>
                    ) : (
                      timeAgo(time)
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
        {!events.length && <p className="py-6 text-center text-sm text-white/45">Chưa có sự kiện.</p>}
      </GlassCard>
    </div>
  );
}

function Back() {
  return (
    <a href="#/pools" className="mb-4 inline-flex items-center gap-1.5 text-sm text-white/60 transition hover:text-white">
      <ArrowLeft size={16} strokeWidth={1.75} /> Tất cả pool
    </a>
  );
}

function Stat({ k, v }) {
  return (
    <div className="flex items-start justify-between gap-3">
      <span className="text-white/55">{k}</span>
      <span className="text-right font-medium">{v}</span>
    </div>
  );
}
