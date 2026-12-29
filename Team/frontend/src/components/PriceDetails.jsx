import { ChevronRight } from "lucide-react";
import { DEFAULTS } from "../lib/config";
import { fmt, fmtNum, pct, ratio } from "../lib/format";

// Chi tiết báo giá: tuyến, giá thực hiện, price impact (công thức I), phí LP, lượng nhận tối thiểu / đưa vào tối đa.
export default function PriceDetails({ quote, tin, tout, exactIn, limit, slippageBps }) {
  if (!quote) return null;
  const price = ratio(quote.amountOut, tout.decimals, quote.amountIn, tin.decimals);
  const tone = quote.impact >= DEFAULTS.impactDanger ? "text-[var(--color-danger)]" : quote.impact >= DEFAULTS.impactWarn ? "text-[var(--color-warn)]" : "text-white";
  const hops = quote.route.length - 1;
  return (
    <dl className="space-y-2.5 rounded-2xl border border-white/8 bg-black/20 p-4 text-sm page-enter">
      <Row k="Tuyến">
        <span className="flex flex-wrap items-center justify-end gap-1 font-medium">
          {quote.route.map((t, i) => (
            <span key={t.address} className="flex items-center gap-1">
              {i > 0 && <ChevronRight size={14} strokeWidth={1.75} className="text-white/40" />}
              {t.symbol}
            </span>
          ))}
        </span>
      </Row>
      <Row k="Giá thực hiện">
        1 {tin.symbol} = {fmtNum(price)} {tout.symbol}
      </Row>
      <Row k="Ảnh hưởng giá (không tính phí)">
        <span className={`font-semibold ${tone}`}>{quote.impact < 0.0001 ? "< 0,01%" : pct(quote.impact)}</span>
      </Row>
      <Row k="Phí cho người góp thanh khoản">
        {fmt((quote.amountIn * 3n) / 1000n, tin.decimals)} {tin.symbol} (0,30%){hops > 1 ? ` ở chặng đầu, và 0,30% ở mỗi chặng sau` : ""}
      </Row>
      <Row k={exactIn ? "Nhận tối thiểu" : "Đưa vào tối đa"}>
        <span className="font-semibold">
          {fmt(limit, exactIn ? tout.decimals : tin.decimals)} {exactIn ? tout.symbol : tin.symbol}
        </span>
      </Row>
      <Row k="Dung sai trượt giá">{(slippageBps / 100).toLocaleString("vi-VN")}%</Row>
    </dl>
  );
}

function Row({ k, children }) {
  return (
    <div className="flex items-start justify-between gap-4">
      <dt className="text-white/55">{k}</dt>
      <dd className="text-right">{children}</dd>
    </div>
  );
}
