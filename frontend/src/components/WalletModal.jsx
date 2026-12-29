import { Wallet } from "lucide-react";
import Modal from "./Modal";
import { useDex } from "../lib/dex-context";

// Danh sách ví phát hiện qua EIP-6963 (nhiều ví cài cùng lúc), dự phòng window.ethereum.
export default function WalletModal({ open, onClose }) {
  const { wallets, connect } = useDex();
  return (
    <Modal open={open} onClose={onClose} title="Kết nối ví">
      {wallets.length ? (
        <ul className="space-y-2">
          {wallets.map((w) => (
            <li key={w.info.uuid}>
              <button
                onClick={async () => {
                  await connect(w);
                  onClose();
                }}
                className="flex w-full items-center gap-3 rounded-2xl border border-white/10 px-4 py-3 text-left transition hover:border-white/30 hover:bg-white/6"
              >
                {w.info.icon ? (
                  <img src={w.info.icon} alt="" className="h-8 w-8 rounded-lg" />
                ) : (
                  <Wallet size={28} strokeWidth={1.5} />
                )}
                <span className="font-semibold">{w.info.name}</span>
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <div className="space-y-3 text-sm text-white/70">
          <p>Trình duyệt chưa có ví Ethereum nào.</p>
          <p>
            Cài{" "}
            <a className="font-semibold text-white underline underline-offset-4" href="https://metamask.io/download/" target="_blank" rel="noreferrer">
              MetaMask
            </a>{" "}
            rồi tải lại trang. Trong lúc đó bạn vẫn xem được pool và báo giá.
          </p>
        </div>
      )}
    </Modal>
  );
}
