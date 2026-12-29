import { useEffect, useState } from "react";
import { AlertTriangle, Plus } from "lucide-react";
import GlassCard from "../components/GlassCard";
import TokenInput from "../components/TokenInput";
import TokenSelectModal from "../components/TokenSelectModal";
import ActionButton from "../components/ActionButton";
import PositionCard from "../components/PositionCard";
import Modal from "../components/Modal";
import WalletModal from "../components/WalletModal";
import { useDex } from "../lib/dex-context";
import { useAsync, useDebounced, useReveal } from "../lib/hooks";
import { DEFAULTS } from "../lib/config";
import { applySlippageDown, lpToMint } from "../lib/dex";
import { fmt, fmtNum, parseAmount, pct, ratio, toInput } from "../lib/format";
import { approveExact, deadlineFrom } from "../lib/tx";
import { usePools } from "../lib/pools";

const slippage = () => Number(localStorage.getItem("dex.slippageBps")) || DEFAULTS.slippageBps;
const deadlineMin = () => Number(localStorage.getItem("dex.deadlineMin")) || DEFAULTS.deadlineMinutes;

export default function Liquidity() {
  const [tab, setTab] = useState("add");
  return (
    <div className="mx-auto max-w-5xl">
      <div className="mb-5 flex flex-wrap items-end justify-between gap-4">
        <h1 className="text-5xl">Thanh khoản</h1>
        <div className="glass flex rounded-2xl p-1 text-sm">
          {[
            ["add", "Thêm thanh khoản"],
            ["mine", "Vị thế của tôi"],
          ].map(([k, label]) => (
            <button
              key={k}
              onClick={() => setTab(k)}
              className={`rounded-xl px-4 py-2 font-semibold transition-all duration-300 ${tab === k ? "bg-white text-[#05070d]" : "text-white/65 hover:text-white"}`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>
      {tab === "add" ? <AddLiquidity /> : <Positions />}
    </div>
  );
}

function AddLiquidity() {
  const dex = useDex();
  const { tokens, router, pairCache, account, wrongNetwork, supported, switchNetwork, makeToken, runTx, pending, dep, readProvider } = dex;
  const [aAddr, setAAddr] = useState(null);
  const [bAddr, setBAddr] = useState(null);
  const [textA, setTextA] = useState("");
  const [textB, setTextB] = useState("");
  const [edited, setEdited] = useState("A");
  const [picker, setPicker] = useState(null);
  const [walletOpen, setWalletOpen] = useState(false);

  useEffect(() => {
    if (tokens.length >= 2 && (!tokens.some((t) => t.address === aAddr) || !tokens.some((t) => t.address === bAddr))) {
      setAAddr(tokens[0].address);
      setBAddr(tokens[1].address);
    }
  }, [tokens, aAddr, bAddr]);
  const A = tokens.find((t) => t.address === aAddr);
  const B = tokens.find((t) => t.address === bAddr);

  // Trạng thái pool theo thứ tự (A, B).
  const pool = useAsync(
    async () => {
      if (!A || !B || !pairCache) return null;
      const p = await pairCache.get(A.address, B.address);
      if (!p) return { exists: false, rA: 0n, rB: 0n, T: 0n, userLp: 0n };
      const [[r0, r1], T, userLp] = await Promise.all([p.contract.getReserves(), p.contract.totalSupply(), account ? p.contract.balanceOf(account) : 0n]);
      const aIs0 = p.token0.toLowerCase() === A.address.toLowerCase();
      return { exists: true, address: p.address, rA: aIs0 ? r0 : r1, rB: aIs0 ? r1 : r0, T, userLp };
    },
    [A?.address, B?.address, pairCache, account]
  );
  const info = pool.data;
  const empty = !info || (info.rA === 0n && info.rB === 0n);

  // Pool đã có: nhập một bên, bên kia tính bằng Router.quote.
  const dA = useDebounced(textA, 250);
  const dB = useDebounced(textB, 250);
  const quoted = useAsync(
    async () => {
      if (!router || !info || empty) return null;
      if (edited === "A") {
        const a = parseAmount(dA, A.decimals);
        return a ? { side: "B", value: await router.quote(a, info.rA, info.rB) } : null;
      }
      const b = parseAmount(dB, B.decimals);
      return b ? { side: "A", value: await router.quote(b, info.rB, info.rA) } : null;
    },
    [router, info, empty, edited, dA, dB, A?.address, B?.address]
  );
  useEffect(() => {
    if (empty || !quoted.data) return;
    if (quoted.data.side === "B") setTextB(toInput(quoted.data.value, B.decimals, B.decimals));
    else setTextA(toInput(quoted.data.value, A.decimals, A.decimals));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [quoted.data]);

  const amtA = A ? parseAmount(textA, A.decimals) : null;
  const amtB = B ? parseAmount(textB, B.decimals) : null;
  const lp = info && amtA && amtB ? lpToMint(amtA, amtB, info.rA, info.rB, info.T) : 0n;
  const shareAfter = info && lp > 0n ? Number(((info.userLp + lp) * 1_000_000n) / (info.T + lp + (info.T === 0n ? 1000n : 0n))) / 1_000_000 : 0;

  const bal = useAsync(
    async () => {
      if (!account || !A || !B || !dep) return null;
      const R = dep.contracts.DexRouter;
      const [ba, bb, alA, alB] = await Promise.all([
        makeToken(A.address).balanceOf(account),
        makeToken(B.address).balanceOf(account),
        makeToken(A.address).allowance(account, R),
        makeToken(B.address).allowance(account, R),
      ]);
      return { ba, bb, alA, alB };
    },
    [account, A?.address, B?.address, dep]
  );

  const submit = async () => {
    const bps = slippage();
    const minA = empty ? amtA : applySlippageDown(amtA, bps);
    const minB = empty ? amtB : applySlippageDown(amtB, bps);
    const deadline = await deadlineFrom(readProvider, deadlineMin());
    const rc = await runTx(`Thêm thanh khoản ${A.symbol}/${B.symbol}`, (s) =>
      router.connect(s).addLiquidity(A.address, B.address, amtA, amtB, minA, minB, account, deadline)
    );
    if (rc) {
      setTextA("");
      setTextB("");
    }
  };

  let btn;
  if (!account) btn = { label: "Kết nối ví", onClick: () => setWalletOpen(true) };
  else if (wrongNetwork) btn = { label: "Chuyển mạng", onClick: () => switchNetwork(supported[0]) };
  else if (pending) btn = { label: "Đang xác nhận…", busy: true };
  else if (!amtA || !amtB || amtA === 0n || amtB === 0n) btn = { label: "Nhập số lượng", disabled: true };
  else if (textA !== dA || textB !== dB || !quoted.current) btn = { label: "Đang tính…", disabled: true };
  else if (lp === 0n) btn = { label: "Lượng quá nhỏ: số LP nhận được bằng 0", disabled: true };
  else if (!bal.data || !bal.current) btn = { label: "Đang tải số dư…", disabled: true };
  else if (bal.data && bal.data.ba < amtA) btn = { label: `Không đủ ${A.symbol}`, disabled: true };
  else if (bal.data && bal.data.bb < amtB) btn = { label: `Không đủ ${B.symbol}`, disabled: true };
  else if (bal.data && bal.data.alA < amtA)
    btn = { label: `Cho phép dùng ${A.symbol}`, onClick: () => approveExact(dex, A.address, dep.contracts.DexRouter, bal.data.alA, amtA, A.symbol) };
  else if (bal.data && bal.data.alB < amtB)
    btn = { label: `Cho phép dùng ${B.symbol}`, onClick: () => approveExact(dex, B.address, dep.contracts.DexRouter, bal.data.alB, amtB, B.symbol) };
  else btn = { label: empty ? "Tạo giá và thêm thanh khoản" : "Thêm thanh khoản", onClick: submit };

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,460px)_minmax(0,1fr)] lg:items-start">
      <GlassCard className="page-enter p-4 sm:p-5">
        <TokenInput
          label="Token thứ nhất"
          value={textA}
          onChange={(v) => {
            setEdited("A");
            setTextA(v);
            if (!v) setTextB(empty ? textB : "");
          }}
          token={A}
          onPickToken={() => setPicker("A")}
          balance={bal.data?.ba}
        />
        <div className="relative z-10 -my-3 flex justify-center">
          <span className="rounded-xl border-4 border-[#0b0e17] bg-[#151a27] p-2 text-white/70">
            <Plus size={18} strokeWidth={1.75} />
          </span>
        </div>
        <TokenInput
          label="Token thứ hai"
          value={textB}
          onChange={(v) => {
            setEdited("B");
            setTextB(v);
            if (!v) setTextA(empty ? textA : "");
          }}
          token={B}
          onPickToken={() => setPicker("B")}
          balance={bal.data?.bb}
        />
        <div className="mt-3 space-y-3">
          {info && empty && (
            <div className="rounded-2xl border border-[var(--color-warn)]/35 bg-[var(--color-warn)]/8 p-4 text-sm">
              <p className="flex items-center gap-2 font-semibold text-[var(--color-warn)]">
                <AlertTriangle size={16} strokeWidth={1.75} /> Bạn là người tạo giá
              </p>
              <p className="mt-1 text-white/75">
                Pool {info.exists ? "đang rỗng" : "chưa tồn tại và sẽ được tạo"}. Tỉ lệ bạn góp đặt giá ban đầu; giá lệch thị trường sẽ bị arbitrage, bạn chịu phần chênh.
              </p>
              {amtA > 0n && amtB > 0n && (
                <p className="mt-2 text-white/90">
                  Giá ban đầu: 1 {A.symbol} = {fmtNum(ratio(amtB, B.decimals, amtA, A.decimals))} {B.symbol}
                </p>
              )}
            </div>
          )}
          {info && (amtA > 0n || !empty) && (
            <dl className="space-y-2 rounded-2xl border border-white/8 bg-black/20 p-4 text-sm">
              {!empty && (
                <Row k="Giá hiện tại">
                  1 {A.symbol} = {fmtNum(ratio(info.rB, B.decimals, info.rA, A.decimals))} {B.symbol}
                </Row>
              )}
              <Row k="LP sẽ nhận">{fmt(lp, 18, 6)}</Row>
              {empty && lp > 0n && <Row k="Bị khóa vĩnh viễn">1000 đơn vị LP nhỏ nhất (chống thổi giá LP)</Row>}
              <Row k="Tỉ lệ sở hữu sau khi góp">{lp > 0n ? pct(shareAfter, 4) : "—"}</Row>
              {!empty && <Row k="Dung sai trượt giá">{(slippage() / 100).toLocaleString("vi-VN")}% (chỉnh ở màn Swap)</Row>}
            </dl>
          )}
          <ActionButton {...btn} />
        </div>
      </GlassCard>

      <GlassCard className="page-enter p-6 text-sm leading-relaxed text-white/75">
        <h2 className="mb-3 text-3xl text-white">Góp thanh khoản là gì?</h2>
        <p>
          Bạn gửi hai token theo đúng tỉ lệ dự trữ hiện tại của pool và nhận LP token đại diện cho phần sở hữu. Mỗi swap trả 0,30% phí và phí ở lại pool, nên phần
          của bạn lớn dần theo khối lượng giao dịch.
        </p>
        <p className="mt-3">
          Lần góp đầu tiên nhận √(Δx·Δy) − 1000 LP; các lần sau nhận min(Δx·T/x, Δy·T/y). Router chỉ chuyển lượng cân bằng, phần thừa ở lại ví bạn.
        </p>
        <p className="mt-3">
          Rủi ro: khi giá lệch khỏi lúc góp, giá trị phần của bạn thấp hơn việc giữ nguyên hai token (impermanent loss): giá gấp đôi hoặc giảm nửa mất 5,7%, gấp bốn
          mất 20%, chưa tính phí nhận được.
        </p>
      </GlassCard>

      <TokenSelectModal
        open={!!picker}
        onClose={() => setPicker(null)}
        onSelect={(t) => {
          if (picker === "A") {
            if (t.address === bAddr) setBAddr(aAddr);
            setAAddr(t.address);
          } else {
            if (t.address === aAddr) setAAddr(bAddr);
            setBAddr(t.address);
          }
          setTextA("");
          setTextB("");
        }}
      />
      <WalletModal open={walletOpen} onClose={() => setWalletOpen(false)} />
    </div>
  );
}

function Positions() {
  const dex = useDex();
  const pools = usePools();
  const [removing, setRemoving] = useState(null);
  const mine = (pools.data || []).filter((p) => p.userLp > 0n);
  useReveal(mine.length);
  if (!dex.account) return <Empty>Kết nối ví để xem vị thế thanh khoản của bạn.</Empty>;
  if (pools.loading && !pools.data?.length) return <Empty>Đang tải…</Empty>;
  if (!mine.length) return <Empty>Bạn chưa góp thanh khoản vào pool nào.</Empty>;
  return (
    <>
      <div className="grid gap-4 sm:grid-cols-2">
        {mine.map((p, i) => (
          <PositionCard key={p.address} pos={p} onRemove={setRemoving} style={{ "--d": `${i * 80}ms` }} />
        ))}
      </div>
      <RemoveModal pos={removing} onClose={() => setRemoving(null)} />
    </>
  );
}

function RemoveModal({ pos, onClose }) {
  const dex = useDex();
  const { router, account, runTx, pending, dep, readProvider, wrongNetwork } = dex;
  const [percent, setPercent] = useState(50);
  useEffect(() => setPercent(50), [pos?.address]);
  const allowance = useAsync(async () => (pos && account ? pos.pair.allowance(account, dep.contracts.DexRouter) : 0n), [pos?.address, account]);
  if (!pos) return null;
  const L = (pos.userLp * BigInt(percent)) / 100n;
  const outA = (L * pos.balA) / pos.totalSupply;
  const outB = (L * pos.balB) / pos.totalSupply;
  const bps = slippage();

  const remove = async () => {
    const deadline = await deadlineFrom(readProvider, deadlineMin());
    const rc = await runTx(`Rút ${percent}% thanh khoản ${pos.a.symbol}/${pos.b.symbol}`, (s) =>
      router
        .connect(s)
        .removeLiquidity(pos.a.address, pos.b.address, L, applySlippageDown(outA, bps), applySlippageDown(outB, bps), account, deadline)
    );
    if (rc) onClose();
  };

  let btn;
  if (wrongNetwork) btn = { label: "Sai mạng", disabled: true };
  else if (pending) btn = { label: "Đang xác nhận…", busy: true };
  else if (L === 0n) btn = { label: "Chọn lượng rút", disabled: true };
  else if (!allowance.current) btn = { label: "Đang tải…", disabled: true };
  else if ((allowance.data ?? 0n) < L)
    btn = { label: "Cho phép Router dùng LP token", onClick: () => approveExact(dex, pos.address, dep.contracts.DexRouter, allowance.data ?? 0n, L, "LP token") };
  else btn = { label: "Rút thanh khoản", onClick: remove };

  return (
    <Modal open={!!pos} onClose={onClose} title={`Rút thanh khoản ${pos.a.symbol} / ${pos.b.symbol}`}>
      <div className="space-y-5">
        <div>
          <p className="text-5xl font-semibold">{percent}%</p>
          <input type="range" min={1} max={100} value={percent} onChange={(e) => setPercent(Number(e.target.value))} className="mt-3 w-full" aria-label="Phần trăm rút" />
          <div className="mt-2 grid grid-cols-4 gap-2">
            {[25, 50, 75, 100].map((p) => (
              <button
                key={p}
                onClick={() => setPercent(p)}
                className={`rounded-xl py-2 text-sm font-semibold transition ${percent === p ? "bg-white text-[#05070d]" : "bg-white/8 hover:bg-white/14"}`}
              >
                {p === 100 ? "Tối đa" : `${p}%`}
              </button>
            ))}
          </div>
        </div>
        <dl className="space-y-2 rounded-2xl border border-white/8 bg-black/25 p-4 text-sm">
          <Row k="LP rút">{fmt(L, 18, 6)}</Row>
          <Row k={`Nhận ${pos.a.symbol}`}>{fmt(outA, pos.a.decimals)}</Row>
          <Row k={`Nhận ${pos.b.symbol}`}>{fmt(outB, pos.b.decimals)}</Row>
          <Row k="Tối thiểu (dung sai)">{(bps / 100).toLocaleString("vi-VN")}%</Row>
        </dl>
        <ActionButton {...btn} />
      </div>
    </Modal>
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

function Empty({ children }) {
  return <GlassCard className="page-enter p-10 text-center text-sm text-white/55">{children}</GlassCard>;
}
