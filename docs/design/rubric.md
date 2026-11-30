# 25-point quality rubric

Each item is pass/fail and must be checkable by a script or a named manual check. A merge needs all of the Money group plus at least 22/25 overall. Haiku runs the checks and reports pass/fail only. Opus reviews anything in the Money group.

## Performance (5)
1. Landing LCP <= 2.5s on Lighthouse mobile preset (mid-range Android, 4G throttle). Script: Lighthouse CI.
2. Landing initial JS <= 250 KB gzip; WebGL and scroll libraries are in lazy chunks. Script: bundle-size check.
3. Product route JS <= 150 KB gzip per route. Script: bundle-size check.
4. CLS <= 0.1 and INP <= 200 ms on landing and dashboard. Script: Lighthouse CI.
5. Animations use only transform and opacity; no long tasks > 100 ms during scroll sequence. Check: Playwright trace + lint rule.

## Motion and fallbacks (4)
6. prefers-reduced-motion disables smooth scroll, scroll sequences and WebGL. Script: Playwright with reducedMotion.
7. Save-Data or low-end device (hardwareConcurrency <= 4 or deviceMemory <= 4) shows the static poster, never WebGL. Script: Playwright.
8. Product has no WebGL and no scroll hijacking. Script: grep for imports + Playwright scroll test.
9. Survey frame has no decorative motion. Script: Playwright check on computed animations.

## Accessibility (4)
10. axe-core: zero serious or critical violations on every page. Script.
11. Full keyboard path through signup, goal, session start, payout request with visible focus. Script: Playwright.
12. Contrast meets WCAG 2.2 AA for all tokens. Script: token contrast test.
13. Touch targets >= 24x24 CSS px (2.2 minimum) and primary actions >= 44px. Script.

## Reliability (4)
14. Zero console errors and zero failed network requests on happy-path e2e. Script.
15. Every user-facing error state has plain-language text and a recovery action. Check: error catalogue test.
16. Health endpoint, error tracking and uptime monitor wired; public status page reachable. Script + manual.
17. Forms and API routes reject bad input with typed errors, never a 500. Script: fuzz tests.

## Ledger correctness (5) [Money group]
18. Ledger is append-only: UPDATE and DELETE on entries are blocked at the database. Script: SQL test.
19. Every transaction balances to zero (double-entry). Script: property test.
20. Replaying a provider callback any number of times changes the balance once; out-of-order delivery converges. Script: property test.
21. Callback signature verification rejects unsigned, wrongly signed and stale requests. Script.
22. Balances shown to users equal ledger-derived balances; every reversal has a reason code. Script: reconciliation test.

## Visual quality and honesty (3)
23. Matches the approved design brief: tokens only, no off-brief fonts or colors. Script: token lint + Opus review of screenshots.
24. No dark patterns: no countdown timers, fake scarcity, hidden minimums or streak guilt. Check: copy and component review against checklist.
25. Landing page and product use the same tokens and type; screenshot diff at 375, 768, 1440 px shows no layout break. Script.
