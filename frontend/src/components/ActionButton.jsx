import { Loader2 } from "lucide-react";

// Nút chính: nhãn và trạng thái do màn gọi tính theo bảng trạng thái trong đặc tả.
// variant: primary | danger | muted
export default function ActionButton({ label, onClick, disabled, busy, variant = "primary" }) {
  const styles = {
    primary: "bg-white text-[#05070d] hover:shadow-[0_0_40px_-8px_rgba(255,255,255,0.6)] hover:-translate-y-0.5",
    danger: "bg-[var(--color-danger)] text-[#2a0a0a] hover:shadow-[0_0_40px_-8px_rgba(252,165,165,0.7)] hover:-translate-y-0.5",
    muted: "bg-white/8 text-white/45",
  };
  const v = disabled && !busy ? "muted" : variant;
  return (
    <button
      type="button"
      data-action="primary"
      onClick={onClick}
      disabled={disabled || busy}
      className={`flex w-full items-center justify-center gap-2 rounded-2xl px-5 py-4 text-base font-semibold transition-all duration-300 ease-in-out active:translate-y-0 disabled:cursor-not-allowed ${styles[v]} ${busy ? "bg-white/15 text-white" : ""}`}
    >
      {busy && <Loader2 size={18} className="animate-spin" strokeWidth={2} />}
      {label}
    </button>
  );
}
