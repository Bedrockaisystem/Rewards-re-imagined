import { configured, rpc, tokenFromCookieHeader, userFromToken } from "../../../lib/supabase/server";
import { validGoal } from "../../../lib/goals/goal";

export async function POST(req: Request) {
  if (!configured()) return Response.json({ error: "not_configured" }, { status: 503 });
  const token = tokenFromCookieHeader(req.headers.get("cookie"));
  const user = token ? await userFromToken(token) : null;
  if (!user) return Response.json({ error: "signed_out" }, { status: 401 });
  const form = await req.formData();
  const label = String(form.get("label") ?? ""), dollars = Number(form.get("dollars")), due = String(form.get("due") ?? "");
  const targetCents = Math.round(dollars * 100);
  if (!validGoal({ label, targetCents }) || (due && !/^\d{4}-\d{2}-\d{2}$/.test(due))) return Response.json({ error: "invalid_goal" }, { status: 400 });
  const r = await rpc("set_goal", { p_user: user.id, p_label: label, p_target: targetCents, p_due: due || null });
  if (!r.ok) return Response.json({ error: "try_again" }, { status: 502 });
  return new Response(null, { status: 303, headers: { Location: "/app" } });
}
