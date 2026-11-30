import type { Survey } from "./types";

export type SessionItem = {
  survey: Survey;
  /** Probability-weighted payout, integer cents (rounded down: never promise more than the maths says). */
  expectedCents: number;
  expectedMinutes: number;
  centsPerMinute: number;
};
export type Session = { requestedMinutes: number; items: SessionItem[]; plannedMinutes: number; expectedCents: number };

const MIN_PROB = 0.1; // below this we would mostly waste the user's time, so we do not offer it

export function estimate(s: Survey): SessionItem {
  const p = Math.min(1, Math.max(0, s.qualifyProb));
  const expectedMinutes = p * s.minutes + (1 - p) * s.screenOutMinutes;
  const expectedCents = Math.floor(p * s.payCents);
  return { survey: s, expectedCents, expectedMinutes, centsPerMinute: expectedMinutes > 0 ? expectedCents / expectedMinutes : 0 };
}

/**
 * Greedy by expected cents per expected minute. The sum of nominal survey lengths never exceeds the requested minutes,
 * so a user who qualifies for everything still finishes in time. Ties break on id for determinism.
 */
export function buildSession(minutes: number, inventory: Survey[]): Session {
  const budget = Number.isFinite(minutes) ? Math.max(0, Math.floor(minutes)) : 0;
  const ranked = inventory
    .filter((s) => s.minutes > 0 && s.payCents > 0 && s.qualifyProb >= MIN_PROB)
    .map(estimate)
    .sort((a, b) => b.centsPerMinute - a.centsPerMinute || (a.survey.id < b.survey.id ? -1 : 1));
  const items: SessionItem[] = []; let used = 0;
  for (const it of ranked) {
    if (used + it.survey.minutes <= budget) { items.push(it); used += it.survey.minutes; }
  }
  return { requestedMinutes: budget, items, plannedMinutes: used, expectedCents: items.reduce((n, i) => n + i.expectedCents, 0) };
}

export type ScreenOutCredit = { creditCents: number; budgetAfterCents: number; message: string };

/** Consolation credit comes from a capped monthly budget. At zero budget the credit is zero and we say so plainly. */
export function screenOutCredit(budgetRemainingCents: number, standardCents = 5): ScreenOutCredit {
  const budget = Math.max(0, Math.floor(budgetRemainingCents));
  const credit = Math.min(Math.max(0, Math.floor(standardCents)), budget);
  return {
    creditCents: credit,
    budgetAfterCents: budget - credit,
    message: credit > 0
      ? "You were not a match for that survey. Here is a small credit for your time."
      : "You were not a match for that survey. This month's thank-you budget is used up, so there is no credit this time. It resets next month.",
  };
}
