require("@nomicfoundation/hardhat-toolbox");

// Khóa riêng, RPC URL và Etherscan API key chỉ nằm trong .env (không vào ZIP). Xem .env.example.
try {
  require("fs")
    .readFileSync(require("path").join(__dirname, ".env"), "utf8")
    .split(/\r?\n/)
    .forEach((line) => {
      const m = line.match(/^\s*([A-Z_][A-Z0-9_]*)\s*=\s*(.*)\s*$/);
      if (m && !process.env[m[1]]) process.env[m[1]] = m[2].replace(/^["']|["']$/g, "");
    });
} catch (_) {
  /* không có .env: chỉ chạy được mạng cục bộ */
}

const { SEPOLIA_RPC_URL, PRIVATE_KEY, ETHERSCAN_API_KEY } = process.env;

/** @type import('hardhat/config').HardhatUserConfig */
module.exports = {
  solidity: { version: "0.8.24", settings: { optimizer: { enabled: true, runs: 200 }, viaIR: true } },
  networks: {
    localhost: { url: "http://127.0.0.1:8545" },
    ...(SEPOLIA_RPC_URL && PRIVATE_KEY
      ? { sepolia: { url: SEPOLIA_RPC_URL, accounts: [PRIVATE_KEY], chainId: 11155111 } }
      : {}),
  },
  etherscan: { apiKey: ETHERSCAN_API_KEY || "" },
  gasReporter: { enabled: !!process.env.REPORT_GAS || process.env.npm_lifecycle_event === "gas", currency: "USD", noColors: true, outputFile: process.env.GAS_FILE },
  mocha: { timeout: 120000 },
};
