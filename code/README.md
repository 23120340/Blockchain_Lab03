# DEX Lab03: sàn phi tập trung AMM tích không đổi (x · y = k)

Sàn phi tập trung theo thiết kế Uniswap v2, tự viết lại bằng Solidity 0.8.24 trên OpenZeppelin 5.6.1. Có Factory, Pair (kiêm LP token), Router, oracle TWAP (mở rộng E2) và web dApp React để swap, góp và rút thanh khoản, xem pool, nhận token thử.

Chạy trên mạng Hardhat cục bộ (chainId 31337) và testnet Sepolia (chainId 11155111). Không dùng tiền thật.

## Cấu trúc

```text
code/                      
├── contracts/
│   ├── DexFactory.sol     tạo đúng một Pair cho mỗi cặp token (CREATE2), sổ đăng ký allPairs
│   ├── DexPair.sol        giữ dự trữ, mint/burn LP, swap có kiểm bất biến k, skim/sync, giá cộng dồn TWAP
│   ├── DexRouter.sol      lớp an toàn cho người dùng: amountOutMin/amountInMax, amountAMin/amountBMin, deadline
│   ├── DexTwapOracle.sol  oracle giá trung bình theo thời gian (mở rộng E2)
│   ├── DexErrors.sol      custom error dùng chung
│   ├── libraries/DexLibrary.sol   getAmountOut, getAmountIn, quote, getAmountsOut/In
│   └── test/              TestToken (có faucet) + token độc / không chuẩn chỉ dùng cho kiểm thử
├── test/                  factory, pair, router, vectors, invariants, attacks, oracle, token
├── scripts/               deploy, seed, verify, sandwich-demo, mutation, export-abi
├── deployments/           localhost.json, sepolia.json (do deploy.js sinh ra)
└── hardhat.config.js
frontend/                  Vite + React + Tailwind + ethers 6.17
```

## Cài đặt

Cần Node.js 20 trở lên (đã chạy với Node 24) và trình duyệt có MetaMask.

```bash
cd code && npm ci
cd ../frontend && npm ci
```

## Kiểm thử

Chạy trong `code/`:

| Lệnh | Nội dung |
| --- | --- |
| `npx hardhat test` | 83 ca: unit test mọi hàm và custom error, 7 ca số mẫu so khớp từng wei, kiểm thử bất biến ngẫu nhiên 20 seed × 200 thao tác, kịch bản tấn công, oracle TWAP (khoảng 1 phút) |
| `npx hardhat coverage` | Độ phủ dòng và nhánh |
| `npm run gas` | Bảng gas của từng hàm |
| `npm run test:mutation` | Cài 27 lỗi cố ý vào contract, kỳ vọng bộ kiểm thử bắt được tất cả (khoảng 15 phút) |

Đặt `INV_SEEDS` / `INV_STEPS` để đổi số seed và số thao tác của kiểm thử bất biến, ví dụ `INV_SEEDS=3`.

## Chạy cục bộ

1. Mở mạng Hardhat (giữ cửa sổ này chạy):
   ```bash
   cd code && npx hardhat node
   ```
2. Ở cửa sổ khác, triển khai Factory, Router, ba token thử (TKA, TKB 18 số thập phân, TKC 6 số thập phân), hai pool có thanh khoản mồi (TKA/TKB, TKB/TKC; không có TKA/TKC để thử swap hai chặng) và oracle TWAP:
   ```bash
   cd code && npx hardhat run scripts/deploy.js --network localhost
   ```
   Script ghi địa chỉ ra `deployments/localhost.json`, chép sang `frontend/public/deployments/` và xuất ABI sang `frontend/src/abi/`.
3. Chạy web dApp:
   ```bash
   cd frontend && npm run dev
   ```
   rồi mở http://localhost:5173.
4. Trong MetaMask: thêm mạng RPC `http://127.0.0.1:8545`, chainId `31337`, ký hiệu `ETH`. Nhập khóa riêng của một tài khoản thử mà `npx hardhat node` in ra, ví dụ tài khoản #1. Các khóa này công khai, chỉ dùng trên mạng thử.
5. Nhận token ở màn Faucet (1000 token mỗi 10 phút). Muốn nhiều hơn thì cấp thẳng từ người triển khai:
   ```bash
   # bash
   TO=0xĐịaChỉVí npx hardhat run scripts/seed.js --network localhost
   # PowerShell
   $env:TO="0xĐịaChỉVí"; npx hardhat run scripts/seed.js --network localhost
   ```

Mỗi lần khởi động lại `hardhat node`, chạy lại bước 2. Trong MetaMask, vào Cài đặt → Nâng cao → Xóa dữ liệu tab hoạt động, để ví không giữ nonce cũ.

## Demo tấn công kẹp (sandwich)

```bash
cd code && npx hardhat run scripts/sandwich-demo.js
```

Kẻ tấn công đọc giao dịch đang chờ của nạn nhân trong mempool. Nó chen lệnh mua với phí ưu tiên cao hơn và lệnh bán với phí thấp hơn, nên cả ba giao dịch vào cùng một khối. Với dung sai 0,5%, giao dịch của nạn nhân revert `InsufficientOutputAmount`. Với dung sai 50%, nạn nhân nhận ít hơn báo giá 9,24% và kẻ tấn công lãi.

## Triển khai lên Sepolia

1. Tạo một ví mới chỉ chứa ETH thử (lấy từ faucet Sepolia). Chép `.env.example` thành `.env` rồi điền `SEPOLIA_RPC_URL`, `PRIVATE_KEY`, `ETHERSCAN_API_KEY`. Tệp `.env` không được commit.
2. Triển khai:
   ```bash
   npx hardhat run scripts/deploy.js --network sepolia
   ```
   Script ghi địa chỉ ra `deployments/sepolia.json`.
3. Xác minh mã trên Etherscan cho mọi contract, kể cả hai Pair:
   ```bash
   npx hardhat run scripts/verify.js --network sepolia
   ```
4. Build frontend (`npm run build` trong `frontend/`) rồi đưa `frontend/dist/` lên bất kỳ máy chủ tĩnh nào. Giao diện tự nhận mọi mạng có tệp trong `deployments/`.

## Lưu ý an toàn

- Luôn giao dịch qua Router hoặc giao diện. Nếu chuyển token thẳng vào Pair rồi gọi `swap` ở giao dịch sau, người khác lấy được phần chênh bằng `skim`.
- Giao diện chỉ approve đúng lượng cần dùng, không approve vô hạn. Nếu allowance cũ khác 0, giao diện đặt về 0 trước (theo EIP-20).
- Nhập token theo địa chỉ luôn kèm cảnh báo, vì ai cũng tạo được token trùng tên.
- Token thu phí khi chuyển (fee-on-transfer) và token tự đổi số dư (rebasing) nằm ngoài phạm vi hỗ trợ.

## Nguồn tham khảo

Thiết kế và công thức bám theo whitepaper Uniswap v2 Core và mã nguồn v2-core / v2-periphery (giấy phép GPL-3.0). Mã ở đây được viết lại cho Solidity 0.8 chứ không sao chép. Các khác biệt chính so với bản gốc:

- 1000 LP đầu tiên bị khóa ở địa chỉ `0x…dEaD`, vì OpenZeppelin 5 không cho mint tới `address(0)`.
- Lỗi dùng custom error thay cho chuỗi `require`.
- Router tra địa chỉ Pair qua `factory.getPair` thay vì tính bằng hash mã khởi tạo.
- Pair revert `FlashSwapDisabled` khi `data` khác rỗng, vì flash swap thuộc mở rộng E4, chưa làm.
