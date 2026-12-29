import { ChevronDown } from "lucide-react";
import TokenIcon from "./TokenIcon";
import { fmt, toInput } from "../lib/format";

// Ô nhập số lượng + nút chọn token + số dư (hiện khi đã kết nối ví).
export default function TokenInput({ label, value, onChange, token, onPickToken, balance, showMax = true, readOnlyHint, dim }) {
  return (
    <div className="rounded-2xl border border-white/8 bg-black/25 p-4 transition-colors duration-300 focus-within:border-white/25">
      <div className="mb-2 flex items-center justify-between text-xs text-white/55">
        <span>{label}</span>
        {readOnlyHint && <span className="text-white/40">{readOnlyHint}</span>}
      </div>
      <div className="flex items-center gap-3">
        <input
          inputMode="decimal"
          autoComplete="off"
          placeholder="0"
          value={value}
          onChange={(e) => onChange?.(e.target.value.replace(/[^0-9.,]/g, ""))}
          className={`min-w-0 flex-1 bg-transparent text-2xl sm:text-3xl font-medium outline-none placeholder:text-white/20 ${dim ? "text-white/60" : ""}`}
          aria-label={label}
        />
        <button
          type="button"
          onClick={onPickToken}
          className="flex shrink-0 items-center gap-2 rounded-full border border-white/12 bg-white/6 py-1.5 pl-1.5 pr-3 text-sm font-semibold transition hover:border-white/30 hover:bg-white/12"
        >
          {token ? <TokenIcon symbol={token.symbol} size={26} /> : null}
          <span>{token ? token.symbol : "Chọn token"}</span>
          <ChevronDown size={16} strokeWidth={1.75} />
        </button>
      </div>
      {balance !== undefined && balance !== null && token && (
        <div className="mt-2 flex items-center justify-end gap-2 text-xs text-white/55">
          <span>Số dư: {fmt(balance, token.decimals)}</span>
          {showMax && balance > 0n && (
            <button
              type="button"
              onClick={() => onChange?.(toInput(balance, token.decimals, token.decimals))}
              className="rounded-md px-1.5 py-0.5 font-semibold text-[var(--color-accent)] transition hover:bg-white/10"
            >
              Tối đa
            </button>
          )}
        </div>
      )}
    </div>
  );
}
