# AgentPay — autonomous AI payment agent on Hedera Testnet

**ETHGlobal Agentic Markets (3–10 Dec 2026) — Hedera $15K tracks**

An AI agent that receives plain-language requests ("what's the HBAR price?"), **pays for metered API access itself** via [x402](https://x402.org) on Hedera Testnet, and records every payment to HCS as an audit trail. No smart contracts, no Solidity — Hedera SDK only.

## Demo flow (≤ 5 min video)

1. User types in chat: *"Berapa harga HBAR sekarang?"*
2. The agent (Gemini + Hedera Agent Kit) decides it needs paid data → calls the `/quote` service gated by x402.
3. The service answers `402 Payment Required` (0.01 HBAR). The agent signs the HBAR payment from its testnet account and retries — the facilitator verifies and settles on-chain, and the price is returned.
4. The agent answers with the price + HashScan transaction link + HCS audit entry.
5. *Feature 2:* "Schedule a 0.01 HBAR payment every hour for this feed" → the agent creates a Hedera Scheduled Transaction; the dashboard shows its status.
6. *Feature 3:* every completed payment mints a `PAY` HTS receipt token to the payer.

## Tracks targeted

| Track | Prize | How AgentPay qualifies |
|---|---|---|
| AI & Agentic Payments | $6,000 | Agent executes real payments / token transfers on Hedera Testnet (Agent Kit + x402) |
| "No Solidity Allowed" | $4,000 | SDK-only stack, zero smart contracts |
| Autonomous On-Chain Automation | $1,000 | Recurring payments via Hedera Scheduled Transactions |
| Tokenization | $3,000 (partial) | HTS `PAY` receipt token per payment |

## Architecture

```
User (chat UI) ──▶ Agent (Node.js: Gemini + Hedera Agent Kit)
                      │ 1. GET /quote
                      ▼
                 x402 Service (Express + @x402/core + @x402/hedera)
                      │ 2. verify / settle
                      ▼
                 Facilitator (configurable via FACILITATOR_URL)
                      │  - VM testing: self-hosted (localhost:3001)
                      │  - Demo on PC: Blocky402 testnet (no API key)
                      ▼
                 Hedera Testnet: HBAR transfer + HCS audit topic + HTS PAY token
```

## Quick start (Windows, one command — see START-HERE.md)

```bash
npm install
cp .env.example .env   # fill in keys (see below)
npm run keygen          # generate 3 testnet ECDSA keypairs (once)
# Fund the 3 EVM addresses at the Hedera testnet faucet (100 HBAR each),
# fill in the 0.0.x account IDs in .env, then:
npm run setup           # verify balances, create HCS topic + PAY token
npm run facilitator     # terminal 1 — self-hosted facilitator (localhost:3001)
npm start               # terminal 2 — x402 service (localhost:3000)
npm run agent           # terminal 3 — agent chat (localhost:3002)
npm run smoke           # end-to-end check: pay /quote, verify on mirror node
```

Open http://localhost:3000 — ask *"Berapa harga HBAR sekarang?"* and watch the agent pay.

## Configuration

| Variable | Meaning |
|---|---|
| `OPERATOR_ID` / `OPERATOR_KEY` | Agent account (pays for x402 services) |
| `MERCHANT_ID` / `MERCHANT_KEY` | Merchant account (receives x402 payments) |
| `FACILITATOR_ID` / `FACILITATOR_KEY` | Fee-payer for the self-hosted facilitator |
| `FACILITATOR_URL` | `http://localhost:3001` (VM) or `https://api.testnet.blocky402.com` (PC demo) |
| `GEMINI_API_KEY` | Google AI Studio key (free tier). Without it the agent runs rule-based. |
| `HCS_TOPIC_ID` / `PAY_TOKEN_ID` | Created by `npm run setup` |

All keys are **Hedera Testnet only** (no real value). Never commit `.env`.

## Verification

- Every payment is verifiable on HashScan testnet: https://hashscan.io/testnet
- Mirror node: https://testnet.mirrornode.hedera.com
- Smoke test (`npm run smoke`) pays `/quote` end-to-end and checks the receipt on the mirror node.

## Stack

Node.js 24 · `@hiero-ledger/sdk` 2.91.0 · `@hashgraph/hedera-agent-kit` 4.2.0 + AI SDK 2.1.0 · `@x402/hedera` 2.32.0 · `@x402/core` / `@x402/fetch` 2.33.0 · Express 5 · Gemini 2.0 Flash (free tier)
