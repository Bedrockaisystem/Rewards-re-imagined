import { parseCallback } from "../../../../lib/providers/callback";

// Providers we accept. Each has its own secret env var. Only the mock exists until real networks are signed.
const SECRETS: Record<string, string> = { mock: "PROVIDER_MOCK_SECRET" };
const TAKE_BPS = Number(process.env.TAKE_BPS ?? "1000");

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
  if (!secret || !url || !key) return Response.json({ error: "not_configured" }, { status: 503 });

  const raw = await req.text();
  if (raw.length > 16_384) return Response.json({ error: "too_large" }, { status: 413 });
  const res = parseCallback(raw, req.headers.get("x-signature"), req.headers.get("x-timestamp"), secret, Math.floor(Date.now() / 1000));
  if (!res.ok) return Response.json({ error: res.error }, { status: res.status });

  const r = await rpc(url, key, "ingest_callback", {
    p_provider: provider, p_event_id: res.payload.event_id, p_payload: res.payload, p_take_bps: TAKE_BPS,
  });
  if (r.ok) return Response.json({ ok: true, result: await r.json() }, { status: 200 });

  // Validly signed but unprocessable: park it for a human, and tell the provider to stop retrying (4xx).
  const err = (await r.text()).slice(0, 500);
  await rpc(url, key, "park_dead_letter", { p_provider: provider, p_event_id: res.payload.event_id, p_payload: res.payload, p_error: err }).catch(() => {});
  return Response.json({ error: "parked" }, { status: r.status >= 500 ? 500 : 422 });
}
