import { CheckCircle2, ExternalLink, Loader2, X, XCircle } from "lucide-react";
import { useDex } from "../lib/dex-context";

export default function TxToast() {
  const { toasts, dismissToast } = useDex();
  return (
    <div className="pointer-events-none fixed bottom-24 right-3 z-50 flex w-[min(380px,calc(100vw-24px))] flex-col gap-2 md:bottom-5 md:right-5" aria-live="polite">
      {toasts.map((t) => {
        const Icon = t.kind === "pending" ? Loader2 : t.kind === "success" ? CheckCircle2 : XCircle;
        const color = t.kind === "error" ? "text-[var(--color-danger)]" : t.kind === "success" ? "text-[var(--color-accent-2)]" : "text-white";
        return (
          <div key={t.id} className="glass-strong page-enter pointer-events-auto flex gap-3 rounded-2xl p-4 shadow-2xl">
            <Icon size={20} strokeWidth={1.75} className={`mt-0.5 shrink-0 ${color} ${t.kind === "pending" ? "animate-spin" : ""}`} />
            <div className="min-w-0 flex-1">
              <p className="text-sm font-semibold">{t.title}</p>
              {t.body && <p className="mt-0.5 text-sm text-white/70">{t.body}</p>}
              {t.link && (
                <a href={t.link} target="_blank" rel="noreferrer" className="mt-1 inline-flex items-center gap-1 text-xs text-[var(--color-accent)] hover:underline">
                  Xem trên Etherscan <ExternalLink size={12} strokeWidth={1.75} />
                </a>
              )}
              {!t.link && t.hash && <p className="mt-1 truncate font-mono text-[11px] text-white/40">{t.hash}</p>}
            </div>
            <button onClick={() => dismissToast(t.id)} className="self-start rounded-full p-1 text-white/45 transition hover:bg-white/10 hover:text-white" aria-label="Đóng thông báo">
              <X size={14} strokeWidth={1.75} />
            </button>
          </div>
        );
      })}
    </div>
  );
}
