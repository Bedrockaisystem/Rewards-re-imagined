import { describe, it, expect } from "vitest";
import { processPayout, type PayoutDb, type PayoutStatus } from "./process";
import { mockPayoutProvider } from "./provider";

function fakeDb(initial: PayoutStatus = "requested", begin = true) {
  const log: string[] = [];
  const db: PayoutDb = {
    requestPayout: async (_u, a, k) => { log.push(`request:${a}:${k}`); return { id: "p1", status: initial }; },
    beginSend: async () => { log.push("begin"); return begin; },
    markReview: async () => { log.push("review"); },
    settle: async (id, ref) => { log.push(`settle:${id}:${ref}`); },
    fail: async (id, r, e) => { log.push(`fail:${id}:${r}:${e}`); },
  };
  return { db, log };
}
const counting = () => { let n = 0; return { n: () => n, p: { name: "c", send: async () => { n++; return { status: "sent" as const, providerRef: "r" }; } } }; };

describe("processPayout", () => {
  it("settles with the provider reference when sent", async () => {
    const { db, log } = fakeDb();
    expect(await processPayout(db, mockPayoutProvider, "u", 500, "k", 100)).toEqual({ state: "settled", payoutId: "p1" });
    expect(log).toEqual(["request:500:k", "begin", "settle:p1:mock-p1"]);
  });
  it("fails with evidence only on a definite decline", async () => {
    const { db, log } = fakeDb();
    expect(await processPayout(db, mockPayoutProvider, "u", 513, "k", 100)).toMatchObject({ state: "failed", reason: "mock_declined" });
    expect(log).toEqual(["request:513:k", "begin", "fail:p1:mock_declined:mock-decline-p1"]);
  });
  it("flags an unknown outcome for review and never refunds or settles", async () => {
    const { db, log } = fakeDb();
    expect(await processPayout(db, mockPayoutProvider, "u", 599, "k", 100)).toEqual({ state: "pending_review", payoutId: "p1" });
    expect(log).toEqual(["request:599:k", "begin", "review"]);
  });
  it("never sends again on a replay of a settled, failed or reviewing payout", async () => {
    for (const st of ["settled", "failed", "pending_review"] as const) {
      const { db } = fakeDb(st); const c = counting();
      await processPayout(db, c.p, "u", 500, "k", 100);
      expect(c.n()).toBe(0);
    }
  });
  it("never sends when another caller already began the send", async () => {
    const { db } = fakeDb("requested", false); const c = counting();
    expect(await processPayout(db, c.p, "u", 500, "k", 100)).toMatchObject({ state: "pending_review" });
    expect(c.n()).toBe(0);
  });
  it("flags for review when recording the provider's answer fails, and never throws away the outcome silently", async () => {
    const { db, log } = fakeDb();
    db.settle = async () => { throw new Error("db down"); };
    expect(await processPayout(db, mockPayoutProvider, "u", 500, "k", 100)).toEqual({ state: "pending_review", payoutId: "p1" });
    expect(log).toContain("review");
  });
  it("does not send anything when the request is refused", async () => {
    const c = counting();
    const db: PayoutDb = { requestPayout: async () => { throw new Error("insufficient balance"); }, beginSend: async () => true, markReview: async () => {}, settle: async () => {}, fail: async () => {} };
    await expect(processPayout(db, c.p, "u", 1, "k", 1)).rejects.toThrow();
    expect(c.n()).toBe(0);
  });
});
