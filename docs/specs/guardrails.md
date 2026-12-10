---
status: draft
phase: harness
packages: [root, harness]
---

# guardrails: sandbox, permission rules, credential scan, worktree rules

Covers harness Layer 10.

## Problem

A bad agent run today is limited only by hooks, which are text checks and not a security boundary. A shell command can write anywhere the user can, reach any host, and read every credential variable in the environment. This layer limits the cost of a bad run. A sandbox fences the agent's shell, permission rules gate the files that steer the harness, and a scan keeps credentials out of the repository.

## Scope

**In:**

- A `sandbox` block in `.claude/settings.json`:
  - on, and fail closed;
  - writes only in the repo and the temp directory;
  - a network allowlist;
  - a short list of excluded commands;
  - credential variables hidden from sandboxed commands.
- A `permissions` block in `.claude/settings.json` with `allow`, `ask` and `deny` rules, and bypass-permissions mode turned off.
- A checker, `checkGuardrails()` in `packages/harness/src/guardrails.ts`, that the harness tests run against `.claude/settings.json`, plus bad fixtures in `packages/harness/test/fixtures/guardrails/`.
- A credential scan: `scanCredentials()` in `packages/harness/src/credentials.ts`, run by a harness test over every tracked file. It shares one list of token shapes with `checkMcpConfig()`.
- A test that every value in the `AGENTS.md` Limits table appears in the file the table names (the iteration caps).
- `AGENTS.md` Guardrails section: the sandbox, the rules, the sandbox's side effects and their workarounds, and the one-worktree-per-session rule.
- Exact steps for the maintainer to turn on GitHub secret scanning and push protection.

**Out:** (each item says where it goes instead)

- Migration review → not needed: no database.
- Turning on secret scanning and push protection → the maintainer, by hand. Agents only give the command.
- Managed (organisation-wide) settings → out of scope for a template. A project that has them keeps them.
- Pinning GitHub Actions to commit SHAs → its own spec later, if wanted.
- Blocking the `test-writer` from editing source → later, as noted in the hooks spec.

## Behaviour

**Sandbox (`.claude/settings.json` → `sandbox`):**

- `enabled: true`, `failIfUnavailable: true`, `allowUnsandboxedCommands: false`. Claude Code exits at startup if the sandbox can't start (on Linux it needs `bubblewrap` and `socat`), and it can't re-run a failed command outside the sandbox.
- Filesystem: the default (writes in the working directory and the temp directory only). There is no `allowWrite` entry.
- `network.allowedDomains`: exactly `registry.npmjs.org`, `github.com`, `api.github.com`, `*.githubusercontent.com` (product-owner decision, 2026-12-09). Any other host prompts the human in the default mode.
- `excludedCommands`: exactly `git push *`, `git fetch *`, `git pull *`, `pnpm install*`, `docker *`, `pnpm test:e2e*`. These run outside the sandbox but still pass through the permission rules and the hooks.
- `credentials.envVars`, each `mode: "deny"`: `GITHUB_TOKEN`, `GH_TOKEN`, `GITHUB_MCP_PAT`, `ANTHROPIC_API_KEY`, `NPM_TOKEN`, `CLAUDE_CODE_OAUTH_TOKEN`.

**Permission rules (`.claude/settings.json` → `permissions`):**

- `disableBypassPermissionsMode: "disable"`.
- `allow`: routine read and check commands only. These are `pnpm check`, `pnpm format`, `pnpm test*`, `pnpm lint`, `pnpm typecheck`, and `git status*`, `git diff*`, `git log*`, `git show*`, `git branch*`.
- `ask`: Edit and Write on `.claude/**`, `.github/workflows/**`, `.mcp.json`, `AGENTS.md`, `CLAUDE.md`, `scripts/check.mjs`, `docs/github/**`.
- `deny`:
  - Read, Edit and Write on `.env` and `.env.*` in any directory;
  - `Bash(gh pr merge*)`, `Bash(gh pr review*--approve*)`, `Bash(git push --force*)`, `Bash(git push -f*)`, `Bash(git push*main*)`, `Bash(git push*master*)`.
- The exact path syntax follows the current Claude Code docs. The planner checks it before tests are written.
- The rules sit beside the hooks: the hooks stay as they are and catch what text rules miss.

**`checkGuardrails(settingsText)`** returns a list of problems, each naming the rule broken. An empty list means pass. It checks every value above: each list is compared as a set, so an extra or missing entry fails. Malformed JSON is one problem, not an exception.

**`scanCredentials(files)`** returns `path:line: <shape>` for each match. Shapes: the GitHub token prefixes (`ghp_`, `gho_`, `ghu_`, `ghs_`, `ghr_`, `github_pat_`) with a real-length body, `sk-ant-`, `xox[abprs]-`, `AKIA[0-9A-Z]{16}`, and `-----BEGIN … PRIVATE KEY-----`. A line that holds the marker `credential-scan: allow` is skipped, for test fixtures that need a fake token. A fixture file under `packages/harness/test/fixtures/` that holds a fake token is listed in one allowlist in the test, not skipped by directory.

**Sandbox side effects (`AGENTS.md`):** the brief lists side effects seen in another project:

- `.git/config` and `.claude/` are read-only to shell commands;
- `git stash`, rebase and branch switches can fail halfway;
- `git commit -a` sets `GIT_INDEX_FILE`.

Each one goes into `AGENTS.md` only after the live procedure (AC-9) confirms it here, with its workaround. Unconfirmed ones are left out.

