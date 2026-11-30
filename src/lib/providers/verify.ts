import { createHmac, timingSafeEqual } from "node:crypto";

/** HMAC-SHA256 over `${timestamp}.${body}` as hex. Rejects stale timestamps (>300 s either way) and bad signatures. */
export function verifySignature(body: string, signature: string, secret: string, timestamp: number, now: number): boolean {
  if (!Number.isFinite(timestamp) || Math.abs(now - timestamp) > 300) return false;
  const expected = createHmac("sha256", secret).update(`${timestamp}.${body}`).digest();
  let given: Buffer;
  try { given = Buffer.from(signature, "hex"); } catch { return false; }
  return given.length === expected.length && timingSafeEqual(given, expected);
}

export function sign(body: string, secret: string, timestamp: number): string {
  return createHmac("sha256", secret).update(`${timestamp}.${body}`).digest("hex");
}
