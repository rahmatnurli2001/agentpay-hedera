// Generate 3 ECDSA testnet keypairs (agent, merchant, facilitator fee-payer).
// Prints Hedera account IDs (unknown until funded) + EVM addresses for the
// faucet, and appends the private keys to .env (NEVER commit .env).
// Run once: npm run keygen
import { PrivateKey } from "@hiero-ledger/sdk";
import { appendFileSync, existsSync, readFileSync } from "node:fs";

const ROLES = ["OPERATOR", "MERCHANT", "FACILITATOR"];

const existing = existsSync(".env") ? readFileSync(".env", "utf8") : "";
const lines = [];

for (const role of ROLES) {
  const key = PrivateKey.generateECDSA();
  const evm = key.publicKey.toEvmAddress();
  console.log(`${role}:`);
  console.log(`  private key : ${key.toString()}`);
  console.log(`  public key  : ${key.publicKey.toString()}`);
  console.log(`  EVM address : ${evm}`);
  console.log(`  -> fund this EVM address at the Hedera testnet faucet (100 testnet HBAR)`);
  if (!existing.includes(`${role}_KEY=`)) {
    lines.push(`\n# ${role} (generated ${new Date().toISOString().slice(0, 10)})`);
  }
  lines.push(`${role}_KEY=${key.toString()}`);
}

if (!existsSync(".env")) {
  console.log("\nNo .env found — copy .env.example to .env first, then re-run.");
  process.exit(1);
}
appendFileSync(".env", "\n" + lines.join("\n") + "\n");
console.log("\nPrivate keys appended to .env (git-ignored).");
console.log("Next: fund each EVM address via the testnet faucet, then fill in the _ID values in .env.");
console.log("Hedera account ID = the 0.0.x account created by the faucet for that EVM address.");
