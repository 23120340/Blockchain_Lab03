# Lab03: Speedrun Ethereum

Bài tập gồm hai phần: cá nhân làm challenge 0 đến 5, nhóm viết báo cáo và làm demo mở rộng cho challenge 4 (Build a DEX).

```
PersonalWork/               bài cá nhân
  Tokenization/             challenge 0
  Crowdfunding/             challenge 1
  TokenVendor/              challenge 2
  DiceGame/                 challenge 3
  BuildADEX/                challenge 4
  Oracles/                  challenge 5
TeamWork/                   bài nhóm
  report/                   báo cáo nhóm (Report.pdf)
  code/                     demo mở rộng: DEX theo thiết kế Uniswap v2
  frontend/                 web của demo mở rộng
  make_submission.py        đóng gói bài nộp
```

## Bài cá nhân

| # | Challenge | Bài làm |
| --- | --- | --- |
| 0 | [Tokenization](https://speedrunethereum.com/challenge/tokenization) | [PersonalWork/Tokenization](PersonalWork/Tokenization/), [web](https://tokenization-theta.vercel.app), [Etherscan](https://sepolia.etherscan.io/address/0x2bec30f97d5a866c98018b80555d5dcf20e06469) |
| 1 | [Crowdfunding](https://speedrunethereum.com/challenge/crowdfunding) | [PersonalWork/Crowdfunding](PersonalWork/Crowdfunding/), [web](https://crowdfunding-coral-six.vercel.app/crowdfund), [Etherscan](https://sepolia.etherscan.io/address/0xc7259365fb1b83a21147941edd1289ab4c9226bb) |
| 2 | [Token Vendor](https://speedrunethereum.com/challenge/token-vendor) | [PersonalWork/TokenVendor](PersonalWork/TokenVendor/) (chưa lên Sepolia) |
| 3 | [Dice Game](https://speedrunethereum.com/challenge/dice-game) | [PersonalWork/DiceGame](PersonalWork/DiceGame/) (chưa lên Sepolia) |
| 4 | [Build a DEX](https://speedrunethereum.com/challenge/dex) | [PersonalWork/BuildADEX](PersonalWork/BuildADEX/), [web](https://buildadex.vercel.app/dex), [Etherscan](https://sepolia.etherscan.io/address/0x2fd785c55cdbb9a9fea430f34d9e214e890e09bf) |
| 5 | [Oracles](https://speedrunethereum.com/challenge/oracles) | [PersonalWork/Oracles](PersonalWork/Oracles/) (chưa lên Sepolia) |

Chạy challenge 4 (cần Node 22.13 trở lên và Yarn):

```bash
cd PersonalWork/BuildADEX
yarn install
yarn test            # 12 ca chính thức + 10 ca viết thêm

yarn chain           # terminal 1
yarn deploy --reset  # terminal 2
yarn start           # terminal 3, mở http://localhost:3000/dex
```

Web đang trỏ Sepolia. Muốn dùng chain trên máy, đổi `chains.sepolia` thành `chains.hardhat` trong `packages/nextjs/scaffold.config.ts` trước khi `yarn start`.

Triển khai lên Sepolia và nộp: xem [HUONG_DAN_NOP.md](PersonalWork/BuildADEX/HUONG_DAN_NOP.md).

## Bài nhóm

Báo cáo: [Report.pdf](TeamWork/report/Report.pdf). Chạy demo mở rộng:

```bash
cd TeamWork/code && npm ci
npx hardhat test                            # 83 ca
npx hardhat run scripts/sandwich-demo.js    # tấn công kẹp, có và không có giới hạn trượt giá
```

Chạy web: xem [TeamWork/code/README.md](TeamWork/code/README.md).

Đóng gói: đặt `<MSSV>.pdf` của từng thành viên vào `TeamWork/ca_nhan/`, rồi chạy `python TeamWork/make_submission.py`.
