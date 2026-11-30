import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import type { Metadata } from "next";
import { configured, rest, SESSION_COOKIE, userFromToken } from "../../lib/supabase/server";
import { runway } from "../../lib/goals/goal";
import { buildSession } from "../../lib/surveys/session";
import { mockProvider } from "../../lib/surveys/mock";
import { randomUUID } from "node:crypto";
import { holdHours, minPayoutCents } from "../../lib/payouts/policy";
import { REASON_TEXT, type ReasonCode } from "../../lib/ledger";

export const metadata: Metadata = { title: "Your goal", robots: { index: false } };
export const dynamic = "force-dynamic";

const money = (c: number) => `${c < 0 ? "-" : ""}$${(Math.abs(c) / 100).toFixed(2)}`;
const STATUS = { pending: "Pending", confirmed: "Confirmed", paid: "Paid", reversed: "Reversed" } as const;
type Earning = { id: string; provider_ref: string; amount_cents: number; status: keyof typeof STATUS; reason_code: string };

export default async function AppHome({ searchParams }: { searchParams: Promise<{ m?: string; payout?: string }> }) {
  if (!configured()) return <main style={{ padding: 32 }}><p>Sign-in is not set up yet.</p></main>;
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  const user = token ? await userFromToken(token) : null;
  if (!user) redirect("/signin");

  const [goalR, earnR] = await Promise.all([
    rest(`goals?user_id=eq.${user.id}&select=label,target_cents,due_date`),
    rest(`earnings?user_id=eq.${user.id}&select=id,provider_ref,amount_cents,status,reason_code&order=updated_at.desc&limit=20`),
  ]);
  const goal = (await goalR.json())?.[0] as { label: string; target_cents: number; due_date: string | null } | undefined;
  const earnings = ((await earnR.json()) ?? []) as Earning[];
  const acct = await (await rest(`accounts?kind=eq.user&user_id=eq.${user.id}&select=id`)).json();
  let balance = 0;
  if (acct?.[0]?.id) {
    const b = await (await rest(`account_balances?account_id=eq.${acct[0].id}&select=balance_cents`)).json();
    balance = Number(b?.[0]?.balance_cents ?? 0);
  }

  const sp = await searchParams;
  const minutes = Math.min(120, Math.max(5, Number(sp.m) || 20));
  const minCents = minPayoutCents() ?? 500, hours = holdHours() ?? 72;
  const PAYOUT_MSG: Record<string, string> = {
    settled: "Withdrawal sent (practice provider, no real money).",
    failed: "The provider declined the withdrawal. Your balance is unchanged.",
    pending_review: "Your withdrawal is being checked. Your money is held safely until it is resolved.",
    new_account: `Withdrawals open ${hours} hours after you sign up. This protects everyone's earnings from fraud.`,
    below_minimum: `The minimum withdrawal is ${money(minCents)}.`,
    adult_unconfirmed: "Please confirm you are 18 or older to withdraw.",
    no_profile: "Please sign in again to withdraw.",
    try_again: "Something went wrong. If your balance went down, the withdrawal is being checked; otherwise please try again.",
  };
  const payoutKey = randomUUID();
  const session = buildSession(minutes, mockProvider().listInventory());
  const pace = session.plannedMinutes > 0 ? session.expectedCents / session.plannedMinutes : 0;
  const r = goal ? runway({ label: goal.label, targetCents: goal.target_cents, dueDate: goal.due_date ?? undefined }, Math.max(0, balance), pace) : null;
  const pct = r ? (r.state === "reached" ? 100 : r.percent) : 0;
  const C = 2 * Math.PI * 52;

  return (
    <main style={{ maxWidth: 760, margin: "0 auto", padding: "32px 20px 80px" }}>
      <p role="note" className="card" style={{ color: "var(--ink-muted)" }}>Test mode with a practice survey provider. No real money moves.</p>
      <h1 style={{ fontSize: "clamp(32px,7vw,56px)", marginTop: 24 }}>Your goal</h1>

      {goal && r ? (
        <section aria-labelledby="goal" className="card" style={{ marginTop: 16, display: "flex", gap: 24, alignItems: "center", flexWrap: "wrap" }}>
          <svg width="132" height="132" viewBox="0 0 132 132" role="img" aria-label={`${pct} percent of the way to your goal`}>
            <circle cx="66" cy="66" r="52" fill="none" stroke="var(--line)" strokeWidth="12" />
            <circle cx="66" cy="66" r="52" fill="none" stroke="var(--accent)" strokeWidth="12" strokeLinecap="round" strokeDasharray={`${(C * pct) / 100} ${C}`} transform="rotate(-90 66 66)" />
            <text x="66" y="74" textAnchor="middle" fill="var(--ink)" fontSize="26" fontWeight="700">{pct}%</text>
          </svg>
          <div>
            <h2 id="goal" style={{ fontSize: 24 }}>{goal.label}</h2>
            <p style={{ margin: "8px 0 0" }}>{money(Math.max(0, balance))} of {money(goal.target_cents)} confirmed.</p>
            {balance < 0 && <p style={{ margin: "4px 0 0", color: "var(--caution)" }}>Your balance is {money(balance)} because a survey company took back a payment after you withdrew it. Later earnings cover it first.</p>}
            {r.state === "on_track" && <p style={{ margin: "4px 0 0", color: "var(--ink-muted)" }}>About {r.minutesLeft} minutes of surveys to go at today's pace{r.daysLeft !== undefined ? `, about ${r.minutesPerDayNeeded} minutes a day for ${r.daysLeft} days` : ""}. Pending money is not counted until it is confirmed.</p>}
            {r.state === "no_estimate" && <p style={{ margin: "4px 0 0", color: "var(--ink-muted)" }}>We cannot estimate your pace yet.</p>}
          </div>
        </section>
      ) : (
        <p style={{ color: "var(--ink-muted)" }}>Set a goal and we will show how many minutes of surveys it takes.</p>
      )}

      <details open={!goal} className="card" style={{ marginTop: 16 }}>
        <summary style={{ cursor: "pointer", minHeight: 44, display: "flex", alignItems: "center" }}>{goal ? "Change goal" : "Set a goal"}</summary>
        <form method="post" action="/api/goal" style={{ display: "grid", gap: 12, marginTop: 12 }}>
          <label style={{ display: "grid", gap: 6 }}>What is it for?<input name="label" required maxLength={80} defaultValue={goal?.label} style={inputStyle} /></label>
          <label style={{ display: "grid", gap: 6 }}>Amount in dollars<input name="dollars" type="number" min="1" max="100000" step="0.01" required defaultValue={goal ? goal.target_cents / 100 : undefined} style={inputStyle} /></label>
          <label style={{ display: "grid", gap: 6 }}>By when (optional)<input name="due" type="date" defaultValue={goal?.due_date ?? undefined} style={inputStyle} /></label>
          <button className="btn">Save goal</button>
        </form>
      </details>

      <h2 style={{ fontSize: 28, marginTop: 40 }}>I have {minutes} minutes</h2>
      <p style={{ margin: "8px 0", display: "flex", gap: 8, flexWrap: "wrap" }}>
        {[10, 20, 30, 60].map((m) => <a key={m} href={`/app?m=${m}`} className="btn" style={{ background: "var(--surface)", color: "var(--ink)", border: "1px solid var(--line)", textDecoration: "none" }}>{m} min</a>)}
      </p>
      <p style={{ color: "var(--ink-muted)" }}>{session.items.length} surveys, {session.plannedMinutes} minutes if you qualify for all. Expected pay {money(session.expectedCents)}, because some will screen you out.</p>
      <ul style={{ listStyle: "none", padding: 0, display: "grid", gap: 12 }}>
        {session.items.map((i) => (
          <li key={i.survey.id} className="card" style={{ padding: 16 }}>
            <strong>{i.survey.title}</strong>
            <div style={{ color: "var(--ink-muted)" }}>{money(i.survey.payCents)} for {i.survey.minutes} min. {Math.round(i.survey.qualifyProb * 100)}% chance you qualify. If not, about {i.survey.screenOutMinutes} min lost.</div>
          </li>
        ))}
      </ul>

      <h2 style={{ fontSize: 28, marginTop: 40 }}>Withdraw</h2>
      {sp.payout && PAYOUT_MSG[sp.payout] && <p role="status" className="card">{PAYOUT_MSG[sp.payout]}</p>}
      <form method="post" action="/api/payout" className="card" style={{ marginTop: 12 }}>
        <p style={{ margin: 0 }}>Available to withdraw: {money(Math.max(0, balance))}. Minimum {money(minCents)}. Withdrawals open {hours} hours after sign-up.</p>
        <input type="hidden" name="key" value={payoutKey} />
        <button type="submit" disabled={balance < minCents} style={{ marginTop: 12 }}>Withdraw {money(Math.max(0, balance))}</button>
      </form>

      <h2 style={{ fontSize: 28, marginTop: 40 }}>Earnings</h2>
      {earnings.length === 0 ? <p style={{ color: "var(--ink-muted)" }}>Nothing yet.</p> : (
        <ul style={{ listStyle: "none", padding: 0, display: "grid", gap: 12 }}>
          {earnings.map((e) => (
            <li key={e.id} className="card" style={{ padding: 16 }}>
              <div style={{ display: "flex", justifyContent: "space-between", gap: 12 }}><strong>{e.provider_ref}</strong><span>{money(e.amount_cents)} · {STATUS[e.status]}</span></div>
              <div style={{ color: "var(--ink-muted)" }}>{REASON_TEXT[e.reason_code as ReasonCode] ?? "Status updated."}</div>
            </li>
          ))}
        </ul>
      )}
      <form method="post" action="/api/auth/signout" style={{ marginTop: 40 }}><button className="btn" style={{ background: "var(--surface)", color: "var(--ink)", border: "1px solid var(--line)" }}>Sign out</button></form>
    </main>
  );
}
const inputStyle = { minHeight: 48, padding: "0 12px", borderRadius: 8, border: "1px solid var(--line)", background: "var(--bg)", color: "var(--ink)", fontSize: 16 } as const;
