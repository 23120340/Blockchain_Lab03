import { useEffect, useRef, useState } from "react";
import { useDex } from "./dex-context";

/** Định tuyến bằng hash: #/swap, #/liquidity, #/pools, #/pools/0x…, #/faucet, #/about. */
export function useHashRoute() {
  const read = () => (window.location.hash.replace(/^#/, "") || "/swap").split("?")[0];
  const [route, setRoute] = useState(read);
  useEffect(() => {
    const on = () => {
      setRoute(read());
      window.scrollTo({ top: 0, behavior: "smooth" });
    };
    window.addEventListener("hashchange", on);
    return () => window.removeEventListener("hashchange", on);
  }, []);
  return route;
}
export const go = (path) => {
  window.location.hash = path;
};

export function useDebounced(value, ms) {
  const [v, setV] = useState(value);
  useEffect(() => {
    const t = setTimeout(() => setV(value), ms);
    return () => clearTimeout(t);
  }, [value, ms]);
  return v;
}

/**
 * Chạy hàm bất đồng bộ lại mỗi khi deps hoặc refreshKey đổi; bỏ kết quả cũ nếu đã có lần chạy mới hơn.
 * `current` = dữ liệu ứng với deps hiện tại (lần làm mới theo khối không làm mất `current`,
 * nên nút không nhấp nháy; đổi token / tài khoản thì `current` về false cho tới khi tải xong).
 */
export function useAsync(fn, deps, initial = null) {
  const { refreshKey } = useDex();
  const [state, setState] = useState({ data: initial, error: null, loading: true, version: -1 });
  const seq = useRef(0);
  const version = useRef(0);
  const prev = useRef(null);
  if (!prev.current || prev.current.length !== deps.length || deps.some((d, i) => !Object.is(d, prev.current[i]))) {
    version.current += 1;
    prev.current = deps;
  }
  const v = version.current;
  useEffect(() => {
    const my = ++seq.current;
    setState((s) => ({ ...s, loading: true }));
    Promise.resolve()
      .then(fn)
      .then(
        (data) => my === seq.current && setState({ data, error: null, loading: false, version: v }),
        (error) => my === seq.current && setState({ data: initial, error, loading: false, version: v })
      );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [...deps, refreshKey]);
  return { ...state, current: state.version === v };
}

/** Thời gian hiện tại (giây), cập nhật mỗi giây — cho đếm ngược. */
export function useNow() {
  const [now, setNow] = useState(() => Math.floor(Date.now() / 1000));
  useEffect(() => {
    const t = setInterval(() => setNow(Math.floor(Date.now() / 1000)), 1000);
    return () => clearInterval(t);
  }, []);
  return now;
}

/** Thêm lớp .in cho các phần tử .reveal khi cuộn tới (Intersection Observer). */
export function useReveal(dep) {
  useEffect(() => {
    const els = document.querySelectorAll(".reveal:not(.in)");
    const io = new IntersectionObserver(
      (entries) =>
        entries.forEach((e) => {
          if (e.isIntersecting) {
            e.target.classList.add("in");
            io.unobserve(e.target);
          }
        }),
      { threshold: 0.12, rootMargin: "0px 0px -40px 0px" }
    );
    els.forEach((el) => io.observe(el));
    return () => io.disconnect();
  }, [dep]);
}
