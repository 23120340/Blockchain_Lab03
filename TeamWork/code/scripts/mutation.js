// Kiểm thử đột biến: cài từng lỗi cố ý vào contract, chạy bộ kiểm thử, kỳ vọng bộ kiểm thử TRƯỢT.
// Đột biến nào "sống sót" (kiểm thử vẫn đạt) nghĩa là bộ kiểm thử có lỗ hổng.
//   node scripts/mutation.js
// Mọi đột biến được cài vào một BẢN SAO tạm của dự án (node_modules trỏ qua junction/symlink),
// nên tắt ngang giữa chừng cũng không làm hỏng mã nguồn thật.
// Để chạy nhanh, kiểm thử bất biến dùng 5 seed (INV_SEEDS=5) thay vì 20.
const fs = require("fs");
const os = require("os");
const path = require("path");
const { spawnSync } = require("child_process");

const ROOT = path.join(__dirname, "..");
const PAIR = "contracts/DexPair.sol";
const FACTORY = "contracts/DexFactory.sol";
const ROUTER = "contracts/DexRouter.sol";
const LIB = "contracts/libraries/DexLibrary.sol";
const TOKEN = "contracts/test/TestToken.sol";
const MOCHA = ["npx", "hardhat", "test"];

// [tên, tệp, đoạn gốc, đoạn đột biến]
const MUTANTS = [
  ["Pair: phí trong phép kiểm k còn 0,2%", PAIR, "uint256 balance0Adjusted = balance0 * 1000 - amount0In * 3;", "uint256 balance0Adjusted = balance0 * 1000 - amount0In * 2;"],
  ["Pair: bỏ phép kiểm bất biến k", PAIR, "if (balance0Adjusted * balance1Adjusted < uint256(_reserve0) * _reserve1 * 1000 ** 2) revert K();", ""],
  ["Pair: burn làm tròn lên", PAIR, "amount0 = (liquidity * balance0) / _totalSupply;", "amount0 = (liquidity * balance0 + _totalSupply - 1) / _totalSupply;"],
  ["Pair: burn chia theo dự trữ thay vì số dư thực", PAIR, "amount0 = (liquidity * balance0) / _totalSupply;", "amount0 = (liquidity * _reserve0) / _totalSupply;"],
  ["Pair: góp sau lấy max thay vì min", PAIR, "liquidity = Math.min(", "liquidity = Math.max("],
  ["Pair: không khóa 1000 LP đầu", PAIR, "liquidity = root - MINIMUM_LIQUIDITY;\n            _mint(BURN_ADDRESS, MINIMUM_LIQUIDITY);", "liquidity = root;"],
  ["Pair: khóa 1000 LP ở chính Pair thay vì 0x…dEaD", PAIR, "_mint(BURN_ADDRESS, MINIMUM_LIQUIDITY);", "_mint(address(this), MINIMUM_LIQUIDITY);"],
  ["Pair: bỏ khóa chống vào lại", PAIR, "if (unlocked != 1) revert Locked();", ""],
  ["Pair: bỏ giới hạn uint112", PAIR, "if (balance0 > type(uint112).max || balance1 > type(uint112).max) revert Overflow();", ""],
  ["Pair: cho phép gửi ra chính địa chỉ token", PAIR, "if (to == _token0 || to == _token1) revert InvalidTo();", ""],
  ["Pair: initialize không kiểm người gọi", PAIR, "if (msg.sender != factory) revert Forbidden();", ""],
  ["Pair: nhận data khác rỗng mà không làm gì", PAIR, "if (data.length != 0) revert FlashSwapDisabled();", ""],
  ["Pair (E2): oracle cộng giá SAU giao dịch", PAIR, "price0CumulativeLast += ((uint256(_reserve1) << 112) / _reserve0) * timeElapsed;", "price0CumulativeLast += ((balance1 << 112) / balance0) * timeElapsed;"],
  ["Library: getAmountOut dùng 998", LIB, "uint256 amountInWithFee = amountIn * 997;", "uint256 amountInWithFee = amountIn * 998;"],
  ["Library: getAmountIn bỏ +1 làm tròn lên", LIB, "/ ((reserveOut - amountOut) * 997) + 1;", "/ ((reserveOut - amountOut) * 997);"],
  ["Library: sortTokens bỏ kiểm address(0)", LIB, "if (token0 == address(0)) revert ZeroAddress();", ""],
  ["Factory: không ghi getPair chiều ngược", FACTORY, "getPair[token1][token0] = pair;", ""],
  ["Factory: cho tạo trùng pool", FACTORY, "if (getPair[token0][token1] != address(0)) revert PairExists();", ""],
  ["Router: bỏ kiểm deadline", ROUTER, "if (block.timestamp > deadline) revert Expired();", ""],
  ["Router: bỏ kiểm amountOutMin", ROUTER, "if (amounts[amounts.length - 1] < amountOutMin) revert InsufficientOutputAmount();", ""],
  ["Router: bỏ kiểm amountInMax", ROUTER, "if (amounts[0] > amountInMax) revert ExcessiveInputAmount();", ""],
  ["Router: bỏ kiểm amountBMin khi góp", ROUTER, "if (amountBOptimal < amountBMin) revert InsufficientBAmount();", ""],
  ["Router: bỏ kiểm amountAMin khi rút", ROUTER, "if (amountA < amountAMin) revert InsufficientAAmount();", ""],
  ["Router: góp nguyên lượng mong muốn, không dùng quote", ROUTER, "(amountA, amountB) = (amountADesired, amountBOptimal);", "(amountA, amountB) = (amountADesired, amountBDesired);"],
  ["Router: chặng giữa gửi về Router thay vì Pair kế tiếp", ROUTER, "address to = i < path.length - 2 ? IDexFactory(factory).getPair(output, path[i + 2]) : _to;", "address to = i < path.length - 2 ? address(this) : _to;"],
  ["Router: removeLiquidity trả lượng sai thứ tự", ROUTER, "(amountA, amountB) = tokenA == token0 ? (amount0, amount1) : (amount1, amount0);", "(amountA, amountB) = (amount0, amount1);"],
  ["TestToken: faucet không chờ", TOKEN, "if (next != 0) revert FaucetCooldown(next);", ""],
];

