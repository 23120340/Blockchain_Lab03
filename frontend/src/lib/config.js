// Mạng được hỗ trợ. Địa chỉ contract KHÔNG chép tay ở đây: đọc từ deployments/<mạng>.json
// do scripts/deploy.js sinh ra (đặc tả mục "Quy tắc kỹ thuật").
export const NETWORKS = {
  31337: {
    key: "localhost",
    name: "Hardhat cục bộ",
    hex: "0x7a69",
    rpc: import.meta.env.VITE_LOCAL_RPC_URL || "http://127.0.0.1:8545",
    explorer: null,
    currency: "ETH",
  },
  11155111: {
    key: "sepolia",
    name: "Sepolia",
    hex: "0xaa36a7",
    rpc: import.meta.env.VITE_SEPOLIA_RPC_URL || "https://ethereum-sepolia-rpc.publicnode.com",
    explorer: "https://sepolia.etherscan.io",
    currency: "SepoliaETH",
  },
};

// Tham số giao diện (đề xuất trong đặc tả, nhóm chốt).
export const DEFAULTS = {
  slippageBps: 50, // 0,5%
  slippagePresets: [10, 50, 100],
  slippageWarnBps: 500, // cảnh báo khi trên 5%
  deadlineMinutes: 20,
  impactWarn: 0.03, // từ 3% tô vàng
  impactDanger: 0.1, // từ 10% tô đỏ, hỏi xác nhận lần nữa
  quoteDebounceMs: 350,
};

export async function loadDeployments() {
  const found = {};
  await Promise.all(
    Object.entries(NETWORKS).map(async ([chainId, n]) => {
      try {
        const res = await fetch(`${import.meta.env.BASE_URL}deployments/${n.key}.json`, { cache: "no-store" });
        if (!res.ok) return;
        const dep = await res.json();
        if (Number(dep.chainId) === Number(chainId)) found[chainId] = dep;
      } catch {
        /* chưa triển khai lên mạng này */
      }
    })
  );
  return found;
}

export function explorerTx(chainId, hash) {
  const ex = NETWORKS[chainId]?.explorer;
  return ex ? `${ex}/tx/${hash}` : null;
}
export function explorerAddress(chainId, addr) {
  const ex = NETWORKS[chainId]?.explorer;
  return ex ? `${ex}/address/${addr}` : null;
}
