import { validEmail } from "../../../lib/waitlist";

export async function POST(req: Request) {
  let body: unknown;
  try { body = await req.json(); } catch { return Response.json({ error: "invalid_json" }, { status: 400 }); }
  const email = (body as { email?: unknown })?.email;
  if (!validEmail(email)) return Response.json({ error: "invalid_email" }, { status: 400 });
  const url = process.env.SUPABASE_URL, key = process.env.SUPABASE_SECRET_KEY;
  if (!url || !key) return Response.json({ error: "waitlist_not_configured" }, { status: 503 });
  const r = await fetch(`${url}/rest/v1/waitlist?on_conflict=email`, {
    method: "POST",
    // sb_secret_ keys are not JWTs: send via apikey only, never as a Bearer token.
    headers: { apikey: key, "Content-Type": "application/json", Prefer: "resolution=ignore-duplicates,return=minimal" },
    body: JSON.stringify({ email: email.trim().toLowerCase() }),
  });
  if (!r.ok) return Response.json({ error: "try_again" }, { status: 502 });
  return Response.json({ ok: true }, { status: 201 });
}
