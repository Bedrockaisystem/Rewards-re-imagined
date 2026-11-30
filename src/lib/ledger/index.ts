export type Entry = { accountId: string; amountCents: number };
export type EarningStatus = "pending" | "confirmed" | "paid" | "reversed";
export type ReasonCode =
  | "awaiting_provider" | "provider_confirmed" | "paid_out"
  | "reversed_by_provider" | "provider_reversed" | "reversed_fraud_check" | "reversed_duplicate";

export const REASON_TEXT: Record<ReasonCode, string> = {
  awaiting_provider: "The survey company has not confirmed this yet. This usually takes a few days.",
  provider_confirmed: "The survey company confirmed this. It is yours to withdraw.",
  paid_out: "This was paid out to you.",
  reversed_by_provider: "The survey company took this back. They did not say why.",
  provider_reversed: "The survey company took this back. They did not say why.",
  reversed_fraud_check: "The survey company's quality check rejected this response.",
  reversed_duplicate: "This was counted twice, so one copy was removed.",
};

export const MAX_ENTRY_CENTS = 1_000_000_000_000; // $10 billion; keeps every sum exact

/** Integer cents only; a transaction is valid when it has 2+ entries, each non-zero and bounded, summing to exactly zero (checked in BigInt). */
export function validateTransaction(entries: Entry[]): { ok: true } | { ok: false; error: string } {
  if (entries.length < 2) return { ok: false, error: "needs_two_entries" };
  for (const e of entries) {
    if (!Number.isSafeInteger(e.amountCents)) return { ok: false, error: "non_integer_amount" };
    if (e.amountCents === 0) return { ok: false, error: "zero_amount" };
    if (Math.abs(e.amountCents) > MAX_ENTRY_CENTS) return { ok: false, error: "amount_too_large" };
  }
  const sum = entries.reduce((n, e) => n + BigInt(e.amountCents), 0n);
  return sum === 0n ? { ok: true } : { ok: false, error: "unbalanced" };
}

export function balanceOf(entries: Entry[], accountId: string): number {
  return entries.filter((e) => e.accountId === accountId).reduce((n, e) => n + e.amountCents, 0);
}

/** Splits gross cents into user and platform shares. Platform share is floored, user gets the remainder, so no cent is created or lost. */
export function splitTake(grossCents: number, takeBps: number): { userCents: number; platformCents: number } {
  if (!Number.isSafeInteger(grossCents) || grossCents < 0) throw new RangeError("grossCents");
  if (!Number.isInteger(takeBps) || takeBps < 0 || takeBps > 10000) throw new RangeError("takeBps");
  if (grossCents > MAX_ENTRY_CENTS) throw new RangeError("grossCents");
  const platformCents = Number((BigInt(grossCents) * BigInt(takeBps)) / 10000n);
  return { userCents: grossCents - platformCents, platformCents };
}

export type ProviderEvent = { eventId: string; type: "confirmed" | "reversed"; reason?: ReasonCode };
export type EarningState = { status: EarningStatus; reason: ReasonCode; seen: string[] };

export const initialEarning = (): EarningState => ({ status: "pending", reason: "awaiting_provider", seen: [] });

/**
 * Pure reducer. Idempotent (same eventId ignored) and order-insensitive:
 * "reversed" is absorbing, "confirmed" never overrides reversed or paid.
 * Paid-then-reversed is reported as reversed so the caller can book the clawback.
 * A second reversal never changes status or reason. Callers must key the clawback ledger post by
 * `reverse:${earningId}` (not by eventId) and lock the earning row (SELECT ... FOR UPDATE) while applying.
 */
export function applyEvent(s: EarningState, ev: ProviderEvent): EarningState {
  if (s.seen.includes(ev.eventId)) return s;
  const seen = [...s.seen, ev.eventId];
  if (s.status === "reversed") return { ...s, seen };
  if (ev.type === "reversed") return { status: "reversed", reason: ev.reason ?? "reversed_by_provider", seen };
  if (s.status === "pending") return { status: "confirmed", reason: "provider_confirmed", seen };
  return { ...s, seen };
}

export function markPaid(s: EarningState): EarningState {
  return s.status === "confirmed" ? { ...s, status: "paid", reason: "paid_out" } : s;
}
