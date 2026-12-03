// End-to-end smoke test: pay the x402 /quote service and verify the
// settlement landed on-chain via the mirror node.
// Requires: facilitator (port 3001) + server (port 3000) running, funded accounts.
// Usage: npm run smoke
import "dotenv/config";
import { payService, getBalances } from "../agent/tools.js";
import { checkReceipt } from "../agent/tools.js";

console.log("Balances:", JSON.stringify(await getBalances()));
console.log("Paying /quote via x402...");
const paid = await payService();
console.log("Paid:", JSON.stringify(paid, null, 2));
if (!paid.txId) throw new Error("SMOKE FAILED: no settlement tx id");
const receipt = await checkReceipt(paid.txId);
console.log("Mirror node receipt:", JSON.stringify(receipt, null, 2));
if (receipt.status !== "SUCCESS") throw new Error(`SMOKE FAILED: tx status ${receipt.status}`);
console.log("\nSMOKE OK — paid request settled on Hedera Testnet.");
console.log(`HashScan: ${receipt.hashscan}`);
