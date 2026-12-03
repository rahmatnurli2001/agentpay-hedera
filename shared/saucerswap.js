// SaucerSwap V1 swap on Hedera Testnet — SDK only, no Solidity of our own.
// Router: SaucerSwapV1RouterV3 0.0.19264 (docs.saucerswap.finance/developers/contracts).
// Route: HBAR (payable) -> SAUCE 0.0.1183558 via WHBAR 0.0.15058.
// Pool HBAR-SAUCE (V1, 0.0.2656382) has deep testnet liquidity
// (verified 3 Des 2026 via test-api.saucerswap.finance: ~75.349 WHBAR /
// ~4.296.804 SAUCE reserves), so a 0,1 HBAR swap is far from moving the price.
// The agent must associate SAUCE first (TokenAssociateTransaction) or the
// router's token transfer to the agent reverts with TOKEN_NOT_ASSOCIATED.
import {
  AccountId,
  ContractExecuteTransaction,
  ContractFunctionParameters,
  ContractId,
  Hbar,
  TokenAssociateTransaction,
  TokenId,
} from "@hiero-ledger/sdk";
import { getClient, getOperator, hashscanTx, waitForTx } from "./hedera.js";

/** Hedera entity id -> 20-byte EVM address (shard 4B | realm 8B | num 8B). */
function entityToSolidityAddress(shard, realm, num) {
  const v = (BigInt(shard) << 64n) | (BigInt(realm) << 32n) | BigInt(num);
  return `0x${v.toString(16).padStart(40, "0")}`;
}

export const SAUCER_ROUTER_V1 = "0.0.19264";
export const WHBAR_TOKEN = "0.0.15058";
export const SAUCE_TOKEN = "0.0.1183558";
const SAUCE_DECIMALS = 6;
const TEST_API = "https://test-api.saucerswap.finance";

/** Live V1 HBAR-SAUCE pool reserves from the SaucerSwap test API. */
export async function getSaucePoolReserves() {
  const res = await fetch(`${TEST_API}/pools`, { signal: AbortSignal.timeout(30000) });
  if (!res.ok) throw new Error(`saucerswap test-api ${res.status}`);
  const pools = await res.json();
  const pool = pools.find(
    (p) =>
      (p.tokenA?.id === WHBAR_TOKEN && p.tokenB?.id === SAUCE_TOKEN) ||
      (p.tokenA?.id === SAUCE_TOKEN && p.tokenB?.id === WHBAR_TOKEN)
  );
  if (!pool) throw new Error("WHBAR/SAUCE V1 pool not found on test-api");
  const whbarFirst = pool.tokenA?.id === WHBAR_TOKEN;
  return {
    poolContractId: pool.contractId,
    reserveWhbar: BigInt(whbarFirst ? pool.tokenReserveA : pool.tokenReserveB),
    reserveSauce: BigInt(whbarFirst ? pool.tokenReserveB : pool.tokenReserveA),
  };
}

/**
 * Constant-product quote with the 0,3% V1 fee, computed from live reserves.
 * amountInTinybar: HBAR in tinybars (= WHBAR smallest units, 8 decimals).
 * Returns the expected SAUCE out (smallest units, 6 decimals) + a 5%
 * slippage floor used as amountOutMin on-chain.
 */
export async function quoteSwapHbarForSauce(amountInTinybar) {
  const { reserveWhbar, reserveSauce, poolContractId } = await getSaucePoolReserves();
  const amountIn = BigInt(amountInTinybar);
  // Uniswap V2 math: out = in*997*reserveOut / (reserveIn*1000 + in*997)
  const amountOut =
    (amountIn * 997n * reserveSauce) / (reserveWhbar * 1000n + amountIn * 997n);
  const amountOutMin = (amountOut * 95n) / 100n;
  return {
    poolContractId,
    amountIn: amountIn.toString(),
    amountOut: amountOut.toString(),
    amountOutSauce: Number(amountOut) / 10 ** SAUCE_DECIMALS,
    amountOutMin: amountOutMin.toString(),
  };
}

