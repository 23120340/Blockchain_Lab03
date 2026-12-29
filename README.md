# Challenge 4: Build a DEX

Bài làm [Build a DEX](https://speedrunethereum.com/challenge/dex) của Speedrun Ethereum, kèm demo mở rộng và báo cáo nhóm.

| Thư mục | Nội dung |
| --- | --- |
| [challenge-dex](challenge-dex/) | Bài làm challenge: `DEX.sol` đổi ETH ↔ BAL theo `x * y = k`, web Scaffold-ETH 2 |
| [code](code/) | Demo mở rộng: DEX theo thiết kế Uniswap v2 (Factory, Pair, Router, oracle TWAP) |
| [frontend](frontend/) | Web của demo mở rộng (React, Vite) |
| [report](report/) | Báo cáo nhóm ([PDF](report/Report.pdf)) |

## Chạy challenge

Cần Node 22.13 trở lên và Yarn.

```bash
cd challenge-dex
yarn install
yarn test            # 12 ca chính thức + 10 ca viết thêm

yarn chain           # terminal 1
yarn deploy --reset  # terminal 2
yarn start           # terminal 3, mở http://localhost:3000/dex
```

Triển khai lên Sepolia và nộp: xem [HUONG_DAN_NOP.md](challenge-dex/HUONG_DAN_NOP.md).

## Chạy demo mở rộng

```bash
cd code && npm ci
npx hardhat test                            # 83 ca
npx hardhat run scripts/sandwich-demo.js    # tấn công kẹp, có và không có giới hạn trượt giá
```

Chạy web: xem [code/README.md](code/README.md).
