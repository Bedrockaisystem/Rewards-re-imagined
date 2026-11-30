import { configured, rpc, userFromToken, SESSION_COOKIE } from "../../../../lib/supabase/server";

export async function POST(req: Request) {
  let b: { access_token?: unknown; adult?: unknown };
  try { b = await req.json(); } catch { return Response.json({ error: "invalid_json" }, { status: 400 }); }
  if (typeof b.access_token !== "string" || !configured()) return Response.json({ error: "bad_request" }, { status: 400 });
  const user = await userFromToken(b.access_token);
  if (!user) return Response.json({ error: "invalid_token" }, { status: 401 });
  if (b.adult === true) await rpc("confirm_adult", { p_user: user.id });
  const cookie = `${SESSION_COOKIE}=${b.access_token}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=3600`;
  return new Response(JSON.stringify({ ok: true }), { status: 200, headers: { "Content-Type": "application/json", "Set-Cookie": cookie } });
}
