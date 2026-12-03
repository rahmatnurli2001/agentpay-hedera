// HTS PAY receipt token: one PAY token is minted/transferred to the payer
// for every completed x402 payment (demo of tokenization on HTS).
// Treasury = operator (agent account). Supply type INFINITE, 0 decimals.
import {
  Hbar,
  TokenAssociateTransaction,
  TokenCreateTransaction,
  TokenMintTransaction,
  TokenSupplyType,
  TransferTransaction,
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
    .setSupplyType(TokenSupplyType.Infinite)
    // SDK default max fee is 30 HBAR; our funded accounts hold ~10 HBAR each,
    // and the network rejects the tx outright if max fee > payer balance.
    // Real TokenCreate fee is ~$1 (~20 HBAR at the current ~$0.05/HBAR rate),
    // so the operator must first be funded by consolidating the test accounts.
    .setMaxTransactionFee(new Hbar(24))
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
  const tx = await new TransferTransaction()
    .addTokenTransfer(tokenId, operator.id, -amount)
    .addTokenTransfer(tokenId, toAccountId, amount)
    .execute(client);
  const receipt = await tx.getReceipt(client);
  client.close();
  return { txId: tx.transactionId.toString(), status: receipt.status.toString() };
}
