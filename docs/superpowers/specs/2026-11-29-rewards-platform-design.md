# Rewards Platform (working name TBD): Design

Status: Approved by Braxton on 2026-11-30. Treated as a feasibility test on free tiers; he will upgrade and fund as needed.

Marked "Braxton decided" are his words or choices. Marked "My call" are proposals made by Claude, open to change.

## 1. Intent and why

Braxton wants his own version of the get-paid-to platforms (JustPlay, Freecash, Branded Surveys) that does not suck. He starts with surveys. The platform should be profitable, pay users a fair share, and work for beermoney people and side hustlers. He wants it to feel like a new era: fast, reliable, free of the errors and repetitive grind of the existing apps, and actively helpful in getting people to their next payout or life goal.

Success, in his words: profitable, 1K users, about $5k in payouts. Claude's reading: 1K means active users, not signups, because most signups never complete surveys. A first-three-months bar is about 1K registered with a core of active users and a first few hundred dollars paid out, growing from there. Braxton to confirm the exact bar.

## 2. The idea: re-imagining the survey crowd

The existing apps give you a list of surveys and let you grind. You get screened out, lose minutes, wait for confirmation that sometimes reverses, and see no connection between the work and what you are saving for. The redesign changes the loop, not just the skin.

Pillars (My call, built from Braxton's brief):

1. **Goal-first.** A user sets a goal (a payout date, an amount, or a life goal such as "cover the electric bill"). Home shows the goal, progress, and the runway: how many minutes of surveys are left to get there.
2. **Sessions instead of a list.** A user says "I have 20 minutes". The platform assembles a session from available survey inventory, ranked by expected pay per minute and likelihood of qualifying, and shows estimates before the user starts. When a user is screened out, they receive a small consolation credit, so wasted minutes are not zero.
3. **Honest money.** Earnings show as pending, confirmed, paid, or reversed, always with a plain reason when something reverses. A public transparency page shows the take rate, running costs and reinvestment. There is no hidden minimum or surprise threshold.
4. **A crowd, not a grind.** Light social layer: shareable referral that rewards both sides, and an opt-in public feed of verified payouts (anonymized). Aimed at the beermoney and side-hustle communities, which are where the first users are. Anything heavier than that (crews, leaderboards, chat) is out of v1.
5. **Calm by design.** No fake urgency, no guilt streaks, no slot-machine reward mechanics. A "good enough day" state replaces nagging when a user has done their bit. Light, optional goal and encouragement content. Not coaching and not health or financial advice.

Later phases (not v1): offerwall tasks, then on-platform games with rewarded ads feeding an on-platform currency. The session and ledger design must leave room for these without a rewrite.

## 3. Goals, non-goals, anti-goals

Goals
- Fast and reliable: the "no errors" promise is a product feature.
- A fair, transparent payout model.
- A product that looks and moves like a 2026 contender for web design recognition, with the landing page as the showpiece.
- Cheap to run on free tiers until revenue exists.

Non-goals (v1)
- Offerwalls, games, native apps, in-app coaching, chat, leaderboards.
- Cryptocurrency payouts of any kind.

Anti-goals (would count as failure even if it technically works)
- A beautiful site that is slow or janky on a mid-range phone.
- Earnings numbers users cannot trust or that change without explanation.
- Dark patterns: fake scarcity, manipulative streaks, hidden minimums.
- Winning design attention while failing to pay people.

## 4. Experience and motion

Braxton decided: the same effects and design language across the whole product, with the landing page pushed furthest and everything else dialed back, staying fast and reliable.

Landing page (up the ante)
- Smooth scrolling and scroll-driven sequences (Lenis with GSAP ScrollTrigger is the expected pairing).
- One signature WebGL moment (shader hero or similar), loaded after first paint.
- Strong typography, custom cursor on desktop, considered micro-interactions.
- Hard fallbacks: static poster instead of WebGL on low-end devices, Save-Data, or reduced-motion; scroll-driven effects degrade to plain scrolling.
- Budgets (My call, builder may tighten): LCP at or under 2.5s on a mid-range Android phone over 4G; initial JS at or under about 250 KB gzip with heavy effects in lazy chunks; animation at 60fps with transforms and opacity only.

Product (dialed back, same language)
- Shared design tokens, type and color with the landing page, so it feels like one product.
- Motion limited to CSS transforms and opacity, route transitions, number count-ups, progress fills, and small state feedback.
- No WebGL and no scroll hijacking in the product. Interaction latency at or under 200ms. Route JS at or under about 150 KB gzip (My call).
- The survey frame itself has no decorative motion. Stability first.

Everywhere
- Reduced-motion preference is honored. WCAG 2.2 AA.
- Visual direction is not decided. The first build step is a design brief written from references (recent.design, landdding.com, 60fps.design, fontinlogo.com, scrolltide.co templates), avoiding the fonts and layouts that mark a page as AI generated. Braxton approves the brief before the landing page is built.

## 5. Reliability and fairness (the core of "doesn't suck")

- **Ledger:** append-only, double-entry. Every balance is derived from entries.
- **Provider callbacks:** signed, verified, idempotent. Replays and out-of-order delivery must not change a balance twice. Failures retry and land in a dead-letter queue that alerts someone.
- **Status model:** pending, confirmed, paid, reversed, each with a reason code shown to the user in plain language.
- **Reconciliation:** a scheduled job compares the ledger to provider reports and flags mismatches.
- **Observability:** error tracking, uptime monitoring and a public status page, all on free tiers.
- **Payout model:** a fixed, published take rate that covers fraud losses, processing and running costs. Remaining margin is reinvested or paid back to users, per Braxton's wish that the platform behave as if there is no owner profiting. The rate itself is open (see section 9).
- **Money that has no network revenue behind it (My call):** the screen-out consolation credit and two-sided referral rewards come from a capped monthly budget funded from the platform's margin, never uncapped. Networks generally pay nothing on screen-outs, so the cap is what keeps the promise affordable. If a network reverses an earning that was already paid out, a small amount is absorbed by the platform; patterns of reversals trigger a negative balance, longer holds and review. New-account holds and the cap size are set in the plan once real network rates are known. Who funds payout float is an open decision (section 10).
- **Operator transparency:** Braxton agreed to publish who operates the platform, the take rate, and a public ledger of costs and reinvestment, instead of presenting it as ownerless. Networks and the payout provider require a real business entity regardless.
- **Fraud controls:** phone verification before first payout (My call, to limit SMS cost), device and IP checks, payout holds on new accounts, duplicate-account flags. Households and shared networks will be flagged by providers, so they do not count as users.
- **Owner participation:** Braxton wants to use the platform as a normal user with no advantage. Survey networks commonly prohibit publishers or staff from completing offers on their own placements. Default is off. It happens only if each provider confirms in writing that it is allowed, and then through a disclosed account with no special treatment.

## 6. Legal and compliance checklist (not legal advice)

Business entity (LLC) and an accountant for tax reporting thresholds on payouts; terms of service and privacy policy; 18+ age gate; provider publisher agreements; no income claims that cannot be substantiated; endorsement and earnings disclosures on the landing page and any social posts. A lawyer and an accountant should review before launch. Details are left to them.

## 7. Approaches considered

How it is built
1. **Web app that installs on a phone (chosen).** Free to start, no app store review, same-day fixes, one codebase. My pick, and Braxton agreed. A native app can follow if the product takes off.
2. Native app (Expo). Smoother feel and better notifications, but yearly store fees, review of reward apps, slower fixes. Not for v1.
3. Buying a ready-made reward-site script. Dropped: these are the buggy clones this product is meant to beat, and they are a security risk.

How motion is applied
1. Cinematic everywhere. Rejected: hurts speed on cheap phones and the "no errors" goal.
2. **Cinematic landing, restrained product, one shared language (chosen by Braxton).**
3. Calm everywhere. Rejected: Braxton wants the effects across the product.

## 8. Stack and tooling (My calls; builder may substitute with reasons)

- Next.js (App Router) and TypeScript, Tailwind, deployed on Netlify.
- Supabase: Postgres, Auth, row-level security.
- Survey supply: apply to two networks (for example CPX Research and BitLabs) and compare terms, inventory and payout rates before choosing. Applications take time and networks want a business and a live site, so this starts early.
- Payouts: Tremendous for gift cards, so the platform never holds cash. Builder to confirm minimums and fees.
- Motion: Lenis, GSAP ScrollTrigger, and a small WebGL library (OGL or Three.js) on the landing page only.
- Quality tooling: Playwright, Lighthouse CI, axe-core, error tracking, uptime monitor.
- Free tiers are fine for the landing page and waitlist. Once real balances exist (beta onward), plan on a paid Supabase tier (about $25 a month, builder to verify), because a money ledger needs point-in-time backups and must not pause when idle (My call).
- Known costs even on free tiers: SMS for phone verification, the domain, the LLC filing, and payout funding float.

Skills to install after review of their source (third-party skills are untrusted until read): Chrome Modern Web Guidance, Chrome DevTools for agents, the web-ui-design skill from epistex-dev, and awwwards-animations. The 0/25 to 25/25 result Braxton cited could not be verified; the closest published figure is Chrome's 91% versus about 51% pass rate, self-reported.

## 9. How it gets built

Braxton decided: Opus plans and orchestrates; Sonnet and Haiku do the actions, with verification loops.

- **Opus:** writes the implementation plan, the design brief, and a 25-point quality rubric (performance, motion, accessibility, reliability, ledger correctness, visual quality). Reviews every change that touches money.
- **Sonnet:** builds one slice at a time (landing, auth, dashboard, survey flow, ledger, payouts).
- **Haiku:** runs the checks and reports pass or fail only. Never writes ledger, callback or payout code.
- **Loop:** build, verify, fix, up to two rounds. After that it escalates to Opus.
- **Making the quality stick (My call):** the rubric becomes a script that gates every merge, plus a checked-in design brief and token file, plus a line in the project instructions requiring them. Skills help, but gates are what keep the quality from drifting.

Scope for v1 (My call): US only, 18 and over, gift card payouts through Tremendous. PayPal and other countries come later, because they widen the legal, tax and fraud surface. The plan targets the smaller success bar (a first few hundred dollars paid out within three months of launch, 1K registered users with a core of active ones) and scales up from there.

Phases (My call)
0. Environment and external applications: entity, survey network applications, payout provider, domain. To avoid a circular dependency, Phase 0 includes a minimal, honest placeholder site (operator details, what it is, waitlist) so network applications can go in early. The full landing page replaces it in Phase 1.
1. Design brief approved, then the full landing page with waitlist. A live site also supports network approval and starts building an audience. Phases 1 and 2 are built against a sandbox or mock survey provider while approvals are pending. If both networks reject a new publisher, the fallbacks are another network or an aggregator, then an offerwall-first launch; stopping is the last resort and is Braxton's call.
2. Auth, ledger, survey flow, earnings views.
3. Payouts.
4. Closed beta of about 50 people from the beermoney and side-hustle communities.
5. Public launch.

## 10. Open items (Braxton's to decide)

- **Margin versus near-zero profit.** Success is "profitable", yet the model says surplus is reinvested or paid back as if no owner profits. This conflicts. Decision needed: does the operator (Braxton) take a stated compensation line, is the take rate cost recovery only, or is surplus split? It decides how the take rate is derived and what the public ledger shows. Until decided, the plan assumes cost recovery plus a small, published operator line.
- **Cash envelope.** The most Braxton will spend per month on infrastructure, the payout float he can prefund with Tremendous, and who absorbs losses from reversed earnings. Until decided, the plan assumes a low monthly infrastructure ceiling and a small prefunded float that grows only with revenue.
- Working name and brand.
- The take rate and the payout minimum, once real network rates are known.
- The exact success bar (registered versus active users, payout total, timeframe).
- Entity timing and who handles tax and legal review.
- First-user plan. Braxton named work contacts and new X and Facebook accounts. Household accounts do not count.
- Whether and how he participates as a user, subject to provider written approval.

## 11. Left to the builder

Component library, database schema details, exact rubric items, session-ranking method, provider API integration details, copy, and the specific design brief, all within the decisions above.
