# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project rules

Applies to this repo (Cricbuzz Live Scores Cucumber + Playwright framework and `dashboard/`).

1. **Never execute scenarios without asking first** (`npm test`, `cucumber-js`, dashboard run).
   Dry-run, typecheck, and reading existing logs/code don't need to ask.
2. **Fix only the reported issue's scope.** No adjacent fixes (e.g. unrelated undefined steps)
   without asking first.
3. **UI/UX requests stay in `dashboard/web` only.** No touching `dashboard/server` or the
   framework (`src/`, `specs/`, `cucumber.cjs`) unless asked.
4. **Load only the Playwright MCP tools needed per operation**, not the whole set.
5. **After each conversation/agent interaction**, write a short summary (what was done + tools
   used) to `LLM Conversations/`.

**Known limitation:** Akamai (Cricbuzz's WAF) blocks Playwright's headless Chromium (403,
`HeadlessChrome` UA). Every scenario run against the real site currently reports `failed` with
`Expected substring: "Cricbuzz"` / `Received string: "Access Denied"` regardless of step
correctness. This is accepted as-is (see `README.md` "Known blocker" for the curl verification
and why the User-Agent workaround was declined). Don't try to work around it — verify new step
definitions via typecheck, dry-run binding, and live DOM checks with the agents' own browser
tools instead of `npm test`.

## Commands

Root framework (run from repo root):

```bash
npm run typecheck        # tsc --noEmit across src/ — safe to run anytime
npm test                  # runs the "default" profile: 01-live-scores-navigation.feature only
npm run test:smoke        # same feature, @smoke-tagged scenarios only
npm run test:dry-run:all  # binds every feature under specs/features/, --dry-run, lists undefined steps
npm run report:html       # re-renders reports/latest/index.html from reports/latest/report.json
```

Single scenario/feature (cucumber-js args pass through directly):

```bash
npx cucumber-js specs/features/01-live-scores-navigation.feature:12   # one scenario by line
npx cucumber-js --profile full --dry-run specs/features/04-live-scores-cards.feature  # bind-check one file
```

Dashboard (two processes; `npm run dashboard` from root runs both via `concurrently`):

```bash
npm run dashboard          # server on :4100 + web (Vite) together
npm run dashboard:server   # dashboard/server only (tsx watch)
npm run dashboard:web      # dashboard/web only (Vite dev server)
npm --prefix dashboard/server run typecheck
npm --prefix dashboard/web run build     # tsc -b && vite build
npm --prefix dashboard/web run lint      # oxlint
```

The dashboard's per-run report is a React page (`dashboard/web/src/components/ReportPage.tsx`) served at
`/runs/<id>/report/index.html` on the Vite port (see the `bypass` in `vite.config.ts`). UI changes can be
made and audited with the `ui-audit` skill (`ui-implementer` on Sonnet, `ui-auditor` on Opus).

Per rule 1 above, `npm test`, any `cucumber-js` invocation, and triggering a run from the
dashboard UI all require asking first.

## Architecture

Two independent npm projects live in this repo: the root Cucumber+Playwright **framework**
(`src/`, `specs/`, `cucumber.cjs`) and **`dashboard/`**, a web UI for browsing and running its
scenarios. The dashboard shells out to the same `cucumber-js` binary the framework uses — it
does not reimplement test execution.

### Framework (`src/`, `specs/`)

- `src/core/playwright/` — `BrowserManager` owns one shared `Browser` for the whole run
  (launched in a `BeforeAll` hook) and hands out a fresh, cookie-less `BrowserContext`/`Page`
  per scenario (`openFreshContext()` in `Before`), so every scenario starts as a guest session.
  `config.ts` reads `.env`/env vars (`BASE_URL`, `BROWSER`, `HEADLESS`, timeouts, viewport).
  `NavigationActions`/`ElementActions` wrap raw Playwright calls used by step definitions.
- `src/support/world.ts` — `CustomWorld` (one per scenario) exposes `.page` via the scenario's
  `BrowserManager`, plus `remember`/`recall` on a `Map` for passing values between steps (e.g. a
  match ID captured in one step, asserted against a URL pattern in a later one).
- `src/support/hooks.ts` — wires `BrowserManager.launchShared`/`closeShared` to
  `BeforeAll`/`AfterAll`, and per-scenario context open/close to `Before`/`After`.
- `src/pages/LiveScoresPage.ts` — the one page object so far, for `/cricket-match/live-scores`
  and its `/recent-matches`, `/upcoming-matches` siblings. Notably disambiguates two `<nav>`
  landmarks that both contain a link named "Teams".
- `src/steps/*.steps.ts` — one file per feature area (navigation, tabs, filters, cards, detail,
  edge-cases, responsive). Only `navigation.steps.ts` backs a feature that's fully wired; the
  others exist alongside Gherkin that is largely still undefined (see below).
- `src/core/reporting/` — the project's own report (no Cucumber default formatters): `recorder.ts` records
  Playwright API calls per step through a private client instrumentation hook, and `writeReport.ts` writes
  `report.json` + `index.html` into `REPORT_DIR` (default `reports/latest`). `src/support/reportHooks.ts`
  collects steps and screenshots (`CAPTURE_SCREENSHOTS`; failed steps always).
- `cucumber.cjs` defines three profiles: `default` (navigation feature only — what `npm test`
  runs), `full` (every feature file, for `--dry-run` visibility), and `ui` (used by the
  dashboard server, report folder taken from `REPORT_DIR` so history runs don't collide).
- `specs/features/*.feature` — 7 files, ~52 scenarios. **Only `01-live-scores-navigation.feature`
  has real step definitions.** The rest are real Gherkin (not prose) but mostly unautomated —
  run `npm run test:dry-run:all` for the current undefined-step count before assuming coverage.

### Dashboard (`dashboard/`)

- `dashboard/server/` (Express, CommonJS, port 4100) — `catalog.ts` builds the scenario catalog
  by running `cucumber-js --dry-run` per feature file (via a dedicated
  `dry-run.cucumber.cjs` config) and parsing the JSON output into features/scenarios, flagging
  each scenario `automated` iff every non-hidden step has a bound `match`. `runner.ts`
  (`RunManager`) spawns `cucumber-js` as a detached child process per run (profile `ui`), streams
  its stdout/stderr line-by-line into a per-run log file and an `EventEmitter`, and on exit
  parses the run's `report/report.json` into a pass/fail summary. `index.ts` is the REST+SSE API:
  `GET /api/catalog`, `GET/POST /api/runs`, `GET /api/runs/:id/stream` (Server-Sent Events for
  live log tail + completion). Only one run may be active at a time (`RunManager.isBusy()`).
- `dashboard/web/` (React 19 + Vite + TypeScript, port via Vite dev server) — `App.tsx` composes
  `CatalogPanel` (scenario tree/selection), `RunControls` (browser/headless options, start/stop),
  `ConsolePanel` (live log stream), and `HistoryPanel` (past runs, on its own History tab). `api.ts` talks to the server's
  REST/SSE endpoints. Per rule 3 above, UI/UX work stays confined to this directory.
- Both are plain npm projects with their own `node_modules`/`package.json`, not npm workspaces.

### TypeScript 7 note

TS 7.1.2 (native/Go-based compiler) dropped `moduleResolution: "node"` (now `node10`) and
`baseUrl`/`paths` entirely — `tsconfig.json` has neither. `tsx` (esbuild-based) transpiles
independently of the TypeScript compiler API, so this only affects `npm run typecheck`, not
actual test execution.
