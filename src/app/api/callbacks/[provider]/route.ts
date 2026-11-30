import { parseCallback } from "../../../../lib/providers/callback";

// Providers we accept. Each has its own secret env var. Only the mock exists until real networks are signed.
const SECRETS: Record<string, string> = { mock: "PROVIDER_MOCK_SECRET" };
const TAKE_BPS = Number(process.env.TAKE_BPS ?? "1000");
const TAKE_OK = Number.isInteger(TAKE_BPS) && TAKE_BPS >= 0 && TAKE_BPS <= 10000;

async function rpc(url: string, key: string, fn: string, args: object) {
  return fetch(`${url}/rest/v1/rpc/${fn}`, {
    method: "POST", headers: { apikey: key, "Content-Type": "application/json" }, body: JSON.stringify(args),
  });
}

export async function POST(req: Request, ctx: { params: Promise<{ provider: string }> }) {
  const { provider } = await ctx.params;
  const envName = SECRETS[provider];
  const secret = envName ? process.env[envName] : undefined;
  const url = process.env.SUPABASE_URL, key = process.env.SUPABASE_SECRET_KEY;
  if (!envName) return Response.json({ error: "unknown_provider" }, { status: 404 });
  if (!secret || secret.length < 32 || !url || !key || !TAKE_OK) return Response.json({ error: "not_configured" }, { status: 503 });

  if (Number(req.headers.get("content-length") ?? "0") > 16_384) return Response.json({ error: "too_large" }, { status: 413 });
  const raw = await req.text();
  if (Buffer.byteLength(raw) > 16_384) return Response.json({ error: "too_large" }, { status: 413 });
  const res = parseCallback(raw, req.headers.get("x-signature"), req.headers.get("x-timestamp"), secret, Math.floor(Date.now() / 1000));
  if (!res.ok) return Response.json({ error: res.error }, { status: res.status });

  const r = await rpc(url, key, "ingest_callback", {
    p_provider: provider, p_event_id: res.payload.event_id, p_payload: res.payload, p_take_bps: TAKE_BPS,
  });
  if (r.ok) return Response.json({ ok: true, result: await r.json() }, { status: 200 });

  // Park only business errors (SQL exceptions, HTTP 400). Transient errors (5xx, conflicts) are retried by the provider.
  const err = (await r.text()).slice(0, 500);
  if (r.status !== 400) return Response.json({ error: "retry" }, { status: 500 });
  try {
    const p = await rpc(url, key, "park_dead_letter", { p_provider: provider, p_event_id: res.payload.event_id, p_payload: res.payload, p_error: err });
    if (!p.ok) return Response.json({ error: "retry" }, { status: 500 });
  } catch { return Response.json({ error: "retry" }, { status: 500 }); }
  return Response.json({ error: "parked" }, { status: 422 });
}
