# AgentPay — demo video script (≤ 5 menit)

Target: ETHGlobal Agentic Markets, Hedera tracks (VERIFIED from the
official prizes page, user checked from phone 3 Dec 2026):
- **Smartest DeFi Agent — $7,000** (1st $4,000 / 2nd $2,000 / 3rd $1,000) — TARGET.
  AI agent decides + executes ≥1 DeFi action on Hedera testnet.
  Extra points: pays for its own data via x402, decision audit trail on HCS.
- Most Profitable Agent — $7,000 — NOT targeted (needs revenue from
  counterparties other than the builder; AgentPay only spends so far).
- Built on Hedera — $1,000 — Continuity track only, not eligible (new project).
Narration in simple English (judges). On-screen actions are done on the
user's Windows PC, repo already cloned, services already running
(see README).

Total runtime: ~3 minutes. Record screen + voiceover, one take per shot.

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

## Shot 4 — Scheduled payment (2:00–2:30, 30 s)

On screen: in chat, type "Schedule a 0.01 HBAR payment to the merchant".
Show the created schedule id 0.0.11707635 and its EXECUTED status on the
mirror node (executed 1796261482.506120034).
Narration: "The agent can also schedule payments. This is a Hedera
Scheduled Transaction. It was created by the agent and executed
on-chain, without anyone signing it again."

## Shot 5 — The DeFi action: agent swaps HBAR for SAUCE (2:30–3:20, 50 s)

On screen: in chat, type "Swap 0.1 HBAR to SAUCE". The agent decides
the amount itself and executes a real swap on SaucerSwap V1 testnet
(router 0.0.19264, pool WHBAR/SAUCE 0.0.2656382). Show the agent's
answer with the SAUCE received and the HashScan link, then the mirror
node proof (CONTRACT_CALL SUCCESS) and the HCS `defi-swap` audit entry.
Narration: "Now the DeFi action. The agent decides to swap zero point
one HBAR for SAUCE on SaucerSwap, by itself. A real trade on Hedera
Testnet, verified on-chain, and written to the same audit trail."

## Shot 6 — Closing: architecture + tracks (3:20–3:35, 15 s)

On screen: repo https://github.com/rahmatnurli2001/agentpay-hedera +
track: Smartest DeFi Agent $7,000 (target) · Most Profitable Agent $7,000.
Narration: "AgentPay. No smart contracts. Just the Hedera SDK, x402,
and an agent that pays its own way — and trades for itself."

## Verified on testnet (3 Dec 2026) — facts used in this script

- Agent 0.0.11707101 · Merchant 0.0.11707104 · Facilitator 0.0.11707109
- HCS audit topic 0.0.11707449
- PAY receipt token 0.0.11707506 (created; mint currently fails —
  token has no supply key, see BUILD-REPORT.md)
- Example settlement: 0.0.11707109@1796261169.780138620 (0.01 HBAR)
- Example schedule: 0.0.11707635 (executed)
- DeFi swap (SaucerSwap V1 testnet, router 0.0.19264, pool 0.0.2656382):
  0.1 HBAR → ~5.68 SAUCE per swap. Verified swaps:
  0.0.11707101@1796266540.974900848 (5.685371 SAUCE) and
  0.0.11707101@1796266581.821589295 (5.685356 SAUCE, agent decided +
  executed via Gemini). Agent SAUCE balance 11.370727 SAUCE.
- HBAR price at demo time: ~$0.0498
- Smoke test: `npm run smoke` → "SMOKE OK — paid request settled on
  Hedera Testnet."
