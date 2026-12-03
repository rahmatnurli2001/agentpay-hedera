// HTS PAY receipt token: one PAY token is minted/transferred to the payer
// for every completed x402 payment (demo of tokenization on HTS).
// Treasury = operator (agent account). Supply type INFINITE, 0 decimals.
import {
  SupplyType,
  TokenAssociateTransaction,
  TokenCreateTransaction,
  TokenMintTransaction,
  TokenTransferTransaction,
} from "@hiero-ledger/sdk";
import { getClient, getOperator } from "./hedera.js";

export async function createPayToken(name = "AgentPay Receipt", symbol = "PAY") {
  const client = getClient();
  const operator = getOperator();
  const tx = await new TokenCreateTransaction()
    .setTokenName(name)
    .setTokenSymbol(symbol)
    .setTreasuryAccountId(operator.id)
    .setInitialSupply(0)
    .setDecimals(0)
    .setSupplyType(SupplyType.Infinite)
    .execute(client);
  const receipt = await tx.getReceipt(client);
  client.close();
  return { tokenId: receipt.tokenId.toString(), txId: tx.transactionId.toString() };
}

export async function associateToken(accountId, accountKey, tokenId) {
  const client = getClient({ id: accountId, key: accountKey });
  const tx = await new TokenAssociateTransaction()
    .setAccountId(accountId)
    .setTokenIds([tokenId])
    .freezeWith(client)
    .sign(accountKey);
  const submitted = await tx.execute(client);
  const receipt = await submitted.getReceipt(client);
  client.close();
  return receipt.status.toString();
}

export async function mintReceipt(tokenId, amount = 1) {
  const client = getClient();
  const tx = await new TokenMintTransaction().setTokenId(tokenId).setAmount(amount).execute(client);
  const receipt = await tx.getReceipt(client);
  client.close();
  return { txId: tx.transactionId.toString(), status: receipt.status.toString() };
}

export async function transferReceipt(tokenId, toAccountId, amount = 1) {
  const client = getClient();
  const operator = getOperator();
  const tx = await new TokenTransferTransaction()
    .addTokenTransfer(tokenId, operator.id, -amount)
    .addTokenTransfer(tokenId, toAccountId, amount)
    .execute(client);
  const receipt = await tx.getReceipt(client);
  client.close();
  return { txId: tx.transactionId.toString(), status: receipt.status.toString() };
}
