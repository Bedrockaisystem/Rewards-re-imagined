export type PayoutRequest = { payoutId: string; userId: string; amountCents: number };
export type PayoutResult = { status: "sent"; providerRef: string } | { status: "declined"; reason: string };

/**
 * `send` must be idempotent on payoutId (the real provider is given payoutId as its idempotency key).
 * Return "declined" ONLY when the provider definitively did not move money. If the outcome is unknown, THROW:
 * the platform then leaves the payout open for reconciliation instead of refunding money that may have been sent.
 */
export interface PayoutProvider { readonly name: string; send(req: PayoutRequest): Promise<PayoutResult>; }

/** Deterministic mock: cents ending 13 are declined, ending 99 have an unknown outcome, everything else is sent. */
export const mockPayoutProvider: PayoutProvider = {
  name: "mock",
  async send(req) {
    const tail = req.amountCents % 100;
    if (tail === 13) return { status: "declined", reason: "mock_declined" };
    if (tail === 99) throw new Error("mock_timeout");
    return { status: "sent", providerRef: `mock-${req.payoutId}` };
  },
};
