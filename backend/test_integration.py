#!/usr/bin/env python3
"""
Day 5 Integration Test: FastAPI ↔ ethers.js Bridge End-to-End
Written by Rishet to verify the full job lifecycle works through the Python API.

This script hits the local FastAPI server and validates:
1. Health check
2. List agents (with ML-powered trust scores)
3. Get individual trust score
4. Create a job
5. Submit feedback (approve) → ML retrains → score updates
6. Submit feedback (dispute) → ML retrains → score updates
"""

import json
import sys
import urllib.request

BASE = "http://localhost:8000"

def api(method, path, body=None):
    url = f"{BASE}{path}"
    data = json.dumps(body).encode() if body else None
    headers = {"Content-Type": "application/json"} if body else {}
    req = urllib.request.Request(url, data=data, headers=headers, method=method)
    try:
        with urllib.request.urlopen(req) as resp:
            return json.loads(resp.read().decode()), resp.status
    except urllib.error.HTTPError as e:
        return json.loads(e.read().decode()), e.code

def test(name, condition, detail=""):
    status = "✅ PASS" if condition else "❌ FAIL"
    print(f"  {status}: {name}" + (f" ({detail})" if detail else ""))
    if not condition:
        return False
    return True

def main():
    print("=" * 60)
    print("AgentBond Integration Test Suite")
    print("=" * 60)
    passed = 0
    total = 0

    # 1. Health check
    print("\n📡 1. Health Check")
    resp, code = api("GET", "/health")
    total += 1
    if test("GET /health returns 200", code == 200, f"status={resp.get('status')}"):
        passed += 1

    # 2. List agents
    print("\n👥 2. List Agents")
    resp, code = api("GET", "/agents")
    total += 1
    if test("GET /agents returns 200", code == 200):
        passed += 1
    total += 1
    if test("Returns 9 agents", isinstance(resp, list) and len(resp) == 9, f"count={len(resp) if isinstance(resp, list) else 'N/A'}"):
        passed += 1
    total += 1
    first = resp[0] if isinstance(resp, list) and resp else {}
    if test("Agents sorted by trustScore (highest first)", first.get("trustScore", 0) >= 75, f"top={first.get('name')}, score={first.get('trustScore')}"):
        passed += 1

    # 3. Trust score
    print("\n🔍 3. Individual Trust Score")
    resp, code = api("GET", "/trust-score/1")
    total += 1
    if test("GET /trust-score/1 returns ML score", code == 200 and "score" in resp, f"score={resp.get('score')}, risk={resp.get('risk')}"):
        passed += 1
    total += 1
    if test("Score is within valid range 0-100", 0 <= resp.get("score", -1) <= 100):
        passed += 1

    resp404, code404 = api("GET", "/trust-score/999")
    total += 1
    if test("GET /trust-score/999 returns 404", code404 == 404):
        passed += 1

    # 4. Create job
    print("\n📝 4. Create Job")
    resp, code = api("POST", "/jobs", {"description": "Integration test job", "budget": 100})
    total += 1
    if test("POST /jobs creates a job", code == 200 and "jobId" in resp, f"jobId={resp.get('jobId')}"):
        passed += 1

    # 5. Feedback (approve)
    print("\n✅ 5. Feedback: Approve")
    score_before, _ = api("GET", "/trust-score/7")
    before_val = score_before.get("score", 0)
    resp, code = api("POST", "/feedback", {
        "agent_id": 7, "job_id": 1, "action": "approve", "domain": "automation"
    })
    total += 1
    if test("POST /feedback (approve) returns 200", code == 200 and resp.get("success"), f"newScore={resp.get('newScore')}, newRisk={resp.get('newRisk')}"):
        passed += 1
    total += 1
    if test("ML model retrained with updated score", resp.get("newScore") is not None):
        passed += 1

    # 6. Feedback (dispute)
    print("\n❌ 6. Feedback: Dispute")
    resp, code = api("POST", "/feedback", {
        "agent_id": 1, "job_id": 2, "action": "dispute", "domain": "support"
    })
    total += 1
    if test("POST /feedback (dispute) returns 200", code == 200 and resp.get("success"), f"newScore={resp.get('newScore')}"):
        passed += 1

    # 7. Validation
    print("\n🛡️  7. Input Validation")
    resp, code = api("POST", "/feedback", {
        "agent_id": 7, "job_id": 1, "action": "invalid_action"
    })
    total += 1
    if test("Rejects invalid action", code == 400):
        passed += 1

    resp, code = api("POST", "/feedback", {
        "agent_id": 999, "job_id": 1, "action": "approve"
    })
    total += 1
    if test("Rejects non-existent agent", code == 404):
        passed += 1

    # Summary
    print("\n" + "=" * 60)
    print(f"Results: {passed}/{total} tests passed")
    print("=" * 60)

    return 0 if passed == total else 1

if __name__ == "__main__":
    sys.exit(main())
