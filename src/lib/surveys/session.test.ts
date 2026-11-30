import { describe, it, expect } from "vitest";
import { buildSession, screenOutCredit, estimate } from "./session";
import { mockProvider } from "./mock";
import type { Survey } from "./types";

const s = (id: string, payCents: number, minutes: number, qualifyProb: number, screenOutMinutes = 2): Survey => ({ id, title: id, payCents, minutes, qualifyProb, screenOutMinutes });

describe("buildSession", () => {
  it("never exceeds the requested minutes", () => {
    for (const m of [0, 1, 5, 20, 45, 120]) expect(buildSession(m, mockProvider().listInventory()).plannedMinutes).toBeLessThanOrEqual(m);
  });
  it("ranks by expected cents per expected minute, not raw pay", () => {
    const sess = buildSession(30, [s("big-unlikely", 600, 20, 0.12), s("small-sure", 150, 5, 0.9)]);
    expect(sess.items[0].survey.id).toBe("small-sure");
  });
  it("drops surveys the user would almost surely fail", () => expect(buildSession(30, [s("a", 500, 5, 0.05)]).items).toEqual([]));
  it("is deterministic and does not mutate inventory", () => {
    const inv = mockProvider().listInventory(); const copy = JSON.stringify(inv);
    expect(buildSession(25, inv)).toEqual(buildSession(25, inv)); expect(JSON.stringify(inv)).toBe(copy);
  });
  it("handles junk minutes", () => { for (const m of [NaN, -5, Infinity]) expect(buildSession(m, mockProvider().listInventory()).items).toEqual([]); });
  it("estimates floor, never overpromise", () => expect(estimate(s("x", 101, 10, 0.5)).expectedCents).toBe(50));
});

describe("screenOutCredit", () => {
  it("pays the standard credit while budget lasts", () => expect(screenOutCredit(100)).toMatchObject({ creditCents: 5, budgetAfterCents: 95 }));
  it("pays only what is left, then zero, and says so", () => {
    expect(screenOutCredit(3)).toMatchObject({ creditCents: 3, budgetAfterCents: 0 });
    const none = screenOutCredit(0); expect(none.creditCents).toBe(0); expect(none.message).toMatch(/no credit/);
  });
  it("never goes negative on bad input", () => expect(screenOutCredit(-50, -5)).toMatchObject({ creditCents: 0, budgetAfterCents: 0 }));
});
