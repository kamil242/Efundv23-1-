const TestToken = artifacts.require("TestToken");
const BulkTokenDistributor = artifacts.require("BulkTokenDistributor");

module.exports = async function (deployer, network, accounts) {
  await deployer.deploy(TestToken, web3.utils.toWei("1000000", "ether"));
  const token = await TestToken.deployed();
  await deployer.deploy(BulkTokenDistributor);
  const distributor = await BulkTokenDistributor.deployed();
  await token.transfer(distributor.address, web3.utils.toWei("10000", "ether"));
};
