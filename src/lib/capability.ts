export type Env = { reducedMotion: boolean; saveData: boolean; cores: number; memoryGb?: number };

/** WebGL only on capable devices that have not asked for less. */
export function shouldUseWebGL(env: Env): boolean {
  if (env.reducedMotion || env.saveData) return false;
  if (env.cores <= 4) return false;
  if (env.memoryGb !== undefined && env.memoryGb <= 4) return false;
  return true;
}

export function readEnv(): Env {
  const nav = navigator as Navigator & { deviceMemory?: number; connection?: { saveData?: boolean } };
  return {
    reducedMotion: matchMedia("(prefers-reduced-motion: reduce)").matches,
    saveData: !!nav.connection?.saveData,
    cores: nav.hardwareConcurrency || 2,
    memoryGb: nav.deviceMemory,
  };
}
