# Rewards Platform Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans. Steps use checkbox syntax.

**Goal:** Build a goal-first, session-based survey rewards web app with a trustworthy ledger, feasibility-tested on free tiers against a mock survey provider.

**Architecture:** Next.js App Router + TypeScript on Netlify; Supabase Postgres with RLS holds an append-only double-entry ledger. Money logic lives in one pure TypeScript module (`src/lib/ledger`) with Postgres enforcing invariants. Survey and payout providers sit behind interfaces (`SurveyProvider`, `PayoutProvider`) with mock implementations now and real ones later.

**Tech Stack:** Next.js, TypeScript, Tailwind, Supabase, Vitest, Playwright, Lighthouse CI, axe-core, Lenis, GSAP ScrollTrigger, OGL (landing only).

**Spec:** `docs/superpowers/specs/2026-11-29-rewards-platform-design.md`. Rubric: `docs/design/rubric.md`. Brief: `docs/design/design-brief.md`.

## Global Constraints
- Free tiers only; spend nothing, create no accounts or sign-ups on Braxton's behalf; secrets are entered by him, never in chat or files.
- US only, 18+, gift-card payouts via Tremendous (mock until an account exists). No crypto.
- Landing: LCP <= 2.5s mid-range Android on 4G; initial JS <= ~250 KB gzip; transform/opacity animation only.
- Product: no WebGL, no scroll hijacking; interaction <= 200 ms; route JS <= ~150 KB gzip.
- Reduced-motion, Save-Data and low-end devices get static fallbacks. WCAG 2.2 AA.
- No dark patterns, no fake urgency, no hidden minimums, no unsubstantiated income claims.
- Status model: pending, confirmed, paid, reversed, each with a plain-language reason code.
- Opus reviews every change touching money. Haiku verifies only and never writes ledger/callback/payout code. Two fix loops, then escalate to Opus.
- Owner participation as a user: off.
- Open items default per spec section 10 (cost recovery plus small published operator line; low infra ceiling; small prefunded float).

## Review Focus
- Same callback delivered twice, concurrently: balance changes once.
- Reversal arriving before the original confirmation: ledger converges, no negative surprise.
- Reversal after payout: balance goes negative, holds applied, user told why in plain words.
- Amounts: integer cents only, never floats; rounding of take rate never creates or loses a cent.
- User with JS disabled or on Save-Data: landing still readable and waitlist still works.

---

## Phase 0: Environment and placeholder

### Task 1: Repo scaffold and quality gates
**Files:** Create `package.json`, `next.config.ts`, `src/app/layout.tsx`, `src/app/page.tsx`, `src/styles/tokens.css`, `scripts/rubric.mjs`, `.github/workflows/ci.yml`, `CLAUDE.md`. Test: `tests/smoke.spec.ts`.
**Produces:** `npm run rubric` runs automated rubric checks (items marked Script) and exits non-zero on failure; CI runs it on every PR.
- [ ] Step 1: Write Playwright smoke test `home responds 200 and has an h1`; run, expect FAIL.
- [ ] Step 2: Scaffold Next.js (TS, Tailwind, App Router); `CLAUDE.md` states the rules in Global Constraints and requires brief, tokens and rubric.
- [ ] Step 3: Implement `scripts/rubric.mjs` with checks for bundle size, token lint, no-WebGL-in-product grep; others added per task.
- [ ] Step 4: Run `npm test && npm run rubric`; expect PASS.
- [ ] Step 5: Commit `chore: scaffold app and quality gates`.

### Task 2: Placeholder site and waitlist
**Files:** Modify `src/app/page.tsx`; Create `src/app/api/waitlist/route.ts`, `supabase/migrations/0001_waitlist.sql`, `src/app/about/page.tsx`. Test: `tests/waitlist.spec.ts`, `src/app/api/waitlist/route.test.ts`.
**Interfaces:** Produces `POST /api/waitlist {email: string} -> 201 | 400 {error: code}`.
- [ ] Step 1: Tests: valid email returns 201; duplicate returns 201 without leaking existence; invalid returns 400 with `invalid_email`; RLS blocks anonymous reads of the table.
- [ ] Step 2: Create new Supabase project (free) via connector; apply migration with `waitlist(id, email unique citext, created_at)` and RLS on, no public select policy.
- [ ] Step 3: Implement route and honest placeholder: what it is, "not paying out yet", operator details TO BE FILLED BY BRAXTON, earnings disclosure.
- [ ] Step 4: Deploy to Netlify (free), env vars set by Braxton in the Netlify UI. Verify live URL.
- [ ] Step 5: Commit and PR.

