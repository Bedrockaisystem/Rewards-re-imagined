import { rpc } from "../supabase/server";
import type { PayoutDb } from "./process";

async function call(fn: string, args: object): Promise<unknown> {
  const r = await rpc(fn, args);
  if (!r.ok) throw new Error(`${fn}_${r.status}`);
  const t = await r.text();
  return t ? JSON.parse(t) : null;
}
/** Supabase-backed PayoutDb. Every call is a security-definer function reachable only with the secret key. */
export const supabasePayoutDb: PayoutDb = {
  async requestPayout(userId, amountCents, key, minCents) {
    const j = (await call("request_payout_v2", { p_user: userId, p_amount: amountCents, p_key: key, p_min: minCents })) as { id: string; status: never };
    return { id: j.id, status: j.status };
  },
  async beginSend(id) { return (await call("begin_send", { p_id: id })) === true; },
  async markReview(id) { await call("mark_payout_review", { p_id: id }); },
  async settle(id, ref) { await call("settle_payout_v2", { p_id: id, p_provider_ref: ref }); },
  async fail(id, reason, evidence) { await call("fail_payout_v2", { p_id: id, p_reason: reason, p_evidence: evidence }); },
};
