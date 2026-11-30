import type { Metadata } from "next";
import { runway } from "../../lib/goals/goal";
import { buildSession } from "../../lib/surveys/session";
import { mockProvider } from "../../lib/surveys/mock";
import { REASON_TEXT, type ReasonCode } from "../../lib/ledger";

export const metadata: Metadata = { title: "Product preview (demo data)", robots: { index: false } };

const money = (c: number) => `$${(c / 100).toFixed(2)}`;
const STATUS_LABEL = { pending: "Pending", confirmed: "Confirmed", paid: "Paid", reversed: "Reversed" } as const;
type Row = { id: string; title: string; cents: number; status: keyof typeof STATUS_LABEL; reason: ReasonCode };
const EARNINGS: Row[] = [
  { id: "1", title: "Coffee habits", cents: 85, status: "confirmed", reason: "provider_confirmed" },
  { id: "2", title: "Streaming services", cents: 140, status: "pending", reason: "awaiting_provider" },
  { id: "3", title: "Home internet", cents: 120, status: "reversed", reason: "reversed_fraud_check" },
  { id: "4", title: "Grocery shopping", cents: 95, status: "paid", reason: "paid_out" },
];

export default function Demo() {
  const confirmed = 4120; // demo figures
  const goal = { label: "Cover the electric bill", targetCents: 8000, dueDate: "2026-12-20" };
  const r = runway(goal, confirmed, 12, new Date("2026-12-01T12:00:00Z"));
  const session = buildSession(20, mockProvider().listInventory());
  const pct = r.state === "reached" ? 100 : r.percent;
  const C = 2 * Math.PI * 52;
  return (
    <main style={{ maxWidth: 760, margin: "0 auto", padding: "32px 20px 80px" }}>
      <p role="note" className="card" style={{ marginBottom: 24, color: "var(--ink-muted)" }}>
        Product preview with made-up numbers. Nothing here is real money, and sign-in is not open yet.
      </p>
      <h1 style={{ fontSize: "clamp(32px,7vw,56px)" }}>Your goal</h1>
      <section aria-labelledby="goal" className="card" style={{ marginTop: 16, display: "flex", gap: 24, alignItems: "center", flexWrap: "wrap" }}>
        <svg width="132" height="132" viewBox="0 0 132 132" role="img" aria-label={`${pct} percent of the way to your goal`}>
          <circle cx="66" cy="66" r="52" fill="none" stroke="var(--line)" strokeWidth="12" />
          <circle cx="66" cy="66" r="52" fill="none" stroke="var(--accent)" strokeWidth="12" strokeLinecap="round"
            strokeDasharray={`${(C * pct) / 100} ${C}`} transform="rotate(-90 66 66)" />
          <text x="66" y="74" textAnchor="middle" fill="var(--ink)" fontSize="26" fontWeight="700">{pct}%</text>
        </svg>
        <div>
          <h2 id="goal" style={{ fontSize: 24 }}>{goal.label}</h2>
          <p style={{ margin: "8px 0 0" }}>{money(confirmed)} of {money(goal.targetCents)} confirmed.</p>
          {r.state === "on_track" && (
            <p style={{ margin: "4px 0 0", color: "var(--ink-muted)" }}>
              About {r.minutesLeft} minutes of surveys to go at your usual pace
              {r.daysLeft !== undefined ? `, which is about ${r.minutesPerDayNeeded} minutes a day for ${r.daysLeft} days` : ""}.
              Pending money is not counted until it is confirmed.
            </p>
          )}
        </div>
      </section>

      <h2 style={{ fontSize: 28, marginTop: 40 }}>I have 20 minutes</h2>
      <p style={{ color: "var(--ink-muted)" }}>
        {session.items.length} surveys, {session.plannedMinutes} minutes if you qualify for all of them. Expected pay {money(session.expectedCents)}, because some will screen you out.
      </p>
      <ul style={{ listStyle: "none", padding: 0, display: "grid", gap: 12 }}>
        {session.items.map((i) => (
          <li key={i.survey.id} className="card" style={{ padding: 16 }}>
            <strong>{i.survey.title}</strong>
            <div style={{ color: "var(--ink-muted)" }}>
              {money(i.survey.payCents)} for {i.survey.minutes} min. {Math.round(i.survey.qualifyProb * 100)}% chance you qualify. If not, about {i.survey.screenOutMinutes} min lost.
            </div>
          </li>
        ))}
      </ul>

      <h2 style={{ fontSize: 28, marginTop: 40 }}>Earnings</h2>
      <ul style={{ listStyle: "none", padding: 0, display: "grid", gap: 12 }}>
        {EARNINGS.map((e) => (
          <li key={e.id} className="card" style={{ padding: 16 }}>
            <div style={{ display: "flex", justifyContent: "space-between", gap: 12 }}>
              <strong>{e.title}</strong><span>{money(e.cents)} · {STATUS_LABEL[e.status]}</span>
            </div>
            <div style={{ color: "var(--ink-muted)" }}>{REASON_TEXT[e.reason]}</div>
          </li>
        ))}
      </ul>
    </main>
  );
}
