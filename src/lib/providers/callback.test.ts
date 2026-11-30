import { describe, it, expect } from "vitest";
import { parseCallback } from "./callback";
import { sign } from "./verify";

const secret = "s".repeat(40), now = 1_800_000_000;
const good = { event_id: "e1", type: "confirm", provider_ref: "r1", user_id: "11111111-1111-4111-8111-111111111111", amount_cents: 250 };
const send = (b: object, ts = now, sec = secret) => { const raw = JSON.stringify(b); return parseCallback(raw, sign(raw, sec, ts), String(ts), secret, now); };

describe("parseCallback", () => {
  it("accepts a valid signed event", () => expect(send(good).ok).toBe(true));
  it("rejects wrong secret, stale timestamp, missing headers", () => {
    expect(send(good, now, "x".repeat(40))).toMatchObject({ ok: false, status: 401 });
    expect(send(good, now - 301)).toMatchObject({ ok: false, status: 401 });
    expect(parseCallback("{}", null, null, secret, now)).toMatchObject({ ok: false, status: 401 });
  });
  it("rejects bad shapes only after the signature passes", () => {
    for (const bad of [{ ...good, amount_cents: 0 }, { ...good, amount_cents: 1.5 }, { ...good, amount_cents: 2e12 }, { ...good, type: "paid" }, { ...good, user_id: "nope" }, { ...good, event_id: "" }])
      expect(send(bad)).toMatchObject({ ok: false, status: 400 });
  });
  it("rejects a tampered body", () => {
    const raw = JSON.stringify(good);
    expect(parseCallback(raw.replace("250", "999"), sign(raw, secret, now), String(now), secret, now)).toMatchObject({ ok: false, status: 401 });
  });
});
