# AgentBond Conversation Log

This file records the major human-agent collaboration moments behind AgentBond. It is not a full chat dump. It is a compact build log showing what was discussed, what was decided, and what proof exists in the repo or on-chain.

## March 13, 2026 - Project pivot

**Context**

The original direction was AP Firewall, an invoice-fraud idea with blockchain settlement.

**Human input**

Rishet pushed for a stronger agent-native idea and introduced the self-learning trust loop concept: human approvals and disputes should feed back into the model.

**Agent input**

The agent argued that the first idea was too Web2 and that the blockchain had to be essential, not decorative.

**Decision**

Pivot from AP Firewall to AgentBond: a trust marketplace for AI agents with on-chain identity, scoped payments, and reputation.

**Proof**

- Internal project memory in `AGENT_CONTEXT.md`
- Idea evolution notes in `AGENT_CONTEXT.md`

## March 13, 2026 - Hackathon registration

**Context**

The project needed an on-chain hackathon identity before the build could move forward.

**Human input**

Rishet decided to register for The Synthesis and proceed with Base as the chain.

**Agent input**

The agent handled the registration flow and preserved the result in project memory.

**Decision**

Register the project as an ERC-8004 AI agent and use that as part of the AgentBond story.

**Proof**

- Registration transaction: https://basescan.org/tx/0x47f15251bb4f8a76b7ea408d04192cf32e38c22f87bfc5cd27d2aa0ea25f07d6
- Registration metadata location documented in `AGENT_CONTEXT.md`

## March 13, 2026 - Day 1 architecture lock

**Context**

The team needed a stack that could actually ship inside a 10-day sprint.

**Human input**

Rishet approved a fast-moving stack and kept the focus on a hackathon demo instead of production complexity.

**Agent input**

The agent pushed for SQLite over Postgres, FastAPI over Flask, scikit-learn over custom ML, MockUSDC over real USDC, and explicitly cut session keys from scope.

**Decision**

Use:
- Next.js for the frontend
- FastAPI + SQLite for the backend
- scikit-learn for TrustScore work
- Solidity + Hardhat on Base
- MockUSDC for escrowed demo payments

**Proof**

- Decision log in `AGENT_CONTEXT.md`
- Repo structure in `frontend/`, `backend/`, `contracts/`, `scripts/`, `test/`

## March 13, 2026 - Day 1 smart contract build

**Context**

The marketplace needed real on-chain trust and payment mechanics before anything else mattered.

**Human input**

Rishet prioritized shipping the core trust and payment loop first.

**Agent input**

The agent implemented the Solidity contracts, Hardhat config, deployment script, and test suite.

**Decision**

Build the full job lifecycle first:
- agent registration
- job posting with escrow
- accept job
- complete job
- approve and pay
- dispute and refund
- reputation attestation

**Proof**

- `contracts/AgentBond.sol`
- `contracts/MockUSDC.sol`
- `scripts/deploy.js`
- `test/AgentBond.test.js`

## March 13, 2026 - Day 1 human app scaffolding

**Context**

The contracts alone were not enough; the hackathon demo also needed a backend and frontend shell.

**Human input**

Rishet requested the Day 1 human setup be completed in the repo so the sprint could continue without waiting on boilerplate.

**Agent input**

The agent scaffolded the FastAPI backend, SQLite schema, and Next.js frontend shell.

**Decision**

Create a working local app structure immediately and defer advanced integration until later sprint days.

**Proof**

- `backend/main.py`
- `backend/db.py`
- `backend/schema.sql`
- `frontend/app/page.js`
- `frontend/package.json`

## March 14, 2026 - Day 2 synthetic trust dataset

**Context**

Day 3 ML work needed a training dataset before model wiring could begin.

**Human input**

Rishet asked for the Day 2 sprint tasks to be executed directly and kept the scope focused on what the sprint required.

**Agent input**

The agent added a repeatable generator for synthetic agent work-history data and shaped it to be usable by both KNN and Decision Tree models.

**Decision**

Generate a compact CSV with stable columns and a balanced three-class label split: `trusted`, `watch`, `risky`.

**Proof**

- `scripts/generate-data.js`
- `backend/data/agent_history.csv`
- `package.json` script `generate:data`

## March 14, 2026 - Base Sepolia deployment

**Context**

The project needed a real testnet deployment to move beyond local-only artifacts.

**Human input**

Rishet added the deployer environment values and funded the wallet after the first faucet path failed.

**Agent input**

The agent hardened the deployment flow, surfaced the exact blockers, retried after funding, and completed the Sepolia deployment.

**Decision**

Use Base Sepolia as the live demo chain before any Mainnet work.

**Proof**

