import { describe, it, expect } from "vitest";
import { runway, goodEnoughDay, validGoal } from "./goal";

const today = new Date("2026-12-01T10:00:00Z");
describe("runway", () => {
  it("is reached at or over target", () => { expect(runway({ label: "x", targetCents: 5000 }, 5000, 2).state).toBe("reached"); expect(runway({ label: "x", targetCents: 5000 }, 9000, 2).state).toBe("reached"); });
  it("never shows 100% until reached", () => expect(runway({ label: "x", targetCents: 1000 }, 999, 1, today)).toMatchObject({ percent: 99 }));
  it("says no estimate without a rate rather than inventing one", () => {
    for (const rate of [0, -1, NaN]) expect(runway({ label: "x", targetCents: 1000 }, 100, rate).state).toBe("no_estimate");
  });
  it("computes minutes and daily need", () => {
    expect(runway({ label: "bill", targetCents: 6000, dueDate: "2026-12-11" }, 1000, 2, today)).toMatchObject({ state: "on_track", minutesLeft: 2500, daysLeft: 10, minutesPerDayNeeded: 250 });
  });
  it("handles a due date in the past", () => expect(runway({ label: "x", targetCents: 1000, dueDate: "2020-01-01" }, 0, 1, today)).toMatchObject({ daysLeft: 0 }));
});
describe("goodEnoughDay", () => { it("is true only once the daily target is met", () => { expect(goodEnoughDay(19, 20)).toBe(false); expect(goodEnoughDay(20, 20)).toBe(true); expect(goodEnoughDay(5, 0)).toBe(false); }); });
describe("validGoal", () => { it("bounds label and amount", () => { expect(validGoal({ label: "Electric bill", targetCents: 8000 })).toBe(true); expect(validGoal({ label: " ", targetCents: 8000 })).toBe(false); expect(validGoal({ label: "x", targetCents: 99 })).toBe(false); expect(validGoal({ label: "x", targetCents: 1.5e3 + 0.5 })).toBe(false); }); });
