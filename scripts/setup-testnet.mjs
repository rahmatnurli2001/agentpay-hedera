// Setup after funding: verify balances, create the HCS audit topic and the
// PAY receipt token, then print the values to paste into .env.
// Usage: npm run setup   (requires funded OPERATOR_ID / MERCHANT_ID in .env)
import "dotenv/config";
import { getBalanceTinybar, getOperator, getMerchant } from "../shared/hedera.js";
import { createAuditTopic } from "../shared/hcs.js";
import { createPayToken } from "../shared/hts.js";

const operator = getOperator();
const merchant = getMerchant();

const opBal = await getBalanceTinybar(operator.id.toString());
const merchBal = await getBalanceTinybar(merchant.id.toString());
console.log(`Agent    ${operator.id}: ${opBal / 1e8} HBAR`);
console.log(`Merchant ${merchant.id}: ${merchBal / 1e8} HBAR`);
if (opBal === 0 || merchBal === 0) {
  console.error("\nERROR: one account has 0 balance. Fund both EVM addresses at the Hedera testnet faucet first.");
  process.exit(1);
}

const topicId = await createAuditTopic("AgentPay audit log");
console.log(`\nHCS audit topic created: ${topicId}`);

const token = await createPayToken();
console.log(`PAY receipt token created: ${token.tokenId} (tx ${token.txId})`);

console.log("\nAdd to .env:");
console.log(`HCS_TOPIC_ID=${topicId}`);
console.log(`PAY_TOKEN_ID=${token.tokenId}`);
