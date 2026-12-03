// AgentPay agent: Gemini (free tier) + Hedera Agent Kit (AI SDK tools).
// The agent answers in plain language, and when live data is needed it PAYS
// the x402 /quote service (0.01 HBAR on Hedera Testnet) itself, then reports
// the price with the on-chain transaction + HashScan link.
//   CLI:  node agent/index.js "Berapa harga HBAR sekarang?"
//   HTTP: POST /chat { "message": "..." }  (AGENT_PORT, default 3002)
// Without GEMINI_API_KEY the agent still runs in rule-based mode (no LLM):
// it detects price/schedule/balance intents by keyword and executes directly.
import "dotenv/config";
import express from "express";
import { z } from "zod";
import { getClient, getOperator } from "../shared/hedera.js";
import { payService, getBalances, schedulePayment, checkReceipt } from "./tools.js";

const AGENT_PORT = Number(process.env.AGENT_PORT ?? 3002);
const SERVICE_URL = process.env.SERVICE_URL ?? "http://localhost:3000";

const SYSTEM_PROMPT = `You are AgentPay, an autonomous payment agent on Hedera Testnet.
You answer in the user's language (Indonesian unless they write English).
Rules:
- When the user asks for the HBAR price (or any live market data), call pay_service to buy the quote from the paid x402 service (0.01 HBAR). Never invent a price.
- After paying, report the price AND the Hedera transaction id with its HashScan testnet link (https://hashscan.io/testnet/transaction/<txId>), plus the HCS audit entry and PAY receipt token when present.
- When the user asks to schedule a payment, call schedule_payment with the recipient account id and amount in tinybars (1 HBAR = 100,000,000 tinybars).
- When the user asks for a balance, call get_balances.
- When the user asks to verify a transaction, call check_receipt with the tx id.
- Never touch mainnet. Never reveal private keys. All amounts are Hedera Testnet HBAR (no real value).`;

let llm = null; // { generateText, model, hederaTools } or null (rule-based fallback)

async function initLlm() {
  if (!process.env.GEMINI_API_KEY) {
    console.log("No GEMINI_API_KEY — running in rule-based mode (no LLM).");
    return;
  }
  const { generateText, tool, stepCountIs } = await import("ai");
  const { google } = await import("@ai-sdk/google");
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

  llm = {
    generateText,
    stepCountIs,
    model: google(process.env.GEMINI_MODEL ?? "gemini-2.0-flash"),
    tools: { ...toolkit.getTools(), pay_service: payServiceTool, get_balances: getBalancesTool, schedule_payment: schedulePaymentTool, check_receipt: checkReceiptTool },
  };
  console.log(`LLM ready: ${process.env.GEMINI_MODEL ?? "gemini-2.0-flash"} + Hedera Agent Kit (${Object.keys(llm.tools).length} tools)`);
}

async function ruleBased(message) {
  const m = message.toLowerCase();
  if (m.includes("harga") || m.includes("price") || m.includes("hbars") || m.includes("hbar")) {
    const paid = await payService();
    return formatPaidAnswer(paid);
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
