import { useState } from "react";
import { Droplets } from "lucide-react";
import GlassCard from "../components/GlassCard";
import TokenIcon from "../components/TokenIcon";
import ActionButton from "../components/ActionButton";
import WalletModal from "../components/WalletModal";
import { useDex } from "../lib/dex-context";
import { useAsync, useNow, useReveal } from "../lib/hooks";
import { countdown, fmt } from "../lib/format";

// Một nút nhận cho mỗi token thử, kèm thời gian chờ còn lại.
export default function Faucet() {
  const dex = useDex();
  const { tokens, account } = dex;
  const official = tokens.filter((t) => t.official);
  const [walletOpen, setWalletOpen] = useState(false);
  useReveal(official.length);
  return (
    <div className="mx-auto max-w-5xl">
      <div className="mb-5">
        <h1 className="text-5xl">Faucet</h1>
        <p className="mt-2 max-w-2xl text-sm text-white/60">
          Nhận token thử miễn phí để swap và góp thanh khoản. Mỗi token có thời gian chờ giữa hai lần nhận. Token chỉ có trên mạng thử, không có giá trị thật.
        </p>
      </div>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {official.map((t, i) => (
          <FaucetCard key={t.address} token={t} style={{ "--d": `${i * 90}ms` }} onConnect={() => setWalletOpen(true)} />
        ))}
      </div>
      {!account && <p className="mt-4 text-sm text-white/50">Kết nối ví để nhận token.</p>}
      <WalletModal open={walletOpen} onClose={() => setWalletOpen(false)} />
    </div>
  );
}

function FaucetCard({ token, style, onConnect }) {
  const dex = useDex();
  const { account, makeToken, runTx, pending, wrongNetwork, readProvider } = dex;
  const now = useNow();
  const info = useAsync(
    async () => {
      const c = makeToken(token.address);
      const [amount, cooldown, next, balance, block] = await Promise.all([
        c.faucetAmount(),
        c.faucetCooldown(),
        account ? c.nextFaucetAt(account) : 0n,
        account ? c.balanceOf(account) : null,
        readProvider.getBlock("latest"),
      ]);
      // Độ lệch giữa giờ khối và giờ máy (mạng cục bộ có thể đã tua thời gian).
      return { amount, cooldown, next: Number(next), balance, skew: Number(block.timestamp) - Math.floor(Date.now() / 1000) };
    },
    [token.address, account]
  );
  const d = info.data;
  const chainNow = now + (d?.skew || 0);
  const wait = d && d.next > 0 ? d.next - chainNow : 0;

  let btn;
  if (!account) btn = { label: "Kết nối ví", onClick: onConnect };
  else if (wrongNetwork) btn = { label: "Sai mạng", disabled: true };
  else if (pending) btn = { label: "Đang xác nhận…", busy: true };
  else if (!d) btn = { label: "Đang tải…", disabled: true };
  else if (wait > 0) btn = { label: `Chờ ${countdown(wait)}`, disabled: true };
  else btn = { label: `Nhận ${fmt(d.amount, token.decimals)} ${token.symbol}`, onClick: () => runTx(`Nhận ${token.symbol} từ faucet`, (s) => makeToken(token.address, s).faucet()) };

  return (
    <GlassCard style={style} className="reveal flex flex-col gap-4 p-5 transition-all duration-300 hover:-translate-y-1 hover:border-white/25">
      <div className="flex items-center gap-3">
        <TokenIcon symbol={token.symbol} size={42} />
        <div>
          <p className="font-semibold">{token.symbol}</p>
          <p className="text-xs text-white/50">
            {token.name} · {token.decimals} số thập phân
          </p>
        </div>
        <Droplets size={20} strokeWidth={1.5} className="ml-auto text-white/40" />
      </div>
      <dl className="space-y-1.5 text-sm">
        <div className="flex justify-between">
          <dt className="text-white/55">Số dư của bạn</dt>
          <dd>{d?.balance != null ? fmt(d.balance, token.decimals) : "—"}</dd>
        </div>
        <div className="flex justify-between">
          <dt className="text-white/55">Thời gian chờ</dt>
          <dd>{d ? countdown(Number(d.cooldown)) : "—"}</dd>
        </div>
      </dl>
      <ActionButton {...btn} />
    </GlassCard>
  );
}
