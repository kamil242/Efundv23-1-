const TestToken = artifacts.require("TestToken");
const BulkTokenDistributor = artifacts.require("BulkTokenDistributor");

contract("BulkTokenDistributor", (accounts) => {
  const admin = accounts[0];
  const r1 = accounts[1];
  const r2 = accounts[2];
  const r3 = accounts[3];

  it("distributes tokens in bulk", async () => {
    const token = await TestToken.new(web3.utils.toWei("1000", "ether"), { from: admin });
    const dist = await BulkTokenDistributor.new({ from: admin });
    await token.transfer(dist.address, web3.utils.toWei("100", "ether"), { from: admin });
    const recipients = [r1, r2, r3];
    const amounts = [web3.utils.toWei("10", "ether"), web3.utils.toWei("20", "ether"), web3.utils.toWei("30", "ether")];
    const tx = await dist.bulkDistributeToken(token.address, recipients, amounts, { from: admin });
    const b1 = await token.balanceOf(r1);
    const b2 = await token.balanceOf(r2);
    const b3 = await token.balanceOf(r3);
    assert.equal(b1.toString(), amounts[0], "r1");
    assert.equal(b2.toString(), amounts[1], "r2");
    assert.equal(b3.toString(), amounts[2], "r3");
  });
});
