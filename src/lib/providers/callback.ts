import { verifySignature } from "./verify";

export type CallbackPayload = {
  event_id: string; type: "pending" | "confirm" | "reverse"; provider_ref: string;
  user_id: string; amount_cents: number; reason?: string;
};
export type ParseResult = { ok: true; payload: CallbackPayload } | { ok: false; status: 400 | 401; error: string };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Verify the signature FIRST on the raw body, then validate shape. Pure so it is testable. */
export function parseCallback(raw: string, signature: string | null, timestamp: string | null, secret: string, now: number): ParseResult {
  const ts = Number(timestamp);
  if (!signature || !timestamp || !verifySignature(raw, signature, secret, ts, now)) return { ok: false, status: 401, error: "bad_signature" };
  let p: Record<string, unknown>;
  try { p = JSON.parse(raw); } catch { return { ok: false, status: 400, error: "invalid_json" }; }
  const str = (v: unknown, max: number) => typeof v === "string" && v.length > 0 && v.length <= max;
  if (!str(p.event_id, 200) || !str(p.provider_ref, 200) || !["pending", "confirm", "reverse"].includes(p.type as string)
    || typeof p.user_id !== "string" || !UUID.test(p.user_id)
    || !Number.isSafeInteger(p.amount_cents) || (p.amount_cents as number) <= 0 || (p.amount_cents as number) > 1e12)
    return { ok: false, status: 400, error: "invalid_payload" };
  return { ok: true, payload: p as unknown as CallbackPayload };
}
