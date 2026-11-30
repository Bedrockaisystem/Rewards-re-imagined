import { configured, rest, SITE, tokenFromCookieHeader, userFromToken } from "../../../lib/supabase/server";
import { processPayout } from "../../../lib/payouts/process";
import { mockPayoutProvider } from "../../../lib/payouts/provider";
import { supabasePayoutDb } from "../../../lib/payouts/db";
import { holdHours, minPayoutCents, payoutEligibility } from "../../../lib/payouts/policy";

const back = (q: string) => new Response(null, { status: 303, headers: { Location: `/app?payout=${q}` } });

export async function POST(req: Request) {
  if (!configured()) return Response.json({ error: "not_configured" }, { status: 503 });
  const origin = req.headers.get("origin");
  if ((origin && origin !== new URL(SITE).origin) || req.headers.get("sec-fetch-site") === "cross-site") return Response.json({ error: "forbidden" }, { status: 403 });
  const token = tokenFromCookieHeader(req.headers.get("cookie"));
  const user = token ? await userFromToken(token) : null;
  if (!user) return Response.json({ error: "signed_out" }, { status: 401 });
  const min = minPayoutCents(), hours = holdHours();
  if (min === null || hours === null) return Response.json({ error: "misconfigured" }, { status: 503 });

  const form = await req.formData();
  const key = String(form.get("key") ?? "");
  if (!/^[A-Za-z0-9-]{16,64}$/.test(key)) return Response.json({ error: "bad_key" }, { status: 400 });

  // The amount is always the user's whole confirmed balance as the server sees it now, never a client-supplied number.
  const acct = await (await rest(`accounts?kind=eq.user&user_id=eq.${user.id}&select=id`)).json().catch(() => null);
  let balance = 0;
  if (acct?.[0]?.id) {
    const b = await (await rest(`account_balances?account_id=eq.${acct[0].id}&select=balance_cents`)).json().catch(() => null);
    balance = Number(b?.[0]?.balance_cents ?? 0);
  }
  const prof = await (await rest(`profiles?user_id=eq.${user.id}&select=created_at,adult_confirmed_at`)).json().catch(() => null);
  const p = prof?.[0] ? { createdAt: prof[0].created_at, adultConfirmedAt: prof[0].adult_confirmed_at } : null;
  const e = payoutEligibility(p, balance, min, hours, new Date());
  if (!e.ok) return back(e.reason);

  try {
    const out = await processPayout(supabasePayoutDb, mockPayoutProvider, user.id, balance, key, min);
    return back(out.state);
  } catch (err) {
    console.error("payout_request_failed", String(err));
    return back("try_again");
  }
}
