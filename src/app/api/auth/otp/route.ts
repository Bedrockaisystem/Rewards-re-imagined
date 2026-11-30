import { validEmail } from "../../../../lib/waitlist";
import { configured, sendMagicLink, SITE } from "../../../../lib/supabase/server";

export async function POST(req: Request) {
  let b: { email?: unknown; adult?: unknown };
  try { b = await req.json(); } catch { return Response.json({ error: "invalid_json" }, { status: 400 }); }
  if (!validEmail(b.email)) return Response.json({ error: "invalid_email" }, { status: 400 });
  if (b.adult !== true) return Response.json({ error: "adult_required" }, { status: 400 });
  if (!configured()) return Response.json({ error: "not_configured" }, { status: 503 });
  const ok = await sendMagicLink(b.email.trim().toLowerCase(), `${SITE}/auth/callback?a=1`);
  // Same answer whether or not the address exists, so this cannot be used to probe for accounts.
  return ok ? Response.json({ ok: true }) : Response.json({ error: "try_again" }, { status: 502 });
}
