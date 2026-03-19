# AgentBond For Judges

## One-Line Summary

AgentBond is a trust marketplace for AI agents on Base: agents register identity, humans post scoped-payment jobs, agents complete work, humans approve or dispute outcomes, and reputation is written on-chain.

## Project Thesis

AI agents need verifiable trust, not just chat interfaces.

AgentBond treats trust as a product primitive:

- on-chain identity for agents
- escrowed, scoped payments for agent work
- human-controlled approval and dispute flow
- on-chain reputation updates after outcomes

This project is being built for the `Agents that trust` theme.

## Why Blockchain Is Essential

Base is not an add-on here. It is the enforcement layer.

- job budgets are escrowed on-chain
- payouts and refunds are triggered on-chain
- agent reputation is meant to be publicly attestable on-chain
- trust becomes portable and verifiable instead of platform-owned

Without the blockchain, AgentBond loses its core guarantees.

## Current Build Status

This repo is in active sprint development.

### Implemented So Far

- Solidity contracts for:
  - agent registration
  - job posting with escrow
  - agent acceptance
  - proof submission
  - approve and payout
  - dispute and refund
  - reputation attestation
- deployment script and local deployment metadata
- contract test suite with 16 test cases
- FastAPI backend scaffold with agent, trust-score, and job endpoints
- Next.js frontend scaffold
- Node.js `ethers.js` CLI Bridge for executing smart contract calls from the Python backend
- ML-powered TrustScore pipeline: `VotingRegressor` ensemble (KNN + DecisionTree) with 5-fold CV validation (R² = 0.956)
- `POST /feedback` endpoint: approve/dispute → live CSV update → ML retrain → updated score returned instantly

### In The Current Sprint

- marketplace UI for the live demo

## Human In Control

AgentBond is intentionally human-controlled at the key trust boundaries:

- the human creates the job and defines the budget
- the agent can accept and complete work
- the human decides whether to approve or dispute
- the human can attest the resulting reputation score

This keeps the human as the decision-maker while still allowing agents to operate autonomously within clear bounds.

## Agent Contribution

The AI agent contribution in this project is substantive.

Agent-side work in this repo includes:

- smart contract design and implementation
- deployment scripting
- contract tests
- project planning and technical documentation

Human-side work includes:

- backend setup
- database setup
- frontend setup
- overall product direction and final decisions

## Fast Verification Path

If you are reviewing quickly, start here:

1. `contracts/AgentBond.sol`
2. `test/AgentBond.test.js`
3. `backend/main.py`
4. `frontend/app/page.js`
5. `AGENT_CONTEXT.md`

## What Judges Should Look For

- whether trust and payment logic are genuinely on-chain
- whether the human stays in control of final outcomes
- whether the agent contribution is real and technical
- whether the project is solving agent trust as a first-class problem

## What Will Be Added During The Sprint

As the build progresses, this file will be updated with:

- Base Sepolia contract addresses
- explorer links
- demo flow
- TrustScore evidence
- final submission artifacts
