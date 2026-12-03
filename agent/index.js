// AgentPay agent: Gemini (free tier) + Hedera Agent Kit (AI SDK tools).
// The agent answers in plain language, and when live data is needed it PAYS
// the x402 /quote service (0.01 HBAR on Hedera Testnet) itself, then reports
// the price with the on-chain transaction + HashScan link.
//   CLI:  node agent/index.js "Berapa harga HBAR sekarang?"
//   HTTP: POST /chat { "message": "..." }  (AGENT_PORT, default 3002)
// Without GEMINI_API_KEY the agent still runs in rule-based mode (no LLM):
// it detects price/schedule/balance intents by keyword and executes directly.
// On this VM it can also use the local Gemini proxy (GEMINI_PROXY_URL,
// default http://localhost:3100/v1beta) which carries the Vault-stored key
// via surrogate exchange, so the raw key never enters this process or .env.
import "dotenv/config";
import express from "express";
import { z } from "zod";
import { getClient, getOperator } from "../shared/hedera.js";
import { payService, getBalances, schedulePayment, checkReceipt, swapHbarForSauce } from "./tools.js";

const AGENT_PORT = Number(process.env.AGENT_PORT ?? 3002);
const SERVICE_URL = process.env.SERVICE_URL ?? "http://localhost:3000";

const SYSTEM_PROMPT = `You are AgentPay, an autonomous payment agent on Hedera Testnet.
You answer in the user's language (Indonesian unless they write English).
Rules:
- When the user asks for the HBAR price (or any live market data), call pay_service to buy the quote from the paid x402 service (0.01 HBAR). Never invent a price.
- After paying, report the price AND the Hedera transaction id with its HashScan testnet link (https://hashscan.io/testnet/transaction/<txId>), plus the HCS audit entry and PAY receipt token when present.
- When the user asks to schedule a payment, call schedule_payment with the recipient account id and amount in tinybars (1 HBAR = 100,000,000 tinybars).
- When the user asks for a DeFi action — swap, trade, tukar, or buy SAUCE — call swap_hbar_for_sauce with the HBAR amount (default 0.1 testnet HBAR). This is a real swap on SaucerSwap V1 testnet (HBAR -> SAUCE). Decide the amount yourself if the user does not state one (never more than 0.5 HBAR per swap without being asked). After swapping, report the SAUCE received AND the Hedera transaction id with its HashScan testnet link, plus the HCS audit entry.
- When the user asks for a balance, call get_balances.
- When the user asks to verify a transaction, call check_receipt with the tx id.
- Never touch mainnet. Never reveal private keys. All amounts are Hedera Testnet HBAR (no real value).`;

let llm = null; // { generateText, model, hederaTools } or null (rule-based fallback)

// gemini-2.0-flash is retired (Gemini API 404, verified 3 Des 2026).
const DEFAULT_MODEL = "gemini-3.5-flash-lite";

