import type { PayoutProvider } from "./provider";

export type PayoutDb = {
  requestPayout(userId: string, amountCents: number, key: string, minCents: number): Promise<string>;
  settle(payoutId: string): Promise<void>;
  fail(payoutId: string, reason: string): Promise<void>;
};
export type PayoutOutcome =
  | { state: "settled"; payoutId: string }
  | { state: "failed"; payoutId: string; reason: string }
  | { state: "pending_review"; payoutId: string };

/**
 * Request, send, then settle or fail. Safe to call again with the same key: the SQL functions are idempotent
 * (replayed request returns the same payout, repeated settle/fail are no-ops) and the provider dedupes on payoutId.
 * An unknown provider outcome is never refunded; it stays open for reconciliation.
 */
export async function processPayout(db: PayoutDb, provider: PayoutProvider, userId: string, amountCents: number, key: string, minCents: number): Promise<PayoutOutcome> {
  const payoutId = await db.requestPayout(userId, amountCents, key, minCents);
  let result;
  try { result = await provider.send({ payoutId, userId, amountCents }); }
  catch { return { state: "pending_review", payoutId }; }
  if (result.status === "sent") { await db.settle(payoutId); return { state: "settled", payoutId }; }
  await db.fail(payoutId, result.reason);
  return { state: "failed", payoutId, reason: result.reason };
}
