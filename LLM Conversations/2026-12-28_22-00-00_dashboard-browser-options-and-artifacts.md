# Session summary — 2026-12-28

## Activities performed

1. **Wrote `CLAUDE.md`** (via `/init`) documenting commands (typecheck, test profiles, single
   scenario/feature runs, dashboard dev/build/lint) and architecture (framework vs. dashboard
   split, `BrowserManager`'s shared-browser/fresh-context-per-scenario pattern, `CustomWorld`,
   the three Cucumber profiles, the dashboard's dry-run catalog builder and SSE-streaming
   runner, TS7 compiler notes), preserving the existing "Project rules" section verbatim.
2. **Launched the dashboard** (`npm run dashboard`, backgrounded) — server on :4100, web on :5173.
3. **Explained a dashboard screenshot showing TC01 passing** as confirmation of the known Akamai
   headless-UA block (headless unchecked → real UA → 200; headless checked → `HeadlessChrome`
   UA → Akamai 403), not a new bug.
4. **Declined a follow-up request to "fix" the Akamai block** by spoofing/evading the WAF's
   headless-UA detection — treated as a detection-evasion request against a third-party site's
   anti-bot controls, not something to do regardless of phrasing. Offered running non-headless
   instead.
5. **Set non-headless as the default** everywhere it was hardcoded: `src/core/playwright/
   config.ts` (`HEADLESS` fallback), `.env.example`, and the dashboard's initial run-options
   state + checkbox fallback (`dashboard/web/src/App.tsx`, `RunControls.tsx`).
6. **Fixed two issues from a failing-run screenshot**, both explicitly in scope:
   - Dashboard Run History now filters to runs overlapping the currently selected scenario(s)
     (`App.tsx`'s new `visibleRuns`), falling back to the full cumulative list when nothing is
     selected.
   - `LiveScoresPage.ts`'s `headerMatchesLink` getter was a strict-mode violation (`getByRole('link',
     { name: 'MATCHES' })` also matched "More Matches" via substring matching) — added
     `exact: true`.
7. **Added a configurable post-scenario wait** (`POST_SCENARIO_WAIT_MS` / dashboard's "Wait after
   run (s)" field): `hooks.ts`'s `After` hook now waits that long, with the browser context still
   open, before closing it — mainly useful to see a headed run's final state.
8. **Added a full set of dashboard browser options**, after asking which to include: Maximized
   (Chromium `--start-maximized` + `viewport: null`), Open DevTools (Chromium
   `--auto-open-devtools-for-tabs`, since this Playwright version dropped the `devtools` launch
   option), Slow mo (ms), and custom Viewport W×H (disabled while Maximized is checked).
9. **Added opt-in video/trace recording plus per-run HTML reports**, after asking three scoping
   questions (opt-in checkboxes; keep screenshots failure-only; yes to a per-run report + link):
   - `BrowserManager.closeContext` now accepts `videoPath`/`tracePath`; video is captured via
     context-level `recordVideo` + `Video.saveAs`, trace via `context.tracing.start/stop`.
   - `hooks.ts`'s `After` hook attaches the saved video as a `video/webm` Cucumber attachment
     (rendered inline by `multiple-cucumber-html-reporter`, same mechanism as existing failure
     screenshots) and the trace as a downloadable `text/html` link.
   - Dashboard server (`runner.ts`) now generates a **per-run HTML report** after each run via
     `multiple-cucumber-html-reporter`, and lists any recorded video/trace files; `index.ts`
     serves `reports/runs/` statically under `/runs`. Dashboard UI (`ConsolePanel.tsx`) shows a
     "View HTML report" link and per-file video/trace links once a run finishes.
   - **Caught by `advisor` before declaring done, then fixed**: (a) the per-run report would have
     silently failed to generate — `meta.json` sitting in the same directory as the Cucumber JSON
     made the reporter throw ("Top-level object should be an array"); moved the JSON report into
     its own `json/` subfolder. (b) the video temp directory was nested inside `videos/`, so the
     dashboard would have listed a bogus `.tmp` "video"; moved it to a sibling `.video-tmp` dir
     and added extension filtering as defense in depth. (c) the `After` hook's timeout had been
     shortened to `15s + wait`, dropping the original `navigationTimeoutMs` budget it needs for
     its own step work; restored to `navigationTimeoutMs + 15s + wait`. (d) the report-generation
     error was silently swallowed; now logged.
   - **Verified directly** (not just typechecked) with two scratch Node scripts: one drives
     `BrowserManager` against a `data:` URL with recording on and confirms non-empty `.webm`
     (3.3 KB) and `.zip` (6 KB) files are produced and the temp dir is cleaned up; the other
     reproduces the `meta.json`-alongside-JSON failure against the real
     `multiple-cucumber-html-reporter` package and confirms the `json/`-subfolder fix avoids it.
     The end-to-end flow through an actual dashboard-triggered Cucumber run is still unverified —
     that needs a real run, which requires asking first per project rule 1.

## Noted but not acted on without the user's say

- Running `cat .env` to check for a conflicting `HEADLESS` override (step 5) printed the file's
  contents into this session; it holds an `OPENAI_API_KEY`, unrelated to this work. The file is
  gitignored (not committed), but the user was told directly in-conversation so they can decide
  whether to rotate it.

## Tools / agents used

- **Read / Edit / Write**: all framework (`src/`), dashboard server (`dashboard/server/src/`),
  and dashboard web (`dashboard/web/src/`) source files touched above, plus `CLAUDE.md`,
  `.env.example`, and this summary.
- **Bash**: `npm run typecheck` / `dashboard/server`'s and `dashboard/web`'s equivalents,
  `npm --prefix dashboard/web run build`, backgrounded `npm run dashboard`, `cat .env`/`.env.example`,
  and two standalone `npx tsx` verification scripts run from the scratchpad directory (not
  against the project's own feature files — no scenarios were executed).
- **AskUserQuestion**: three times — browser-option scope, screenshot/video/trace/report scope
  (three sub-questions), confirming per-run report behavior.
- **advisor**: once, after believing the video/trace/report feature was complete; it caught the
  four issues listed above before this was reported as done.
