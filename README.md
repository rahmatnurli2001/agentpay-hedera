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
7. *Feature 4 — DeFi:* *"Swap 0,1 HBAR ke SAUCE"* → the agent decides to execute a real swap on **SaucerSwap V1 testnet** (HBAR → SAUCE, router 0.0.19264), quotes from live pool reserves, and reports the SAUCE received + swap tx + HCS audit entry.

## How the agent decides

Gemini (free tier) picks tools from the request in plain language:

- **Live data?** → `pay_service`: buy the quote from the paid x402 service (0.01 HBAR). The agent never invents a price.
- **DeFi / swap / trade?** → `swap_hbar_for_sauce`: swap HBAR for SAUCE on SaucerSwap V1 testnet. Default 0.1 HBAR; never more than 0.5 HBAR per swap unless the user asks. The quote is computed from live pool reserves (constant-product, 0.3% fee) with a 5% slippage floor, and the SAUCE actually received is read back from the mirror node.
- **Recurring payment?** → `schedule_payment` (Hedera Scheduled Transactions).
- **Balance / receipt check?** → `get_balances` / `check_receipt` (mirror node).
- **Guardrails:** testnet only, never mainnet, never reveal private keys, every financial action is written to the public HCS audit topic.

## Tracks targeted (verified from the official prizes page, 3 Dec 2026)

| Track | Prize | How AgentPay qualifies |
|---|---|---|
| **Smartest DeFi Agent** | **$7,000** (1st $4,000 / 2nd $2,000 / 3rd $1,000) | AI agent decides + executes a real DeFi action on Hedera testnet: HBAR → SAUCE swap on SaucerSwap V1. Decision logic in `agent/index.js`, audit trail on HCS, extra point: pays for its own data via x402 |
| Most Profitable Agent | $7,000 | NOT yet — the agent spends (x402 + swap) but has no revenue side yet (needs paying counterparties) |
| Built on Hedera | $1,000 | NOT eligible — Continuity Track only, for pre-existing Hedera projects; AgentPay is new |

Total Hedera pool is $15,000; AgentPay targets the **Smartest DeFi Agent $7,000** track.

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

Node.js 24 · `@hiero-ledger/sdk` 2.91.0 · `@hashgraph/hedera-agent-kit` 4.2.0 + AI SDK 2.1.0 · `@x402/hedera` 2.32.0 · `@x402/core` / `@x402/fetch` 2.33.0 · Express 5 · Gemini 3.5 Flash-Lite (free tier, via local Vault proxy on the VM) · SaucerSwap V1 testnet (router 0.0.19264)