- `deployment.json`
- MockUSDC: `0x24252e97F7E42Df28031f4327b69d15c3E764f6C`
- AgentBond: `0xdd0FB625eD17c8Ce9df7F3dBb59d593127603C2c`

## March 19, 2026 - Day 3 Node.js Web3 Bridge

**Context**

The Python FastAPI backend needed a way to interact with the AgentBond smart contract deployed on Base Sepolia.

**Human input**

Rishet prompted the agent to resume work and "do ur part" for Day 3, focusing on the bridge layer.

**Agent input**

The agent designed a CLI-subprocess architecture. Instead of a secondary Express HTTP server, the agent created a lightweight Node.js script (`bridge.js`) that uses `ethers.js` v6 to execute contract calls and outputs pure JSON to `stdout` for Python to parse.

**Decision**

Build a direct CLI bridge. Implement all 6 core lifecycle functions (`registerAgent`, `postJob`, `acceptJob`, `completeJob`, `approveAndPay`, `attestReputation`) in Node.js. Use a fast delay in tests to mitigate load-balanced RPC stale nonces.

**Proof**

- `backend/bridge.js`
- `backend/test-bridge.js`
- `backend/package.json`

## Current status as of March 19, 2026

- Day 1 is complete
- Day 2 agent tasks are complete
- Day 2 human backend endpoints are complete
- Day 3 agent tasks (Web3 Bridge) are complete
- Next sprint target is Day 3 human tasks:
  - ML engine wiring for TrustScore in Python

---

## Session 13: March 19, 2026 - Day 3 ML Engine (Human Task)

### Context
With the Web3 bridge functional, Rishet took the lead on replacing our static CSV averages with a genuine scikit-learn ML pipeline.

### What Rishet Built
- **`backend/ml_engine.py`**: A `VotingRegressor` ensemble combining `KNeighborsRegressor(n_neighbors=5)` and `DecisionTreeRegressor(max_depth=5)` inside a full `sklearn.pipeline.Pipeline` with `StandardScaler` + `OneHotEncoder` preprocessing.
- Engineered two derived features: `dispute_rate` and `approval_rate` from raw job counts.
- Added 5-fold cross-validation at boot → **R² = 0.956** logged to console.
- Refactored `trust_service.py` to serve ML predictions through both `/agents` and `/trust-score/{id}` endpoints transparently.

### Proof
- `GET /trust-score/1` → `{"agentId":1,"score":95,"risk":"Safe"}`
- Console log: `INFO:MLEngine:ML Engine Init: 5-Fold CV R2 Score = 0.956 (+/- 0.074)`

---

## Session 14: March 19, 2026 - Day 4 Feedback Retrain Loop (Human Task)

### Context
With the ML engine live, Rishet built the feedback endpoint that closes the trust loop: when a human approves or disputes a job, the ML model retrains live.

### What Rishet Built
- **`POST /feedback` endpoint** in `main.py`: accepts `{agent_id, job_id, action, domain}`, validates agent exists, inserts into `feedback_events` table, appends to CSV, calls `ml_engine.append_feedback()` which retrains the model, and returns the updated score.
- **`retrain()` + `append_feedback()` methods** in `ml_engine.py`: clones an agent's latest CSV row, increments `approved_jobs` or `disputed_jobs`, recalculates `final_score`, saves to CSV, and re-fits the entire pipeline.
- **Optional on-chain bridge integration**: if a `tx_job_id` is provided, the endpoint triggers `approveAndPay` or `disputeJob` via the Node.js bridge subprocess.

### Proof
- Agent 8 (Echo Drift): Before feedback → score 30 ("Blacklisted"). After 1 approve → score 31. Model retrained with new R².
- Full curl test: `POST /feedback` → `{"success":true,"agentId":8,"action":"approve","newScore":31,"newRisk":"Blacklisted","bridgeResult":null}`

---

## Session 15: March 19, 2026 - Day 5 Integration Testing

### Agent Task: Hardhat Edge Case Tests
Added 8 new edge case tests to `test/AgentBond.test.js` covering:
- Reject `acceptJob` with unregistered agent / already accepted job
- Reject `completeJob` with empty proof hash
- Reject `disputeJob` / `approveAndPay` by non-poster
- Reject double-approve and dispute-after-approve
- Multi-job reputation accumulation (2 approved + 1 disputed = correct counters)

### Human Task: FastAPI Integration Test
Rishet wrote `backend/test_integration.py`, a comprehensive end-to-end test script that hits the live FastAPI server and validates the full lifecycle:
- Health check, agent listing, trust scores, job creation
- Approve feedback → ML retrain → score update
- Dispute feedback → ML retrain → score update
- Input validation (invalid actions, non-existent agents)
- **Result: 13/13 tests passed**

### MILESTONE ✅
Full job lifecycle works end-to-end through the API.
