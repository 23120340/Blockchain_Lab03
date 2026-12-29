// Biểu tượng token đơn sắc: vòng tròn viền trắng với một chữ cái đại diện.
// Ký hiệu ngắn (TKA, TKB, TKC) khác nhau ở chữ cuối nên lấy chữ cuối; ký hiệu dài lấy chữ đầu.
const badge = (symbol) => (symbol.length <= 3 ? symbol.at(-1) : symbol[0]).toUpperCase();
export default function TokenIcon({ symbol = "?", size = 28 }) {
  return (
    <span
      className="inline-flex shrink-0 items-center justify-center rounded-full border border-white/30 bg-white/5 font-semibold text-white"
      style={{ width: size, height: size, fontSize: size * 0.44 }}
      aria-hidden="true"
    >
      {badge(symbol)}
    </span>
  );
}

export function PairIcon({ a, b, size = 26 }) {
  return (
    <span className="inline-flex items-center">
      <TokenIcon symbol={a} size={size} />
      <span className="-ml-2 rounded-full ring-2 ring-[#0b0e17]">
        <TokenIcon symbol={b} size={size} />
      </span>
    </span>
  );
}
