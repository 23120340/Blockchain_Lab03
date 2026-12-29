import { useMemo, useState } from "react";
import { fmtNum } from "../lib/format";

// Mở rộng E6: biểu đồ giá theo thời gian dựng từ event Swap (giá sau mỗi swap lấy từ Sync cùng giao dịch).
export default function PriceChart({ points, unit }) {
  const [hover, setHover] = useState(null);
  const W = 640, H = 220, P = { l: 8, r: 8, t: 16, b: 24 };
  const geo = useMemo(() => {
    if (points.length < 2) return null;
    const xs = points.map((p) => p.t);
    const ys = points.map((p) => p.price);
    const [x0, x1] = [Math.min(...xs), Math.max(...xs)];
    let [y0, y1] = [Math.min(...ys), Math.max(...ys)];
    if (y0 === y1) [y0, y1] = [y0 * 0.98, y1 * 1.02];
    const pad = (y1 - y0) * 0.12;
    y0 -= pad;
    y1 += pad;
    const sx = (t) => P.l + ((t - x0) / Math.max(1, x1 - x0)) * (W - P.l - P.r);
    const sy = (v) => P.t + (1 - (v - y0) / (y1 - y0)) * (H - P.t - P.b);
    // Đường bậc thang: giá giữ nguyên tới swap kế tiếp.
    let d = `M${sx(points[0].t)},${sy(points[0].price)}`;
    for (let i = 1; i < points.length; i++) d += ` H${sx(points[i].t)} V${sy(points[i].price)}`;
    return { d, sx, sy, y0, y1 };
  }, [points]);

  if (!geo) {
    return <p className="py-10 text-center text-sm text-white/45">Cần ít nhất hai swap để vẽ biểu đồ giá.</p>;
  }
  const area = `${geo.d} V${H - P.b} H${geo.sx(points[0].t)} Z`;
  const h = hover != null ? points[hover] : points.at(-1);
  return (
    <div>
      <div className="mb-2 flex items-baseline justify-between">
        <p className="text-2xl font-semibold">
          {fmtNum(h.price, 6)} <span className="text-sm font-normal text-white/50">{unit}</span>
        </p>
        <p className="text-xs text-white/45">{new Date(h.t * 1000).toLocaleString("vi-VN")}</p>
      </div>
      <svg
        viewBox={`0 0 ${W} ${H}`}
        className="h-auto w-full touch-none select-none"
        role="img"
        aria-label={`Biểu đồ giá theo thời gian, ${points.length} điểm`}
        onPointerLeave={() => setHover(null)}
        onPointerMove={(e) => {
          const r = e.currentTarget.getBoundingClientRect();
          const x = ((e.clientX - r.left) / r.width) * W;
          let best = 0;
          points.forEach((p, i) => {
            if (Math.abs(geo.sx(p.t) - x) < Math.abs(geo.sx(points[best].t) - x)) best = i;
          });
          setHover(best);
        }}
      >
        <defs>
          <linearGradient id="pc-fill" x1="0" x2="0" y1="0" y2="1">
            <stop offset="0%" stopColor="#ffffff" stopOpacity="0.18" />
            <stop offset="100%" stopColor="#ffffff" stopOpacity="0" />
          </linearGradient>
        </defs>
        <path d={area} fill="url(#pc-fill)" />
        <path d={geo.d} fill="none" stroke="#fff" strokeWidth="2" strokeLinejoin="round" />
        {hover != null && (
          <>
            <line x1={geo.sx(h.t)} x2={geo.sx(h.t)} y1={P.t} y2={H - P.b} stroke="rgba(255,255,255,0.3)" strokeDasharray="3 4" />
            <circle cx={geo.sx(h.t)} cy={geo.sy(h.price)} r="4.5" fill="#05070d" stroke="#fff" strokeWidth="2" />
          </>
        )}
        <text x={P.l} y={H - 6} fill="rgba(255,255,255,0.45)" fontSize="11">
          {new Date(points[0].t * 1000).toLocaleTimeString("vi-VN")}
        </text>
        <text x={W - P.r} y={H - 6} fill="rgba(255,255,255,0.45)" fontSize="11" textAnchor="end">
          {new Date(points.at(-1).t * 1000).toLocaleTimeString("vi-VN")}
        </text>
      </svg>
    </div>
  );
}
