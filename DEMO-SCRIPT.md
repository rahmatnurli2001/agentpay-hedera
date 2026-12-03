# AgentPay — demo video script (≤ 5 menit)

Target: ETHGlobal Agentic Markets, Hedera tracks. Narration in simple English
(judges). On-screen actions are done on the user's Windows PC, repo already
cloned, services already running (see README).

Total runtime: ~4 minutes. Record screen + voiceover, one take per shot.

## Shot 0 — Title card (0:00–0:10, 10 s)

On screen: title "AgentPay" + subtitle "An AI agent that pays for data
itself — Hedera Testnet · x402 · HCS audit trail".
Narration: "AgentPay. An AI agent that pays for the data it needs, by
itself, on Hedera Testnet."

## Shot 1 — The chat: agent pays for a price (0:10–1:20, 70 s)

On screen: http://localhost:3000 chat UI. Type: "Berapa harga HBAR
sekarang?" and send. The agent answers with the price, a HashScan link,
and an HCS audit reference.
Narration: "I ask the agent for the HBAR price. The agent needs paid
data, so it pays zero point zero one HBAR by itself, using x402. No
wallet popup. No human in the loop. It answers with the price, and a
link to the transaction on Hedera."

## Shot 2 — Proof on HashScan (1:20–2:10, 50 s)

On screen: open the HashScan link from the answer, e.g.
https://hashscan.io/testnet/transaction/0.0.11707109@1796261169.780138620
Show: SUCCESS, 0.01 HBAR, agent 0.0.11707101 → merchant 0.0.11707104,
fee paid by facilitator 0.0.11707109.
Narration: "Here is the proof. The payment settled on Hedera Testnet.
Zero point zero one HBAR, from the agent account to the merchant,
success. The facilitator paid the network fee."

## Shot 3 — The audit trail on HCS (2:10–2:55, 45 s)

On screen: mirror node topic 0.0.11707449
(https://testnet.mirrornode.hedera.com/api/v1/topics/0.0.11707449/messages)
or the dashboard. Show one message with the payment record.
Narration: "Every payment is also written to Hedera Consensus Service.
An immutable audit trail. Anyone can verify what the agent paid, when,
and why."

## Shot 4 — Scheduled payment (2:55–3:45, 50 s)

On screen: in chat, type "Schedule a 0.01 HBAR payment to the merchant".
Show the created schedule id 0.0.11707635 and its EXECUTED status on the
mirror node (executed 1796261482.506120034).
Narration: "The agent can also schedule payments. This is a Hedera
Scheduled Transaction. It was created by the agent and executed
on-chain, without anyone signing it again."

## Shot 5 — Closing: architecture + tracks (3:45–4:00, 15 s)

On screen: repo https://github.com/rahmatnurli2001/agentpay-hedera +
track list (Agentic Payments $6,000 · No Solidity $4,000 · Autonomous
Automation $1,000 · Tokenization partial).
Narration: "AgentPay. No smart contracts. Just the Hedera SDK, x402,
and an agent that pays its own way."

## Verified on testnet (3 Dec 2026) — facts used in this script

- Agent 0.0.11707101 · Merchant 0.0.11707104 · Facilitator 0.0.11707109
- HCS audit topic 0.0.11707449
- PAY receipt token 0.0.11707506 (created; mint currently fails —
  token has no supply key, see BUILD-REPORT.md)
- Example settlement: 0.0.11707109@1796261169.780138620 (0.01 HBAR)
- Example schedule: 0.0.11707635 (executed)
- HBAR price at demo time: ~$0.0498
- Smoke test: `npm run smoke` → "SMOKE OK — paid request settled on
  Hedera Testnet."
