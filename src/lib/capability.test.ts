import { describe, expect, it } from "vitest";
import { shouldUseWebGL } from "./capability";
const ok = { reducedMotion: false, saveData: false, cores: 8, memoryGb: 8 };
describe("shouldUseWebGL", () => {
  it("allows capable devices", () => expect(shouldUseWebGL(ok)).toBe(true));
  it("blocks reduced motion", () => expect(shouldUseWebGL({ ...ok, reducedMotion: true })).toBe(false));
  it("blocks save-data", () => expect(shouldUseWebGL({ ...ok, saveData: true })).toBe(false));
  it("blocks 4 cores", () => expect(shouldUseWebGL({ ...ok, cores: 4 })).toBe(false));
  it("blocks 4GB memory", () => expect(shouldUseWebGL({ ...ok, memoryGb: 4 })).toBe(false));
  it("allows unknown memory", () => expect(shouldUseWebGL({ ...ok, memoryGb: undefined })).toBe(true));
});
