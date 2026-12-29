# Session summary — 2026-12-28

## Activities performed

1. **Asked scoping questions before writing code**, since a real scheduler needs more than a UI
   tab: confirmed with the user (a) it's OK to touch `dashboard/server` even though CLAUDE.md
   restricts UI/UX requests to `dashboard/web` only unless asked, (b) scheduled runs should fire
   **unattended** when due — an explicit exception to the "never execute scenarios without
   asking first" rule, since that's the entire point of a Jenkins-style scheduler, (c) support
   both one-time and recurring schedules, and (d) persist schedules to a JSON file on disk
   (survives server restarts), matching how run history already works.
2. **Added a scheduling engine to `dashboard/server`**:
   - `src/types.ts`: new `Schedule`, `ScheduleRecurrence`, `ScheduleFrequency` types
     (`'once' | 'daily' | 'weekly' | 'interval'`).
   - `src/paths.ts`: `SCHEDULES_FILE` at `reports/schedules.json` (already covered by the
     existing `reports/` gitignore entry — no new ignore rule needed).
   - `src/scheduler.ts` (new): `ScheduleManager` — loads/persists schedules to that JSON file,
     `computeNextRunAt()` does the date math for each frequency (daily/weekly roll forward to
     the next matching day/time; interval adds N minutes to "now"; "once" passes `runAt`
     through), and a `setInterval`-based tick (every 20s) that finds the next due, enabled
     schedule, calls the existing `runManager.startRun()`, then reschedules (recurring) or
     disables itself (one-time). Skips the tick if the runner is already busy (retries next
     tick) since `RunManager` only runs one job at a time. Also exports `isValidRecurrence()`
     for request validation.
   - `src/index.ts`: wired `scheduleManager.load()`/`.start()` into server bootstrap, added
     `GET/POST /api/schedules`, `PATCH /api/schedules/:id` (toggle enabled, edit
     name/selection/options/recurrence), `DELETE /api/schedules/:id` — all validating selection
     against the live catalog the same way `POST /api/runs` already does, plus rejecting a
     `once` schedule whose `runAt` isn't in the future.
3. **Added a "Scheduler" tab to `dashboard/web`** (CLAUDE.md-compliant UI location):
   - `src/types.ts` / `src/api.ts`: mirrored the server's schedule types and added
     `fetchSchedules`/`createSchedule`/`updateSchedule`/`deleteSchedule`.
   - `src/components/SchedulerPanel.tsx` (new): reuses the existing `CatalogPanel` for scenario
     selection (its own independent `selected` state, separate from the Run tab's), a creation
     form (name, browser/headless, frequency picker with conditional fields — datetime-local for
     once, time-of-day for daily, time + day-of-week checkboxes for weekly, minutes for
     interval), and a list of existing schedules showing a human-readable recurrence
     description, next-run time, last-run time/status badge, an enable/disable checkbox, and
     delete — polling `GET /api/schedules` every 15s.
   - `src/App.tsx`: added a `Run` / `Scheduler` tab switcher in the header; the Run tab's
     existing layout is unchanged, the Scheduler tab renders the new panel.
   - `src/index.css`: tab-nav styling plus schedule-list/schedule-form styles reusing existing
     design tokens (`--accent`, `--panel`, `.badge-*`, `.chip-*`, etc.).
4. **Verified without executing any scenarios or starting the dashboard** (per project rule 1):
   `npm run typecheck` in `dashboard/server` and `npm --prefix dashboard/web run build` +
   `npm run lint` both passed cleanly (the two pre-existing lint warnings in `App.tsx`/
   `CatalogPanel.tsx` are unrelated to this change). Also ran a standalone, isolated Node script
   from the scratchpad directory (not the project) to sanity-check `computeNextRunAt`'s date
   math for daily/weekly/interval/once cases, then deleted the scratch script.

## Tools / agents used

- **AskUserQuestion**: once, with four sub-questions (backend scope, auto-execute
  authorization, schedule type, persistence) before writing any code.
- **Read / Edit / Write**: all server (`dashboard/server/src/`) and web
  (`dashboard/web/src/`) files touched above, plus this summary.
- **Bash**: `dashboard/server`'s `npm run typecheck`, `dashboard/web`'s `npm run build` and
  `npm run lint`, `cat .gitignore`, and one isolated `node` script run from the scratchpad
  directory to verify recurrence date math (no feature files or scenarios were touched).
