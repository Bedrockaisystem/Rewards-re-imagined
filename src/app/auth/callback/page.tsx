"use client";
import { useEffect, useState } from "react";

export default function Callback() {
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    const hash = new URLSearchParams(window.location.hash.slice(1));
    const token = hash.get("access_token");
    const adult = new URLSearchParams(window.location.search).get("a") === "1";
    if (!token) { setFailed(true); return; }
    history.replaceState(null, "", "/auth/callback"); // keep the token out of history
    fetch("/api/auth/session", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ access_token: token, adult }) })
      .then((r) => { if (r.ok) window.location.replace("/app"); else setFailed(true); })
      .catch(() => setFailed(true));
  }, []);
  return (
    <main style={{ maxWidth: 480, margin: "0 auto", padding: "64px 20px" }}>
      {failed ? <p role="alert" className="card">That link did not work or has expired. <a href="/signin">Get a new one</a>.</p> : <p role="status">Signing you in</p>}
    </main>
  );
}
