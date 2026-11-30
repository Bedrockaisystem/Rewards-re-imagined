import { createHmac, timingSafeEqual } from "node:crypto";

/**
 * HMAC-SHA256 over `${timestamp}.${body}` as 64 hex chars. Timestamps and `now` are Unix SECONDS.
 * Rejects stale/future timestamps (>300 s), non-canonical signatures and short secrets (<32 chars).
 */
export function verifySignature(body: string, signature: string, secret: string, timestamp: number, now: number): boolean {
  if (secret.length < 32) return false;
  if (!Number.isSafeInteger(timestamp) || !Number.isSafeInteger(now) || Math.abs(now - timestamp) > 300) return false;
  if (!/^[0-9a-f]{64}$/i.test(signature)) return false;
  const expected = createHmac("sha256", secret).update(`${timestamp}.${body}`).digest();
  return timingSafeEqual(Buffer.from(signature, "hex"), expected);
}

export function sign(body: string, secret: string, timestamp: number): string {
  return createHmac("sha256", secret).update(`${timestamp}.${body}`).digest("hex");
}
