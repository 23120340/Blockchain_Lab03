const { expect } = require("chai");
const { ethers } = require("hardhat");
const { loadFixture } = require("@nomicfoundation/hardhat-network-helpers");
const { deployDex } = require("./helpers");

describe("DexFactory", function () {
  it("tạo pool, sắp xếp token0 < token1, getPair hai chiều, phát PairCreated", async function () {
    const { factory, tka, tkb } = await loadFixture(deployDex);
    const [a, b] = [await tka.getAddress(), await tkb.getAddress()];
    const [t0, t1] = a.toLowerCase() < b.toLowerCase() ? [a, b] : [b, a];

    // CREATE2: địa chỉ Pair xác định trước từ salt keccak256(token0, token1) và mã khởi tạo.
    const salt = ethers.keccak256(ethers.solidityPacked(["address", "address"], [t0, t1]));
    const initCodeHash = ethers.keccak256((await ethers.getContractFactory("DexPair")).bytecode);
    const predicted = ethers.getCreate2Address(await factory.getAddress(), salt, initCodeHash);

    await expect(factory.createPair(b, a)).to.emit(factory, "PairCreated").withArgs(t0, t1, predicted, 1n);
    expect(await factory.getPair(a, b)).to.equal(predicted);
    expect(await factory.getPair(b, a)).to.equal(predicted);
    expect(await factory.allPairs(0)).to.equal(predicted);
    expect(await factory.allPairsLength()).to.equal(1n);

    const pair = await ethers.getContractAt("DexPair", predicted);
    expect(await pair.token0()).to.equal(t0);
    expect(await pair.token1()).to.equal(t1);
    expect(await pair.factory()).to.equal(await factory.getAddress());
  });

  it("getPair trả address(0) khi chưa có pool", async function () {
    const { factory, tka, tkc } = await loadFixture(deployDex);
    expect(await factory.getPair(await tka.getAddress(), await tkc.getAddress())).to.equal(ethers.ZeroAddress);
  });

  it("revert IdenticalAddresses, ZeroAddress, PairExists", async function () {
    const { factory, tka, tkb } = await loadFixture(deployDex);
    const [a, b] = [await tka.getAddress(), await tkb.getAddress()];
    await expect(factory.createPair(a, a)).to.be.revertedWithCustomError(factory, "IdenticalAddresses");
    await expect(factory.createPair(a, ethers.ZeroAddress)).to.be.revertedWithCustomError(factory, "ZeroAddress");
    await expect(factory.createPair(ethers.ZeroAddress, a)).to.be.revertedWithCustomError(factory, "ZeroAddress");
    await factory.createPair(a, b);
    await expect(factory.createPair(a, b)).to.be.revertedWithCustomError(factory, "PairExists");
    await expect(factory.createPair(b, a)).to.be.revertedWithCustomError(factory, "PairExists");
  });

  it("nhiều pool được liệt kê theo thứ tự tạo", async function () {
    const { factory, tka, tkb, tkc } = await loadFixture(deployDex);
    await factory.createPair(await tka.getAddress(), await tkb.getAddress());
    await expect(factory.createPair(await tkb.getAddress(), await tkc.getAddress()))
      .to.emit(factory, "PairCreated")
      .withArgs(ethers.isAddress, ethers.isAddress, ethers.isAddress, 2n);
    expect(await factory.allPairsLength()).to.equal(2n);
    expect(await factory.allPairs(1)).to.equal(await factory.getPair(await tkb.getAddress(), await tkc.getAddress()));
  });
});
