// Agent tools: pay the x402 service, check balances, schedule payments,
// and verify receipts. The agent loop (agent/index.js) exposes these to Gemini
// through the Hedera Agent Kit AI SDK, plus this plain `pay_service` tool
// implemented with @x402/fetch.
import "dotenv/config";
import { wrapFetchWithPaymentFromConfig, decodePaymentResponseHeader } from "@x402/fetch";
import { x402Client } from "@x402/core/client";
import { ExactHederaScheme } from "@x402/hedera/exact/client";
import { createClientHederaSigner } from "@x402/hedera";
import { AccountId, PrivateKey, ScheduleCreateTransaction, TransferTransaction, Hbar } from "@hiero-ledger/sdk";
import { getClient, getOperator, getBalanceTinybar, hashscanTx, waitForTx } from "../shared/hedera.js";
import { logPayment } from "../shared/hcs.js";
import { mintReceipt, transferReceipt } from "../shared/hts.js";
import { swapHbarForSauce as doSwapHbarForSauce } from "../shared/saucerswap.js";

const SERVICE_URL = process.env.SERVICE_URL ?? "http://localhost:3000";
const PRICE_TINYBAR = Number(process.env.PRICE_TINYBAR ?? 1_000_000);

let cachedFetch = null;
function getPaidFetch() {
  if (cachedFetch) return cachedFetch;
  const operator = getOperator();
  const signer = createClientHederaSigner(operator.id.toString(), operator.key, {
    network: "hedera:testnet",
  });
  cachedFetch = wrapFetchWithPaymentFromConfig(fetch, {
    schemes: [{ network: "hedera:testnet", client: new ExactHederaScheme(signer) }],
    // HBAR (asset 0.0.0) is NOT a default asset for hedera:testnet (the
    // default is USDC), so the client's spend controls reject the payment
    // unless HBAR is explicitly allowed here.
    spendControls: {
      allowedAssets: [{ network: "hedera:testnet", asset: "0.0.0", maxAmountPerPayment: "1000000" }],
    },
  });
  return cachedFetch;
}

/** Pay for /quote via x402 (402 -> sign -> retry -> 200), then audit-log + receipt. */
export async function payService() {
  const paidFetch = getPaidFetch();
  const res = await paidFetch(`${SERVICE_URL}/quote`);
  if (!res.ok) {
    const text = await res.text().catch(() => "");
    throw new Error(`quote failed: HTTP ${res.status} ${text.slice(0, 200)}`);
  }
  const data = await res.json();
  const settleHeader = res.headers.get("PAYMENT-RESPONSE") ?? res.headers.get("X-PAYMENT-RESPONSE");
  let settlement = null;
  if (settleHeader) {
    try { settlement = decodePaymentResponseHeader(settleHeader); } catch { /* ignore */ }
  }
  const entry = {
    service: `${SERVICE_URL}/quote`,
    txId: data.paid?.txId ?? settlement?.transaction ?? null,
    amountTinybar: PRICE_TINYBAR,
    hbarUsd: data.hbarUsd,
    hashscan: data.paid?.hashscan ?? null,
  };

  // Audit trail on HCS (best effort — never fail the answer on logging).
  const topicId = process.env.HCS_TOPIC_ID;
  if (topicId && entry.txId) {
    try {
      const logged = await logPayment(topicId, entry);
      entry.hcsTxId = logged.txId;
    } catch (err) { entry.hcsError = err.message; }
  }
  // HTS PAY receipt token (best effort).
  const tokenId = process.env.PAY_TOKEN_ID;
  if (tokenId && entry.txId) {
    try {
      await mintReceipt(tokenId, 1);
      const t = await transferReceipt(tokenId, getOperator().id.toString(), 1);
      entry.receiptTokenTxId = t.txId;
      entry.receiptTokenId = tokenId;
    } catch (err) { entry.receiptError = err.message; }
  }
  return entry;
}

/** Agent + merchant balances (mirror REST). */
export async function getBalances() {
  const operator = getOperator();
  const agent = await getBalanceTinybar(operator.id.toString());
  let merchant = null;
  if (process.env.MERCHANT_ID) merchant = await getBalanceTinybar(process.env.MERCHANT_ID);
  return { agentTinybar: agent, agentHbar: agent / 1e8, merchantTinybar: merchant };
}

/** Schedule a recurring-style HBAR payment via Hedera Scheduled Transactions. */
export async function schedulePayment({ to, tinybar, memo }) {
  const client = getClient();
  const transfer = new TransferTransaction()
    .addHbarTransfer(getOperator().id, Hbar.fromTinybars(-tinybar))
    .addHbarTransfer(AccountId.fromString(to), Hbar.fromTinybars(tinybar));
  if (memo) transfer.setTransactionMemo(memo);
  const scheduled = await transfer.schedule();
  const tx = await scheduled.execute(client);
  const receipt = await tx.getReceipt(client);
  client.close();
  const scheduleId = receipt.scheduleId?.toString();
  return {
    scheduleId,
    txId: tx.transactionId.toString(),
    hashscan: hashscanTx(tx.transactionId.toString()),
    status: receipt.status.toString(),
  };
}

/** DeFi action: swap HBAR for SAUCE on SaucerSwap V1 testnet, then audit-log. */
export async function swapHbarForSauce(hbarAmount = 0.1) {
  const tinybar = Math.round(hbarAmount * 1e8);
  const entry = await doSwapHbarForSauce(tinybar);
  // Audit trail on HCS (best effort — never fail the answer on logging).
  const topicId = process.env.HCS_TOPIC_ID;
  if (topicId && entry.txId) {
    try {
      const logged = await logPayment(topicId, entry);
      entry.hcsTxId = logged.txId;
    } catch (err) { entry.hcsError = err.message; }
  }
  return entry;
}

/** Verify a Hedera transaction id on the mirror node. */
export async function checkReceipt(txId) {
  // Mirror indexing of a fresh tx can lag 30-60s; don't fail the smoke
  // test on a short wait.
  const tx = await waitForTx(txId, 90000);
  return {
    txId,
    status: tx.result,
    hashscan: hashscanTx(txId),
    consensusTimestamp: tx.consensus_timestamp,
  };
}

// Keep the x402Client import used (client-side signer path for debugging).
export const _client = x402Client;
