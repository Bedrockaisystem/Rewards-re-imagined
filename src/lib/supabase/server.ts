// Server-only helpers. The secret key (sb_secret_) goes in the `apikey` header only, never as a Bearer token.
const cfg = () => ({ url: process.env.SUPABASE_URL, secret: process.env.SUPABASE_SECRET_KEY, pub: process.env.SUPABASE_PUBLISHABLE_KEY });

export function configured(): boolean { const c = cfg(); return !!(c.url && c.secret && c.pub); }

export async function rest(path: string, init: RequestInit = {}) {
  const { url, secret } = cfg();
  return fetch(`${url}/rest/v1/${path}`, { ...init, headers: { apikey: secret!, "Content-Type": "application/json", ...(init.headers ?? {}) }, cache: "no-store" });
}
export const rpc = (fn: string, args: object) => rest(`rpc/${fn}`, { method: "POST", body: JSON.stringify(args) });

/** Ask Supabase Auth who owns this user access token. The user's own token is a Bearer here; our keys are not. */
export async function userFromToken(token: string): Promise<{ id: string; email: string } | null> {
  const { url, pub } = cfg();
  if (!url || !pub || !token || token.length > 4096) return null;
  const r = await fetch(`${url}/auth/v1/user`, { headers: { apikey: pub, Authorization: `Bearer ${token}` }, cache: "no-store" });
  if (!r.ok) return null;
  const u = await r.json();
  return typeof u?.id === "string" ? { id: u.id, email: String(u.email ?? "") } : null;
}

export async function sendMagicLink(email: string, redirectTo: string): Promise<boolean> {
  const { url, pub } = cfg();
  const r = await fetch(`${url}/auth/v1/otp?redirect_to=${encodeURIComponent(redirectTo)}`, {
    method: "POST", headers: { apikey: pub!, "Content-Type": "application/json" }, body: JSON.stringify({ email, create_user: true }),
  });
  return r.ok;
}

export const SESSION_COOKIE = "rr_session";
export function tokenFromCookieHeader(h: string | null): string | null {
  if (!h) return null;
  for (const part of h.split(";")) { const [k, ...v] = part.trim().split("="); if (k === SESSION_COOKIE) return v.join("=") || null; }
  return null;
}
export const SITE = process.env.SITE_URL ?? "https://rewards-reimagined.netlify.app";
