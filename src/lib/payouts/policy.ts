/** Withdrawal rules that live outside the ledger. Pure so they can be tested. */
export const DEFAULT_MIN_CENTS = 500;
export const DEFAULT_HOLD_HOURS = 72;

function intEnv(v: string | undefined, dflt: number, lo: number, hi: number): number | null {
  if (v === undefined || v === "") return dflt;
  const n = Number(v);
  return Number.isInteger(n) && n >= lo && n <= hi ? n : null;
}
/** null means the setting is invalid: callers must refuse rather than guess. */
export const minPayoutCents = (v = process.env.MIN_PAYOUT_CENTS) => intEnv(v, DEFAULT_MIN_CENTS, 1, 1_000_000);
export const holdHours = (v = process.env.NEW_ACCOUNT_HOLD_HOURS) => intEnv(v, DEFAULT_HOLD_HOURS, 0, 24 * 90);

export type Eligibility = { ok: true } | { ok: false; reason: "no_profile" | "new_account" | "below_minimum" | "adult_unconfirmed"; releasesAt?: Date };

export function payoutEligibility(
  p: { createdAt?: string | null; adultConfirmedAt?: string | null } | null,
  balanceCents: number, minCents: number, hours: number, now: Date,
): Eligibility {
  if (!p || !p.createdAt) return { ok: false, reason: "no_profile" };
  if (!p.adultConfirmedAt) return { ok: false, reason: "adult_unconfirmed" };
  const created = Date.parse(p.createdAt);
  if (!Number.isFinite(created)) return { ok: false, reason: "no_profile" };
  const releasesAt = new Date(created + hours * 3_600_000);
  if (now < releasesAt) return { ok: false, reason: "new_account", releasesAt };
  if (!Number.isInteger(balanceCents) || balanceCents < minCents) return { ok: false, reason: "below_minimum" };
  return { ok: true };
}
