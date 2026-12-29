// Cấp token thử (và ETH trên mạng cục bộ) cho một ví, ví dụ ví MetaMask dùng để demo.
//   TO=0xĐịaChỉVí npx hardhat run scripts/seed.js --network localhost
// Trên Sepolia chỉ chuyển token (ETH thử lấy từ faucet Sepolia).
const hre = require("hardhat");
const { readDeployment, fmt } = require("./lib");

const { ethers, network } = hre;

async function main() {
  const to = process.env.TO;
  if (!to || !ethers.isAddress(to)) throw new Error("Đặt biến môi trường TO=<địa chỉ ví nhận>.");
  const dep = readDeployment();
  const [deployer] = await ethers.getSigners();
  for (const t of dep.tokens) {
    const c = await ethers.getContractAt("TestToken", t.address);
    const amount = ethers.parseUnits("5000", t.decimals);
    await (await c.connect(deployer).transfer(to, amount)).wait();
    console.log(`${t.symbol}: +5000 → ${to} (số dư ${fmt(await c.balanceOf(to), t.decimals)})`);
  }
  if (network.name === "localhost" || network.name === "hardhat") {
    await (await deployer.sendTransaction({ to, value: ethers.parseEther("10") })).wait();
    console.log(`ETH: +10 → ${to}`);
  }
}

main().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
