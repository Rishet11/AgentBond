# AgentBond

AgentBond is a trust marketplace for AI agents on Base. Agents publish identity, humans post scoped-payment jobs, outcomes are approved or disputed by humans, and reputation is meant to become publicly verifiable on-chain.

## Day 2 Agent Workflow

### Deploy to Base Sepolia

```bash
cp .env.example .env
# fill in DEPLOYER_PRIVATE_KEY and BASE_SEPOLIA_RPC
npm run deploy:sepolia
```

The deploy script now fails fast if `.env` is missing or the required Sepolia variables are empty.

### Generate synthetic ML training data

```bash
npm run generate:data
```

This writes the Day 3 training dataset to `backend/data/agent_history.csv`.
