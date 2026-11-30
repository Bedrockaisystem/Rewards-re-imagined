import { expect, it } from "vitest";
import { validEmail } from "./waitlist";
it("accepts normal emails", () => expect(validEmail("a@b.co")).toBe(true));
it("rejects junk", () => {
  for (const v of ["", "a@b", "a b@c.com", 5, null, "a@".padEnd(300, "x") + ".com"]) expect(validEmail(v)).toBe(false);
});