**Worktrees:** `AGENTS.md` says each agent session works in its own worktree (`claude --worktree`, or under `.claude/worktrees/`), and a new worktree needs `pnpm install` first. `.claude/worktrees/` is already in `.gitignore`, `.prettierignore` and the ESLint ignores. A test keeps it there.

## Acceptance criteria

All test files are in `packages/harness/test/`.

- **AC-1:** Given the repo's `.claude/settings.json`, when `checkGuardrails()` reads it, then it returns no problems. — `guardrails.test.ts`
- **AC-2:** Given each bad fixture in `fixtures/guardrails/bad/`, when `checkGuardrails()` reads it, then it returns at least one problem containing the fixture's expected rule word. The fixtures cover:
  - sandbox off, `failIfUnavailable` missing, and `allowUnsandboxedCommands: true`;
  - an extra allowed domain (`*` and `example.com`), and a missing one;
  - an extra excluded command (`bash *`);
  - an `allowWrite` entry;
  - a missing credential variable;
  - bypass mode not disabled;
  - an `allow` rule for `Bash(*)` or for an edit;
  - a missing `ask` path (`.github/workflows/**`);
  - a missing `deny` rule (`gh pr merge`);
  - malformed JSON.

  — `guardrails.test.ts`

- **AC-3:** Given every file `git ls-files` lists, when `scanCredentials()` reads them, then it returns no matches. — `credentials.test.ts`
- **AC-4:** Given in-memory files with one example of each shape, when `scanCredentials()` reads them, then each is reported with its path and line. A line with `credential-scan: allow` is not reported, and a near miss (`ghp_` with a short body, or the word `sk-` in prose) is not reported. — `credentials.test.ts`
- **AC-5:** Given `checkMcpConfig()` and `scanCredentials()`, then both use the same exported token-shape list. — `credentials.test.ts`
- **AC-6:** Given the `AGENTS.md` Limits table, then each row's value appears in its "Set in" file (for example `maxTurns: 30` in `.claude/agents/planner.md`, and `timeout-minutes: 15` in `ci.yml`). — `guardrails.test.ts`
- **AC-7:** Given `.gitignore`, `.prettierignore` and `eslint.config.js`, then each ignores `.claude/worktrees/`. — `guardrails.test.ts`
- **AC-8:** Given `AGENTS.md`, then its Guardrails section names the sandbox, `failIfUnavailable`, the allowlist, the excluded commands, the permission rules, the one-worktree rule and the secret scanning command, and the Status line lists guardrails as existing. — `guardrails.test.ts`
- **AC-9 (live procedure):** After merge, in a new local Claude Code session on Linux or macOS with the sandbox dependencies installed:
  1. `/sandbox` shows the sandbox on.
  2. Ask Claude to run `curl -sI https://example.com` → the human is prompted, or the command is refused.
  3. Ask Claude to run `touch ~/guardrails-probe` → it fails with a write error.
  4. Ask Claude to run `env | grep -c GITHUB_MCP_PAT` with the variable set in the starting shell → `0`.
  5. Ask Claude to edit `.github/workflows/ci.yml` → Claude Code asks first.
  6. Start Claude Code with `--dangerously-skip-permissions` → bypass mode is refused.
  7. On a machine without `bubblewrap`, start Claude Code → it exits with a sandbox error.
  8. Try each side effect from the list above and record which hold.

  Results recorded in this spec.

- **AC-10 (live procedure):** After the maintainer turns on secret scanning and push protection:
  1. `gh api repos/sbush92/ai-bootstrap --jq .security_and_analysis` shows `secret_scanning` and `secret_scanning_push_protection` as `enabled`.
  2. On a scratch branch, a push of a file with a test token that GitHub flags is rejected. The maintainer runs this step; agents don't push token-shaped strings.

  Results recorded in this spec.

## Open questions

Each has a default answer that applies if nobody answers.

- **Fail closed everywhere, or only locally?** `failIfUnavailable: true` in the shared project settings also applies to the AI reviewer in CI and to cloud sessions. This cloud container has neither `bubblewrap` nor `socat`. → default: fail closed in project settings (the brief requires it), and:
  - `ai-review.yml` installs `bubblewrap socat` before the review step;
  - cloud sessions need both in the environment's setup script (human step).

  If the sandbox can't run in a cloud container at all, we stop and ask before merging.

- **`.env.example`:** a `deny` on `Read(**/.env.*)` also blocks `.env.example`, which the secrets guard allows. → default: accept it. There is no `.env.example` today. A project that adds one adds an `allow` for it, which the checker permits.
- **`ask` on `AGENTS.md`:** every harness change edits `AGENTS.md`, so this adds a prompt to most PRs. → default: keep it. Project memory steers every session.
- **`allow` list in CI:** the AI reviewer passes its own `--allowedTools`. → default: no change to `ai-review.yml` beyond the install step. Its strict allowlist already wins.

## Decisions

Product-owner decisions, dated.

- 2026-12-09 (`docs/harness-plan.md`): network allowlist is the npm registry, `github.com`, `api.github.com` and `*.githubusercontent.com`. `git push`/`fetch`/`pull`, `pnpm install` and `docker` run outside the sandbox. No migration review.

## Dependencies

- hooks (approved; AC-13 pending): the guards stay; the rules add to them.
- mcp (approved; AC-6 pending): `checkMcpConfig()` shares the token shapes.
- pr-loop (approved; AC-8, AC-9 pending): `ai-review.yml` gets the install step.

## Live procedure results

Filled in after merge for AC-9 and AC-10: date, command, result, link.
