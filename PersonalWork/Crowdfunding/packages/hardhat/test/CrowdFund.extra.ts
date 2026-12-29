//
// Các ca viết thêm, ngoài bộ test chính thức ở CrowdFund.ts
//
import { network } from "hardhat";
import { expect } from "chai";
import type { FundingRecipient, CrowdFund } from "../types/ethers-contracts/index.js";

describe("CrowdFund: ca viết thêm", function () {
  let ethers: Awaited<ReturnType<typeof network.create>>["ethers"];
  let provider: Awaited<ReturnType<typeof network.create>>["provider"];
  let recipient: FundingRecipient;
  let crowdFund: CrowdFund;

  before(async function () {
    ({ ethers, provider } = await network.create());
  });

  beforeEach(async function () {
    recipient = (await (await ethers.getContractFactory("FundingRecipient")).deploy()) as unknown as FundingRecipient;
    const factory = await ethers.getContractFactory("CrowdFund");
    crowdFund = (await factory.deploy(await recipient.getAddress())) as unknown as CrowdFund;
  });

  const eth = (value: string) => ethers.parseEther(value);
  const heldBy = async (contract: { getAddress(): Promise<string> }) =>
    ethers.provider.getBalance(await contract.getAddress());
  const passDeadline = async () => {
    const next = Number(await crowdFund.deadline()) + 1;
    await provider.request({ method: "evm_setNextBlockTimestamp", params: [next] });
    await provider.request({ method: "evm_mine" });
  };

  it("đúng bằng ngưỡng 1 ETH thì thành công, thiếu 1 wei thì thất bại", async function () {
    await crowdFund.contribute({ value: eth("1") - 1n });
    const snapshot = await provider.request({ method: "evm_snapshot" });

    await passDeadline();
    await crowdFund.execute();
    expect(await crowdFund.openToWithdraw()).to.equal(true);
    expect(await recipient.completed()).to.equal(false);

    await provider.request({ method: "evm_revert", params: [snapshot] });
    await crowdFund.contribute({ value: 1n });
    await passDeadline();
    await crowdFund.execute();
    expect(await recipient.completed()).to.equal(true);
    expect(await heldBy(recipient)).to.equal(eth("1"));
  });

  it("execute() đúng tại hạn chót vẫn là quá sớm", async function () {
    const deadline = Number(await crowdFund.deadline());
    await provider.request({ method: "evm_setNextBlockTimestamp", params: [deadline] });
    await expect(crowdFund.execute()).to.be.revertedWithCustomError(crowdFund, "TooEarly");
  });

  it("thành công rồi thì contribute, gửi thẳng, withdraw, execute đều bị chặn, không kẹt tiền", async function () {
    const [owner] = await ethers.getSigners();
    await crowdFund.contribute({ value: eth("1") });
    await passDeadline();
    await crowdFund.execute();

    const to = await crowdFund.getAddress();
    for (const attempt of [
      () => crowdFund.contribute({ value: 1n }),
      () => owner.sendTransaction({ to, value: 1n }),
      () => crowdFund.withdraw(),
      () => crowdFund.execute(),
    ]) {
      await expect(attempt()).to.be.revertedWithCustomError(crowdFund, "AlreadyCompleted");
    }
    expect(await heldBy(crowdFund)).to.equal(0n);
  });

  it("đã mở rút tiền thì không thể chốt lại thành công bằng cách góp thêm", async function () {
    const [, victim, attacker] = await ethers.getSigners();
    await crowdFund.connect(victim).contribute({ value: eth("0.4") });
    await passDeadline();
    await crowdFund.execute();

    await crowdFund.connect(attacker).contribute({ value: eth("1") });
    await expect(crowdFund.connect(attacker).execute()).to.be.revertedWithCustomError(
      crowdFund,
      "AlreadyOpenToWithdraw",
    );

    await expect(crowdFund.connect(victim).withdraw()).to.changeEtherBalance(ethers, victim, eth("0.4"));
    await expect(crowdFund.connect(attacker).withdraw()).to.changeEtherBalance(ethers, attacker, eth("1"));
    expect(await heldBy(crowdFund)).to.equal(0n);
  });

  it("mỗi người chỉ rút được đúng phần của mình", async function () {
    const [, a, b, stranger] = await ethers.getSigners();
    await crowdFund.connect(a).contribute({ value: eth("0.1") });
    await crowdFund.connect(b).contribute({ value: eth("0.2") });
    await passDeadline();
    await crowdFund.execute();

    await expect(crowdFund.connect(stranger).withdraw()).to.changeEtherBalance(ethers, stranger, 0n);
    await expect(crowdFund.connect(a).withdraw()).to.changeEtherBalance(ethers, a, eth("0.1"));
    expect(await heldBy(crowdFund)).to.equal(eth("0.2"));
    await expect(crowdFund.connect(b).withdraw()).to.changeEtherBalance(ethers, b, eth("0.2"));
  });

  it("gửi ETH thẳng vào contract cũng phát sự kiện Contribution", async function () {
    const [owner] = await ethers.getSigners();
    await expect(owner.sendTransaction({ to: await crowdFund.getAddress(), value: 5n }))
      .to.emit(crowdFund, "Contribution")
      .withArgs(owner.address, 5n);
  });
});