async function initLlm() {
  const modelId = process.env.GEMINI_MODEL ?? DEFAULT_MODEL;
  let makeModel = null;
  if (process.env.GEMINI_API_KEY) {
    const { google } = await import("@ai-sdk/google");
    makeModel = () => google(modelId);
    console.log("LLM key: direct GEMINI_API_KEY (repo/PC path).");
  } else {
    // VM path: the raw key lives only in the Muse Secure Vault (custom.gemini).
    // A localhost proxy (custom.gemini/bin/gemini_proxy.py, port 3100) attaches
    // the key via surrogate exchange; the agent only sends a dummy key to
    // localhost. See ~/workspace/custom-connectors/custom.gemini/CONNECTOR.md.
    const proxyUrl = process.env.GEMINI_PROXY_URL ?? "http://localhost:3100/v1beta";
    try {
      const probe = await fetch(`${proxyUrl}/models`, {
        headers: { "x-goog-api-key": "proxy-check" },
        signal: AbortSignal.timeout(15000),
      });
      if (!probe.ok) throw new Error(`proxy probe HTTP ${probe.status}`);
      const { createGoogleGenerativeAI } = await import("@ai-sdk/google");
      const proxyProvider = createGoogleGenerativeAI({ apiKey: "via-local-proxy", baseURL: proxyUrl });
      makeModel = () => proxyProvider(modelId);
      console.log(`LLM key: local Gemini proxy at ${proxyUrl} (Vault key, never in .env).`);
    } catch (err) {
      console.log(`No GEMINI_API_KEY and Gemini proxy unreachable (${err.message}) — rule-based mode.`);
      return;
    }
  }
  const { generateText, tool, stepCountIs } = await import("ai");
  const { HederaAIToolkit } = await import("@hashgraph/hedera-agent-kit-ai-sdk");
  const { coreTokenPlugin, coreAccountPlugin, coreConsensusPlugin } = await import(
    "@hashgraph/hedera-agent-kit/plugins"
  );
  const { AgentMode } = await import("@hashgraph/hedera-agent-kit");

  const client = getClient();
  const toolkit = new HederaAIToolkit({
    client,
    configuration: {
      plugins: [coreTokenPlugin, coreAccountPlugin, coreConsensusPlugin],
      context: { mode: AgentMode.AUTONOMOUS },
    },
  });

  const payServiceTool = tool({
    description:
      "Buy the live HBAR/USD price from the paid x402 service (costs 0.01 testnet HBAR). Returns the price plus the on-chain payment transaction id, HashScan link, HCS audit entry and PAY receipt token.",
    inputSchema: z.object({}),
    execute: async () => payService(),
  });
  const getBalancesTool = tool({
    description: "Get the agent and merchant HBAR balances (testnet).",
    inputSchema: z.object({}),
    execute: async () => getBalances(),
  });
  const schedulePaymentTool = tool({
    description: "Schedule an HBAR payment via Hedera Scheduled Transactions.",
    inputSchema: z.object({
      to: z.string().describe("Recipient Hedera account id, e.g. 0.0.1234"),
      tinybar: z.number().describe("Amount in tinybars (1 HBAR = 100000000 tinybars)"),
      memo: z.string().optional().describe("Optional memo"),
    }),
    execute: async ({ to, tinybar, memo }) => schedulePayment({ to, tinybar, memo }),
  });
  const checkReceiptTool = tool({
    description: "Verify a Hedera transaction id on the mirror node.",
    inputSchema: z.object({ txId: z.string() }),
    execute: async ({ txId }) => checkReceipt(txId),
  });
  const swapHbarForSauceTool = tool({
    description:
      "DeFi action: swap HBAR for SAUCE on SaucerSwap V1 testnet (real on-chain swap, 0.1 testnet HBAR by default). Returns the SAUCE received plus the on-chain swap transaction id, HashScan link and HCS audit entry.",
    inputSchema: z.object({
      hbarAmount: z.number().default(0.1).describe("HBAR amount to swap (testnet, max 0.5 unless the user asks for more)"),
    }),
    execute: async ({ hbarAmount }) => swapHbarForSauce(hbarAmount),
  });

  llm = {
    generateText,
    stepCountIs,
    model: makeModel(),
    tools: { ...toolkit.getTools(), pay_service: payServiceTool, get_balances: getBalancesTool, schedule_payment: schedulePaymentTool, check_receipt: checkReceiptTool, swap_hbar_for_sauce: swapHbarForSauceTool },
  };
  console.log(`LLM ready: ${modelId} + Hedera Agent Kit (${Object.keys(llm.tools).length} tools)`);
}

