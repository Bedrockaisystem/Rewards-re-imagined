import type { PayoutProvider } from "./provider";

export type PayoutStatus = "requested" | "pending_review" | "settled" | "failed";
export type PayoutDb = {
  requestPayout(userId: string, amountCents: number, key: string, minCents: number): Promise<{ id: string; status: PayoutStatus }>;
  /** True exactly once per payout. Only the caller that gets true may ask the provider to send. */
  beginSend(payoutId: string): Promise<boolean>;
  markReview(payoutId: string): Promise<void>;
  settle(payoutId: string, providerRef: string): Promise<void>;
  fail(payoutId: string, reason: string, evidenceRef: string): Promise<void>;
};
export type PayoutOutcome =
  | { state: "settled"; payoutId: string }
  | { state: "failed"; payoutId: string; reason: string }
  | { state: "pending_review"; payoutId: string };

/**
 * Request, send at most once, then settle or fail. Replays return the stored state and never contact the provider again,
 * so a retry long after the provider forgot its idempotency key cannot pay twice. An unknown provider outcome is never
 * refunded: it is flagged for review and needs evidence (see fail_payout_v2) to release.
 */
export async function processPayout(db: PayoutDb, provider: PayoutProvider, userId: string, amountCents: number, key: string, minCents: number): Promise<PayoutOutcome> {
  const { id: payoutId, status } = await db.requestPayout(userId, amountCents, key, minCents);
  if (status === "settled") return { state: "settled", payoutId };
  if (status === "failed") return { state: "failed", payoutId, reason: "already_failed" };
  if (status === "pending_review") return { state: "pending_review", payoutId };
  if (!(await db.beginSend(payoutId))) return { state: "pending_review", payoutId }; // a send was already started: do not repeat it
  let result;
  try { result = await provider.send({ payoutId, userId, amountCents }); }
  catch { await db.markReview(payoutId).catch(() => {}); return { state: "pending_review", payoutId }; }
  try {
    if (result.status === "sent") { await db.settle(payoutId, result.providerRef); return { state: "settled", payoutId }; }
    await db.fail(payoutId, result.reason, result.evidenceRef);
    return { state: "failed", payoutId, reason: result.reason };
  } catch (err) {
    // The provider already answered but we could not record it. Money is safe in clearing; make the row visible at once
    // and keep the provider's reference in the log so a person can finish the job.
    console.error("payout_record_failed", { payoutId, result, err: String(err) });
    await db.markReview(payoutId).catch(() => {});
    return { state: "pending_review", payoutId };
  }
}
