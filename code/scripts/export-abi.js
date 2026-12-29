// Xuất ABI các contract sang frontend/src/abi (deploy.js cũng tự gọi bước này).
//   npx hardhat run scripts/export-abi.js
const { exportAbis } = require("./lib");

exportAbis()
  .then((dir) => console.log(dir ? `Đã xuất ABI sang ${dir}` : "Không thấy thư mục frontend/"))
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  });
