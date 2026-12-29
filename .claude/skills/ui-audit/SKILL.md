---
name: ui-audit
description: Make and/or review dashboard UI and report changes, with Sonnet implementing and Opus auditing. Use for "audit the UI", "review the UI changes", or any UI/UX change request for the dashboard or its reports.
argument-hint: "[change to make, or empty to audit existing changes]"
---

# UI audit

Request: $ARGUMENTS

1. **Implement** (skip if the request is only to audit): delegate the change to the `ui-implementer`
   agent (Sonnet) with the request, the relevant files and what is out of scope.
2. **Audit:** delegate to the `ui-auditor` agent (Opus). Give it the request, not your own conclusions.
3. **Fix:** send every Blocker and Major finding inside `dashboard/web` back to `ui-implementer`.
   Findings outside it, or outside the request, go to the user; do not fix them unasked.
4. **Re-audit** with `ui-auditor`. Stop after two rounds and report what is still open.
5. **Report** the verdict, what was fixed, what remains, and what was not verified. Then add a short
   summary to `LLM Conversations/`.

Never run scenarios without asking the user first.
