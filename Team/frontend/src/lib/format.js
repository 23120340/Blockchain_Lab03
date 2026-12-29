import { formatUnits, parseUnits } from "ethers";

// Mọi số lượng token là bigint; chỉ đổi sang chuỗi khi hiển thị. Định dạng kiểu Việt Nam: 1.234,56.
export function fmt(value, decimals = 18, maxFrac = 6) {
  if (value === null || value === undefined) return "—";
  const neg = value < 0n;
  const s = formatUnits(neg ? -value : value, decimals);
  let [int, frac = ""] = s.split(".");
  frac = frac.slice(0, maxFrac).replace(/0+$/, "");
  if (int === "0" && !frac && value !== 0n) {
    return (neg ? "-" : "") + "< 0," + "0".repeat(Math.max(0, maxFrac - 1)) + "1";
  }
  int = int.replace(/\B(?=(\d{3})+(?!\d))/g, ".");
  return (neg ? "-" : "") + int + (frac ? "," + frac : "");
}

/** Chuỗi người dùng gõ → bigint theo decimals; trả null nếu không hợp lệ. Nhận cả dấu phẩy thập phân. */
export function parseAmount(text, decimals) {
  if (text === undefined || text === null) return null;
  const t = String(text).trim().replace(",", ".");
  if (!t || !/^\d*\.?\d*$/.test(t) || t === ".") return null;
  const [i, f = ""] = t.split(".");
  if (f.length > decimals) return null;
  try {
    return parseUnits((i || "0") + (f ? "." + f : ""), decimals);
  } catch {
    return null;
  }
}

/** bigint → chuỗi đưa vào ô nhập (dấu chấm, không nhóm nghìn). */
export function toInput(value, decimals, maxFrac = 8) {
  const [i, f = ""] = formatUnits(value, decimals).split(".");
  const ff = f.slice(0, maxFrac).replace(/0+$/, "");
  return ff ? `${i}.${ff}` : i;
}

export const pct = (x, digits = 2) =>
  `${(x * 100).toLocaleString("vi-VN", { maximumFractionDigits: digits, minimumFractionDigits: digits })}%`;

export const short = (a) => (a ? `${a.slice(0, 6)}…${a.slice(-4)}` : "");

/** Tỉ lệ hai bigint có decimals khác nhau → số thực, chỉ dùng để hiển thị giá. */
export function ratio(num, numDec, den, denDec) {
  if (!den) return 0;
  const scale = 10n ** 18n;
  const v = (num * scale * 10n ** BigInt(denDec)) / (den * 10n ** BigInt(numDec));
  return Number(v) / 1e18;
}

export function fmtNum(x, maxFrac = 6) {
  if (!Number.isFinite(x)) return "—";
  if (x !== 0 && Math.abs(x) < 10 ** -maxFrac) return x.toExponential(2).replace(".", ",");
  return x.toLocaleString("vi-VN", { maximumFractionDigits: maxFrac });
}

export function timeAgo(seconds) {
  const s = Math.max(0, Math.floor(Date.now() / 1000 - seconds));
  if (s < 60) return `${s} giây trước`;
  if (s < 3600) return `${Math.floor(s / 60)} phút trước`;
  if (s < 86400) return `${Math.floor(s / 3600)} giờ trước`;
  return `${Math.floor(s / 86400)} ngày trước`;
}

export function countdown(seconds) {
  const s = Math.max(0, Math.ceil(seconds));
  const m = Math.floor(s / 60);
  const r = s % 60;
  return m ? `${m} phút ${String(r).padStart(2, "0")} giây` : `${r} giây`;
}
