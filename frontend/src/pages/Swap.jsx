import { useEffect, useMemo, useState } from "react";
import { ArrowDownUp, History, Settings2 } from "lucide-react";
import GlassCard from "../components/GlassCard";
import TokenInput from "../components/TokenInput";
import TokenSelectModal from "../components/TokenSelectModal";
import SwapSettings from "../components/SwapSettings";
import PriceDetails from "../components/PriceDetails";
import ActionButton from "../components/ActionButton";
import Modal from "../components/Modal";
import WalletModal from "../components/WalletModal";
import { useDex } from "../lib/dex-context";
import { useAsync, useDebounced } from "../lib/hooks";
import { DEFAULTS, explorerTx } from "../lib/config";
import { applySlippageDown, applySlippageUp, bestQuote } from "../lib/dex";
import { fmt, parseAmount, pct, timeAgo, toInput } from "../lib/format";
import { approveExact, deadlineFrom } from "../lib/tx";
import { tokenInfo } from "../lib/pools";

const loadPref = (k, d) => {
  const v = Number(localStorage.getItem(k));
  return Number.isFinite(v) && v > 0 ? v : d;
};

export default function Swap() {
  const dex = useDex();
  const { tokens, router, factory, pairCache, account, wrongNetwork, supported, switchNetwork, makeToken, runTx, pending, dep, readProvider } = dex;

  const [tinAddr, setTinAddr] = useState(null);
  const [toutAddr, setToutAddr] = useState(null);
  const [text, setText] = useState("");
  const [side, setSide] = useState("in"); // ô người dùng đang nhập: "in" = exact-in, "out" = exact-out
  const [picker, setPicker] = useState(null);
  const [showSettings, setShowSettings] = useState(false);
  const [slippageBps, setSlippageBps] = useState(() => loadPref("dex.slippageBps", DEFAULTS.slippageBps));
  const [deadlineMin, setDeadlineMin] = useState(() => loadPref("dex.deadlineMin", DEFAULTS.deadlineMinutes));
  const [confirmHigh, setConfirmHigh] = useState(false);
  const [walletOpen, setWalletOpen] = useState(false);

  useEffect(() => localStorage.setItem("dex.slippageBps", String(slippageBps)), [slippageBps]);
  useEffect(() => localStorage.setItem("dex.deadlineMin", String(deadlineMin)), [deadlineMin]);

  // Mặc định TKA → TKB khi danh sách token đã tải.
  useEffect(() => {
    if (tokens.length >= 2 && (!tokens.some((t) => t.address === tinAddr) || !tokens.some((t) => t.address === toutAddr))) {
      setTinAddr(tokens[0].address);
      setToutAddr(tokens[1].address);
    }
  }, [tokens, tinAddr, toutAddr]);
  const tin = tokens.find((t) => t.address === tinAddr);
  const tout = tokens.find((t) => t.address === toutAddr);
  const exactIn = side === "in";

  const debounced = useDebounced(text, DEFAULTS.quoteDebounceMs);
  const typed = tin && tout ? parseAmount(debounced, exactIn ? tin.decimals : tout.decimals) : null;
  const live = tin && tout ? parseAmount(text, exactIn ? tin.decimals : tout.decimals) : null;
  const stale = text !== debounced;

  const q = useAsync(
    async () => {
      if (!router || !tin || !tout || !typed || typed === 0n) return null;
      return bestQuote({ router, factory, pairCache, tokens, tin, tout, amount: typed, exactIn });
    },
    [router, tin?.address, tout?.address, typed?.toString(), exactIn, tokens]
  );
  const quote = q.data && !q.data.empty ? q.data : null;

  const bal = useAsync(
    async () => {
      if (!account || !tin || !tout || !router) return null;
      const [bin, bout, allowance] = await Promise.all([
        makeToken(tin.address).balanceOf(account),
        makeToken(tout.address).balanceOf(account),
        makeToken(tin.address).allowance(account, await router.getAddress()),
      ]);
      return { bin, bout, allowance };
    },
    [account, tin?.address, tout?.address, router]
  );

  const limit = quote ? (exactIn ? applySlippageDown(quote.amountOut, slippageBps) : applySlippageUp(quote.amountIn, slippageBps)) : null;
  const spendMax = quote ? (exactIn ? quote.amountIn : limit) : null;

  const otherText = quote && !stale ? toInput(exactIn ? quote.amountOut : quote.amountIn, exactIn ? tout.decimals : tin.decimals) : "";

  const flip = () => {
    setTinAddr(toutAddr);
    setToutAddr(tinAddr);
    setSide(exactIn ? "out" : "in");
  };
  const onPick = (t) => {
    if (picker === "in") {
      if (t.address === toutAddr) setToutAddr(tinAddr);
      setTinAddr(t.address);
    } else {
      if (t.address === tinAddr) setTinAddr(toutAddr);
      setToutAddr(t.address);
    }
  };

  const doSwap = async () => {
    const signerRouter = (s) => router.connect(s);
    const deadline = await deadlineFrom(readProvider, deadlineMin);
    const title = `Swap ${fmt(quote.amountIn, tin.decimals)} ${tin.symbol} → ${tout.symbol}`;
    const rc = await runTx(title, (s) =>
      exactIn
        ? signerRouter(s).swapExactTokensForTokens(quote.amountIn, limit, quote.path, account, deadline)
        : signerRouter(s).swapTokensForExactTokens(quote.amountOut, limit, quote.path, account, deadline)
    );
    if (rc) setText("");
  };

  // Bảng trạng thái nút chính (đặc tả mục "Màn Swap").
  let btn;
  if (!account) btn = { label: "Kết nối ví", onClick: () => setWalletOpen(true) };
  else if (wrongNetwork) btn = { label: "Chuyển mạng", onClick: () => switchNetwork(supported[0]) };
  else if (pending) btn = { label: "Đang xác nhận…", busy: true };
  else if (!live || live === 0n) btn = { label: "Nhập số lượng", disabled: true };
  else if (stale || !q.current) btn = { label: "Đang báo giá…", disabled: true };
  else if (q.data?.empty) btn = { label: q.data.hasRoute ? "Pool không đủ thanh khoản" : "Chưa có pool cho cặp này", disabled: true };
  else if (!quote) btn = { label: "Đang báo giá…", disabled: true };
  else if (!bal.data || !bal.current) btn = { label: "Đang tải số dư…", disabled: true };
  else if (bal.data.bin < quote.amountIn) btn = { label: `Không đủ ${tin.symbol}`, disabled: true };
  else if (bal.data && bal.data.allowance < spendMax)
    btn = { label: `Cho phép dùng ${tin.symbol}`, onClick: () => approveExact(dex, tin.address, dep.contracts.DexRouter, bal.data.allowance, spendMax, tin.symbol) };
  else if (quote.impact >= DEFAULTS.impactDanger) btn = { label: "Swap dù ảnh hưởng giá cao", variant: "danger", onClick: () => setConfirmHigh(true) };
  else btn = { label: "Swap", onClick: doSwap };

  return (
    <div className="mx-auto grid max-w-5xl grid-cols-1 gap-6 lg:grid-cols-[minmax(0,460px)_minmax(0,1fr)] lg:items-start">
      <GlassCard className="page-enter p-4 sm:p-5">
        <div className="mb-3 flex items-center justify-between px-1">
          <h1 className="text-4xl">Swap</h1>
          <button
            onClick={() => setShowSettings((v) => !v)}
            className={`flex items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-medium transition hover:bg-white/10 ${showSettings ? "bg-white/10" : "text-white/70"}`}
            aria-expanded={showSettings}
          >
            <Settings2 size={16} strokeWidth={1.75} />
            {(slippageBps / 100).toLocaleString("vi-VN")}% · {deadlineMin} phút
          </button>
        </div>
        {showSettings && (
          <div className="mb-3">
            <SwapSettings slippageBps={slippageBps} setSlippageBps={setSlippageBps} deadlineMin={deadlineMin} setDeadlineMin={setDeadlineMin} />
          </div>
        )}

        <TokenInput
          label="Bạn trả"
          value={exactIn ? text : otherText}
          dim={!exactIn}
          onChange={(v) => {
            setSide("in");
            setText(v);
          }}
          token={tin}
          onPickToken={() => setPicker("in")}
          balance={bal.data?.bin}
          readOnlyHint={!exactIn && quote ? "ước tính" : null}
        />
        <div className="relative z-10 -my-3 flex justify-center">
          <button
            onClick={flip}
            className="rounded-xl border-4 border-[#0b0e17] bg-[#151a27] p-2 text-white/80 transition-all duration-300 hover:rotate-180 hover:text-white"
            aria-label="Đảo chiều"
          >
            <ArrowDownUp size={18} strokeWidth={1.75} />
          </button>
        </div>
        <TokenInput
          label="Bạn nhận"
          value={exactIn ? otherText : text}
          dim={exactIn}
          onChange={(v) => {
            setSide("out");
            setText(v);
          }}
          token={tout}
          onPickToken={() => setPicker("out")}
          balance={bal.data?.bout}
          showMax={false}
          readOnlyHint={exactIn && quote ? "ước tính" : null}
        />

        <div className="mt-3 space-y-3">
          {quote && !stale && (
            <PriceDetails quote={quote} tin={tin} tout={tout} exactIn={exactIn} limit={limit} slippageBps={slippageBps} />
          )}
          {quote && !stale && quote.impact >= DEFAULTS.impactWarn && (
            <p
              className={`rounded-xl border px-3 py-2 text-sm ${
                quote.impact >= DEFAULTS.impactDanger
                  ? "border-[var(--color-danger)]/35 text-[var(--color-danger)]"
                  : "border-[var(--color-warn)]/35 text-[var(--color-warn)]"
              }`}
            >
              Lệnh này đẩy giá {pct(quote.impact)} so với giá giao ngay. Hãy cân nhắc chia nhỏ lệnh.
            </p>
          )}
          <ActionButton {...btn} />
        </div>
      </GlassCard>

      <SwapHistory />

      <TokenSelectModal
        open={!!picker}
        onClose={() => setPicker(null)}
        onSelect={onPick}
        exclude={null}
      />
      <WalletModal open={walletOpen} onClose={() => setWalletOpen(false)} />
      <Modal open={confirmHigh} onClose={() => setConfirmHigh(false)} title="Ảnh hưởng giá cao">
        {quote && (
          <div className="space-y-4 text-sm">
            <p className="text-white/80">
              Lệnh này làm giá dịch chuyển <b className="text-[var(--color-danger)]">{pct(quote.impact)}</b>. Bạn sẽ nhận ít hơn đáng kể so với giá giao ngay.
            </p>
            <div className="flex gap-2">
              <button onClick={() => setConfirmHigh(false)} className="flex-1 rounded-xl border border-white/15 py-3 font-semibold transition hover:bg-white/8">
                Hủy
              </button>
              <button
                onClick={() => {
                  setConfirmHigh(false);
                  doSwap();
                }}
                className="flex-1 rounded-xl bg-[var(--color-danger)] py-3 font-semibold text-[#2a0a0a] transition hover:brightness-110"
              >
                Vẫn swap
              </button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}

/** Lịch sử swap của người dùng: lọc theo trường `to` của event Swap (sender luôn là Router). */
function SwapHistory() {
  const dex = useDex();
  const { account, factory, dep, readProvider, chainId } = dex;
  const h = useAsync(
    async () => {
      if (!account || !factory || !dep) return [];
      const n = Number(await factory.allPairsLength());
      const pairs = await Promise.all([...Array(n).keys()].map((i) => factory.allPairs(i)));
      const meta = new Map(); // địa chỉ Pair → [token0, token1]
      const metaOf = async (addr) => {
        const k = addr.toLowerCase();
        if (!meta.has(k)) {
          const p = dex.makePair(addr);
          const [t0, t1] = await Promise.all([p.token0(), p.token1()]);
          meta.set(k, await Promise.all([tokenInfo(dex, t0), tokenInfo(dex, t1)]));
        }
        return meta.get(k);
      };
      // Chặng cuối của mỗi swap gửi token cho người dùng: lọc Swap theo `to` = tài khoản.
      const finals = [];
      for (const addr of pairs) {
        const pair = dex.makePair(addr);
        const evs = await pair.queryFilter(pair.filters.Swap(null, null, null, null, null, account), dep.startBlock || 0);
        finals.push(...evs);
      }
      const latest = finals.sort((x, y) => y.blockNumber - x.blockNumber || y.index - x.index).slice(0, 8);
      const iface = dex.makePair(pairs[0] || dep.contracts.DexFactory).interface;
      return Promise.all(
        latest.map(async (e) => {
          // Chặng đầu (cùng giao dịch) cho biết token và lượng người dùng đưa vào.
          const rc = await readProvider.getTransactionReceipt(e.transactionHash);
          const swaps = rc.logs
            .filter((l) => pairs.some((p) => p.toLowerCase() === l.address.toLowerCase()))
            .map((l) => ({ l, p: (() => { try { return iface.parseLog(l); } catch { return null; } })() }))
            .filter((x) => x.p?.name === "Swap");
          const first = swaps[0];
          const [fa, fb] = await metaOf(first.l.address);
          const [la, lb] = await metaOf(e.address);
          const [, a0in, a1in] = first.p.args;
          const [, , , a0out, a1out] = e.args;
          const block = await readProvider.getBlock(e.blockNumber);
          return {
            key: `${e.transactionHash}-${e.index}`,
            tx: e.transactionHash,
            tin: a0in > 0n ? fa : fb,
            ain: a0in > 0n ? a0in : a1in,
            tout: a0out > 0n ? la : lb,
            aout: a0out > 0n ? a0out : a1out,
            hops: swaps.length,
            time: block?.timestamp,
            block: e.blockNumber,
          };
        })
      );
    },
    [account, factory, dep]
  );
  if (!account) return null;
  return (
    <GlassCard className="page-enter p-5">
      <p className="mb-3 flex items-center gap-2 text-sm font-semibold text-white/80">
        <History size={16} strokeWidth={1.75} /> Swap gần đây của bạn
      </p>
      {h.error && <p className="text-sm text-white/50">Không tải được lịch sử.</p>}
      {!h.error && !h.data?.length && <p className="text-sm text-white/45">{h.loading ? "Đang tải…" : "Chưa có swap nào."}</p>}
      <ul className="divide-y divide-white/6">
        {h.data?.map((r) => {
          const link = explorerTx(chainId, r.tx);
          return (
            <li key={r.key} className="flex items-center justify-between gap-3 py-2.5 text-sm">
              <span>
                {fmt(r.ain, r.tin.decimals, 4)} {r.tin.symbol} <span className="text-white/40">→</span> <b>{fmt(r.aout, r.tout.decimals, 4)}</b> {r.tout.symbol}
                {r.hops > 1 && <span className="ml-1 text-xs text-white/40">({r.hops} chặng)</span>}
              </span>
              <span className="text-right text-xs text-white/45">
                {r.time ? timeAgo(r.time) : `khối ${r.block}`}
                {link && (
                  <a className="ml-2 text-[var(--color-accent)] hover:underline" href={link} target="_blank" rel="noreferrer">
                    tx
                  </a>
                )}
              </span>
            </li>
          );
        })}
      </ul>
    </GlassCard>
  );
}
