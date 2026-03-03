const { ethers } = require("ethers");
require("dotenv").config({ path: "./.env" });

async function main() {
  const RPC_URL = process.env.RPC_URL;
  const PRIVATE_KEY = process.env.PRIVATE_KEY;
  const CONTRACT_ADDRESS = process.env.CONTRACT_ADDRESS;
  if (!RPC_URL || !PRIVATE_KEY || !CONTRACT_ADDRESS) {
    console.error("Missing RPC_URL, PRIVATE_KEY, or CONTRACT_ADDRESS in .env");
    process.exit(1);
  }

  const provider = new ethers.JsonRpcProvider(RPC_URL);
  const wallet = new ethers.Wallet(PRIVATE_KEY, provider);
  const abi = [
    "function bulkDistribute(uint256,address[],uint256[]) returns (uint256,uint256)",
    "function owner() view returns (address)"
  ];
  const contract = new ethers.Contract(CONTRACT_ADDRESS, abi, wallet);

  const owner = await contract.owner();
  const signerAddr = await wallet.getAddress();
  if (owner.toLowerCase() !== signerAddr.toLowerCase()) {
    console.error("Signer is not contract owner");
    process.exit(1);
  }

  const recipients = (process.env.BULK_RECIPIENTS || "")
    .split(",")
    .map(s => s.trim())
    .filter(Boolean);

  const amountsEth = (process.env.BULK_AMOUNTS || "")
    .split(",")
    .map(s => s.trim())
    .filter(Boolean);

  if (!recipients.length || recipients.length !== amountsEth.length) {
    console.error("Provide BULK_RECIPIENTS and BULK_AMOUNTS as comma-separated lists of equal length");
    process.exit(1);
  }
  if (recipients.length > 50) {
    console.error("Too many recipients (max 50)");
    process.exit(1);
  }

  const amountsWei = amountsEth.map(v => ethers.parseEther(v));
  const schemeId = BigInt(Number(process.env.SCHEME_ID || 0));

  console.log("Sending bulkDistribute...");
  const tx = await contract.bulkDistribute(schemeId, recipients, amountsWei);
  console.log("Submitted:", tx.hash);
  const rc = await tx.wait();
  console.log("Confirmed with status:", rc.status);
}

main().catch(err => {
  console.error(err);
  process.exit(1);
});
