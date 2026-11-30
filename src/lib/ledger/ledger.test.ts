import { describe, expect, it } from "vitest";
import { applyEvent, balanceOf, initialEarning, markPaid, splitTake, validateTransaction, type Entry, type ProviderEvent } from "./index";
import { sign, verifySignature } from "../providers/verify";

describe("validateTransaction", () => {
  it("accepts balanced", () => expect(validateTransaction([{ accountId: "a", amountCents: 500 }, { accountId: "b", amountCents: -500 }]).ok).toBe(true));
  it("rejects unbalanced", () => expect(validateTransaction([{ accountId: "a", amountCents: 500 }, { accountId: "b", amountCents: -499 }])).toEqual({ ok: false, error: "unbalanced" }));
  it("rejects floats", () => expect(validateTransaction([{ accountId: "a", amountCents: 0.5 }, { accountId: "b", amountCents: -0.5 }])).toEqual({ ok: false, error: "non_integer_amount" }));
  it("rejects zero and single entries", () => {
    expect(validateTransaction([{ accountId: "a", amountCents: 0 }, { accountId: "b", amountCents: 0 }]).ok).toBe(false);
    expect(validateTransaction([{ accountId: "a", amountCents: 0 }]).ok).toBe(false);
  });
  it("random balanced sets always sum to zero across accounts", () => {
    const ledger: Entry[] = [];
    for (let i = 0; i < 500; i++) {
      const amt = 1 + Math.floor(Math.random() * 10000);
      const tx = [{ accountId: `u${i % 7}`, amountCents: amt }, { accountId: "clearing", amountCents: -amt }];
      expect(validateTransaction(tx).ok).toBe(true);
      ledger.push(...tx);
    }
    expect(ledger.reduce((n, e) => n + e.amountCents, 0)).toBe(0);
    expect(balanceOf(ledger, "clearing")).toBe(-ledger.filter((e) => e.accountId !== "clearing").reduce((n, e) => n + e.amountCents, 0));
  });
});

describe("large amounts", () => {
  it("catches imbalance that floating point would hide, and rejects oversized entries", () => {
    const M = Number.MAX_SAFE_INTEGER;
    expect(validateTransaction([{ accountId: "a", amountCents: M }, { accountId: "b", amountCents: 2 }, { accountId: "c", amountCents: -M }, { accountId: "d", amountCents: -1 }]).ok).toBe(false);
    expect(validateTransaction([{ accountId: "a", amountCents: 2e12 }, { accountId: "b", amountCents: -2e12 }])).toEqual({ ok: false, error: "amount_too_large" });
  });
  it("splitTake stays exact at the cap", () => {
    const { userCents, platformCents } = splitTake(1_000_000_000_000, 3333);
    expect(userCents + platformCents).toBe(1_000_000_000_000);
  });
});

describe("splitTake", () => {
  it("never creates or loses a cent", () => {
    for (let g = 0; g < 2000; g++) for (const bps of [0, 1, 1000, 1500, 3333, 10000]) {
      const { userCents, platformCents } = splitTake(g, bps);
      expect(userCents + platformCents).toBe(g);
      expect(userCents).toBeGreaterThanOrEqual(0);
    }
  });
  it("rejects bad input", () => {
    expect(() => splitTake(1.5, 100)).toThrow();
    expect(() => splitTake(100, 10001)).toThrow();
    expect(() => splitTake(-1, 100)).toThrow();
  });
});

describe("applyEvent", () => {
  const c: ProviderEvent = { eventId: "e1", type: "confirmed" };
  const r: ProviderEvent = { eventId: "e2", type: "reversed", reason: "reversed_fraud_check" };
  it("replaying a callback changes state once", () => {
    const once = applyEvent(initialEarning(), c);
    expect(applyEvent(once, c)).toBe(once);
    expect(applyEvent(applyEvent(once, c), c).seen).toEqual(["e1"]);
  });
  it("reversal before confirmation converges to reversed", () => {
    const a = applyEvent(applyEvent(initialEarning(), r), c);
    const b = applyEvent(applyEvent(initialEarning(), c), r);
    expect(a.status).toBe("reversed");
    expect(b.status).toBe("reversed");
    expect(a.reason).toBe("reversed_fraud_check");
  });
  it("reversal after payout is reported as reversed", () => {
    const paid = markPaid(applyEvent(initialEarning(), c));
    expect(paid.status).toBe("paid");
    expect(applyEvent(paid, r).status).toBe("reversed");
  });
  it("a second reversal does not change status or reason", () => {
    const first = applyEvent(initialEarning(), r);
    const second = applyEvent(first, { eventId: "e9", type: "reversed", reason: "reversed_duplicate" });
    expect(second.status).toBe("reversed");
    expect(second.reason).toBe("reversed_fraud_check");
  });
  it("late confirmation never resurrects a reversal", () => {
    expect(applyEvent(applyEvent(initialEarning(), r), { eventId: "e3", type: "confirmed" }).status).toBe("reversed");
  });
});

describe("verifySignature", () => {
  const body = '{"a":1}', secret = "s".repeat(32), now = 1_700_000_000;
  it("accepts a valid signature", () => expect(verifySignature(body, sign(body, secret, now), secret, now, now)).toBe(true));
  it("rejects wrong secret, tampered body, stale and future timestamps, garbage", () => {
    expect(verifySignature(body, sign(body, "other", now), secret, now, now)).toBe(false);
    expect(verifySignature(body + " ", sign(body, secret, now), secret, now, now)).toBe(false);
    expect(verifySignature(body, sign(body, secret, now - 301), secret, now - 301, now)).toBe(false);
    expect(verifySignature(body, sign(body, secret, now + 301), secret, now + 301, now)).toBe(false);
    expect(verifySignature(body, "zz", secret, now, now)).toBe(false);
    expect(verifySignature(body, "", secret, now, now)).toBe(false);
    expect(verifySignature(body, sign(body, secret, now), secret, NaN, now)).toBe(false);
  });
  it("rejects non-canonical signatures: trailing junk, odd digit, uppercase is fine", () => {
    const good = sign(body, secret, now);
    expect(verifySignature(body, good + "zz", secret, now, now)).toBe(false);
    expect(verifySignature(body, good + "a", secret, now, now)).toBe(false);
    expect(verifySignature(body, good.toUpperCase(), secret, now, now)).toBe(true);
  });
  it("rejects short or empty secrets, and millisecond timestamps", () => {
    expect(verifySignature(body, sign(body, "", now), "", now, now)).toBe(false);
    expect(verifySignature(body, sign(body, "short", now), "short", now, now)).toBe(false);
    expect(verifySignature(body, sign(body, secret, now * 1000), secret, now * 1000, now)).toBe(false);
  });
});
