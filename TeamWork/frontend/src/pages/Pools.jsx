import GlassCard from "../components/GlassCard";
import PoolRow from "../components/PoolRow";
import { usePools } from "../lib/pools";
import { useReveal } from "../lib/hooks";

export default function Pools() {
  const pools = usePools();
  const list = pools.data || [];
  useReveal(list.length);
  return (
    <div className="mx-auto max-w-6xl">
      <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
        <h1 className="text-5xl">Pool</h1>
        <p className="text-sm text-white/55">
          {list.length} pool · giá tính theo tỉ lệ dự trữ, không quy đổi USD vì hệ thống không có nguồn giá ngoài
        </p>
      </div>
      <div className="mb-2 hidden grid-cols-[1.3fr_1.4fr_1.6fr_1fr_0.8fr_auto] gap-4 px-4 text-xs font-medium text-white/45 md:grid">
        <span>Cặp</span>
        <span>Dự trữ</span>
        <span>Giá</span>
        <span>Tổng LP</span>
        <span>Phần của bạn</span>
        <span className="w-[18px]" />
      </div>
      <div className="space-y-3">
        {list.map((p, i) => (
          <PoolRow key={p.address} pool={p} style={{ "--d": `${i * 70}ms` }} />
        ))}
      </div>
      {!list.length && (
        <GlassCard className="p-10 text-center text-sm text-white/55">{pools.loading ? "Đang tải…" : pools.error ? "Không đọc được Factory." : "Chưa có pool nào."}</GlassCard>
      )}
    </div>
  );
}
