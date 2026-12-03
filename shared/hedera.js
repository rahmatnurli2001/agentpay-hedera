// Shared Hedera testnet client setup (Hiero SDK 2.91.0).
// Operator = agent account (ECDSA). All testnet only, no real value.
import { AccountId, Client, LedgerId, PrivateKey } from "@hiero-ledger/sdk";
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

/**
 * Testnet consensus nodes by literal IP.
 * WHY: this VM's DNS resolver sinkholes *.testnet.hedera.com to the CGNAT
 * proxy range (198.18.x.x), so gRPC through Client.forTestnet() always dies
 * with DEADLINE_EXCEEDED. The IPs below are the real testnet node addresses,
 * resolved once via Cloudflare DoH (2026-12-03). A 1-tinybar transfer via
 * this map succeeded from the VM (slow, ~100s, but SUCCESS).
 * Hiero SDK 2.x network map shape is { address: accountId }.
 * The user's PC (normal DNS) can use the same map — these are public node IPs.
 */
const TESTNET_NODE_IPS = {
  "34.94.106.61:50211": "0.0.3",
  "34.83.112.116:50211": "0.0.6",
  "34.94.160.4:50211": "0.0.7",
  "34.106.102.218:50211": "0.0.8",
  "34.133.197.230:50211": "0.0.9",
};

/** Client with the given operator (defaults to agent operator). */
export function getClient(operator = getOperator()) {
  const client = Client.forNetwork(TESTNET_NODE_IPS);
  // forNetwork() with a custom map leaves ledgerId unset; HederaAgentAPI
  // (Agent Kit) requires it ("Client must be connected to a network").
  // forTestnet() sets this same value — the IP map above is the testnet map.
  client.setLedgerId(LedgerId.TESTNET);
  client.setOperator(operator.id, operator.key);
  // gRPC through this VM's egress is very slow (~100s/tx); the SDK default
  // 10s grpcDeadline can never succeed here.
  // (requestTimeout must be set before grpcDeadline to avoid a warning.)
  client.setRequestTimeout(240000);
  client.setGrpcDeadline(180000);
  client.setMaxAttempts(3);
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

/** Wait until a transaction is visible on the mirror node (max ~90s). */
export async function waitForTx(txId, timeoutMs = 90000) {
  // Mirror REST wants shard.realm.num-seconds-nanos (dashes), not the SDK's
  // 0.0.x@seconds.nanos form — the @ form 404s and the wait always times out.
  // Only the separators AFTER the account id change; the dots inside
  // "0.0.11707109" must stay.
  const [account, ts] = txId.split("@");
  const mirrorTxId = ts ? `${account}-${ts.replace(".", "-")}` : txId;
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    const res = await fetch(`${MIRROR}/transactions/${mirrorTxId}`);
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