async function ruleBased(message) {
  const m = message.toLowerCase();
  if (m.includes("harga") || m.includes("price") || m.includes("hbars") || m.includes("hbar")) {
    const paid = await payService();
    return formatPaidAnswer(paid);
  }
  if (m.includes("swap") || m.includes("tukar") || m.includes("sauce") || m.includes("defi")) {
    const swapped = await swapHbarForSauce(0.1);
    return [
      `Swap DeFi selesai: 0,1 HBAR -> ${swapped.sauceReceived} SAUCE di SaucerSwap V1 (testnet).`,
      `Tx: ${swapped.txId}`,
      `HashScan: ${swapped.hashscan}`,
      swapped.hcsTxId ? `Audit HCS: ${swapped.hcsTxId}` : null,
    ].filter(Boolean).join("\n");
  }
  if (m.includes("saldo") || m.includes("balance")) {
    const b = await getBalances();
    return `Saldo agen: ${b.agentHbar} HBAR (testnet). Saldo merchant: ${b.merchantTinybar == null ? "?" : b.merchantTinybar / 1e8} HBAR.`;
  }
  if (m.includes("jadwal") || m.includes("schedule")) {
    return "Untuk menjadwalkan pembayaran, sebutkan penerima (0.0.x) dan jumlah HBAR — contoh: 'jadwalkan 0,01 HBAR ke 0.0.1234'.";
  }
  return "Saya AgentPay (mode rule-based, tanpa LLM). Coba: 'Berapa harga HBAR sekarang?', 'Berapa saldo saya?', atau 'Jadwalkan pembayaran 0,01 HBAR ke 0.0.x'.";
}

function formatPaidAnswer(paid) {
  const lines = [
    `Harga HBAR sekarang: $${paid.hbarUsd} USD.`,
    `Dibayar 0,01 HBAR via x402. Tx: ${paid.txId ?? "?"}`,
    paid.hashscan ? `HashScan: ${paid.hashscan}` : null,
    paid.hcsTxId ? `Audit HCS: ${paid.hcsTxId}` : null,
    paid.receiptTokenId ? `Token tanda terima PAY (${paid.receiptTokenId}): ${paid.receiptTokenTxId}` : null,
  ].filter(Boolean);
  return lines.join("\n");
}

export async function answer(message) {
  if (!llm) return ruleBased(message);
  const { text, steps } = await llm.generateText({
    model: llm.model,
    system: SYSTEM_PROMPT,
    prompt: message,
    tools: llm.tools,
    stopWhen: llm.stepCountIs(8),
  });
  const toolCalls = (steps ?? []).flatMap((s) => (s.toolCalls ?? []).map((c) => c.toolName));
  return { text: text || "(no answer)", toolCalls };
}

await initLlm();

// CLI mode: node agent/index.js "message..."
const cliMessage = process.argv.slice(2).join(" ");
if (cliMessage) {
  const out = await answer(cliMessage);
  console.log(typeof out === "string" ? out : out.text);
  if (typeof out !== "string" && out.toolCalls?.length) console.log(`[tools used: ${out.toolCalls.join(", ")}]`);
  process.exit(0);
}

// HTTP mode (chat UI posts here).
const app = express();
app.use(express.json());
// CORS: the chat UI is served from the resource server (port 3000) while
// this agent API runs on 3002 — browsers block the cross-origin POST
// without these headers (demo fix, 3 Des 2026).
app.use((req, res, next) => {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
  res.setHeader('Access-Control-Allow-Methods', 'POST, GET, OPTIONS');
  if (req.method === 'OPTIONS') return res.sendStatus(204);
  next();
});
app.post("/chat", async (req, res) => {
  try {
    const out = await answer(String(req.body?.message ?? ""));
    res.json(typeof out === "string" ? { text: out, toolCalls: [] } : out);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});
app.get("/health", (_req, res) => res.json({ ok: true, llm: Boolean(llm), operator: getOperator().id.toString(), service: SERVICE_URL }));
app.listen(AGENT_PORT, () => {
  console.log(`AgentPay agent listening on http://localhost:${AGENT_PORT} (POST /chat)`);
});
