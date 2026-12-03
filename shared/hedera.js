// Shared Hedera testnet client setup (Hiero SDK 2.91.0).
// Operator = agent account (ECDSA). All testnet only, no real value.
import { AccountId, Client, PrivateKey } from "@hiero-ledger/sdk";
import "dotenv/config";

export function getOperator() {
  const id = process.env.OPERATOR_ID;
  const key = process.env.OPERATOR_KEY;
  if (!id || !key) throw new Error("OPERATOR_ID / OPERATOR_KEY missing in .env");
  return { id: AccountId.fromString(id), key: PrivateKey.fromStringECDSA(key) };
}

export function getMerchant() {
  const id = process.env.MERCHANT_ID;
  const key = process.env.MERCHANT_KEY;
  if (!id || !key) throw new Error("MERCHANT_ID / MERCHANT_KEY missing in .env");
  return { id: AccountId.fromString(id), key: PrivateKey.fromStringECDSA(key) };
}

export function getFeePayer() {
  const id = process.env.FACILITATOR_ID;
  const key = process.env.FACILITATOR_KEY;
  if (!id || !key) throw new Error("FACILITATOR_ID / FACILITATOR_KEY missing in .env");
  return { id: AccountId.fromString(id), key: PrivateKey.fromStringECDSA(key) };
}

/** Client with the given operator (defaults to agent operator). */
export function getClient(operator = getOperator()) {
  const client = Client.forTestnet();
  client.setOperator(operator.id, operator.key);
  return client;
}

const MIRROR = "https://testnet.mirrornode.hedera.com/api/v1";

/** Balance via mirror node REST (SDK AccountBalanceQuery is deprecated in 2.91.0). */
export async function getBalanceTinybar(accountId) {
  const res = await fetch(`${MIRROR}/accounts/${accountId}`);
  if (!res.ok) throw new Error(`mirror ${res.status} for ${accountId}`);
  const json = await res.json();
  return json.balance?.balance ?? 0;
}

/** Wait until a transaction is visible on the mirror node (max ~60s). */
export async function waitForTx(txId, timeoutMs = 60000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    const res = await fetch(`${MIRROR}/transactions/${txId}`);
    if (res.ok) {
      const json = await res.json();
      if (json.transactions?.length) return json.transactions[0];
    }
    await new Promise((r) => setTimeout(r, 3000));
  }
  throw new Error(`tx ${txId} not visible on mirror node after ${timeoutMs}ms`);
}

export function hashscanTx(txId) {
  return `https://hashscan.io/testnet/transaction/${txId}`;
}
export function hashscanAccount(accountId) {
  return `https://hashscan.io/testnet/account/${accountId}`;
}
