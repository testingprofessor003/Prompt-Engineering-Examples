# GitHub Actions sanity workflow

- Done: added `.github/workflows/sanity.yml` (framework checks, dashboard checks, and a sanity job running only `npm run test:smoke`: TC01, TC02). Verified locally: YAML parse, typechecks, dashboard lint/build, sanity dry-run, summary script. No scenarios were run; nothing committed or pushed.
- Open: the sanity job is expected to fail on the Akamai block; the uncommitted reporting code must be committed along with the workflow.
- Tools used: test-automation-ci skill, advisor, Bash (incl. `gh api` for action versions).
- Follow-ups: added comments to the workflow and a daily 10 PM IST (16:30 UTC) schedule; committed and pushed it with the pending changes to `Playwright-MCP` (github-account-switch-push skill).
