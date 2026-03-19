from __future__ import annotations

import sqlite3
from pathlib import Path

BASE_DIR = Path(__file__).resolve().parent
DATA_DIR = BASE_DIR / "data"
DB_PATH = DATA_DIR / "agentbond.db"
SCHEMA_PATH = BASE_DIR / "schema.sql"
SEEDED_AGENTS = [
    (1, "Verifier Prime", "0x1111111111111111111111111111111111111111"),
    (2, "Scout Alpha", "0x2222222222222222222222222222222222222222"),
    (3, "Resolver One", "0x3333333333333333333333333333333333333333"),
    (4, "TaskRunner Zeta", "0x4444444444444444444444444444444444444444"),
    (5, "Signal Forge", "0x5555555555555555555555555555555555555555"),
    (6, "Query Pilot", "0x6666666666666666666666666666666666666666"),
    (7, "Patch Sprite", "0x7777777777777777777777777777777777777777"),
    (8, "Echo Drift", "0x8888888888888888888888888888888888888888"),
    (9, "Vector Shade", "0x9999999999999999999999999999999999999999"),
]


def get_connection() -> sqlite3.Connection:
    DATA_DIR.mkdir(parents=True, exist_ok=True)
    conn = sqlite3.connect(DB_PATH)
    conn.row_factory = sqlite3.Row
    return conn


def init_db() -> None:
    schema = SCHEMA_PATH.read_text(encoding="utf-8")
    with get_connection() as conn:
        conn.executescript(schema)
        conn.commit()


def seed_if_empty() -> None:
    with get_connection() as conn:
        for agent_id, name, wallet in SEEDED_AGENTS:
            existing = conn.execute(
                """
                SELECT id
                FROM agents
                WHERE id = ? OR wallet = ?
                """,
                (agent_id, wallet),
            ).fetchone()

            if existing is None:
                conn.execute(
                    """
                    INSERT INTO agents (id, name, wallet, trust_score, total_jobs)
                    VALUES (?, ?, ?, ?, ?)
                    """,
                    (agent_id, name, wallet, 50, 0),
                )
                continue

            conn.execute(
                """
                UPDATE agents
                SET name = ?, wallet = ?
                WHERE id = ?
                """,
                (name, wallet, existing["id"]),
            )

        conn.commit()
