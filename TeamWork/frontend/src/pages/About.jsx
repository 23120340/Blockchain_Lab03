import { ArrowRight, Bug, Coins, Layers, Scale, ShieldAlert, Sigma, Timer, TrendingDown, Users } from "lucide-react";
import GlassCard from "../components/GlassCard";
import { useReveal } from "../lib/hooks";

// Trang giới thiệu: một trang cuộn — DEX là gì, AMM định giá thế nào, rủi ro cho người dùng, thành viên nhóm.
// Danh sách thành viên lấy theo nhóm của các lab trước; sửa ở đây nếu nhóm Lab03 khác.
const TEAM = [
  { id: "23120287", name: "Lê Tuấn Kiệt" },
  { id: "23120288", name: "Nguyễn Lê Anh Kiệt" },
  { id: "23120332", name: "Nguyễn Trọng Phúc" },
  { id: "23120340", name: "Phạm Minh Quân" },
];

const RISKS = [
  { icon: TrendingDown, title: "Trượt giá", body: "Giá có thể đổi giữa lúc báo giá và lúc giao dịch vào khối. amountOutMin chặn giao dịch nếu bạn nhận ít hơn dung sai đã chọn." },
  { icon: ShieldAlert, title: "Bị kẹp (sandwich)", body: "Kẻ tấn công thấy lệnh của bạn trong mempool, mua trước và bán ngay sau. Dung sai thấp làm lệnh bị hủy thay vì bị thiệt." },
  { icon: Scale, title: "Impermanent loss", body: "Người góp thanh khoản thiệt so với giữ nguyên token khi giá lệch khỏi lúc góp: giá gấp đôi mất 5,7%, gấp bốn mất 20%." },
  { icon: Bug, title: "Token giả", body: "Ai cũng tạo được token trùng tên. Danh sách mặc định chỉ có token của nhóm; nhập token theo địa chỉ luôn kèm cảnh báo." },
  { icon: Timer, title: "Hạn chót", body: "Mỗi giao dịch có deadline: nếu kẹt trong mempool quá lâu, nó tự hủy thay vì khớp ở một mức giá cũ." },
  { icon: Layers, title: "Gọi thẳng Pair", body: "Chuyển token vào Pair rồi swap ở giao dịch sau thì người khác lấy mất được phần chênh. Giao diện luôn đi qua Router." },
];

