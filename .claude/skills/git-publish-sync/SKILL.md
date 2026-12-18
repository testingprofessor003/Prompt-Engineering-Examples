---
name: git-publish-sync
description: Push this project's changes to GitHub, whether this is the very first push (no git repo / no remote yet, so a new public GitHub repository is created) or a routine push to an already-connected remote (pull latest first, stage and commit outstanding files, auto-resolve merge conflicts where safe, then push). Use when the user says "push my changes", "push this to GitHub", "publish this repo", "sync with remote", or similar in this project.
---

# Publish and sync this repo with GitHub

One skill, two entry points, decided automatically by the repo's current
state: **first-ever push** (no `.git`, or a `.git` with no remote) versus
**ongoing push** (a remote already exists). Always pulls before pushing so
the remote is never clobbered, and never discards the user's work.

## Step 0 — Detect the repo's state

Run from the project root:

```bash
git rev-parse --is-inside-work-tree 2>&1
git remote -v
git branch --show-current
git status --short -uall
gh auth status 2>&1
```

- `git rev-parse` fails → there is no git repo at all → **go to Path A**.
- It succeeds but `git remote -v` prints nothing → repo exists, no remote
  yet → **go to Path A**.
- A remote is listed → **go to Path B**.

**GitHub account for this project is always `testingprofessor003`.** If
`gh auth status` shows it's not the active account (and it's logged in),
switch to it before doing anything else:

```bash
gh auth switch --hostname github.com --user testingprofessor003
gh auth status   # confirm it's now Active
```

If `testingprofessor003` isn't among the logged-in accounts at all, stop
and tell the user to run `gh auth login` for it first — don't fall back to
a different account.

Either path: before touching anything, scan `git status --short -uall` for
secret-looking files.

- **`.env` / `.env.*` files are always excluded, no asking.** If any such
  file is staged, modified, or untracked, unstage it
  (`git rm --cached -f <file>` if it's in the index and there's no HEAD
  yet, otherwise `git restore --staged <file>`), add a matching line to
  `.gitignore` if one isn't already there, and leave the file itself
  untouched on disk. Mention in the final report which `.env` file(s) were
  excluded.
- **Other secret-looking files** (`*.pem`, `*.key`, `credentials*`,
  `id_rsa*`, and similar) are handled more cautiously: tell the user and
  ask whether to commit them or add them to `.gitignore` instead — don't
  silently push these.

## Path A — First push, no remote yet

1. **Init git if needed**
   ```bash
   git init
   ```
   (skip if `git rev-parse` already succeeded).

2. **Account is `testingprofessor003`** (already ensured active in Step 0)
   — the new repo is created under this account, no need to ask.

3. **Pick a repo name, checking for duplicates first — never ask, just
   resolve it automatically.**
   - Start from the project folder's basename (or a name the user already
     gave) as the candidate.
   - Check whether it already exists under `testingprofessor003`:
     ```bash
     gh repo view testingprofessor003/<candidate> --json url 2>&1
     ```
     (also `gh repo list testingprofessor003 --limit 200` once, up front,
     is a cheap way to check several candidates against one list instead
     of repeating `gh repo view` calls).
   - **If the candidate is free, use it.**
   - **If it's taken**, auto-generate a new candidate name that's
     contextual to this repo's actual content — don't just append a
     counter like `-2` unless nothing more descriptive fits. Derive the
     descriptor from what's actually in the project: its `package.json`
     `name`/`description`, dominant language/file types, or top-level
     folder/file names (e.g. a TypeScript prompting-techniques project
     duplicate-named `Prompt_Engineering` became
     `Prompt-Engineering-Examples` here). Re-check the new candidate for
     a duplicate too, and repeat until one is free.
   - Visibility defaults to **public** per this project's convention; ask
     only if the user's request implies otherwise.

4. **Stage and commit everything outstanding**
   ```bash
   git add -A
   git commit -m "<concise message describing the actual diff>"
   ```
   Write a real message from what `git status`/`git diff --cached --stat`
   show — never a generic placeholder. Skip this step only if the tree is
   already clean (nothing to commit).

