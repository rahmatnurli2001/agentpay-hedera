// Self-hosted x402 facilitator for VM testing (Blocky402 is unreachable from
// this VM — see BUILD-PLAN §4a). Exposes the standard facilitator HTTP API:
//   GET  /supported
//   POST /verify   { paymentPayload, paymentRequirements }
//   POST /settle   { paymentPayload, paymentRequirements }
// The fee-payer account (FACILITATOR_ID / FACILITATOR_KEY) pays the Hedera
// network fees for settlement. Testnet only.
import "dotenv/config";
import express from "express";
import { AccountId, PrivateKey } from "@hiero-ledger/sdk";
import { x402Facilitator } from "@x402/core/facilitator";
import { ExactHederaScheme } from "@x402/hedera/exact/facilitator";
import {
  createHederaClient,
  createHederaPreflightTransfer,
  createHederaSignAndSubmitTransaction,
  createHederaVerifyPayerSignature,
  toFacilitatorHederaSigner,
} from "@x402/hedera";

const feePayerId = process.env.FACILITATOR_ID;
const feePayerKey = process.env.FACILITATOR_KEY;
if (!feePayerId || !feePayerKey) {
  console.error("FACILITATOR_ID / FACILITATOR_KEY missing in .env — run npm run keygen first.");
  process.exit(1);
}

const signer = toFacilitatorHederaSigner({
  getAddresses: () => [feePayerId],
  signAndSubmitTransaction: createHederaSignAndSubmitTransaction(
    // Pin the settlement client to one real testnet node IP. This VM's DNS
    // sinkholes *.testnet.hedera.com to the CGNAT proxy, so the default
    // Client.forTestnet() inside createHederaClient can never reach a node.
    // (Same root cause as shared/hedera.js; see BUILD-REPORT ~08:00 WIB.)
    // Override with HEDERA_NODE_URL if this node ever goes away.
    (network) => createHederaClient(network, process.env.HEDERA_NODE_URL ?? "34.94.106.61:50211"),
    PrivateKey.fromStringECDSA(feePayerKey),
  ),
  verifyPayerSignature: createHederaVerifyPayerSignature(),
  // Required by the exact scheme's verify() Phase 6. Without it, verify
  // throws and every payment fails with
  // invalid_exact_hedera_payload_preflight_failed. Mirror-Node backed
  // (REST works from this VM, unlike consensus gRPC).
  preflightTransfer: createHederaPreflightTransfer(),
});

const facilitator = new x402Facilitator().register(
  "hedera:testnet",
  new ExactHederaScheme(signer, { aliasPolicy: "reject" }),
);

const app = express();
app.use(express.json({ limit: "1mb" }));

app.get("/supported", (_req, res) => res.json(facilitator.getSupported()));
app.get("/health", (_req, res) => res.json({ ok: true, feePayer: feePayerId }));
app.post("/verify", async (req, res) => {
  try {
    const result = await facilitator.verify(req.body.paymentPayload, req.body.paymentRequirements);
    res.json(result);
  } catch (err) {
    res.status(400).json({ isValid: false, error: err.message });
  }
});
app.post("/settle", async (req, res) => {
  try {
    const result = await facilitator.settle(req.body.paymentPayload, req.body.paymentRequirements);
    console.error("[settle] result:", JSON.stringify(result));
    res.json(result);
  } catch (err) {
    console.error("[settle] threw:", err);
    res.status(400).json({ success: false, error: err.message });
  }
});

const port = Number(process.env.FACILITATOR_PORT ?? 3001);
app.listen(port, () => {
  console.log(`AgentPay facilitator listening on http://localhost:${port}`);
  console.log(`  fee payer: ${feePayerId} (hedera:testnet)`);
  console.log(`  supported:`, JSON.stringify(facilitator.getSupported().kinds));
});
