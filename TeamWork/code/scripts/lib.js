// Tiện ích dùng chung cho các script: đọc/ghi deployments/<network>.json và xuất ABI cho frontend.
const fs = require("fs");
const path = require("path");
const hre = require("hardhat");

const CODE = path.join(__dirname, "..");
// Trong repo: Blockchain_Lab03/TeamWork/{code,frontend}. Trong ZIP nộp: Code/ (nội dung code/) và Code/frontend/.
const FRONTEND = [path.join(CODE, "..", "frontend"), path.join(CODE, "frontend")].find((p) => fs.existsSync(path.join(p, "package.json"))) || path.join(CODE, "frontend");

function deploymentPath(network = hre.network.name) {
  return path.join(CODE, "deployments", `${network}.json`);
}

function readDeployment(network = hre.network.name) {
  const p = deploymentPath(network);
  if (!fs.existsSync(p)) throw new Error(`Chưa có ${path.relative(CODE, p)}: chạy scripts/deploy.js trên mạng ${network} trước.`);
  return JSON.parse(fs.readFileSync(p, "utf8"));
}

/** Ghi deployments/<network>.json và bản sao cho frontend (frontend/public/deployments). */
function writeDeployment(data, network = hre.network.name) {
  const json = JSON.stringify(data, null, 2) + "\n";
  fs.mkdirSync(path.dirname(deploymentPath(network)), { recursive: true });
  fs.writeFileSync(deploymentPath(network), json);
  const pub = path.join(FRONTEND, "public", "deployments");
  if (fs.existsSync(FRONTEND)) {
    fs.mkdirSync(pub, { recursive: true });
    fs.writeFileSync(path.join(pub, `${network}.json`), json);
  }
  return deploymentPath(network);
}

/** Xuất ABI của các contract giao diện cần sang frontend/src/abi. */
async function exportAbis() {
  if (!fs.existsSync(FRONTEND)) return null;
  const out = path.join(FRONTEND, "src", "abi");
  fs.mkdirSync(out, { recursive: true });
  for (const name of ["DexFactory", "DexPair", "DexRouter", "TestToken", "DexTwapOracle"]) {
    const { abi } = await hre.artifacts.readArtifact(name);
    fs.writeFileSync(path.join(out, `${name}.json`), JSON.stringify(abi, null, 2) + "\n");
  }
  return out;
}

const fmt = (v, d = 18, digits = 6) => {
  const s = hre.ethers.formatUnits(v, d);
  const [i, f = ""] = s.split(".");
  return f ? `${i}.${f.slice(0, digits).replace(/0+$/, "") || "0"}` : i;
};

module.exports = { readDeployment, writeDeployment, exportAbis, deploymentPath, fmt };
