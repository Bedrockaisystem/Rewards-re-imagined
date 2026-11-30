import { describe, it, expect } from "vitest";
import { tokenFromCookieHeader } from "./server";

describe("tokenFromCookieHeader", () => {
  it("finds the session cookie among others", () => expect(tokenFromCookieHeader("a=1; rr_session=abc.def.ghi; b=2")).toBe("abc.def.ghi"));
  it("keeps '=' inside the value", () => expect(tokenFromCookieHeader("rr_session=a=b")).toBe("a=b"));
  it("returns null when absent or empty", () => { expect(tokenFromCookieHeader(null)).toBeNull(); expect(tokenFromCookieHeader("x=1")).toBeNull(); expect(tokenFromCookieHeader("rr_session=")).toBeNull(); });
});
