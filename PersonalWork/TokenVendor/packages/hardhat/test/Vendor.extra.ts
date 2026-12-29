import { network } from "hardhat";
import { expect } from "chai";
import type { Vendor, YourToken } from "../types/ethers-contracts/index.js";

// Extra cases the official suite does not cover.
describe("Token Vendor: extra checks", function () {
  async function setup() {
    const { ethers } = await network.create();
    const [owner, user] = await ethers.getSigners();
    const token = (await (
      await ethers.getContractFactory("contracts/YourToken.sol:YourToken")
    ).deploy()) as unknown as YourToken;
    const vendor = (await (
      await ethers.getContractFactory("contracts/Vendor.sol:Vendor")
    ).deploy(await token.getAddress())) as unknown as Vendor;
    await token.transfer(await vendor.getAddress(), ethers.parseEther("1000"));
    await vendor.connect(user).buyTokens({ value: ethers.parseEther("0.1") });
    return { ethers, owner, user, token, vendor };
  }

  it("cannot sell without approving first, and nothing moves", async function () {
    const { ethers, user, token, vendor } = await setup();
    await expect(vendor.connect(user).sellTokens(1000n)).to.be.revertedWithCustomError(
      token,
      "ERC20InsufficientAllowance",
    );
    expect(await token.balanceOf(user.address)).to.equal(ethers.parseEther("10"));
  });

  it("cannot sell more tokens than the seller owns", async function () {
    const { ethers, user, token, vendor } = await setup();
    // The user gives most tokens away, while the Vendor still has enough ETH
    await token.connect(user).transfer(await vendor.getAddress(), ethers.parseEther("9"));
    await token.connect(user).approve(await vendor.getAddress(), ethers.parseEther("10"));
    await expect(vendor.connect(user).sellTokens(ethers.parseEther("10"))).to.be.revertedWithCustomError(
      token,
      "ERC20InsufficientBalance",
    );
  });

  it("buying then selling everything returns the Vendor to its starting state", async function () {
    const { ethers, user, token, vendor } = await setup();
    const address = await vendor.getAddress();
    await token.connect(user).approve(address, ethers.parseEther("10"));
    await vendor.connect(user).sellTokens(ethers.parseEther("10"));
    expect(await token.balanceOf(address)).to.equal(ethers.parseEther("1000"));
    expect(await ethers.provider.getBalance(address)).to.equal(0n);
  });
});
