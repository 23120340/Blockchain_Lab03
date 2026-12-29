// Bước giao dịch dùng chung cho các màn.

/** Hạn chót = max(giờ máy, timestamp khối mới nhất) + số phút; tránh lệch khi mạng cục bộ đã tua thời gian. */
export async function deadlineFrom(provider, minutes) {
  const block = await provider.getBlock("latest");
  const now = Math.max(Math.floor(Date.now() / 1000), Number(block?.timestamp || 0));
  return BigInt(now + minutes * 60);
}

/**
 * Approve đúng lượng cần dùng, không vô hạn. Nếu allowance hiện tại khác 0 thì đặt về 0 trước
 * (khuyến nghị của EIP-20 để tránh tranh chấp khi đổi allowance).
 */
export async function approveExact(dex, token, spender, current, need, symbol) {
  if (current > 0n) {
    const rc0 = await dex.runTx(`Đặt lại quyền dùng ${symbol} về 0`, (s) => dex.makeToken(token, s).approve(spender, 0n));
    if (!rc0) return false;
  }
  const rc = await dex.runTx(`Cho phép dùng ${symbol}`, (s) => dex.makeToken(token, s).approve(spender, need));
  return !!rc;
}