## Phase 1: Landing page (blocked until Braxton approves the design brief)

### Task 3: Tokens, type and static landing sections
Implement tokens from the approved brief, self-hosted fonts, all seven sections as plain server-rendered HTML/CSS. Tests: axe zero serious violations; LCP gate; works with JS disabled. Commit.

### Task 4: Smooth scroll and scroll sequences
**Files:** `src/components/landing/ScrollProvider.tsx` (lazy). Tests: reduced-motion disables it; no transform-less animated properties (lint). Commit.

### Task 5: WebGL hero with fallbacks
**Files:** `src/components/landing/HeroShader.tsx`, `src/lib/capability.ts`.
**Produces:** `shouldUseWebGL(env: {reducedMotion: boolean; saveData: boolean; cores: number; memoryGb?: number}): boolean` returns false when reducedMotion, saveData, cores <= 4 or memoryGb <= 4.
- [ ] Test the function table first, then Playwright with emulated flags shows poster not canvas. Shader chunk loads only after first paint (network assertion). Commit.

## Phase 2: Auth, ledger, survey flow

### Task 6: Ledger schema and invariants (Opus review)
**Files:** `supabase/migrations/0002_ledger.sql`, `src/lib/ledger/index.ts`. Test: `src/lib/ledger/ledger.test.ts`, `supabase/tests/ledger.sql`.
**Produces:** tables `accounts`, `transactions`, `entries(amount_cents bigint, direction)`, `earnings(status, reason_code, provider_ref unique)`; functions `post(tx: Transaction): Result`, `balance(accountId): bigint`.
- [ ] Tests: UPDATE/DELETE on entries raises; unbalanced transaction rejected; property test random sequences always sum to zero; balance equals sum of entries.
- [ ] Implement with triggers; commit.

### Task 7: Provider callback handler (Opus review)
**Files:** `src/app/api/callbacks/[provider]/route.ts`, `src/lib/providers/verify.ts`. 
**Produces:** `verifySignature(body: string, signature: string, secret: string, timestamp: number, now: number): boolean` (HMAC-SHA256, 5 min window); handler is idempotent keyed on `provider_ref + event_id`; failures go to `dead_letter` table.
- [ ] Tests: replayed callback twice changes balance once; reversal before confirmation converges; bad signature 401; stale timestamp rejected. Implement; commit.

### Task 8: Auth, goals and mock survey provider
Supabase Auth (email), 18+ gate, goal model `goals(user_id, target_cents, due_date, label)`. `SurveyProvider` interface `listInventory(): Survey[]`, mock returns deterministic inventory with completes, screen-outs and reversals. Tests for each. Commit.

### Task 9: Sessions and ranking
`buildSession(minutes: number, inventory: Survey[], profile): Session` ranks by expected cents/minute times qualification probability, never exceeds requested minutes, shows estimates. Screen-out credit drawn from capped monthly budget (`budget.remaining_cents`); test cap exhausted means credit is 0 and user is told plainly. Commit.

### Task 10: Dashboard and earnings views
Goal ring with runway minutes, earnings list with status and reason text, "good enough day" state. Product motion rules; axe and keyboard tests. Commit.

## Phase 3: Payouts (Opus review)

### Task 11: Payout request flow with mock PayoutProvider
`PayoutProvider.send(request): Promise<PayoutResult>`; hold new accounts, phone-verification stub, published minimum shown before earning. Ledger entry on request, settle on provider confirm; test failure refunds exactly once. Commit.

### Task 12: Reconciliation, observability, transparency page
Scheduled function compares ledger to mock provider report and flags mismatches; health endpoint; public `/transparency` with take rate and costs; status page. Commit.

## Deferred (need Braxton and real accounts)
Real survey network and Tremendous integration, phone SMS, entity, domain, paid Supabase tier, closed beta, launch (Phases 4 and 5).
