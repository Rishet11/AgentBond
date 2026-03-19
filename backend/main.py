from __future__ import annotations

import json
import logging
import subprocess
from pathlib import Path
from typing import Optional

from fastapi import FastAPI, HTTPException
from pydantic import BaseModel

from db import get_connection, init_db, seed_if_empty
from trust_service import get_trust_score as get_csv_trust_score
from trust_service import load_trust_scores

logger = logging.getLogger("AgentBond")

app = FastAPI(title="AgentBond Backend", version="0.2.0")

BRIDGE_PATH = Path(__file__).resolve().parent / "bridge.js"


class CreateJobRequest(BaseModel):
    description: str
    budget: int


class FeedbackRequest(BaseModel):
    agent_id: int
    job_id: int
    action: str  # "approve" or "dispute"
    domain: str = "general"
    tx_job_id: Optional[str] = None  # on-chain job ID for bridge call


@app.on_event("startup")
def on_startup() -> None:
    init_db()
    seed_if_empty()


@app.get("/health")
def health() -> dict[str, str]:
    return {"status": "ok"}


@app.get("/agents")
def list_agents() -> list[dict]:
    trust_scores = load_trust_scores()

    with get_connection() as conn:
        rows = conn.execute(
            """
            SELECT id, name, wallet
            FROM agents
            ORDER BY id ASC
            """
        ).fetchall()

    agents = []
    for row in rows:
        trust_entry = trust_scores.get(row["id"])
        if trust_entry is None:
            continue

        agents.append(
            {
                "id": row["id"],
                "name": row["name"],
                "wallet": row["wallet"],
                "trustScore": trust_entry["score"],
                "totalJobs": trust_entry["totalJobs"],
            }
        )

    return sorted(agents, key=lambda agent: agent["trustScore"], reverse=True)


@app.get("/trust-score/{agent_id}")
def get_trust_score(agent_id: int) -> dict:
    with get_connection() as conn:
        row = conn.execute(
            """
            SELECT id
            FROM agents
            WHERE id = ?
            """,
            (agent_id,),
        ).fetchone()

    if row is None:
        raise HTTPException(status_code=404, detail=f"Agent {agent_id} not found")

    trust_entry = get_csv_trust_score(agent_id)
    if trust_entry is None:
        raise HTTPException(
            status_code=404,
            detail=f"Trust data for agent {agent_id} not found",
        )

    return {
        "agentId": trust_entry["agentId"],
        "score": trust_entry["score"],
        "risk": trust_entry["risk"],
    }


@app.get("/jobs")
def list_jobs() -> list[dict]:
    with get_connection() as conn:
        rows = conn.execute(
            """
            SELECT id, description, budget, status, agent_id
            FROM jobs
            ORDER BY id DESC
            """
        ).fetchall()

    return [
        {
            "id": row["id"],
            "description": row["description"],
            "budget": row["budget"],
            "status": row["status"],
            "agentId": row["agent_id"],
        }
        for row in rows
    ]


@app.post("/jobs")
def create_job(payload: CreateJobRequest) -> dict:
    with get_connection() as conn:
        cursor = conn.execute(
            """
            INSERT INTO jobs (description, budget, status)
            VALUES (?, ?, 'Open')
            """,
            (payload.description, payload.budget),
        )
        conn.commit()

    return {
        "jobId": cursor.lastrowid,
        "txHash": "pending-bridge-integration",
    }


@app.post("/feedback")
def submit_feedback(payload: FeedbackRequest) -> dict:
    # Validate action
    if payload.action not in ("approve", "dispute"):
        raise HTTPException(
            status_code=400,
            detail="action must be 'approve' or 'dispute'",
        )

    # Validate agent exists
    with get_connection() as conn:
        agent_row = conn.execute(
            "SELECT id FROM agents WHERE id = ?", (payload.agent_id,)
        ).fetchone()
        if agent_row is None:
            raise HTTPException(
                status_code=404, detail=f"Agent {payload.agent_id} not found"
            )

        # Insert into feedback_events table
        conn.execute(
            """
            INSERT INTO feedback_events (agent_id, job_id, action)
            VALUES (?, ?, ?)
            """,
            (payload.agent_id, payload.job_id, payload.action),
        )
        conn.commit()

    # Optionally trigger on-chain bridge call
    bridge_result = None
    if payload.tx_job_id and BRIDGE_PATH.exists():
        bridge_cmd = (
            "approveAndPay" if payload.action == "approve" else "disputeJob"
        )
        try:
            result = subprocess.run(
                ["node", str(BRIDGE_PATH), bridge_cmd, payload.tx_job_id],
                capture_output=True,
                text=True,
                timeout=30,
            )
            if result.stdout.strip():
                bridge_result = json.loads(result.stdout.strip().split("\n")[-1])
        except Exception as e:
            logger.warning(f"Bridge call failed (non-fatal): {e}")

    # Append feedback to CSV and retrain ML model
    from ml_engine import get_predictor

    predictor = get_predictor()
    predictor.append_feedback(payload.agent_id, payload.action, payload.domain)

    # Get updated score
    updated = predictor.predict_score(payload.agent_id)

    return {
        "success": True,
        "agentId": payload.agent_id,
        "action": payload.action,
        "newScore": updated["score"] if updated else None,
        "newRisk": updated["risk"] if updated else None,
        "bridgeResult": bridge_result,
    }

