import { describe, it, expect } from "vitest";
import { payoutEligibility, minPayoutCents, holdHours } from "./policy";
const now = new Date("2026-12-10T00:00:00Z");
const prof = (created: string) => ({ createdAt: created, adultConfirmedAt: created });
describe("payoutEligibility", () => {
  it("holds a new account until the hold has passed", () => {
    expect(payoutEligibility(prof("2026-12-09T00:00:00Z"), 5000, 500, 72, now)).toMatchObject({ ok: false, reason: "new_account" });
    expect(payoutEligibility(prof("2026-12-06T23:59:00Z"), 5000, 500, 72, now)).toEqual({ ok: true });
  });
  it("refuses below the minimum, negative balances and missing profiles", () => {
    expect(payoutEligibility(prof("2026-01-01T00:00:00Z"), 499, 500, 72, now)).toMatchObject({ reason: "below_minimum" });
    expect(payoutEligibility(prof("2026-01-01T00:00:00Z"), -900, 500, 72, now)).toMatchObject({ reason: "below_minimum" });
    expect(payoutEligibility(null, 5000, 500, 72, now)).toMatchObject({ reason: "no_profile" });
    expect(payoutEligibility({ createdAt: "2026-01-01T00:00:00Z" }, 5000, 500, 72, now)).toMatchObject({ reason: "adult_unconfirmed" });
    expect(payoutEligibility(prof("garbage"), 5000, 500, 72, now)).toMatchObject({ reason: "no_profile" });
  });
  it("rejects invalid settings instead of guessing", () => {
    expect(minPayoutCents("abc")).toBeNull(); expect(minPayoutCents("0")).toBeNull(); expect(minPayoutCents("")).toBe(500);
    expect(holdHours("-1")).toBeNull(); expect(holdHours("0")).toBe(0);
  });
});
