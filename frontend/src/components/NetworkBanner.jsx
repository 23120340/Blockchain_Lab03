import { AlertTriangle, Server } from "lucide-react";
import { useDex } from "../lib/dex-context";
import { NETWORKS } from "../lib/config";

export default function NetworkBanner() {
  const { deployments, supported, wrongNetwork, walletChainId, switchNetwork } = useDex();
  if (deployments === null) return null;
  if (!supported.length) {
    return (
      <Banner icon={Server} tone="warn">
        Chưa có địa chỉ contract nào. Chạy <code className="font-mono">npx hardhat node</code> rồi{" "}
        <code className="font-mono">npx hardhat run scripts/deploy.js --network localhost</code> trong thư mục <code className="font-mono">code/</code>, rồi tải lại trang.
      </Banner>
    );
  }
  if (wrongNetwork) {
    return (
      <Banner icon={AlertTriangle} tone="danger">
        <span>
          Ví đang ở mạng {NETWORKS[walletChainId]?.name || `chainId ${walletChainId}`}. DEX chạy trên{" "}
          {supported.map((c) => `${NETWORKS[c].name} (chainId ${c})`).join(" hoặc ")}; mọi nút ghi đang bị khóa.
        </span>
        <span className="flex flex-wrap gap-2">
          {supported.map((c) => (
            <button key={c} onClick={() => switchNetwork(c)} className="rounded-lg border border-current px-3 py-1 text-xs font-semibold transition hover:bg-white/10">
              Chuyển sang {NETWORKS[c].name}
            </button>
          ))}
        </span>
      </Banner>
    );
  }
  return null;
}

function Banner({ icon: Icon, tone, children }) {
  const c = tone === "danger" ? "text-[var(--color-danger)] border-[var(--color-danger)]/30 bg-[var(--color-danger)]/8" : "text-[var(--color-warn)] border-[var(--color-warn)]/30 bg-[var(--color-warn)]/8";
  return (
    <div className="mx-auto mt-3 max-w-6xl px-3 sm:px-6">
      <div className={`glass flex flex-col gap-3 rounded-2xl border px-4 py-3 text-sm sm:flex-row sm:items-center sm:justify-between ${c}`}>
        <span className="flex items-start gap-2">
          <Icon size={18} strokeWidth={1.75} className="mt-0.5 shrink-0" />
          <span className="flex flex-col gap-2 sm:flex-row sm:items-center">{children}</span>
        </span>
      </div>
    </div>
  );
}