const SKIP = new Set(["node_modules", "artifacts", "cache", "coverage", "typechain-types", "deployments"]);
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), "dex-mut-"));
const NM = path.join(TMP, "node_modules");
function cleanup() {
  try { fs.unlinkSync(NM); } catch {} // gỡ junction trước: không bao giờ đụng node_modules thật
  fs.rmSync(TMP, { recursive: true, force: true });
}
process.on("SIGINT", () => { cleanup(); process.exit(1); });

fs.cpSync(ROOT, TMP, {
  recursive: true,
  filter: (src) => !(path.dirname(src) === path.resolve(ROOT) && (SKIP.has(path.basename(src)) || path.basename(src) === ".env")),
});
fs.symlinkSync(path.join(ROOT, "node_modules"), NM, process.platform === "win32" ? "junction" : "dir");

const files = [...new Set(MUTANTS.map((m) => m[1]))];
const original = {};
for (const f of files) original[f] = fs.readFileSync(path.join(TMP, f), "utf8").replace(/\r\n/g, "\n");
const restore = () => { for (const f in original) fs.writeFileSync(path.join(TMP, f), original[f]); };

// Chỉ tính "bắt được" khi có ca kiểm thử TRƯỢT thật hoặc biên dịch lỗi; lệnh chết vì lý do khác là LỖI.
function runCheck(cmd) {
  const r = spawnSync(cmd[0], cmd.slice(1), { cwd: TMP, encoding: "utf8", shell: true, env: { ...process.env, INV_SEEDS: "5" } });
  const out = (r.stdout ?? "") + (r.stderr ?? "");
  const m = out.match(/(\d+) failing/);
  const failing = m ? Number(m[1]) : 0;
  if (failing > 0) return { verdict: "killed", note: `${failing} ca trượt` };
  if (r.status === 0) return { verdict: "passed", note: "" };
  if (/Error HH600: Compilation failed/.test(out)) return { verdict: "killed", note: "biên dịch lỗi" };
  return { verdict: "error", note: `mã thoát ${r.status}, không thấy ca trượt:\n${out.slice(-800)}` };
}

let survived = 0;
let errors = 0;
try {
  restore();
  const base = runCheck(MOCHA);
  if (base.verdict !== "passed") throw new Error(`mốc trên mã gốc không đạt (${base.note})`);
  console.log("MỐC ĐẠT   npx hardhat test (mã gốc)");
  for (const [name, file, from, to] of MUTANTS) {
    restore();
    const src = original[file];
    if (src.split(from).length !== 2) throw new Error(`đoạn mã của đột biến "${name}" không xuất hiện đúng 1 lần`);
    fs.writeFileSync(path.join(TMP, file), src.replace(from, to));
    const { verdict, note } = runCheck(MOCHA);
    if (verdict === "error") errors++;
    else if (verdict === "passed") survived++;
    const label = verdict === "killed" ? "BỊ BẮT  " : verdict === "error" ? "LỖI CHẠY" : "SỐNG SÓT";
    console.log(`${label}  ${name}${note ? `  (${note})` : ""}`);
  }
} finally {
  cleanup();
}
console.log(`\n${MUTANTS.length - survived - errors}/${MUTANTS.length} đột biến bị bộ kiểm thử bắt` +
  `${errors ? `, ${errors} lần chạy lỗi (chạy lại)` : ""}.`);
process.exit(survived || errors ? 1 : 0);
