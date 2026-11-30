import type { Survey, SurveyProvider } from "./types";

/** Deterministic mock inventory (mulberry32 from a seed) so tests and demos are repeatable. */
function rng(seed: number) {
  let a = seed >>> 0;
  return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

const TOPICS = ["Coffee habits", "Streaming services", "Commute and transport", "Grocery shopping", "Home internet", "Fitness gear", "Banking apps", "Pet care", "Gaming hardware", "Energy bills"];

export function mockProvider(seed = 7, count = 24): SurveyProvider {
  const r = rng(seed);
  const items: Survey[] = Array.from({ length: count }, (_, i) => {
    const minutes = 3 + Math.floor(r() * 23);
    const rate = 0.6 + r() * 1.4; // cents per minute-ish, spread so ranking matters
    return {
      id: `mock-${seed}-${i}`,
      title: TOPICS[i % TOPICS.length],
      payCents: Math.max(10, Math.round(minutes * rate * 10)),
      minutes,
      qualifyProb: Math.round((0.15 + r() * 0.8) * 100) / 100,
      screenOutMinutes: 1 + Math.floor(r() * 4),
    };
  });
  return { name: "mock", listInventory: () => items.map((s) => ({ ...s })) };
}
