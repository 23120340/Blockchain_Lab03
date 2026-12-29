import { AlertTriangle } from "lucide-react";
import { DEFAULTS } from "../lib/config";

// Dung sai trượt giá (0,1% / 0,5% / 1% hoặc tự nhập) và hạn chót giao dịch.
export default function SwapSettings({ slippageBps, setSlippageBps, deadlineMin, setDeadlineMin }) {
  const custom = !DEFAULTS.slippagePresets.includes(slippageBps);
  const high = slippageBps > DEFAULTS.slippageWarnBps;
  return (
    <div className="space-y-4 rounded-2xl border border-white/10 bg-black/30 p-4 page-enter">
      <div>
        <p className="mb-2 text-xs font-medium text-white/60">Dung sai trượt giá</p>
        <div className="flex flex-wrap items-center gap-2">
          {DEFAULTS.slippagePresets.map((b) => (
            <button
              key={b}
              onClick={() => setSlippageBps(b)}
              className={`rounded-xl px-3 py-1.5 text-sm font-semibold transition ${slippageBps === b ? "bg-white text-[#05070d]" : "bg-white/8 text-white/75 hover:bg-white/14"}`}
            >
              {(b / 100).toLocaleString("vi-VN")}%
            </button>
          ))}
          <label className={`flex items-center rounded-xl border px-3 py-1.5 text-sm ${custom ? "border-white/50" : "border-white/10"}`}>
            <input
              inputMode="decimal"
              placeholder="Tự nhập"
              defaultValue={custom ? String(slippageBps / 100) : ""}
              onChange={(e) => {
                const v = Number(e.target.value.replace(",", "."));
                if (Number.isFinite(v) && v > 0 && v < 50) setSlippageBps(Math.round(v * 100));
              }}
              className="w-16 bg-transparent outline-none placeholder:text-white/35"
            />
            %
          </label>
        </div>
        {high && (
          <p className="mt-2 flex items-center gap-1.5 text-xs text-[var(--color-warn)]">
            <AlertTriangle size={14} strokeWidth={1.75} /> Dung sai trên 5%: giao dịch dễ bị kẹp (sandwich) và bạn có thể nhận ít hơn nhiều.
          </p>
        )}
        {slippageBps < 10 && <p className="mt-2 text-xs text-white/55">Dung sai quá thấp: giao dịch dễ thất bại khi giá biến động.</p>}
      </div>
      <div>
        <p className="mb-2 text-xs font-medium text-white/60">Hạn chót giao dịch</p>
        <label className="flex w-fit items-center gap-2 rounded-xl border border-white/10 px-3 py-1.5 text-sm">
          <input
            type="number"
            min={1}
            max={180}
            value={deadlineMin}
            onChange={(e) => setDeadlineMin(Math.max(1, Math.min(180, Number(e.target.value) || DEFAULTS.deadlineMinutes)))}
            className="w-12 bg-transparent outline-none"
          />
          phút
        </label>
      </div>
    </div>
  );
}
