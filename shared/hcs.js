// HCS audit log: every completed payment is written to a public topic
// so anyone can verify the audit trail on HashScan.
import { TopicCreateTransaction, TopicMessageSubmitTransaction } from "@hiero-ledger/sdk";
import { getClient, hashscanTx } from "./hedera.js";

export async function createAuditTopic(memo = "AgentPay audit log") {
  const client = getClient();
  const tx = await new TopicCreateTransaction().setTopicMemo(memo).execute(client);
  const receipt = await tx.getReceipt(client);
  client.close();
  return receipt.topicId.toString();
}

export async function logPayment(topicId, entry) {
  const client = getClient();
  const message = JSON.stringify({ ...entry, ts: new Date().toISOString() });
  const tx = await new TopicMessageSubmitTransaction()
    .setTopicId(topicId)
    .setMessage(message)
    .execute(client);
  const receipt = await tx.getReceipt(client);
  client.close();
  return { txId: tx.transactionId.toString(), hashscan: hashscanTx(tx.transactionId.toString()), status: receipt.status.toString() };
}