export default function About() {
  useReveal("about");
  return (
    <div className="mx-auto max-w-6xl">
      {/* Hero */}
      <section className="flex min-h-[calc(100vh-120px)] flex-col justify-center py-10">
        <p className="reveal text-sm font-medium uppercase tracking-[0.3em] text-white/50">Lab03 · Blockchain</p>
        <h1 className="reveal mt-4 text-6xl leading-[0.95] sm:text-8xl" style={{ "--d": "80ms" }}>
          Sàn phi tập trung
          <br />
          <span className="bg-gradient-to-r from-white via-[var(--color-accent)] to-[var(--color-accent-2)] bg-clip-text text-transparent">x · y = k</span>
        </h1>
        <p className="reveal mt-6 max-w-2xl text-lg leading-relaxed text-white/70" style={{ "--d": "160ms" }}>
          Đổi token và góp thanh khoản không qua trung gian. Giá do một công thức trên smart contract quyết định, mọi giao dịch kiểm chứng được trên chuỗi. Thiết kế
          theo Uniswap v2, viết lại bằng Solidity 0.8.
        </p>
        <div className="reveal mt-8 flex flex-wrap gap-3" style={{ "--d": "240ms" }}>
          <a href="#/swap" className="group inline-flex items-center gap-2 rounded-2xl bg-white px-6 py-3.5 font-semibold text-[#05070d] transition-all duration-300 hover:shadow-[0_0_40px_-8px_rgba(255,255,255,0.7)]">
            Bắt đầu swap <ArrowRight size={18} strokeWidth={2} className="transition group-hover:translate-x-1" />
          </a>
          <a href="#/faucet" className="inline-flex items-center gap-2 rounded-2xl border border-white/20 px-6 py-3.5 font-semibold transition hover:bg-white/8">
            Nhận token thử
          </a>
        </div>
      </section>

      {/* DEX là gì */}
      <section className="py-16">
        <h2 className="reveal text-5xl sm:text-6xl">DEX là gì?</h2>
        <div className="mt-8 grid gap-4 md:grid-cols-2">
          <GlassCard className="reveal p-6" style={{ "--d": "0ms" }}>
            <Coins size={26} strokeWidth={1.5} />
            <p className="mt-4 text-lg font-semibold">Sổ lệnh</p>
            <p className="mt-2 text-sm leading-relaxed text-white/65">
              Khớp lệnh mua và bán như sàn truyền thống. Lưu và khớp sổ lệnh trên chuỗi rất tốn gas; bản ngoài chuỗi lại cần máy chủ trung gian.
            </p>
          </GlassCard>
          <GlassCard className="reveal p-6" style={{ "--d": "100ms" }}>
            <Sigma size={26} strokeWidth={1.5} />
            <p className="mt-4 text-lg font-semibold">Tạo lập thị trường tự động (AMM)</p>
            <p className="mt-2 text-sm leading-relaxed text-white/65">
              Thay người khớp lệnh bằng một pool thanh khoản và một hàm bảo toàn. Ai cũng góp được vào pool và nhận phí; ai cũng swap được với pool bất cứ lúc nào. Sàn này
              thuộc họ AMM.
            </p>
          </GlassCard>
        </div>
      </section>

      {/* AMM định giá */}
      <section className="py-16">
        <h2 className="reveal text-5xl sm:text-6xl">AMM định giá thế nào?</h2>
        <div className="mt-8 grid gap-4 md:grid-cols-3">
          {[
            ["Bất biến", "x · y = k", "Pool giữ tích hai dự trữ không giảm sau mỗi swap. Đưa Δx vào thì phải lấy ra Δy sao cho tích vẫn giữ."],
            ["Lượng nhận", "Δy = 997Δx·y / (1000x + 997Δx)", "Phí 0,30% ở lại pool, nên k tăng dần: đó là thu nhập của người góp thanh khoản."],
            ["Ảnh hưởng giá", "I = 997Δx / (1000x + 997Δx)", "Lệnh càng lớn so với dự trữ càng chịu giá xấu: lệnh 1% dự trữ mất khoảng 0,99%, lệnh 10% mất khoảng 9,07%."],
          ].map(([title, formula, body], i) => (
            <GlassCard key={title} className="reveal p-6" style={{ "--d": `${i * 100}ms` }}>
              <p className="text-sm font-medium text-white/55">{title}</p>
              <p className="mt-3 font-mono text-lg">{formula}</p>
              <p className="mt-3 text-sm leading-relaxed text-white/65">{body}</p>
            </GlassCard>
          ))}
        </div>
      </section>

      {/* Rủi ro */}
      <section className="py-16">
        <h2 className="reveal text-5xl sm:text-6xl">Rủi ro cho người dùng</h2>
        <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {RISKS.map(({ icon: Icon, title, body }, i) => (
            <GlassCard key={title} className="reveal p-6 transition-all duration-300 hover:-translate-y-1 hover:border-white/25" style={{ "--d": `${(i % 3) * 90}ms` }}>
              <Icon size={24} strokeWidth={1.5} />
              <p className="mt-4 font-semibold">{title}</p>
              <p className="mt-2 text-sm leading-relaxed text-white/65">{body}</p>
            </GlassCard>
          ))}
        </div>
      </section>

      {/* Thành viên */}
      <section className="py-16 pb-24">
        <h2 className="reveal flex items-center gap-3 text-5xl sm:text-6xl">
          Thành viên nhóm <Users size={34} strokeWidth={1.5} />
        </h2>
        <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {TEAM.map((m, i) => (
            <GlassCard key={m.id} className="reveal p-6" style={{ "--d": `${i * 90}ms` }}>
              <span className="flex h-12 w-12 items-center justify-center rounded-full border border-white/25 text-lg font-semibold">
                {m.name.split(" ").at(-1)[0]}
              </span>
              <p className="mt-4 font-semibold">{m.name}</p>
              <p className="text-sm text-white/55">MSSV {m.id}</p>
            </GlassCard>
          ))}
        </div>
      </section>
    </div>
  );
}
