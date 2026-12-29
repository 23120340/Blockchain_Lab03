import { useEffect } from "react";
import Navbar from "./components/Navbar";
import NetworkBanner from "./components/NetworkBanner";
import TxToast from "./components/TxToast";
import Swap from "./pages/Swap";
import Liquidity from "./pages/Liquidity";
import Pools from "./pages/Pools";
import PoolDetail from "./pages/PoolDetail";
import Faucet from "./pages/Faucet";
import About from "./pages/About";
import { useHashRoute } from "./lib/hooks";

export default function App() {
  const route = useHashRoute();
  let page;
  if (route.startsWith("/pools/")) page = <PoolDetail address={route.slice("/pools/".length)} />;
  else if (route === "/pools") page = <Pools />;
  else if (route === "/liquidity") page = <Liquidity />;
  else if (route === "/faucet") page = <Faucet />;
  else if (route === "/about") page = <About />;
  else page = <Swap />;

  // Parallax nhẹ cho quầng sáng nền.
  useEffect(() => {
    let raf = 0;
    const on = () => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => document.documentElement.style.setProperty("--scroll", String(window.scrollY)));
    };
    window.addEventListener("scroll", on, { passive: true });
    return () => {
      window.removeEventListener("scroll", on);
      cancelAnimationFrame(raf);
    };
  }, []);

  return (
    <>
      <div className="backdrop" aria-hidden="true">
        <div className="orb" style={{ width: 520, height: 520, left: "-8%", top: "8%", background: "#38bdf8", transform: "translateY(calc(var(--scroll, 0) * -0.08px))" }} />
        <div className="orb" style={{ width: 460, height: 460, right: "-6%", top: "45%", background: "#34d399", animationDelay: "-9s" }} />
      </div>
      <Navbar route={route} />
      <NetworkBanner />
      <main key={route} className="page-enter px-3 pb-28 pt-6 sm:px-6 md:pb-16 md:pt-10">
        {page}
      </main>
      <TxToast />
    </>
  );
}
