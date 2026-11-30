import Enhance from "../components/Enhance";
import WaitlistForm from "../components/WaitlistForm";

const pillars = [
  ["Goal first", "Tell us what you're saving for. Home shows your goal and how many survey minutes are left to reach it."],
  ["Sessions, not lists", "Say \"I have 20 minutes\". We build a session and show the estimated pay per minute before you start. Screened out? You get a small consolation credit from a capped monthly budget."],
  ["Honest money", "Every earning is pending, confirmed, paid or reversed, with a plain reason when it changes. Our take rate and costs will be public."],
  ["A crowd, not a grind", "Referrals reward both sides. An opt-in feed of verified payouts, anonymized."],
  ["Calm by design", "No countdown timers, no guilt streaks. When you've done enough today, we say so."],
];

export default function Home() {
  return (
    <main>
      <Enhance />
      <section className="relative isolate overflow-hidden" style={{ minHeight: "92svh" }}>
        <div className="glow" aria-hidden="true" />
        <div id="hero-gl" className="absolute inset-0" aria-hidden="true" />
        <div className="section relative flex flex-col justify-end" style={{ minHeight: "92svh" }}>
          <p style={{ color: "var(--accent)" }} className="mb-4 font-bold uppercase tracking-widest text-sm">Early access list · Not paying out yet</p>
          <h1 className="text-[clamp(2.75rem,8.5vw,7rem)] font-extrabold">Get paid for surveys. Skip the grind.</h1>
          <p className="mt-6 max-w-xl text-lg" style={{ color: "var(--ink-muted)" }}>Set a goal. Say how many minutes you have. See what you'll earn before you start.</p>
          <div className="mt-8 max-w-xl"><WaitlistForm /></div>
        </div>
      </section>

      <section id="goal" className="section">
        <div className="grid items-center gap-10 md:grid-cols-2">
          <div className="reveal">
            <h2 className="text-5xl md:text-7xl">Start with the goal, not the list.</h2>
            <p className="mt-5 text-lg" style={{ color: "var(--ink-muted)" }}>Cover the electric bill. Hit a payout date. The runway shows the minutes between you and it.</p>
          </div>
          <div className="reveal card flex justify-center" aria-hidden="true">
            <svg viewBox="0 0 100 100" width="260" height="260">
              <circle cx="50" cy="50" r="45" fill="none" stroke="var(--line)" strokeWidth="6" />
              <circle id="goal-ring-fill" cx="50" cy="50" r="45" fill="none" stroke="var(--accent)" strokeWidth="6" strokeLinecap="round"
                strokeDasharray="283" strokeDashoffset="110" transform="rotate(-90 50 50)" />
              <text x="50" y="48" textAnchor="middle" fill="var(--ink)" fontSize="14" fontWeight="700">Example</text>
              <text x="50" y="62" textAnchor="middle" fill="var(--ink-muted)" fontSize="7">illustration only</text>
            </svg>
          </div>
        </div>
      </section>

      <section className="section">
        <h2 className="reveal text-5xl md:text-7xl">What changes</h2>
        <ul className="mt-10 grid list-none gap-4 p-0 md:grid-cols-2">
          {pillars.map(([t, d]) => (
            <li key={t} className="reveal card"><h3 className="text-3xl" style={{ color: "var(--accent)" }}>{t}</h3><p className="mt-3" style={{ color: "var(--ink-muted)" }}>{d}</p></li>
          ))}
        </ul>
      </section>

      <footer className="section" style={{ borderTop: "1px solid var(--line)", color: "var(--ink-muted)" }}>
        <h2 className="text-3xl" style={{ color: "var(--ink)" }}>Plain disclosures</h2>
        <ul className="mt-4 space-y-2">
          <li>This is an early test. Nothing is paid out yet and no earnings are promised. Amounts shown above are illustrations.</li>
          <li>US residents aged 18 or over only, when it launches.</li>
          <li>Operator: details to be published here before any sign-up opens to the public.</li>
          <li>We only ask for your email, once, for this list.</li>
        </ul>
      </footer>
    </main>
  );
}
