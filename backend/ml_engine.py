from __future__ import annotations
import pandas as pd
import numpy as np
from pathlib import Path
from sklearn.model_selection import cross_val_score
from sklearn.pipeline import Pipeline
from sklearn.compose import ColumnTransformer
from sklearn.preprocessing import StandardScaler, OneHotEncoder
from sklearn.neighbors import KNeighborsRegressor
from sklearn.tree import DecisionTreeRegressor
from sklearn.ensemble import VotingRegressor
import logging

logging.basicConfig(level=logging.INFO)
logger = logging.getLogger("MLEngine")

DATA_PATH = Path(__file__).resolve().parent / "data" / "agent_history.csv"

class AgentTrustPredictor:
    def __init__(self):
        self.model = None
        self.raw_data = None
        self._initialize_model()

    def _initialize_model(self):
        if not DATA_PATH.exists():
            logger.warning(f"Data file not found at {DATA_PATH}. ML Engine not initialized.")
            return

        self.raw_data = pd.read_csv(DATA_PATH)
        df = self.raw_data.copy()

        # Feature Engineering
        df["dispute_rate"] = df["disputed_jobs"] / df["total_jobs"]
        df["approval_rate"] = df["approved_jobs"] / df["total_jobs"]

        # Features & Target
        numeric_features = [
            "total_jobs", "avg_completion_hours", "avg_client_rating", 
            "on_time_rate", "budget_usdc", "dispute_rate", "approval_rate"
        ]
        categorical_features = ["domain"]
        X = df[numeric_features + categorical_features]
        y = df["final_score"]

        # Preprocessing Pipeline
        preprocessor = ColumnTransformer(
            transformers=[
                ("num", StandardScaler(), numeric_features),
                ("cat", OneHotEncoder(handle_unknown="ignore"), categorical_features)
            ]
        )

        # Ensemble Model: KNN + DecisionTree
        knn = KNeighborsRegressor(n_neighbors=5)
        dt = DecisionTreeRegressor(max_depth=5, random_state=42)
        ensemble = VotingRegressor(estimators=[("knn", knn), ("dt", dt)])

        self.model = Pipeline([
            ("preprocessor", preprocessor),
            ("regressor", ensemble)
        ])

        # Cross Validation for Sanity Check
        cv_scores = cross_val_score(self.model, X, y, cv=5, scoring="r2")
        logger.info(f"ML Engine Init: 5-Fold CV R2 Score = {cv_scores.mean():.3f} (+/- {cv_scores.std() * 2:.3f})")

        # Train final model on all data
        self.model.fit(X, y)
        logger.info("ML Engine successfully trained on full dataset.")

    def predict_score(self, agent_id: int) -> dict | None:
        if self.model is None or self.raw_data is None:
            return None

        agent_rows = self.raw_data[self.raw_data["agent_id"] == agent_id].copy()
        if agent_rows.empty:
            return None

        # Feature Engineering on inference time
        agent_rows["dispute_rate"] = agent_rows["disputed_jobs"] / agent_rows["total_jobs"]
        agent_rows["approval_rate"] = agent_rows["approved_jobs"] / agent_rows["total_jobs"]

        numeric_features = [
            "total_jobs", "avg_completion_hours", "avg_client_rating", 
            "on_time_rate", "budget_usdc", "dispute_rate", "approval_rate"
        ]
        categorical_features = ["domain"]
        X_agent = agent_rows[numeric_features + categorical_features]

        # Predict across all contexts, take average
        predictions = self.model.predict(X_agent)
        avg_score = int(np.round(np.mean(predictions)))
        clamped_score = max(0, min(100, avg_score))
        
        # Max historical jobs for API return signature
        max_jobs = int(agent_rows["total_jobs"].max())

        from trust_service import _risk_from_score
        return {
            "agentId": int(agent_id),
            "score": clamped_score,
            "risk": _risk_from_score(clamped_score),
            "totalJobs": max_jobs
        }

    def predict_all_scores(self) -> dict[int, dict]:
        if self.model is None or self.raw_data is None:
            return {}

        unique_agents = self.raw_data["agent_id"].unique()
        results = {}
        for aid in unique_agents:
            res = self.predict_score(aid)
            if res:
                results[int(aid)] = res
                
        return results

    def retrain(self):
        """Reload CSV from disk and retrain the model pipeline."""
        logger.info("Retraining ML model with updated dataset...")
        self.model = None
        self.raw_data = None
        self._initialize_model()

    def append_feedback(self, agent_id: int, action: str, domain: str = "general"):
        """
        Append a feedback event to the CSV and retrain the model.
        action: 'approve' or 'dispute'
        """
        if self.raw_data is None:
            logger.warning("Cannot append feedback: no raw data loaded.")
            return

        # Find the agent's most recent row to clone as a template
        agent_rows = self.raw_data[self.raw_data["agent_id"] == agent_id]
        if agent_rows.empty:
            logger.warning(f"Agent {agent_id} not found in dataset. Skipping feedback.")
            return

        # Clone the last row of this agent as a template
        template = agent_rows.iloc[-1].copy()

        # Increment the relevant counter
        template["total_jobs"] = int(template["total_jobs"]) + 1
        if action == "approve":
            template["approved_jobs"] = int(template["approved_jobs"]) + 1
        elif action == "dispute":
            template["disputed_jobs"] = int(template["disputed_jobs"]) + 1

        # Recalculate final_score based on approval ratio
        total = int(template["total_jobs"])
        approved = int(template["approved_jobs"])
        template["final_score"] = round((approved / total) * 100)

        # Update label based on new score
        score = int(template["final_score"])
        if score >= 75:
            template["label"] = "trusted"
        elif score >= 40:
            template["label"] = "watch"
        else:
            template["label"] = "risky"

        # Use provided domain or keep original
        if domain != "general":
            template["domain"] = domain

        # Append to CSV
        new_row = pd.DataFrame([template])
        new_row.to_csv(DATA_PATH, mode="a", header=False, index=False)
        logger.info(f"Appended feedback for agent {agent_id}: action={action}, new_score={score}")

        # Retrain on updated data
        self.retrain()

# Singleton instance
_ml_predictor = None

def get_predictor():
    global _ml_predictor
    if _ml_predictor is None:
        _ml_predictor = AgentTrustPredictor()
    return _ml_predictor

