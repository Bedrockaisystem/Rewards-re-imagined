// Mock survey provider: sends signed callbacks to the platform. Usage:
//   PROVIDER_MOCK_SECRET=... node scripts/mock-provider.mjs <baseUrl> <pending|confirm|reverse> <providerRef> <userId> <amountCents> [eventId]
import { createHmac, randomUUID } from "node:crypto";
const [base, type, ref, user, cents, eventId] = process.argv.slice(2);
const secret = process.env.PROVIDER_MOCK_SECRET;
if (!secret || !base || !type) { console.error("usage: see header"); process.exit(1); }
const body = JSON.stringify({ event_id: eventId ?? randomUUID(), type, provider_ref: ref, user_id: user, amount_cents: Number(cents) });
const ts = Math.floor(Date.now() / 1000);
const sig = createHmac("sha256", secret).update(`${ts}.${body}`).digest("hex");
const r = await fetch(`${base}/api/callbacks/mock`, { method: "POST", headers: { "content-type": "application/json", "x-signature": sig, "x-timestamp": String(ts) }, body });
console.log(r.status, await r.text());
