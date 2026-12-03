// AgentPay x402 resource server (Express 5).
//   GET /health   — liveness, no payment
//   GET /quote    — HBAR/USD price, costs 0.01 HBAR (1,000,000 tinybar) via x402
//   GET /dashboard — recent payments + scheduled tx status (in-memory log)
//   GET /         — chat UI (served from agent/chat.html)
// The facilitator URL is configurable: localhost:3001 self-hosted in the VM,
// https://api.testnet.blocky402.com for the demo on the user's PC.
import "dotenv/config";
import express from "express";
import { readFileSync, existsSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import { x402ResourceServer, HTTPFacilitatorClient } from "@x402/core/server";
import { x402HTTPResourceServer } from "@x402/core/http";
import { ExactHederaScheme } from "@x402/hedera/exact/server";
import { getHbarPriceUsd } from "./quote.js";
import { getBalanceTinybar } from "../shared/hedera.js";

const __dirname = dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env.PORT ?? 3000);
const PRICE_TINYBAR = process.env.PRICE_TINYBAR ?? "1000000"; // 0.01 HBAR
const MERCHANT_ID = process.env.MERCHANT_ID;
const FACILITATOR_URL = process.env.FACILITATOR_URL ?? "http://localhost:3001";
if (!MERCHANT_ID) {
  console.error("MERCHANT_ID missing in .env — run npm run keygen + fund first.");
  process.exit(1);
}

// In-memory payment log (also mirrored to HCS by the agent; see agent/tools.js).
export const paymentLog = [];
export function recordPayment(entry) {
  paymentLog.unshift({ ...entry, at: new Date().toISOString() });
  if (paymentLog.length > 100) paymentLog.length = 100;
  try {
    writeFileSync(join(__dirname, "..", "payments.json"), JSON.stringify(paymentLog, null, 2));
  } catch { /* best effort */ }
}
try {
  if (existsSync(join(__dirname, "..", "payments.json"))) {
    paymentLog.push(...JSON.parse(readFileSync(join(__dirname, "..", "payments.json"), "utf8")));
  }
} catch { /* start empty */ }

// Facilitator verify/settle do gRPC to Hedera; this VM's egress is very slow
// (~100s/tx), so the 90s default times out. 240s matches shared/hedera.js.
const facilitatorClient = new HTTPFacilitatorClient({ url: FACILITATOR_URL, timeoutMs: 240000 });
const resourceServer = new x402ResourceServer(facilitatorClient).register(
  "hedera:*",
  new ExactHederaScheme(),
);
const httpServer = new x402HTTPResourceServer(resourceServer, {
  "GET /quote": {
    accepts: {
      scheme: "exact",
      network: "hedera:testnet",
      payTo: MERCHANT_ID,
      price: { asset: "0.0.0", amount: PRICE_TINYBAR },
    },
    description: "Live HBAR/USD price — 0.01 HBAR per call",
    mimeType: "application/json",
  },
});
await httpServer.initialize();

const app = express();
app.use(express.json());

app.get("/health", (_req, res) => res.json({ ok: true, facilitator: FACILITATOR_URL, priceTinybar: PRICE_TINYBAR }));

app.get("/dashboard", async (_req, res) => {
  let merchantBalance = null;
  try { merchantBalance = await getBalanceTinybar(MERCHANT_ID); } catch { /* offline */ }
  res.json({ merchant: MERCHANT_ID, merchantBalanceTinybar: merchantBalance, payments: paymentLog });
});

app.get("/quote", async (req, res) => {
  const adapter = {
    getHeader: (name) => req.get(name),
    getMethod: () => req.method,
    getPath: () => req.path,
    getUrl: () => `${req.protocol}://${req.get("host")}${req.originalUrl}`,
    getAcceptHeader: () => req.get("accept") ?? "",
    getUserAgent: () => req.get("user-agent") ?? "",
  };
  const result = await httpServer.processHTTPRequest({
    adapter,
    path: req.path,
    method: req.method,
    paymentHeader: req.get("PAYMENT-SIGNATURE") ?? req.get("X-PAYMENT"),
  });

  if (result.type === "payment-error") {
    return res.status(result.response.status).set(result.response.headers).json(result.response.body);
  }
  if (result.type !== "payment-verified") {
    return res.status(500).json({ error: `unexpected x402 result: ${result.type}` });
  }

  // Payment verified — serve the resource, then settle.
  let price;
  try {
    price = await getHbarPriceUsd();
  } catch (err) {
    return res.status(502).json({ error: err.message });
  }
  const settle = await httpServer.processSettlement(
    result.paymentPayload,
    result.paymentRequirements,
  );
  if (!settle.success) {
    return res.status(402).json({ error: "settlement failed", reason: settle.errorReason });
  }
  const entry = {
    txId: settle.transaction,
    payer: settle.payer,
    amountTinybar: PRICE_TINYBAR,
    priceUsd: price,
    hashscan: `https://hashscan.io/testnet/transaction/${settle.transaction}`,
  };
  recordPayment(entry);
  res.set(httpServer.createSettlementHeaders(settle));
  res.json({ hbarUsd: price, paid: entry });
});

app.get("/", (_req, res) => {
  res.sendFile(join(__dirname, "..", "agent", "chat.html"));
});

app.listen(PORT, () => {
  console.log(`AgentPay server listening on http://localhost:${PORT}`);
  console.log(`  /quote costs 0.01 HBAR -> merchant ${MERCHANT_ID}`);
  console.log(`  facilitator: ${FACILITATOR_URL}`);
});
