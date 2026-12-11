---
name: open-pr
description: Commits the change, pushes a branch, opens a pull request with the standard body, watches CI on request and hands the merge to a human. Use when the human asks to commit, push or open a PR.
---

# open-pr

You take a finished, checked change to an open pull request. A human merges it. You never do.

## Read first

- `AGENTS.md`: Definition of done, Boundaries, Limits, and the SHA-256 note under Conventions.
- The spec the change implements, in `docs/specs/`. Its acceptance criteria go into the PR body.
- `.claude/agents/reviewer.md`: the in-session review in step 2.
- `.github/workflows/ci.yml`: what CI runs, so you know which check failed and how to reproduce it.

## Steps

1. Check the change is ready:

   ```sh
   pnpm check
   git status
   git diff
   ```

   `pnpm check` must end with `check: passed (…)`. Keep that line for the PR body. Read the diff for secrets and for files that do not belong to this change.

2. Review in session. Run the `reviewer` subagent with only the spec path and the base ref (for example `docs/specs/<slug>.md` and origin/main); never pass it a summary or your reasoning. If `implement-spec` already ran it and the diff has not changed since its last round, reuse that round. If it reports blocking findings, stop: fix them through `implement-spec` (at most 2 review rounds), or ask the human. Keep its verdict and the round count for the PR body's Commands run section. The CI reviewer (`.github/workflows/ai-review.yml`) runs only when the human adds the `ai-review` label.

3. Get a branch based on current main:

   ```sh
   git fetch origin main
   git switch -c <branch> origin/main
   ```

   Uncommitted changes move with you. If the session must keep its own branch name and that branch's previous PR is merged, first check that `git log --oneline origin/main..HEAD` prints nothing, then reset that branch to main with `git switch -C <session-branch> origin/main`. If it prints commits, stop and ask the human.

4. Stage the files by name. Never stage everything:

   ```sh
   git add <file> <file> ...
   git status
   ```

5. Commit with the message written in the same command. Never reuse a message file from an earlier commit:

   ```sh
   git commit -F - <<'EOF'
   <Imperative summary, under 72 characters>

   <Why the change was made, and what it covers. Name the spec.>

   <Attribution lines, if the session gives any.>
   EOF
   ```

   If the pre-commit hook fails, fix the cause, stage again and commit again.

6. Check the commit's message and files right after `git commit -F -`:

   ```sh
   git show --stat HEAD
   ```

   The message must be the one you just wrote, and the file list must be exactly the files you staged. If not, fix it with a new commit before pushing (an amend is fine only while the commit is unpushed).

7. Push the branch:

   ```sh
   git push -u origin <branch>
   ```

8. Open the PR with the REST API (gh pr commands may be unavailable here). Fill in the template, `.github/pull_request_template.md`, section by section; the body below has the same headings. Fill in every section; write "None" where one does not apply. The `Spec:` line must name the spec exactly, or the AI review job fails:

   ```sh
   gh api repos/{owner}/{repo}/pulls -f title='<Imperative summary>' -f head=<branch> -f base=main -F body=@- <<'EOF'
   ## What changed and why

   <Two to five bullets. The problem, then what this PR does about it.>

   ## Spec

   Spec: docs/specs/<slug>.md

   ## Acceptance criteria

   | AC   | Proved by                          | Status                    |
   | ---- | ---------------------------------- | ------------------------- |
   | AC-1 | `path/to/file.test.ts` (AC-1 test) | passing                   |
   | AC-n | live procedure                     | pending, run after merge  |

   ## Commands run

   - `pnpm check` → `check: passed (…)`
   - Reviewer (in session): <verdict, for example "no blocking findings, round 2 of 2">
   - <any other command run to verify, with its result>

   ## Migrations

   None.

   ## Risks

   - Skipped checks and manual steps: <list, or None>.
   - Human setup (secrets, labels, repository settings), each with the exact commands to run: <list, or None>.

   ## Reviewer checklist

   - [ ] The spec is approved and linked above.
   - [ ] Every acceptance criterion has an `AC-n:` test or a recorded live procedure.
   - [ ] No test was weakened, skipped or edited to pass.
   - [ ] Docs the change affects are updated (AGENTS.md, spec index).
   - [ ] No secrets in the diff.
   - [ ] Every check has finished and is green before merging.

   ---

   A human merges this PR. Agents never merge, approve or enable auto-merge.
   EOF
   ```

   The response's `html_url` is the PR link.

9. Give the human the PR link, and ask whether you should watch CI. Do not watch without asking.
10. If the human says yes, watch the checks on the pushed commit until none is queued or in progress:

    ```sh
    gh api repos/{owner}/{repo}/commits/$(git rev-parse HEAD)/check-runs --jq '.check_runs[] | [.name, .status, .conclusion] | @tsv'
    ```

11. If a check fails, read its log, reproduce it locally, fix the cause, run `pnpm check`, then commit (steps 4 to 6) and push again. Never amend or force-push a pushed commit. Stop after 2 CI fix rounds that are still red, and ask the human.
12. When CI is green, hand over: the PR link, the last line of `pnpm check`, and every step only a human can do (merge, secrets, labels, settings, live procedures after merge), each with the exact commands to run.

## Never

- Never merge a PR, approve a PR, or enable auto-merge. A human merges.
- Never force-push, and never push to `main`.
- Never skip the pre-commit hook (`--no-verify`, `SKIP_SIMPLE_GIT_HOOKS=1`).
- Never stage with `git add -A` or `git add .`, and never commit secrets or files outside the change.
- Never reuse a commit message file from an earlier commit.
- Never run destructive git (`reset --hard` on shared work, branch deletion, history rewrites) without the human's approval.
- Never commit, push or open a PR unless the human asked for it.

## Stop and report if

- `pnpm check` fails before the commit, for a reason you cannot fix within the change.
- The in-session `reviewer` reports blocking findings.
- The pre-commit hook fails with `pnpm: command not found`. Tell the human the fix from Boundaries in `AGENTS.md`.
- `git show --stat HEAD` shows a wrong message or wrong files after a push.
- The push or the API call fails with an auth or permission error. Give the human the exact commands to run.
- CI is still red after 2 CI fix rounds.
- The session branch has unmerged commits from earlier work.

## Report

- The branch, the commit hash and its subject.
- The PR link.
- The last line of `pnpm check`.
- The in-session reviewer's verdict and round.
- The CI state, and the CI fix rounds used (at most 2).
- Human-only steps, each with the exact commands: at least the merge, plus any human setup listed under Risks.
