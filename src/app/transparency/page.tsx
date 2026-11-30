import type { Metadata } from "next";

export const metadata: Metadata = { title: "Transparency", description: "How money flows on this platform, in plain numbers." };

const TAKE_BPS = Number(process.env.TAKE_BPS ?? "1000");
const pct = (bps: number) => `${(bps / 100).toFixed(bps % 100 === 0 ? 0 : 1)}%`;

export default function Transparency() {
  return (
    <main style={{ maxWidth: 720, margin: "0 auto", padding: "48px 20px 96px" }}>
      <h1 style={{ fontSize: "clamp(32px,7vw,56px)" }}>Where the money goes</h1>
      <p style={{ color: "var(--ink-muted)" }}>
        This is an early test. No real money moves yet, and no one has been paid. These are the rules we are testing, stated plainly.
      </p>
      <section className="card" style={{ marginTop: 24 }}>
        <h2 style={{ fontSize: 24 }}>Our cut</h2>
        <p>
          When a survey company confirms a payment, we keep {pct(Number.isFinite(TAKE_BPS) ? TAKE_BPS : 1000)} and you get the rest. The cut is
          rounded down, so you get any leftover cent. This is a test setting and will be set from real network rates before anyone is paid.
        </p>
      </section>
      <section className="card" style={{ marginTop: 16 }}>
        <h2 style={{ fontSize: 24 }}>What you see</h2>
        <ul>
          <li>Every earning is pending, confirmed, paid or reversed, with the reason in plain words.</li>
          <li>Pending money never counts toward your goal until it is confirmed.</li>
          <li>If a survey company takes a payment back after you withdrew it, your balance can go below zero and later earnings cover it. We tell you when that happens.</li>
          <li>If a survey screens you out we give a small thank-you credit from a monthly budget. When the budget is used up the credit is zero and we say so.</li>
        </ul>
      </section>
      <section className="card" style={{ marginTop: 16 }}>
        <h2 style={{ fontSize: 24 }}>What it costs to run</h2>
        <p>Running costs are currently $0 because the test runs on free hosting tiers. We will publish real costs here once there are any.</p>
      </section>
      <section className="card" style={{ marginTop: 16 }}>
        <h2 style={{ fontSize: 24 }}>Who runs this</h2>
        <p>Operator details and the minimum payout will be published here before launch. We will not hide a minimum or add a surprise threshold.</p>
      </section>
    </main>
  );
}
