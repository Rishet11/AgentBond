# AgentBond Backend (FastAPI + SQLite)

## Setup

```bash
cd backend
python3 -m venv venv
source venv/bin/activate
pip install -r requirements.txt
uvicorn main:app --reload --port 8000
```

Backend runs on `http://localhost:8000`.

- Health: `GET /health`
- Agents: `GET /agents`
- Trust score: `GET /trust-score/{agent_id}`
- Jobs: `GET /jobs`, `POST /jobs`
