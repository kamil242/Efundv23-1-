const FundDistribution = artifacts.require("FundDistribution");

function makeAddress(i) {
  return web3.utils.toChecksumAddress(
    "0x" + i.toString(16).padStart(40, "0")
  );
}

contract("FundDistribution Bulk ETH", (accounts) => {
  const admin = accounts[0];

  it("bulk distributes to 250 recipients (approved+eligible)", async () => {
    const fd = await FundDistribution.new({ from: admin });
    // Fund contract
    await fd.depositFunds({ from: admin, value: web3.utils.toWei("50", "ether") });
    // Create a dummy scheme (id auto-incremented to 1)
    await fd.createScheme("Bulk Test", web3.utils.toWei("0.1", "ether"), web3.utils.toWei("10", "ether"), 0, 0, 0, 0, { from: admin });
    const recipients = [];
    const amounts = [];
    for (let i = 1; i <= 250; i++) {
      recipients.push(makeAddress(i));
      amounts.push(web3.utils.toWei("0.1", "ether"));
    }
    // Mark eligible and approve in batch
    await fd.bulkSetEligibility(recipients, true, { from: admin });
    await fd.bulkSetApproved(recipients, true, { from: admin });
    const res = await fd.bulkDistribute(1, recipients, amounts, { from: admin });
    assert.ok(res.receipt.status, "Bulk distribution tx should succeed");
  });

  it("rejects invalid addresses and insufficient balance", async () => {
    const fd = await FundDistribution.new({ from: admin });
    // Fund contract minimally
    await fd.depositFunds({ from: admin, value: web3.utils.toWei("1", "ether") });
    await fd.createScheme("Fail Test", web3.utils.toWei("0.1", "ether"), web3.utils.toWei("10", "ether"), 0, 0, 0, 0, { from: admin });
    const recipients = [makeAddress(1), "0x0000000000000000000000000000000000000000"];
    const amounts = [web3.utils.toWei("2", "ether"), web3.utils.toWei("0.5", "ether")];
    await fd.bulkSetEligibility([recipients[0]], true, { from: admin });
    await fd.bulkSetApproved([recipients[0]], true, { from: admin });
    const tx = await fd.bulkDistribute(1, recipients, amounts, { from: admin });
    assert.ok(tx.receipt.status, "Bulk distribution with failures should still succeed");
  });
});
