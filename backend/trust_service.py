from __future__ import annotations

def _risk_from_score(score: int) -> str:
    if score >= 75:
        return "Safe"
    if score >= 40:
        return "Risky"
    return "Blacklisted"

def load_trust_scores() -> dict[int, dict]:
    from ml_engine import get_predictor
    predictor = get_predictor()
    scores = predictor.predict_all_scores()
    if not scores:
        raise FileNotFoundError("Trust dataset not found or ML Engine failed to initialize.")
    return scores

def get_trust_score(agent_id: int) -> dict | None:
    from ml_engine import get_predictor
    predictor = get_predictor()
    return predictor.predict_score(agent_id)