5. **Create the GitHub repo and push in one shot**
   ```bash
   gh repo create <name> --public --source=. --remote=origin --push
   ```
   This creates the remote repo, wires it as `origin`, and pushes the
   current branch as the new default branch.

6. **Verify and report**
   ```bash
   gh repo view <owner>/<name> --json url,visibility,defaultBranchRef
   ```
   Report the real URL, visibility, and branch pushed — read it from the
   command output, never guess or fabricate it.

## Path B — Remote already exists: pull, then push

1. **Pull latest on the current branch first, always** — never push before
   this step.
   ```bash
   git fetch origin --prune
   git log --oneline HEAD..@{u}     # what's incoming
   git log --oneline @{u}..HEAD     # local commits not yet pushed
   ```
   - Nothing incoming and nothing to commit → report "already up to date"
     and stop; there's nothing to push.
   - No upstream set for this branch: set it from the matching remote
     branch (`git branch --set-upstream-to=origin/<branch>`) if one
     exists; otherwise ask which branch to track.

2. **Identify exactly what needs to be committed** from
   `git status --short -uall`:
   - Modified/added tracked files and new untracked files that look like
     project files (source, config, docs) → stage these.
   - Build/dependency output (`node_modules/`, `dist/`, `build/`,
     `target/`), OS/IDE noise (`.DS_Store`) → leave these out.
   - `.env`/`.env.*` → always excluded per Step 0, no exceptions. Other
     secret-looking files flagged in Step 0 → leave out unless the user
     said otherwise there.
   ```bash
   git add <the files identified above>
   git diff --cached --stat        # confirm only the intended files are staged
   git commit -m "<message summarizing the actual diff>"
   ```
   Skip the commit if there's nothing staged.

3. **Integrate the remote's incoming commits before pushing:**
   - If the local branch has no unpushed commits and is simply behind:
     ```bash
     git pull --ff-only origin <branch>
     ```
   - If both sides have diverged (local commits exist and remote has new
     ones): integrate with a rebase, auto-stashing any uncommitted bits so
     nothing is lost:
     ```bash
     git pull --rebase --autostash origin <branch>
     ```

4. **If a merge/rebase conflict occurs**, try to auto-resolve it safely,
   then fall back to telling the user:
   - Inspect the conflicting files: `git status` (lists files under
     "Unmerged paths") and `git diff` for each one.
   - Auto-resolvable cases — apply these directly, then
     `git add <file>` and continue (`git rebase --continue` or
     `git commit` for a merge):
     - The conflict is **purely additive and non-overlapping** (e.g. both
       sides added different, independent lines/entries, such as two new
       dependencies in `package.json` or two new unrelated functions) —
       keep both sides.
     - One side is a strict superset of the other (no real content
       conflict, just a diff-noise conflict) — keep the superset.
     - A generated/lock file (`package-lock.json`, `yarn.lock`, etc.) that
       can be safely regenerated — regenerate it after resolving the
       source files it depends on, rather than hand-merging.
   - **Not auto-resolvable** — both sides changed the *same* lines with
     genuinely different intent, logic conflicts, or anything you're not
     certain is safe to merge automatically:
     - Abort the attempt (`git rebase --abort` or `git merge --abort`) so
       the tree is left clean.
     - Tell the user exactly which file(s) conflict, show the conflicting
       hunks, and ask how they want it resolved. Do not guess at
       semantics you can't verify.

5. **Push**
   ```bash
   git push origin <branch>
   ```
   If this is rejected as non-fast-forward (something else landed on the
   remote between the pull and the push), repeat from step 3 — don't
   force-push.

6. **Report**
   What was pulled (commit range), what was committed and pushed (files,
   commit message), any conflicts hit and how each was resolved (or who
   was asked), and the final `git push` result.

## Hard rules (both paths)

- Never force-push (`--force`/`-f`) unless the user explicitly asks for it
  in this request.
- Never run `git reset --hard`, `git checkout -- .`, `git clean -f`, or
  `git stash drop` — the user's uncommitted work is never discarded.
- Never silently overwrite an existing `origin` remote.
- Never auto-resolve a conflict you're not confident about — ask instead.
- Never commit or push files that look like secrets without the user's
  explicit go-ahead.
