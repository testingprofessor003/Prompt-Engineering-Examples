# Cricbuzz Live Scores — Cucumber + Playwright E2E Framework

## Prerequisite check (done before scaffolding)

| Check | Result |
|---|---|
| Node | v26.15.1 |
| npm | 11.21.3, registry reachable |
| Playwright | 1.66.1, Chromium browser already installed (`chromium-1260`) |
| TypeScript | 7.1.2 (latest; native-compiler line — see "TypeScript 7 notes" below) |
| Cucumber | @cucumber/cucumber 13.3.0, CLI verified via `--help` |
| Reporter | multiple-cucumber-html-reporter 4.7.1 (ESM-only package, loaded via dynamic `import()`) |

## Layout

```
src/
  core/
    playwright/     "package" of all Playwright functions: BrowserManager (lifecycle),
                     config (env-driven), NavigationActions, ElementActions
    reporting/       "package" of reporting utilities: logger, screenshot/attachment
                     helpers, HTML report generator (wraps multiple-cucumber-html-reporter)
  pages/
    LiveScoresPage.ts   Page object for /cricket-match/live-scores and its tabs
  support/
    world.ts         CustomWorld: one fresh BrowserManager-backed page per scenario
    hooks.ts         BeforeAll/Before/After/AfterAll — launch, fresh context, screenshot
                      on failure, teardown
  steps/
    navigation.steps.ts   Step definitions for specs/features/01-live-scores-navigation.feature
specs/features/*.feature  The 7 Gherkin files (35 scenarios) written earlier this session
cucumber.cjs         Two profiles: "default" (navigation feature only) and "full" (all
                     features, for --dry-run visibility into what's left to automate)
reports/             Generated output (gitignored): json/, html/
```

`src/core/playwright` and `src/core/reporting` are plain folders, not npm workspaces —
"package" here is used the way a QA framework normally means it (a module boundary), not an
installable unit. No build step is needed: `tsx` (esbuild-based) runs the TypeScript directly.

## Running it

```bash
npm run typecheck        # tsc --noEmit across src/
npm test                  # runs the "default" profile — navigation feature only
npm run test:smoke        # same feature, @smoke-tagged scenarios only
npm run test:dry-run:all  # binds every feature file, lists undefined steps, doesn't execute
npm run report:html       # reads reports/json/cucumber-report.json -> reports/html/index.html
```

## What's actually automated vs. what's scaffolded

Only **`01-live-scores-navigation.feature`** (TC01–TC05, 8 scenario instances) has real step
definitions. `npm run test:dry-run:all` shows the honest remainder: **52 scenarios, 44
undefined, 246 of 463 steps undefined** across the other 6 feature files. Those files are
real Gherkin (not prose) and ready to receive step definitions, but writing all ~35 scenarios'
worth of bindings was out of scope for this pass — see the conversation's advisor note: the
goal was one feature proven green end-to-end (bindings, hooks, screenshots, HTML report),
not 35 scenarios of unverified claims.

Two Scenario Outlines (TC23, TC31) were rewritten during this work because interpolating
free-form prose into a quoted step parameter breaks Cucumber's step binding (each Examples row
would need its own unique step definition). They're now outlines for the reusable part plus
small dedicated scenarios for the per-link assertions — see TC23/TC23b/TC23c and TC31/TC31b in
`specs/features/05-live-scores-detail.feature` and `06-live-scores-edge-cases.feature`.

## Known blocker: Cricbuzz's Akamai bot protection

Running `npm test` against the live site currently fails all 8 scenarios. The framework itself
is wired correctly — step binding, hooks, world, screenshots-on-failure, and HTML report
generation all work (confirmed: `npm run typecheck` is clean, and `npm test` output shows real
assertion failures, not "undefined step" errors).

The actual cause: Cricbuzz's CDN (Akamai) returns `403 Access Denied` to Playwright's headless
Chromium specifically because its default User-Agent string contains `HeadlessChrome`. Verified
directly with curl:

```
curl -A "...Chrome/131.0.0.0..."         -> HTTP/2 200
curl -A "...HeadlessChrome/131.0.0.0..." -> HTTP/2 403 (server: AkamaiGHost)
```

Changing the browser's own User-Agent (or otherwise configuring it to not identify itself as
headless) is how most automation against Akamai-protected sites works around this — but that
specific change was declined by this session's auto-mode policy as an unauthorized-access-style
action, and per that policy this session will not pursue the same outcome another way. No
further attempts were made.

**Status: accepted as a known limitation (2026-12-22).** Confirmed again independently through
`dashboard/`'s own run history (same `Expected substring: "Cricbuzz"` / `Received string:
"Access Denied"` signature on real runs triggered via its UI) — this is not a dashboard bug,
every scenario will show `failed` until this is resolved. The user has decided to leave this
as-is for now rather than authorize the User-Agent change. New step definitions should still be
written and verified for correctness (typecheck, dry-run binding, and live DOM verification via
the agents' own unblocked browser tools) — just expect `npm test` / dashboard runs to report
`failed` against the real site regardless of step-definition correctness until this is lifted.

## TypeScript 7 notes

TS 7.1.2 (the native/Go-based compiler line) removed `moduleResolution: "node"` (now
`node10`, and rejected) and `baseUrl` entirely. `tsconfig.json` was adjusted accordingly
(no `moduleResolution` override, no `baseUrl`/`paths`). `tsx` does its own esbuild-based
transpilation and doesn't depend on the TypeScript compiler API, so this only affected the
`npm run typecheck` script, not test execution.
