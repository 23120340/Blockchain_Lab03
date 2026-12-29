import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { BrowserProvider, Contract, JsonRpcProvider } from "ethers";
import FactoryAbi from "../abi/DexFactory.json";
import RouterAbi from "../abi/DexRouter.json";
import PairAbi from "../abi/DexPair.json";
import TokenAbi from "../abi/TestToken.json";
import { NETWORKS, loadDeployments, explorerTx } from "./config";
import { translateError } from "./errors";
import { makePairCache } from "./dex";

const DexContext = createContext(null);
export const useDex = () => useContext(DexContext);

const IMPORTED_KEY = (chainId) => `dex.importedTokens.${chainId}`;
const WALLET_KEY = "dex.lastWallet";

/** EIP-6963: các ví cài trong trình duyệt tự giới thiệu qua sự kiện eip6963:announceProvider. */
function useInjectedWallets() {
  const [wallets, setWallets] = useState([]);
  useEffect(() => {
    const seen = new Map();
    const onAnnounce = (ev) => {
      const { info, provider } = ev.detail || {};
      if (!info?.uuid || seen.has(info.uuid)) return;
      seen.set(info.uuid, { info, provider });
      setWallets([...seen.values()]);
    };
    window.addEventListener("eip6963:announceProvider", onAnnounce);
    window.dispatchEvent(new Event("eip6963:requestProvider"));
    // Ví cũ chưa hỗ trợ EIP-6963: dùng window.ethereum (EIP-1193).
    const t = setTimeout(() => {
      if (!seen.size && window.ethereum) {
        seen.set("legacy", {
          info: { uuid: "legacy", name: window.ethereum.isMetaMask ? "MetaMask" : "Ví trình duyệt", icon: null, rdns: "legacy" },
          provider: window.ethereum,
        });
        setWallets([...seen.values()]);
      }
    }, 400);
    return () => {
      window.removeEventListener("eip6963:announceProvider", onAnnounce);
      clearTimeout(t);
    };
  }, []);
  return wallets;
}

