# Hướng dẫn nộp challenge "Build a DEX"

Chạy mọi lệnh trong thư mục `PersonalWork/BuildADEX`, bằng terminal thường (có bước nhập mật khẩu).
Chỉ dùng ví mới chứa ETH thử. Không gửi khóa riêng hay mật khẩu cho ai.

## 1. Tạo ví triển khai
```
yarn generate
```
Nhớ mật khẩu vừa đặt. **Xong khi:** màn hình in `Generated wallet address: 0x...`

## 2. Xin ETH Sepolia
Gửi ETH Sepolia vào địa chỉ ở bước 1 (từ faucet Sepolia bất kỳ hoặc từ ví khác). Pool cần 0,01 ETH, cộng thêm phí gas.
```
yarn account
```
**Xong khi:** dòng `sepolia` có balance khoảng 0,03 trở lên.

## 3. Triển khai contract
Muốn ví MetaMask của mình nhận sẵn 10 BAL thì tạo tệp `packages/hardhat/.env` có dòng `FRONTEND_ADDRESS=0xĐịaChỉVí`.
```
yarn deploy --network sepolia
```
**Xong khi:** in ra địa chỉ `Balloons`, `DEX` và dòng `Updated TypeScript contract definition file`.

## 4. Xác minh trên Etherscan
```
yarn verify --network sepolia
```
**Xong khi:** mở `https://sepolia.etherscan.io/address/<địa chỉ DEX>`, tab Contract có dấu tích xanh.

## 5. Đưa web lên Vercel
Trong `packages/nextjs/scaffold.config.ts`, đổi `chains.hardhat` thành `chains.sepolia`, rồi:
```
yarn vercel:login
yarn vercel --prod
```
**Xong khi:** mở link Vercel, trang `/dex` hiện số ETH và BAL trong pool, và swap thử được bằng MetaMask ở mạng Sepolia.

## 6. Nộp
Vào https://speedrunethereum.com/challenge/dex, kết nối ví, nộp hai link:
- Web: https://buildadex.vercel.app
- Etherscan: https://sepolia.etherscan.io/address/0x2fd785c55cdbb9a9fea430f34d9e214e890e09bf

Chụp màn hình trang submission để đưa vào file cá nhân. **Xong khi:** challenge hiện là đã nộp và đã có ảnh chụp.

## 7. Đẩy địa chỉ đã triển khai lên GitHub
```
git add . && git commit -m "Deploy to Sepolia" && git push
```

## 8. Đóng gói bài nộp của nhóm
Mỗi người có một file `<MSSV>.pdf` (link repo và ảnh chụp submission của challenge 0 đến 5). Đặt cả 4 file vào `../../TeamWork/ca_nhan/`, rồi:
```
python ../../TeamWork/make_submission.py
```
**Xong khi:** có `../../TeamWork/submission/<4 MSSV>.zip`, gồm 4 file cá nhân và báo cáo nhóm.

## Chạy thử trên máy
Trong `packages/nextjs/scaffold.config.ts`, đổi `chains.sepolia` thành `chains.hardhat` (nhớ đổi lại trước khi deploy web).
Ba terminal: `yarn chain`, `yarn deploy --reset`, `yarn start`, rồi mở http://localhost:3000/dex. Chạy test: `yarn test`.
