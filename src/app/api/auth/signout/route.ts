import { SESSION_COOKIE } from "../../../../lib/supabase/server";
export async function POST() {
  return new Response(null, { status: 303, headers: { Location: "/", "Set-Cookie": `${SESSION_COOKIE}=; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=0` } });
}