export function DexProvider({ children }) {
  const [deployments, setDeployments] = useState(null); // null = đang tải
  const wallets = useInjectedWallets();
  const [wallet, setWallet] = useState(null); // { info, provider }
  const [account, setAccount] = useState(null);
  const [walletChainId, setWalletChainId] = useState(null);
  const [refreshKey, setRefreshKey] = useState(0);
  const [toasts, setToasts] = useState([]);
  const [imported, setImported] = useState({});
  const [pending, setPending] = useState(false);

  useEffect(() => {
    loadDeployments().then(setDeployments);
  }, []);

  const supported = useMemo(() => Object.keys(deployments || {}).map(Number), [deployments]);
  const defaultChainId = useMemo(() => {
    const want = Number(import.meta.env.VITE_DEFAULT_CHAIN_ID || 0);
    if (want && supported.includes(want)) return want;
    return supported.includes(31337) ? 31337 : supported[0] || null;
  }, [supported]);

  const wrongNetwork = !!account && walletChainId !== null && !supported.includes(walletChainId);
  const chainId = account && walletChainId && supported.includes(walletChainId) ? walletChainId : defaultChainId;
  const dep = chainId ? deployments?.[chainId] : null;

  // Provider đọc: ví nếu đã kết nối đúng mạng, nếu không thì RPC công khai của mạng mặc định (khách xem được pool, báo giá).
  const readProvider = useMemo(() => {
    if (!chainId) return null;
    if (wallet && account && walletChainId === chainId) return new BrowserProvider(wallet.provider, chainId);
    return new JsonRpcProvider(NETWORKS[chainId].rpc, chainId, { staticNetwork: true });
  }, [chainId, wallet, account, walletChainId]);

  const factory = useMemo(() => (dep && readProvider ? new Contract(dep.contracts.DexFactory, FactoryAbi, readProvider) : null), [dep, readProvider]);
  const router = useMemo(() => (dep && readProvider ? new Contract(dep.contracts.DexRouter, RouterAbi, readProvider) : null), [dep, readProvider]);
  const makePair = useCallback((addr, runner = readProvider) => new Contract(addr, PairAbi, runner), [readProvider]);
  const makeToken = useCallback((addr, runner = readProvider) => new Contract(addr, TokenAbi, runner), [readProvider]);
  const pairCache = useMemo(() => (factory ? makePairCache(factory, (a) => makePair(a)) : null), [factory, makePair]);

  useEffect(() => {
    if (!chainId) return;
    try {
      setImported((m) => ({ ...m, [chainId]: JSON.parse(localStorage.getItem(IMPORTED_KEY(chainId)) || "[]") }));
    } catch {
      /* bỏ qua dữ liệu hỏng */
    }
  }, [chainId]);

  const tokens = useMemo(() => {
    const base = (dep?.tokens || []).map((t) => ({ ...t, official: true }));
    const extra = (imported[chainId] || []).filter((t) => !base.some((b) => b.address.toLowerCase() === t.address.toLowerCase()));
    return [...base, ...extra.map((t) => ({ ...t, official: false }))];
  }, [dep, imported, chainId]);

  const importToken = useCallback(
    (t) => {
      const list = [...(imported[chainId] || []).filter((x) => x.address.toLowerCase() !== t.address.toLowerCase()), t];
      localStorage.setItem(IMPORTED_KEY(chainId), JSON.stringify(list));
      setImported((m) => ({ ...m, [chainId]: list }));
    },
    [imported, chainId]
  );

  // ---------------------------------------------------------------- ví
  const attach = useCallback(async (w, ask) => {
    const accounts = await w.provider.request({ method: ask ? "eth_requestAccounts" : "eth_accounts" });
    if (!accounts?.length) return false;
    const cid = await w.provider.request({ method: "eth_chainId" });
    setWallet(w);
    setAccount(accounts[0]);
    setWalletChainId(Number(cid));
    localStorage.setItem(WALLET_KEY, w.info.rdns || w.info.name);
    return true;
  }, []);

  const connect = useCallback(
    async (w) => {
      try {
        await attach(w, true);
      } catch (e) {
        pushToast({ kind: "error", title: "Không kết nối được ví", body: translateError(e) });
      }
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [attach]
  );

  const disconnect = useCallback(() => {
    setWallet(null);
    setAccount(null);
    setWalletChainId(null);
    localStorage.removeItem(WALLET_KEY);
  }, []);

  // Tự kết nối lại ví đã dùng lần trước (không bật hộp thoại).
  const triedAuto = useRef(false);
  useEffect(() => {
    if (triedAuto.current || !wallets.length) return;
    const last = localStorage.getItem(WALLET_KEY);
    const w = wallets.find((x) => (x.info.rdns || x.info.name) === last);
    if (w) {
      triedAuto.current = true;
      attach(w, false).catch(() => {});
    }
  }, [wallets, attach]);

  // Theo dõi đổi tài khoản và đổi mạng trong ví.
  useEffect(() => {
    const p = wallet?.provider;
    if (!p?.on) return;
    const onAccounts = (accs) => (accs?.length ? setAccount(accs[0]) : disconnect());
    const onChain = (cid) => setWalletChainId(Number(cid));
    p.on("accountsChanged", onAccounts);
    p.on("chainChanged", onChain);
    return () => {
      p.removeListener?.("accountsChanged", onAccounts);
      p.removeListener?.("chainChanged", onChain);
    };
  }, [wallet, disconnect]);

  const switchNetwork = useCallback(
    async (target) => {
      const n = NETWORKS[target];
      if (!wallet || !n) return;
      try {
        await wallet.provider.request({ method: "wallet_switchEthereumChain", params: [{ chainId: n.hex }] });
      } catch (e) {
        if (e?.code === 4902 || e?.data?.originalError?.code === 4902) {
          try {
            await wallet.provider.request({
              method: "wallet_addEthereumChain",
              params: [
                {
                  chainId: n.hex,
                  chainName: n.name,
                  nativeCurrency: { name: n.currency, symbol: "ETH", decimals: 18 },
                  rpcUrls: [n.rpc],
                  ...(n.explorer ? { blockExplorerUrls: [n.explorer] } : {}),
                },
              ],
            });
          } catch (e2) {
            pushToast({ kind: "error", title: "Không chuyển được mạng", body: translateError(e2) });
          }
        } else {
          pushToast({ kind: "error", title: "Không chuyển được mạng", body: translateError(e) });
        }
      }
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [wallet]
  );

  // ---------------------------------------------------------------- thông báo giao dịch
  const toastId = useRef(0);
  const pushToast = useCallback((t) => {
    const id = ++toastId.current;
    setToasts((xs) => [...xs, { id, ...t }]);
    if (t.kind !== "pending") setTimeout(() => setToasts((xs) => xs.filter((x) => x.id !== id)), t.kind === "error" ? 9000 : 6000);
    return id;
  }, []);
  const updateToast = useCallback((id, t) => {
    setToasts((xs) => xs.map((x) => (x.id === id ? { ...x, ...t } : x)));
    if (t.kind && t.kind !== "pending") setTimeout(() => setToasts((xs) => xs.filter((x) => x.id !== id)), t.kind === "error" ? 9000 : 6000);
  }, []);
  const dismissToast = useCallback((id) => setToasts((xs) => xs.filter((x) => x.id !== id)), []);

  const getSigner = useCallback(async () => {
    if (!wallet || !account) throw new Error("Chưa kết nối ví");
    return new BrowserProvider(wallet.provider, walletChainId).getSigner(account);
  }, [wallet, account, walletChainId]);

  /**
   * Gửi một giao dịch, hiện trạng thái: chờ ký → đã gửi, chờ khối → thành công / thất bại.
   * `send` nhận signer, trả về TransactionResponse.
   */
  const runTx = useCallback(
    async (title, send) => {
      const id = pushToast({ kind: "pending", title, body: "Hãy xác nhận trong ví…" });
      setPending(true);
      try {
        const signer = await getSigner();
        const tx = await send(signer);
        updateToast(id, { body: "Đã gửi, đang chờ khối…", hash: tx.hash, link: explorerTx(walletChainId, tx.hash) });
        const rc = await tx.wait();
        if (rc.status !== 1) throw new Error("Giao dịch bị revert");
        updateToast(id, { kind: "success", body: `Đã xác nhận ở khối ${rc.blockNumber}` });
        setRefreshKey((k) => k + 1);
        return rc;
      } catch (e) {
        console.error(e);
        updateToast(id, { kind: "error", body: translateError(e) });
        setRefreshKey((k) => k + 1);
        return null;
      } finally {
        setPending(false);
      }
    },
    [getSigner, pushToast, updateToast, walletChainId]
  );

  // Tự làm mới số dư khi có khối mới (mạng cục bộ đổi trạng thái qua script, ví khác…).
  useEffect(() => {
    if (!readProvider) return;
    let last = 0;
    const onBlock = (n) => {
      if (n !== last) {
        last = n;
        setRefreshKey((k) => k + 1);
      }
    };
    readProvider.on("block", onBlock);
    return () => {
      readProvider.off("block", onBlock);
    };
  }, [readProvider]);

  const value = {
    deployments,
    supported,
    chainId,
    dep,
    network: chainId ? NETWORKS[chainId] : null,
    readProvider,
    factory,
    router,
    pairCache,
    makePair,
    makeToken,
    tokens,
    importToken,
    wallets,
    wallet,
    account,
    walletChainId,
    wrongNetwork,
    connect,
    disconnect,
    switchNetwork,
    getSigner,
    runTx,
    pending,
    refreshKey,
    bump: () => setRefreshKey((k) => k + 1),
    toasts,
    pushToast,
    dismissToast,
  };
  return <DexContext.Provider value={value}>{children}</DexContext.Provider>;
}
