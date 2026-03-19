const fs = require("fs");
const path = require("path");

const outputDir = path.join(__dirname, "..", "backend", "data");
const outputPath = path.join(outputDir, "agent_history.csv");

const domains = [
  "research",
  "automation",
  "support",
  "devtools",
  "analytics",
  "content",
];

const agents = [
  { id: 1, name: "Verifier Prime", tier: "high" },
  { id: 2, name: "Scout Alpha", tier: "high" },
  { id: 3, name: "Resolver One", tier: "high" },
  { id: 4, name: "TaskRunner Zeta", tier: "mid" },
  { id: 5, name: "Signal Forge", tier: "mid" },
  { id: 6, name: "Query Pilot", tier: "mid" },
  { id: 7, name: "Patch Sprite", tier: "low" },
  { id: 8, name: "Echo Drift", tier: "low" },
  { id: 9, name: "Vector Shade", tier: "low" },
];

const headers = [
  "agent_id",
  "agent_name",
  "total_jobs",
  "approved_jobs",
  "disputed_jobs",
  "avg_completion_hours",
  "avg_client_rating",
  "on_time_rate",
  "budget_usdc",
  "domain",
  "final_score",
  "label",
];

function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

function round(value, decimals = 2) {
  return Number(value.toFixed(decimals));
}

function tierBase(tier) {
  if (tier === "high") {
    return {
      totalJobs: 28,
      approveRate: 0.9,
      disputeRate: 0.04,
      completionHours: 5.5,
      rating: 4.7,
      onTime: 0.94,
      budget: 220,
    };
  }

  if (tier === "mid") {
    return {
      totalJobs: 18,
      approveRate: 0.74,
      disputeRate: 0.1,
      completionHours: 10,
      rating: 4.1,
      onTime: 0.8,
      budget: 145,
    };
  }

  return {
    totalJobs: 10,
    approveRate: 0.52,
    disputeRate: 0.2,
    completionHours: 17,
    rating: 3.3,
    onTime: 0.62,
    budget: 80,
  };
}

function labelFromScore(score) {
  if (score >= 80) {
    return "trusted";
  }
  if (score >= 55) {
    return "watch";
  }
  return "risky";
}

function createRow(agent, sampleIndex) {
  const base = tierBase(agent.tier);
  const phase = (agent.id * 13 + sampleIndex * 7) % 11;
  const variance = phase - 5;

  const totalJobs = Math.max(6, base.totalJobs + variance);
  const approveRate = clamp(base.approveRate + variance * 0.01, 0.3, 0.97);
  const disputeRate = clamp(base.disputeRate - variance * 0.005, 0.01, 0.3);
  const approvedJobs = clamp(Math.round(totalJobs * approveRate), 0, totalJobs);
  const disputedJobs = clamp(
    Math.round(totalJobs * disputeRate),
    0,
    totalJobs - approvedJobs
  );
  const avgCompletionHours = round(
    clamp(base.completionHours + variance * 0.9, 2.5, 36),
    1
  );
  const avgClientRating = round(
    clamp(base.rating + variance * 0.08, 1.5, 5),
    2
  );
  const onTimeRate = round(clamp(base.onTime + variance * 0.015, 0.35, 0.99), 2);
  const budgetUsdc = Math.max(25, Math.round(base.budget + variance * 12));
  const domain = domains[(agent.id + sampleIndex) % domains.length];
  const tierScoreBase =
    agent.tier === "high" ? 84 : agent.tier === "mid" ? 66 : 40;
  const rawScore =
    tierScoreBase +
    variance * 2.4 +
    (avgClientRating - 4) * 9 +
    (onTimeRate - 0.75) * 22 +
    (approvedJobs / totalJobs) * 8 -
    (disputedJobs / totalJobs) * 18 -
    (avgCompletionHours - 8) * 0.5;
  const finalScore = Math.round(
    clamp(
      rawScore,
      agent.tier === "high" ? 80 : agent.tier === "mid" ? 55 : 25,
      agent.tier === "high" ? 98 : agent.tier === "mid" ? 79 : 54
    )
  );
  const label = labelFromScore(finalScore);

  return [
    agent.id,
    agent.name,
    totalJobs,
    approvedJobs,
    disputedJobs,
    avgCompletionHours,
    avgClientRating,
    onTimeRate,
    budgetUsdc,
    domain,
    finalScore,
    label,
  ];
}

function buildRows() {
  const rows = [];

  for (const agent of agents) {
    for (let i = 0; i < 10; i += 1) {
      rows.push(createRow(agent, i));
    }
  }

  return rows;
}

function toCsvLine(values) {
  return values
    .map((value) => `"${String(value).replace(/"/g, "\"\"")}"`)
    .join(",");
}

function main() {
  fs.mkdirSync(outputDir, { recursive: true });

  const rows = buildRows();
  const csv = [headers, ...rows].map(toCsvLine).join("\n");
  fs.writeFileSync(outputPath, `${csv}\n`);

  console.log(`Synthetic dataset written to ${outputPath}`);
  console.log(`Rows: ${rows.length}`);
}

main();
