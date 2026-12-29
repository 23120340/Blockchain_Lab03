import { useLayoutEffect, useRef, useState } from "react";
import { ArrowLeftRight, Droplets, Info, Layers, LogOut, Wallet, Waves } from "lucide-react";
import { useDex } from "../lib/dex-context";
import { short } from "../lib/format";
import WalletModal from "./WalletModal";

const LINKS = [
  { path: "/swap", label: "Swap", icon: ArrowLeftRight },
  { path: "/liquidity", label: "Thanh khoản", icon: Waves },
  { path: "/pools", label: "Pool", icon: Layers },
  { path: "/faucet", label: "Faucet", icon: Droplets },
];

export default function Navbar({ route }) {
  const { account, network, wrongNetwork, disconnect } = useDex();
  const [walletOpen, setWalletOpen] = useState(false);
  const [menu, setMenu] = useState(false);
  const active = LINKS.find((l) => route === l.path || route.startsWith(l.path + "/"))?.path;
  const refs = useRef({});
  const barRef = useRef(null);
  const [ind, setInd] = useState(null);

  // Vạch chỉ báo trượt dưới mục đang mở.
  useLayoutEffect(() => {
    const measure = () => {
      const el = refs.current[active];
      const bar = barRef.current;
      if (!el || !bar) return setInd(null);
      const a = el.getBoundingClientRect();
      const b = bar.getBoundingClientRect();
      setInd({ left: a.left - b.left + 14, width: a.width - 28 });
    };
    measure();
    window.addEventListener("resize", measure);
    return () => window.removeEventListener("resize", measure);
  }, [active]);

  return (
    <header className="sticky top-0 z-40 px-3 pt-3 sm:px-6">
      <nav className="glass-strong mx-auto flex max-w-6xl items-center gap-2 rounded-2xl px-3 py-2 sm:gap-4 sm:px-4">
        <a href="#/swap" className="flex items-center gap-2 pr-1 text-sm font-bold tracking-wide sm:pr-3">
          <svg width="26" height="26" viewBox="0 0 32 32" aria-hidden="true">
            <path d="M6 23c4-13 16-13 20 0" fill="none" stroke="#fff" strokeWidth="2.4" strokeLinecap="round" />
            <circle cx="16" cy="13" r="2.8" fill="#fff" />
          </svg>
          <span className="hidden sm:inline">DEX&nbsp;Lab03</span>
        </a>

        <div ref={barRef} className="relative hidden flex-1 items-center md:flex">
          {LINKS.map(({ path, label, icon: Icon }) => (
            <a
              key={path}
              ref={(el) => (refs.current[path] = el)}
              href={`#${path}`}
              className={`flex items-center gap-2 rounded-xl px-3.5 py-2 text-sm font-medium transition-colors duration-300 ease-in-out ${
                active === path ? "text-white" : "text-white/55 hover:text-white"
              }`}
            >
              <Icon size={17} strokeWidth={1.75} />
              {label}
            </a>
          ))}
          {ind && (
            <span
              className="absolute -bottom-[9px] h-[2px] rounded-full bg-white shadow-[0_0_12px_rgba(255,255,255,0.8)] transition-all duration-500 ease-[cubic-bezier(.45,0,.2,1)]"
              style={{ left: ind.left, width: ind.width }}
            />
          )}
        </div>
        <div className="flex-1 md:hidden" />

        <a
          href="#/about"
          className={`flex items-center gap-1.5 rounded-xl px-3 py-2 text-sm font-medium transition hover:bg-white/8 ${route === "/about" ? "text-white" : "text-white/60"}`}
        >
          <Info size={17} strokeWidth={1.75} />
          <span className="hidden sm:inline">Giới thiệu</span>
        </a>

        {network && (
          <span
            className={`hidden items-center gap-2 rounded-xl border px-3 py-2 text-xs font-medium lg:flex ${
              wrongNetwork ? "border-[var(--color-danger)]/40 text-[var(--color-danger)]" : "border-white/10 text-white/70"
            }`}
          >
            <span className={`h-1.5 w-1.5 rounded-full ${wrongNetwork ? "bg-[var(--color-danger)]" : "bg-[var(--color-accent-2)]"}`} />
            {wrongNetwork ? "Sai mạng" : network.name}
          </span>
        )}

        {account ? (
          <div className="relative">
            <button
              onClick={() => setMenu((m) => !m)}
              className="flex items-center gap-2 rounded-xl border border-white/15 bg-white/6 px-3 py-2 text-sm font-semibold transition hover:border-white/30"
            >
              <Wallet size={16} strokeWidth={1.75} />
              {short(account)}
            </button>
            {menu && (
              <div className="glass-strong page-enter absolute right-0 mt-2 w-56 rounded-2xl p-2" onMouseLeave={() => setMenu(false)}>
                <p className="break-all px-3 py-2 font-mono text-[11px] text-white/60">{account}</p>
                <button
                  onClick={() => {
                    disconnect();
                    setMenu(false);
                  }}
                  className="flex w-full items-center gap-2 rounded-xl px-3 py-2 text-sm transition hover:bg-white/8"
                >
                  <LogOut size={16} strokeWidth={1.75} /> Ngắt kết nối
                </button>
              </div>
            )}
          </div>
        ) : (
          <button
            onClick={() => setWalletOpen(true)}
            className="flex items-center gap-2 rounded-xl bg-white px-3.5 py-2 text-sm font-semibold text-[#05070d] transition-all duration-300 hover:shadow-[0_0_30px_-6px_rgba(255,255,255,0.7)]"
          >
            <Wallet size={16} strokeWidth={2} />
            <span className="hidden sm:inline">Kết nối ví</span>
          </button>
        )}
      </nav>

      {/* Điện thoại: thanh mục cố định dưới đáy màn hình. */}
      <nav className="glass-strong fixed inset-x-3 bottom-3 z-40 grid grid-cols-4 rounded-2xl p-1.5 md:hidden">
        {LINKS.map(({ path, label, icon: Icon }) => (
          <a
            key={path}
            href={`#${path}`}
            className={`flex flex-col items-center gap-1 rounded-xl py-2 text-[11px] font-medium transition-colors duration-300 ${
              active === path ? "bg-white/12 text-white" : "text-white/55"
            }`}
          >
            <Icon size={18} strokeWidth={1.75} />
            {label}
          </a>
        ))}
      </nav>
      <WalletModal open={walletOpen} onClose={() => setWalletOpen(false)} />
    </header>
  );
}
