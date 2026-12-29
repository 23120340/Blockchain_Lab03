// Kiểm thử bổ sung của nhóm, ngoài bộ test chính thức ở DEX.ts.
import { network } from "hardhat";
import { expect } from "chai";
import type { Balloons, DEX, WithdrawReentrant } from "../types/ethers-contracts/index.js";

describe("Bổ sung: DEX", function () {
  let ethers: Awaited<ReturnType<typeof network.create>>["ethers"];
  const e = (v: string) => ethers.parseEther(v);

  before(async function () {
    ({ ethers } = await network.create());
  });

  async function pool(eth = "5", bal = "5") {
    const [owner, user, other] = await ethers.getSigners();
    const balloons = (await (await ethers.getContractFactory("Balloons")).deploy()) as unknown as Balloons;
    const dex = (await (
      await ethers.getContractFactory("contracts/DEX.sol:DEX")
    ).deploy(await balloons.getAddress())) as unknown as DEX;
    const dexAddress = await dex.getAddress();
    await balloons.approve(dexAddress, ethers.MaxUint256);
    await dex.init(e(bal), { value: e(eth) });
    await balloons.transfer(user.address, e("100"));
    const reserves = async () =>
      [await ethers.provider.getBalance(dexAddress), await balloons.balanceOf(dexAddress)] as const;
    return { owner, user, other, balloons, dex, dexAddress, reserves };
  }

  it("price: khớp ba ví dụ trong đề", async function () {
    const { dex } = await pool();
    const M = 10n ** 6n;
    expect(await dex.price(1000n, M, M)).to.equal(996n);
    expect(await dex.price(1000n, M, 5n * M)).to.equal(4980n);
    expect(await dex.price(100000n, M, 5n * M)).to.equal(453305n);
  });

  it("init: chưa approve thì revert và không ghi thanh khoản", async function () {
    const balloons = (await (await ethers.getContractFactory("Balloons")).deploy()) as unknown as Balloons;
    const dex = (await (
      await ethers.getContractFactory("contracts/DEX.sol:DEX")
    ).deploy(await balloons.getAddress())) as unknown as DEX;
    await expect(dex.init(e("5"), { value: e("5") })).to.be.revertedWithCustomError(
      balloons,
      "ERC20InsufficientAllowance",
    );
    expect(await dex.totalLiquidity()).to.equal(0n);
  });

  it("tokenToEth: trả đúng lượng ETH theo price()", async function () {
    const { user, balloons, dex, dexAddress, reserves } = await pool();
    await balloons.connect(user).approve(dexAddress, e("1"));
    const [ethR, balR] = await reserves();
    const out = await dex.price(e("1"), balR, ethR);
    await expect(dex.connect(user).tokenToEth(e("1")))
      .to.emit(dex, "TokenToEthSwap")
      .withArgs(user.address, e("1"), out);
    expect(await reserves()).to.deep.equal([ethR - out, balR + e("1")]);
  });

  it("tokenToEth và deposit: báo lỗi khi thiếu số dư hoặc thiếu allowance", async function () {
    const { user, other, dex } = await pool();
    await expect(dex.connect(other).tokenToEth(e("1")))
      .to.be.revertedWithCustomError(dex, "InsufficientTokenBalance")
      .withArgs(0n, e("1"));
    await expect(dex.connect(user).tokenToEth(e("1")))
      .to.be.revertedWithCustomError(dex, "InsufficientTokenAllowance")
      .withArgs(0n, e("1"));
    await expect(dex.connect(other).deposit({ value: e("1") }))
      .to.be.revertedWithCustomError(dex, "InsufficientTokenBalance")
      .withArgs(0n, e("1") + 1n);
    await expect(dex.connect(user).deposit({ value: e("1") }))
      .to.be.revertedWithCustomError(dex, "InsufficientTokenAllowance")
      .withArgs(0n, e("1") + 1n);
  });

  it("deposit: lượng $BAL và LPT đúng khi pool lệch tỉ lệ 1:1", async function () {
    const { user, balloons, dex, dexAddress } = await pool("5", "10");
    await balloons.connect(user).approve(dexAddress, e("100"));
    await expect(dex.connect(user).deposit({ value: e("1") }))
      .to.emit(dex, "LiquidityProvided")
      .withArgs(user.address, e("1"), e("1"), e("2") + 1n);
  });

  it("withdraw: trả đúng tỉ lệ cả ETH lẫn $BAL, rút hết thì pool rỗng", async function () {
    const { owner, dex, reserves } = await pool("5", "10");
    await expect(dex.withdraw(e("1")))
      .to.emit(dex, "LiquidityRemoved")
      .withArgs(owner.address, e("1"), e("2"), e("1"));
    await dex.withdraw(e("4"));
    expect(await reserves()).to.deep.equal([0n, 0n]);
    expect(await dex.totalLiquidity()).to.equal(0n);
  });

  it("phí: k không giảm sau swap và người góp rút ra được phần phí", async function () {
    const { user, balloons, dex, dexAddress, reserves } = await pool();
    await balloons.connect(user).approve(dexAddress, ethers.MaxUint256);
    let [x, y] = await reserves();
    for (let i = 1; i <= 20; i++) {
      if (i % 2) await dex.connect(user).ethToToken({ value: e("0.37") * BigInt(i) });
      else await dex.connect(user).tokenToEth(e("0.21") * BigInt(i));
      const [x1, y1] = await reserves();
      expect(x1 * y1 >= x * y, `k giảm ở lượt ${i}`).to.equal(true);
      [x, y] = [x1, y1];
    }
    expect(x * y > e("5") * e("5")).to.equal(true);
  });

  it("đổi đi rồi đổi về luôn lỗ phí, không thể có lãi", async function () {
    const { user, balloons, dex, dexAddress, reserves } = await pool();
    await balloons.connect(user).approve(dexAddress, ethers.MaxUint256);
    const [ethBefore] = await reserves();
    const balBefore = await balloons.balanceOf(user.address);
    await dex.connect(user).ethToToken({ value: e("1") });
    await dex.connect(user).tokenToEth((await balloons.balanceOf(user.address)) - balBefore);
    const [ethAfter] = await reserves();
    expect(ethAfter > ethBefore).to.equal(true);
  });

  it("withdraw: gọi lại ethToToken lúc nhận ETH chỉ thấy tỉ giá đúng", async function () {
    const { balloons, dexAddress } = await pool();
    const attacker = (await (
      await ethers.getContractFactory("WithdrawReentrant")
    ).deploy(dexAddress, { value: e("20") })) as unknown as WithdrawReentrant;
    await balloons.transfer(await attacker.getAddress(), e("10"));
    await attacker.join(e("5"));
    await attacker.attack(e("1"));
    // Pool còn lại xấp xỉ 5 ETH / 5 BAL. Nếu gửi ETH trước $BAL, kẻ tấn công sẽ thấy 5 ETH / 10 BAL.
    expect(await attacker.ethReserveSeen()).to.equal(e("5"));
    expect(await attacker.tokenReserveSeen()).to.be.closeTo(e("5"), 1n);
  });

  // Cùng tỉ lệ với demo của bản mở rộng (../../../../TeamWork/code/scripts/sandwich-demo.js): pool 1:1, nạn nhân đổi 1%, kẻ tấn công 5%.
  it("hạn chế đã biết: ethToToken không có mức nhận tối thiểu nên bị tấn công kẹp", async function () {
    const { user: victim, other: attacker, balloons, dex, dexAddress } = await pool("500", "500");
    const quoted = await dex.price(e("5"), e("500"), e("500"));

    await dex.connect(attacker).ethToToken({ value: e("25") });
    const victimBefore = await balloons.balanceOf(victim.address);
    await dex.connect(victim).ethToToken({ value: e("5") });
    const received = (await balloons.balanceOf(victim.address)) - victimBefore;

    const loot = await balloons.balanceOf(attacker.address);
    await balloons.connect(attacker).approve(dexAddress, loot);
    const ethBack = await dex.connect(attacker).tokenToEth.staticCall(loot);
    await dex.connect(attacker).tokenToEth(loot);

    const lossBps = ((quoted - received) * 10000n) / quoted;
    console.log(
      `      báo giá ${ethers.formatEther(quoted)}, nhận ${ethers.formatEther(received)} BAL (thiệt ${Number(lossBps) / 100}%), kẻ tấn công lãi ${ethers.formatEther(ethBack - e("25"))} ETH`,
    );
    expect(lossBps).to.equal(924n);
    expect(ethBack > e("25")).to.equal(true);
  });
});
