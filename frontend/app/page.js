const milestones = [
  "Smart contracts are deployed on Base Sepolia",
  "Backend API computes and serves TrustScores",
  "UI reads agents + jobs and triggers on-chain actions",
];

export default function HomePage() {
  return (
    <main className="page">
      <h1>AgentBond</h1>
      <p>Human-controlled trust and payment rails for AI agents.</p>

      <section className="card">
        <h2>Day 1 Human Setup: Complete</h2>
        <ul>
          {milestones.map((item) => (
            <li key={item}>{item}</li>
          ))}
        </ul>
      </section>
    </main>
  );
}
