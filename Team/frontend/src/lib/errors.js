import { Interface } from "ethers";
import RouterAbi from "../abi/DexRouter.json";
import PairAbi from "../abi/DexPair.json";
import FactoryAbi from "../abi/DexFactory.json";
import TokenAbi from "../abi/TestToken.json";

// Dịch custom error của contract sang câu tiếng Việt (đặc tả mục "Quy tắc kỹ thuật").
const MESSAGES = {
  InsufficientOutputAmount: "Giá đã đổi vượt dung sai trượt giá",
  ExcessiveInputAmount: "Giá đã đổi vượt dung sai trượt giá: cần đưa vào nhiều hơn mức tối đa",
  Expired: "Giao dịch quá hạn, hãy thử lại",
  InsufficientAAmount: "Tỉ lệ pool đã đổi vượt dung sai trượt giá (token thứ nhất)",
  InsufficientBAmount: "Tỉ lệ pool đã đổi vượt dung sai trượt giá (token thứ hai)",
  InsufficientLiquidity: "Pool không đủ thanh khoản cho lượng này",
  InsufficientLiquidityMinted: "Lượng góp quá nhỏ: số LP nhận được bằng 0",
  InsufficientLiquidityBurned: "Lượng LP rút quá nhỏ: không nhận được token nào",
  InsufficientInputAmount: "Lượng đưa vào bằng 0",
  InsufficientAmount: "Lượng nhập bằng 0",
  InvalidPath: "Tuyến swap không hợp lệ",
  IdenticalAddresses: "Hai token phải khác nhau",
  ZeroAddress: "Địa chỉ token không hợp lệ",
  PairExists: "Pool cho cặp này đã tồn tại",
  K: "Giao dịch vi phạm bất biến x·y=k",
  Overflow: "Số dư pool vượt giới hạn uint112",
  Locked: "Pool đang bận (chặn gọi lồng nhau)",
  InvalidTo: "Không thể gửi token tới địa chỉ của chính token",
  Forbidden: "Không có quyền",
  FlashSwapDisabled: "Pool không hỗ trợ flash swap",
  FaucetCooldown: "Chưa hết thời gian chờ của vòi phát",
  ERC20InsufficientBalance: "Không đủ số dư token",
  ERC20InsufficientAllowance: "Chưa cho phép Router dùng đủ token",
  SafeERC20FailedOperation: "Token từ chối chuyển tiền",
};

const ifaces = [RouterAbi, PairAbi, FactoryAbi, TokenAbi].map((a) => new Interface(a));

function findData(e) {
  for (let cur = e, i = 0; cur && i < 6; cur = cur.error || cur.info?.error || cur.cause, i++) {
    if (typeof cur.data === "string" && cur.data.startsWith("0x") && cur.data.length >= 10) return cur.data;
    if (typeof cur.data?.data === "string") return cur.data.data;
  }
  return null;
}

export function translateError(e) {
  if (!e) return "Lỗi không xác định";
  if (e.code === "ACTION_REJECTED" || e.code === 4001 || e.info?.error?.code === 4001 || /user (rejected|denied)/i.test(e.message)) {
    return "Bạn đã hủy giao dịch";
  }
  const data = findData(e);
  if (data) {
    for (const iface of ifaces) {
      try {
        const parsed = iface.parseError(data);
        if (parsed) return MESSAGES[parsed.name] || `Contract từ chối: ${parsed.name}`;
      } catch {
        /* thử interface khác */
      }
    }
  }
  const name = e.revert?.name || (String(e.message).match(/custom error '?(\w+)/) || [])[1];
  if (name && MESSAGES[name]) return MESSAGES[name];
  if (e.code === "INSUFFICIENT_FUNDS" || /insufficient funds/i.test(e.message)) return "Không đủ ETH để trả phí gas";
  if (e.code === "NETWORK_ERROR" || /failed to fetch|ECONNREFUSED/i.test(e.message)) {
    return "Không kết nối được mạng: nút Hardhat đã chạy chưa?";
  }
  return e.shortMessage || e.reason || "Giao dịch thất bại";
}
