"use client";
import { useState } from "react";

export default function SignIn() {
  const [state, setState] = useState<"idle" | "sending" | "sent" | "error">("idle");
  const [msg, setMsg] = useState("");
  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    setState("sending");
    const r = await fetch("/api/auth/otp", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ email: f.get("email"), adult: f.get("adult") === "on" }) });
    if (r.ok) { setState("sent"); return; }
    const j = await r.json().catch(() => ({}));
    setMsg(j.error === "adult_required" ? "You need to be 18 or older to use this." : j.error === "invalid_email" ? "That email does not look right." : "We could not send the email. Please try again in a minute.");
    setState("error");
  }
  return (
    <main style={{ maxWidth: 480, margin: "0 auto", padding: "64px 20px" }}>
      <h1 style={{ fontSize: "clamp(32px,8vw,48px)" }}>Sign in</h1>
      {state === "sent" ? (
        <p role="status" className="card" style={{ marginTop: 24 }}>Check your email for a sign-in link. It works once and you can close this tab.</p>
      ) : (
        <form onSubmit={submit} className="card" style={{ marginTop: 24, display: "grid", gap: 16 }}>
          <label style={{ display: "grid", gap: 6 }}>Email
            <input name="email" type="email" required autoComplete="email" style={{ minHeight: 48, padding: "0 12px", borderRadius: 8, border: "1px solid var(--line)", background: "var(--bg)", color: "var(--ink)", fontSize: 16 }} />
          </label>
          <label style={{ display: "flex", gap: 10, alignItems: "center" }}>
            <input name="adult" type="checkbox" required style={{ width: 24, height: 24 }} /> I am 18 or older
          </label>
          <button className="btn" disabled={state === "sending"}>{state === "sending" ? "Sending" : "Email me a sign-in link"}</button>
          {state === "error" && <p role="alert" style={{ color: "var(--error)", margin: 0 }}>{msg}</p>}
          <p style={{ color: "var(--ink-muted)", margin: 0 }}>Test mode: no real money moves yet.</p>
        </form>
      )}
    </main>
  );
}
