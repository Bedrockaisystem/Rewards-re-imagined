# Design brief (APPROVED direction B by Braxton, 2026-11-30)

Status: direction B (Night market) chosen by Braxton. Performance guard: keep the flair, cut cost. Hero shader renders at reduced resolution (DPR capped at 1.5, 30% fewer particles on weaker devices), pauses when off-screen or tab hidden, loads after first paint; CSS-only glow fallback and static poster are visually close to the shader so the page never looks degraded.

Previous note: I did not browse the reference sites (recent.design, landdding.com, 60fps.design, fontinlogo.com, scrolltide.co) while writing this; the directions below come from the design doc and general practice. Treat the references as a next step once a direction is picked.

## What the page must say
Get paid for surveys, without the grind. Tell me my time, my goal, my pay, honestly. One promise per section, in this order: goal-first, sessions, honest money, crowd, calm.

## Three directions (pick one, or mix)
A. **Ledger paper.** Warm off-white, ink-black type, one signal green for money. Editorial serif display with a plain grotesque body. Hero shader is a slow ink-on-paper flow. Feels like a trustworthy statement, not a casino. Risk: can read as fintech-generic.
B. **Night market.** Deep ink background, one warm accent, big condensed display type, glowing progress arcs. Hero shader is drifting light particles that form the goal progress ring. Most cinematic. Risk: contrast and mid-range phone cost; needs the strictest fallbacks.
C. **Field notebook.** Soft color blocks, hand-drawn goal marks, rounded grotesque. Friendliest to beermoney and side-hustle crowds. Hero is a non-WebGL illustrated sequence with one small shader accent. Risk: least "awards" drama.

**Recommendation: A**, because trust and fairness are the product, and A holds up best at the performance and contrast budgets. [Likely]

## Type
Avoid the AI-default look: no Inter/Roboto-only stacks, no purple gradients, no centered-everything card grids. Use two open-licence families self-hosted (for example a serif display plus a grotesque body from Fontshare or Google Fonts), variable fonts, `font-display: swap`, subset to Latin. Final picks after direction is chosen.

## Tokens (shared by landing and product)
Color: 1 background, 1 surface, 1 ink, 1 muted ink, 1 accent (money), 1 caution, 1 error, all with AA contrast pairs. Space scale 4/8/12/16/24/32/48/72/120. Radius 2 values. Motion: 120/240/480 ms; one ease-out curve. Stored in `src/styles/tokens.css` and enforced by lint.

## Landing sequence (desktop and mobile)
1. Hero: headline, goal ring that fills as you scroll, one signature WebGL shader loaded after first paint, static poster fallback.
2. Goal-first: set a goal, see runway in minutes.
3. Sessions: "I have 20 minutes" assembles a session with pay per minute estimate.
4. Honest money: pending, confirmed, paid, reversed with plain reasons; take rate shown.
5. Crowd: referral and verified payout feed (anonymized sample).
6. Calm: good-enough-day state.
7. Waitlist form, operator details, earnings disclosure.

## Motion rules
Landing: Lenis smooth scroll, GSAP ScrollTrigger, transforms and opacity only, 60fps target. Product: CSS transitions only, count-ups, progress fills. Reduced motion, Save-Data and low-end devices get plain scroll and static poster.

## Anti-patterns (never)
Countdown timers, fake scarcity, streak guilt, hidden minimums, unsubstantiated income claims, stock "earn $500 a day" imagery.
