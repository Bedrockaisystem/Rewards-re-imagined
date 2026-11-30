"use client";
import { useState } from "react";
export default function WaitlistForm() {
  const [state, setState] = useState<"idle" | "busy" | "ok" | "err">("idle");
  const [msg, setMsg] = useState("");
  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const email = String(new FormData(e.currentTarget).get("email") || "");
    setState("busy");
    try {
      const r = await fetch("/api/waitlist", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ email }) });
      if (r.ok) { setState("ok"); setMsg("You're on the list. We will email once, when early access opens."); return; }
      const j = await r.json().catch(() => ({}));
      setState("err");
      setMsg(j.error === "invalid_email" ? "That email doesn't look right. Check it and try again." : "The list isn't accepting sign-ups right now. Please try again later.");
    } catch { setState("err"); setMsg("Couldn't reach the server. Check your connection and try again."); }
  }
  return (
    <form onSubmit={submit} className="flex flex-col gap-3 sm:flex-row sm:flex-wrap" noValidate>
      <label htmlFor="email" className="sr-only">Email address</label>
      <input id="email" name="email" type="email" autoComplete="email" required placeholder="you@example.com"
        className="min-h-12 flex-1 rounded-full border px-5 text-base" style={{ background: "var(--surface)", borderColor: "var(--line)", color: "var(--ink)" }} />
      <button className="btn" disabled={state === "busy"}>{state === "busy" ? "Joining…" : "Join the early list"}</button>
      <p role="status" aria-live="polite" className="sm:basis-full" style={{ color: state === "err" ? "var(--error)" : "var(--ink-muted)" }}>{msg}</p>
    </form>
  );
}
