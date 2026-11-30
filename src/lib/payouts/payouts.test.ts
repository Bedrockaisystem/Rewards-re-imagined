import { describe, it, expect } from "vitest";
import { processPayout, type PayoutDb } from "./process";
import { mockPayoutProvider } from "./provider";

function fakeDb() {
  const log: string[] = [];
  const db: PayoutDb = {
    requestPayout: async (_u, a, k) => { log.push(`request:${a}:${k}`); return "p1"; },
    settle: async (id) => { log.push(`settle:${id}`); },
    fail: async (id, r) => { log.push(`fail:${id}:${r}`); },
  };
  return { db, log };
}

describe("processPayout", () => {
  it("settles when the provider sends", async () => {
    const { db, log } = fakeDb();
    expect(await processPayout(db, mockPayoutProvider, "u", 500, "k", 100)).toEqual({ state: "settled", payoutId: "p1" });
    expect(log).toEqual(["request:500:k", "settle:p1"]);
  });
  it("fails (and refunds via fail) only on a definite decline", async () => {
    const { db, log } = fakeDb();
    expect(await processPayout(db, mockPayoutProvider, "u", 513, "k", 100)).toMatchObject({ state: "failed", reason: "mock_declined" });
    expect(log).toEqual(["request:513:k", "fail:p1:mock_declined"]);
  });
  it("leaves an unknown outcome open and never refunds or settles", async () => {
    const { db, log } = fakeDb();
    expect(await processPayout(db, mockPayoutProvider, "u", 599, "k", 100)).toEqual({ state: "pending_review", payoutId: "p1" });
    expect(log).toEqual(["request:599:k"]);
  });
  it("does not send anything when the request is refused", async () => {
    let sent = false;
    const db: PayoutDb = { requestPayout: async () => { throw new Error("insufficient balance"); }, settle: async () => {}, fail: async () => {} };
    await expect(processPayout(db, { name: "x", send: async () => { sent = true; return { status: "sent", providerRef: "r" }; } }, "u", 1, "k", 1)).rejects.toThrow();
    expect(sent).toBe(false);
  });
});
