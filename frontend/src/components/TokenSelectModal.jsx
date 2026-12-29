import { useEffect, useMemo, useState } from "react";
import { isAddress, getAddress } from "ethers";
import { AlertTriangle, Search } from "lucide-react";
import Modal from "./Modal";
import TokenIcon from "./TokenIcon";
import { useDex } from "../lib/dex-context";
import { fmt, short } from "../lib/format";

// Chọn token từ danh sách mặc định (chỉ token của nhóm), hoặc nhập theo địa chỉ kèm cảnh báo token giả.
export default function TokenSelectModal({ open, onClose, onSelect, exclude }) {
  const { tokens, makeToken, account, importToken, refreshKey } = useDex();
  const [q, setQ] = useState("");
  const [balances, setBalances] = useState({});
  const [found, setFound] = useState(null);
  const [lookupErr, setLookupErr] = useState("");

  useEffect(() => {
    if (!open || !account) return;
    let live = true;
    Promise.all(tokens.map((t) => makeToken(t.address).balanceOf(account).catch(() => null))).then((bs) => {
      if (live) setBalances(Object.fromEntries(tokens.map((t, i) => [t.address, bs[i]])));
    });
    return () => {
      live = false;
    };
  }, [open, account, tokens, makeToken, refreshKey]);

  useEffect(() => {
    setFound(null);
    setLookupErr("");
    const v = q.trim();
    if (!isAddress(v) || tokens.some((t) => t.address.toLowerCase() === v.toLowerCase())) return;
    let live = true;
    const c = makeToken(v);
    Promise.all([c.name(), c.symbol(), c.decimals()])
      .then(([name, symbol, decimals]) => live && setFound({ address: getAddress(v), name, symbol, decimals: Number(decimals) }))
      .catch(() => live && setLookupErr("Địa chỉ này không phải token ERC-20 trên mạng hiện tại."));
    return () => {
      live = false;
    };
  }, [q, tokens, makeToken]);

  const list = useMemo(() => {
    const s = q.trim().toLowerCase();
    return tokens.filter((t) => !s || t.symbol.toLowerCase().includes(s) || t.name.toLowerCase().includes(s) || t.address.toLowerCase() === s);
  }, [q, tokens]);

  const pick = (t) => {
    onSelect(t);
    setQ("");
    onClose();
  };

  return (
    <Modal open={open} onClose={onClose} title="Chọn token">
      <label className="flex items-center gap-2 rounded-2xl border border-white/10 bg-black/30 px-3 py-2.5 focus-within:border-white/30">
        <Search size={16} strokeWidth={1.75} className="text-white/50" />
        <input
          autoFocus
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Tìm theo tên, ký hiệu, hoặc dán địa chỉ"
          className="w-full bg-transparent text-sm outline-none placeholder:text-white/35"
        />
      </label>
      <ul className="mt-3 space-y-1">
        {list.map((t) => {
          const disabled = exclude && t.address.toLowerCase() === exclude.toLowerCase();
          return (
            <li key={t.address}>
              <button
                disabled={disabled}
                onClick={() => pick(t)}
                className="flex w-full items-center gap-3 rounded-2xl px-3 py-2.5 text-left transition hover:bg-white/8 disabled:opacity-35"
              >
                <TokenIcon symbol={t.symbol} size={34} />
                <span className="min-w-0 flex-1">
                  <span className="flex items-center gap-2 font-semibold">
                    {t.symbol}
                    {!t.official && (
                      <span className="rounded-full border border-[var(--color-warn)]/40 px-2 py-0.5 text-[10px] font-medium text-[var(--color-warn)]">tự nhập</span>
                    )}
                  </span>
                  <span className="block truncate text-xs text-white/50">
                    {t.name} · {short(t.address)}
                  </span>
                </span>
                {account && <span className="text-sm text-white/70">{balances[t.address] != null ? fmt(balances[t.address], t.decimals, 4) : ""}</span>}
              </button>
            </li>
          );
        })}
        {!list.length && !found && !lookupErr && <li className="px-3 py-6 text-center text-sm text-white/45">Không có token khớp.</li>}
      </ul>
      {lookupErr && <p className="mt-3 text-sm text-[var(--color-danger)]">{lookupErr}</p>}
      {found && (
        <div className="mt-3 rounded-2xl border border-[var(--color-warn)]/35 bg-[var(--color-warn)]/8 p-4">
          <p className="flex items-center gap-2 font-semibold text-[var(--color-warn)]">
            <AlertTriangle size={18} strokeWidth={1.75} /> Token không có trong danh sách mặc định
          </p>
          <p className="mt-2 text-sm text-white/75">
            Ai cũng tạo được token trùng tên với token thật. Chỉ nhập khi bạn chắc địa chỉ{" "}
            <span className="font-mono text-xs">{found.address}</span> là đúng.
          </p>
          <p className="mt-2 text-sm">
            {found.symbol} · {found.name} · {found.decimals} số thập phân
          </p>
          <button
            onClick={() => {
              importToken(found);
              pick({ ...found, official: false });
            }}
            className="mt-3 w-full rounded-xl border border-[var(--color-warn)]/50 py-2.5 text-sm font-semibold text-[var(--color-warn)] transition hover:bg-[var(--color-warn)]/12"
          >
            Tôi hiểu rủi ro, nhập token này
          </button>
        </div>
      )}
    </Modal>
  );
}
