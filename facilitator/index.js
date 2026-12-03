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
    (network) => createHederaClient(network),
    PrivateKey.fromStringECDSA(feePayerKey),
  ),
  verifyPayerSignature: createHederaVerifyPayerSignature(),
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
    res.json(result);
  } catch (err) {
    res.status(400).json({ success: false, error: err.message });
  }
});

const port = Number(process.env.FACILITATOR_PORT ?? 3001);
app.listen(port, () => {
  console.log(`AgentPay facilitator listening on http://localhost:${port}`);
  console.log(`  fee payer: ${feePayerId} (hedera:testnet)`);
  console.log(`  supported:`, JSON.stringify(facilitator.getSupported().kinds));
});