/** Associate SAUCE with the agent account if not already associated. */
export async function ensureSauceAssociated() {
  const operator = getOperator();
  const res = await fetch(
    `https://testnet.mirrornode.hedera.com/api/v1/accounts/${operator.id.toString()}/tokens?limit=100`,
    { signal: AbortSignal.timeout(30000) }
  );
  if (!res.ok) throw new Error(`mirror ${res.status} for token list`);
  const json = await res.json();
  if ((json.tokens ?? []).some((t) => t.token_id === SAUCE_TOKEN)) {
    return { associated: true, alreadyAssociated: true };
  }
  const client = getClient();
  const tx = await new TokenAssociateTransaction()
    .setAccountId(operator.id)
    .setTokenIds([TokenId.fromString(SAUCE_TOKEN)])
    .execute(client);
  const receipt = await tx.getReceipt(client);
  client.close();
  return {
    associated: true,
    alreadyAssociated: false,
    txId: tx.transactionId.toString(),
    status: receipt.status.toString(),
  };
}

async function getOperatorEvmAddress() {
  const operator = getOperator();
  const res = await fetch(
    `https://testnet.mirrornode.hedera.com/api/v1/accounts/${operator.id.toString()}`,
    { signal: AbortSignal.timeout(30000) }
  );
  if (!res.ok) throw new Error(`mirror ${res.status} for account`);
  const json = await res.json();
  return json.evm_address;
}

async function getSauceBalance(accountId) {
  const res = await fetch(
    `https://testnet.mirrornode.hedera.com/api/v1/accounts/${accountId}/tokens?limit=100`,
    { signal: AbortSignal.timeout(30000) }
  );
  if (!res.ok) throw new Error(`mirror ${res.status} for token list`);
  const json = await res.json();
  const entry = (json.tokens ?? []).find((t) => t.token_id === SAUCE_TOKEN);
  return entry ? Number(entry.balance) : 0;
}

/**
 * Swap an exact amount of HBAR for SAUCE on SaucerSwap V1 testnet.
 * Returns the swap tx + the SAUCE actually received (read back from the
 * mirror node token balance before/after — the tx record's token_transfers
 * is empty for this contract call, so balance diff is the reliable proof).
 */
export async function swapHbarForSauce(amountInTinybar) {
  const operator = getOperator();
  const association = await ensureSauceAssociated();
  const sauceBefore = await getSauceBalance(operator.id.toString());
  const quote = await quoteSwapHbarForSauce(amountInTinybar);
  const toEvm = await getOperatorEvmAddress();
  const deadline = Math.floor(Date.now() / 1000) + 600;
  const path = [
    entityToSolidityAddress(0, 0, 15058), // WHBAR
    entityToSolidityAddress(0, 0, 1183558), // SAUCE
  ];

  const client = getClient();
  const tx = await new ContractExecuteTransaction()
    .setContractId(ContractId.fromString(SAUCER_ROUTER_V1))
    .setGas(400000)
    .setPayableAmount(Hbar.fromTinybars(amountInTinybar))
    .setMaxTransactionFee(new Hbar(2))
    .setFunction(
      "swapExactETHForTokens",
      new ContractFunctionParameters()
        .addUint256(quote.amountOutMin)
        .addAddressArray(path)
        .addAddress(toEvm)
        .addUint256(deadline)
    )
    .execute(client);
  const receipt = await tx.getReceipt(client);
  client.close();
  const txId = tx.transactionId.toString();

  // Verify on the mirror node + read the SAUCE actually received.
  const mirrored = await waitForTx(txId, 90000);
  // Mirror indexing of the token balance can lag the tx record by a few
  // seconds; poll until the balance moves (max ~60s).
  let sauceReceived = 0;
  for (let i = 0; i < 20; i++) {
    const sauceAfter = await getSauceBalance(operator.id.toString());
    sauceReceived = sauceAfter - sauceBefore;
    if (sauceReceived > 0) break;
    await new Promise((r) => setTimeout(r, 3000));
  }

  return {
    type: "defi-swap",
    dex: "SaucerSwap V1 (testnet)",
    router: SAUCER_ROUTER_V1,
    route: "HBAR -> SAUCE",
    amountInHbar: amountInTinybar / 1e8,
    amountInTinybar,
    quoteSauce: quote.amountOutSauce,
    sauceReceived: sauceReceived / 10 ** SAUCE_DECIMALS,
    sauceReceivedSmallest: sauceReceived,
    txId,
    status: receipt.status.toString(),
    mirrorStatus: mirrored.result,
    hashscan: hashscanTx(txId),
    associationTxId: association.txId ?? null,
    alreadyAssociated: association.alreadyAssociated,
  };
}
