export type Goal = { label: string; targetCents: number; dueDate?: string };
export type Runway =
  | { state: "reached"; percent: 100 }
  | { state: "no_estimate"; percent: number; remainingCents: number }
  | { state: "on_track"; percent: number; remainingCents: number; minutesLeft: number; daysLeft?: number; minutesPerDayNeeded?: number };

/**
 * Progress toward a goal. `earnedCents` is confirmed (withdrawable) money only; pending is never counted,
 * so the ring never promises money that can still reverse. `centsPerMinute` is the user's own recent average, or 0 if unknown.
 */
export function runway(goal: Goal, earnedCents: number, centsPerMinute: number, today = new Date()): Runway {
  const target = Math.max(0, Math.floor(goal.targetCents));
  const earned = Math.max(0, Math.floor(earnedCents));
  if (target === 0 || earned >= target) return { state: "reached", percent: 100 };
  const remainingCents = target - earned;
  const percent = Math.min(99, Math.floor((earned * 100) / target));
  if (!(centsPerMinute > 0) || !Number.isFinite(centsPerMinute)) return { state: "no_estimate", percent, remainingCents };
  const minutesLeft = Math.ceil(remainingCents / centsPerMinute);
  let daysLeft: number | undefined, minutesPerDayNeeded: number | undefined;
  if (goal.dueDate) {
    const due = new Date(goal.dueDate + "T00:00:00Z").getTime();
    const start = Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate());
    if (Number.isFinite(due)) {
      daysLeft = Math.max(0, Math.round((due - start) / 86_400_000));
      minutesPerDayNeeded = Math.ceil(minutesLeft / Math.max(1, daysLeft));
    }
  }
  return { state: "on_track", percent, remainingCents, minutesLeft, daysLeft, minutesPerDayNeeded };
}

/** "Good enough day": the user has done their bit, so we say so instead of nudging. Never a streak or a penalty. */
export function goodEnoughDay(minutesToday: number, dailyTargetMinutes: number): boolean {
  return dailyTargetMinutes > 0 && minutesToday >= dailyTargetMinutes;
}

export function validGoal(g: { label?: unknown; targetCents?: unknown }): boolean {
  return typeof g.label === "string" && g.label.trim().length > 0 && g.label.length <= 80
    && Number.isSafeInteger(g.targetCents) && (g.targetCents as number) >= 100 && (g.targetCents as number) <= 10_000_000;
}
