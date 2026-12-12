# AGENTS.md

## Product

`ai-bootstrap` is a **template repository** for AI-led development. It holds no product. It holds the harness: the files, checks, agents and rules that let a coding agent plan, build, test and verify changes safely while a human keeps control of merging. Projects copy it and then add their own packages.

## Status

- **Exists:** this file, `CLAUDE.md`, the spec system (`docs/specs/`), the harness plan (`docs/harness-plan.md`), the check command, the pre-commit hook, CI, `packages/harness`, `packages/test-utils` (network guard, `cleanEnv()`), the test tiers (`docs/testing.md`), the subagents (`.claude/agents/`), the skills (`.claude/skills/`), the hooks (`.claude/hooks/`, `.claude/settings.json`), the read-only GitHub MCP server (`.mcp.json`), the PR loop (PR template, AI reviewer, CODEOWNERS, ruleset file), the guardrails (sandbox, permission rules, credential scan) and the learning loop (retro collector, weekly retro workflow, `retro` skill, `docs/retros/`).
- **Planned:** everything else, one layer per PR, in the order in `docs/harness-plan.md`. Commands below marked _planned_ do not work yet.

## Commands

```sh
pnpm install              # install deps and the pre-commit hook; run first in a new worktree and after adding a package
pnpm check                # packages → format → lint → typecheck → test; stops at first failure (~4 s warm)
pnpm format               # fix formatting (Prettier)
pnpm test:e2e             # every package's e2e tests (harness drills ~30 s); also in CI
grep -rn "AC-3:" packages # find the test that proves a criterion
pnpm retro:collect --since YYYY-MM-DD  # retro data for PRs merged since a date (needs gh signed in)
```

## Architecture map

| Path                               | What it is                                                                            |
| ---------------------------------- | ------------------------------------------------------------------------------------- |
| `AGENTS.md`                        | Project memory. Single source; `CLAUDE.md` only imports it.                           |
| `docs/specs/`                      | Specs. `README.md` has the workflow and the index; `_template.md` is the template.    |
| `docs/harness-plan.md`             | Layer plan and the product owner's harness decisions.                                 |
| `docs/harness-bootstrap-prompt.md` | The original brief this harness follows. Reference only.                              |
| `.mcp.json`                        | MCP servers: read-only `github`. See Connected tools.                                 |
| `packages/harness/`                | Dev-only tests that check the harness config itself. See its `AGENTS.md`.             |
| `packages/*`                       | Workspace packages. Picked up by `pnpm check` with no root config change.             |
| `packages/test-utils/`             | Shared test helpers: network guard, `cleanEnv()`. See its `AGENTS.md`.                |
| `docs/testing.md`                  | Test tiers, network guard, how to add a package's tests.                              |
| `scripts/check.mjs`                | The check runner behind `pnpm check`.                                                 |
| `.github/workflows/ci.yml`         | CI: `pnpm check` and the harness drills on every PR and push to `main`.               |
| `.github/workflows/ai-review.yml`  | Advisory AI review of each PR against its spec. See Pull requests.                    |
| `.github/pull_request_template.md` | The PR body every PR fills in. `open-pr` writes the same headings.                    |
| `.github/CODEOWNERS`               | Requests the maintainer's review on every PR.                                         |
| `scripts/pr-spec-path.mjs`         | Finds and validates the PR body's `Spec:` line for `ai-review.yml`.                   |
| `docs/github/ruleset-main.json`    | Ruleset for `main`. The maintainer applies it; see Pull requests.                     |
| `.claude/agents/`                  | Subagents: `planner`, `test-writer`, `implementer`, `reviewer`.                       |
| `.claude/skills/`                  | Skills: `write-spec`, `implement-spec`, `add-package`, `open-pr`, `retro`.            |
| `.claude/hooks/`                   | Hooks: `run.sh` launcher, `secrets-guard`, `merge-guard`, `after-edit`, `stop-check`. |
| `.claude/settings.json`            | Hooks, sandbox and permission rules. See Hooks and Guardrails.                        |
| `scripts/retro-collect.mjs`        | Weekly retro data from `gh api`, behind `pnpm retro:collect`. See Learning loop.      |
| `.github/workflows/retro.yml`      | Opens the weekly `Retro: week of <date>` issue. See Learning loop.                    |
| `docs/retros/`                     | Retro files, `_template.md` and the lessons log (`README.md`).                        |

## Dependency rules

- `packages/harness` may read any file in the repo. No other package may import it (`test-config.test.ts` enforces this).
- Any package may use `@ai-bootstrap/test-utils` as a dev dependency. `test-utils` imports no workspace package.
- Product packages (added by projects that copy the template) never import harness code.

## Conventions

- Short sentences and lists. Concrete rules, not prose.
- Spec first: only implement specs with `status: approved`.
- Tests are named after criteria: `describe('<spec-slug>')`, `it('AC-n: …')`.
- Acceptance criteria are never renumbered.
- One layer or feature per PR. Unrelated fixes get their own PR.
- Every package under `packages/` has `typecheck` and `test` scripts. `pnpm check` fails naming the `package.json` if one is missing.
- A new package needs `pnpm install` before `pnpm check`, so its dependencies and the lockfile are in place. CI installs with `--frozen-lockfile`.
- Toolchain is pinned: Node in `.nvmrc`, pnpm in `packageManager`, dev dependencies at exact versions (`.npmrc` `save-exact`). TypeScript stays below 6.1 until typescript-eslint supports newer.
- Tests: pick the lowest tier that proves the criterion (`docs/testing.md`). Slow tests are `*.e2e.test.ts` and run in `pnpm test:e2e`, not in `pnpm check`.
- Every package's `vitest.config.ts` loads `@ai-bootstrap/test-utils/network-guard` in `setupFiles`. Unit tests can reach local hosts only. Never work around the guard; a test that needs a real service belongs in the integration tier.
- Tests that spawn git or repo scripts pass `env: cleanEnv()` from `@ai-bootstrap/test-utils`.
- This repo uses **SHA-256 object IDs**. Use `actions/checkout` v7 or later. `gh pr update-branch` may fail.

## Definition of done

1. An approved spec exists and is linked from the PR.
2. Every acceptance criterion has a named `AC-n:` test, or a recorded live procedure.
3. `pnpm check` passes. Its last line (`check: passed (…)`) is quoted in the PR.
4. Docs that the change affects are updated (`AGENTS.md`, spec index).
5. No secrets in the diff.
6. Skipped checks, manual steps and human setup are listed under **Risks** in the PR.

## Boundaries

- Never read, print or copy secrets (`.env`, `.env.*` except `.env.example`, tokens, keys).
- Never touch production systems or services.
- Never merge, approve PRs, enable auto-merge, force-push or push to `main`.
- No destructive git (`reset --hard` on shared work, branch deletion, history rewrites) without approval.
- Commit, push and open PRs only when the human asks.
- Never skip the pre-commit hook (`--no-verify`, `SKIP_SIMPLE_GIT_HOOKS=1`). If it fails, fix the cause.
- If the hook fails with `pnpm: command not found`, git was started with a bare `PATH`. Tell the human; the fix is to link `node` and `pnpm` into a directory on the bare `PATH` (for example `~/.local/bin`), or point `SIMPLE_GIT_HOOKS_RC` at a file that exports `PATH`.

## Limits

Every cap on an agent run lives here. Change it here and where it is set, together.

| Limit                                                      | Value  | Set in                            |
| ---------------------------------------------------------- | ------ | --------------------------------- |
| Review rounds with blocking findings before asking a human | 2      | this file (Subagents)             |
| CI fix rounds before asking a human                        | 2      | `.claude/skills/open-pr/SKILL.md` |
| `planner` maxTurns                                         | 30     | `.claude/agents/planner.md`       |
| `test-writer` maxTurns                                     | 40     | `.claude/agents/test-writer.md`   |
| `implementer` maxTurns                                     | 60     | `.claude/agents/implementer.md`   |
| `reviewer` maxTurns                                        | 30     | `.claude/agents/reviewer.md`      |
| CI reviewer `--max-turns`                                  | 30     | `.github/workflows/ai-review.yml` |
| Stop-check blocks per stop                                 | 1      | `.claude/hooks/stop-check.mjs`    |
| `after-edit` hook timeout                                  | 90 s   | `.claude/settings.json`           |
| `stop-check` hook timeout                                  | 300 s  | `.claude/settings.json`           |
| CI job timeout                                             | 15 min | `.github/workflows/ci.yml`        |

## Subagents

Four agents in `.claude/agents/`, run by the main session in this order. Spec: `docs/specs/subagents.md`.

1. `planner` (read-only): gets the approved spec path, returns a plan with an AC → test map. **A human approves the plan** before step 2.
2. `test-writer`: gets the spec and the plan, writes failing `AC-n:` tests and shows they fail for the right reason.
3. `implementer`: gets the spec, the plan and the test report, changes source until `pnpm check` passes. Never edits tests, fixtures or criteria.
4. `reviewer` (read-only): gets **only** the spec path and the base ref. Never pass it a summary, the plan or your reasoning.

Rules for the main session:

- Subagents never start subagents. Only the main session runs them.
- Send blocking findings back to the `implementer`, or to the `test-writer` for test gaps. After **2 review rounds** that still have blocking findings, stop and ask a human.
- When an agent hits its `maxTurns` (see Limits), its output is partial: report it and ask before going on.
- A report is a claim, not proof. Run `pnpm check` and read the diff yourself before telling the human it is done.

## Skills

Five skills in `.claude/skills/<name>/SKILL.md`. Spec: `docs/specs/skills.md` (`retro`: `docs/specs/learning-loop.md`). Each has **Read first**, **Steps**, **Never**, **Stop and report if** and **Report**; `skills.test.ts` checks them.

| Skill            | Use when                                                                    |
| ---------------- | --------------------------------------------------------------------------- |
| `write-spec`     | A human asks for a feature, fix or harness layer that has no approved spec. |
| `implement-spec` | A spec is `approved` and the human asks to build it.                        |
| `add-package`    | A change needs a new workspace package under `packages/`.                   |
| `open-pr`        | The human asks to commit, push or open a PR.                                |
| `retro`          | The weekly `Retro:` issue opens, or the human asks for a retro.             |

- Follow the skill's Steps in order; don't re-derive the procedure from this file.

## Hooks

Four hooks in `.claude/hooks/`, registered in `.claude/settings.json`. Spec: `docs/specs/hooks.md`. They prevent accidents. They are **not a security boundary**: a determined command can get past a text check.

| Hook            | Runs on                                   | Does                                                                                      | Fails         |
| --------------- | ----------------------------------------- | ----------------------------------------------------------------------------------------- | ------------- |
| `secrets-guard` | PreToolUse: Read, Edit, Write, Grep, Bash | Denies `.env` and `.env.*` (not `.env.example`), and globs that could match them.         | closed (deny) |
| `merge-guard`   | PreToolUse: Bash                          | Denies merge, auto-merge, approve, push to `main`/`master`, force-push.                   | closed (deny) |
| `after-edit`    | PostToolUse: Edit, Write                  | Prettier on the file; `tsc` for a `.ts` under `packages/<p>/`, errors as `path:line:col`. | open (warn)   |
| `stop-check`    | Stop                                      | Dirty tree: runs `pnpm check` and blocks the stop once if it fails.                       | open (warn)   |

- Every hook runs through `.claude/hooks/run.sh <hook>`, which finds `node` without the user's profile: `HARNESS_NODE`, `PATH`, the `.nvmrc` version under fnm, nvm, asdf or Volta, then `/opt/node*/bin` and `/usr/local/bin`.
- `HARNESS_NODE=/path/to/node` points the launcher at a node binary. `HARNESS_NODE_DIRS` is **test-only**: it replaces the fallback directories so tests can hide node.
- No node found: the guards deny, the other two hooks warn and allow.
- **Unlock** (a human only, if the guards break): start Claude Code with `AI_BOOTSTRAP_HOOKS=off`, or rename `.claude/settings.json` from a human's own shell or the GitHub web editor. An agent cannot set the variable: hooks inherit Claude Code's environment, not a Bash command's.
- Known false positives: any Bash command that names `.env` outside a heredoc (write commit messages with `git commit -F - <<'EOF'`); `git push` with no refspec outside a git repo.
- Known gaps (merge-guard does not catch):
  - merges through `gh api --input -` or `-F query=@file`;
  - commands inside `bash -c "…"` (quoted text is ignored by design);
  - wrapper options with values, such as `sudo -u x gh pr merge 1`;
  - `gh pr review --approve=true`, and lowercase `event=approve` in `gh api`;
  - a `git push` with no refspec only checks whether the current branch is `main`; `git push --all`, or an upstream of `main` under `push.default=upstream`, is not caught.
- Fixtures: `packages/harness/test/fixtures/hooks/`. Add a case there when a guard gets something wrong.

## Connected tools

One MCP server in `.mcp.json`. Spec: `docs/specs/mcp.md`.

- `github`: GitHub's hosted MCP server. Use it to check facts about this repo: files and commits, issues, PRs, Actions runs and logs.
- It is **read-only**: the `X-MCP-Readonly` header offers read tools only, and `X-MCP-Lockdown` limits content from untrusted users (issue and PR text can carry prompt injection).
- Toolsets: `repos,issues,pull_requests,actions`. Nothing else.
- Headers: the checker allows only `Authorization`, `X-MCP-Readonly`, `X-MCP-Lockdown` and `X-MCP-Toolsets`, compared ignoring case; duplicates fail.
- Writes stay with the `gh` CLI, and only when a human asks. Never fall back to `gh` unasked for a write the MCP server cannot do.
- Claude Code asks the human to approve the server on first use. `.claude/settings.json` does not pre-approve it.
- A new server needs its own read-only rule set in `packages/harness/src/mcp.ts`; `checkMcpConfig()` fails a server with none.

Token (human only):

- A fine-grained personal access token, for this repository only, with read-only permissions: Metadata, Contents, Issues, Pull requests, Actions.
- Load it into the shell that starts Claude Code:

  ```sh
  read -rs GITHUB_MCP_PAT && export GITHUB_MCP_PAT
  ```

- Never put the token in a file: not `.mcp.json`, not a dotfile, not `~/.bashrc`, not shell history.
- Without `GITHUB_MCP_PAT` the server does not connect; the rest of the session works. Cloud sessions have no token and use `gh` as before.

## Pull requests

Spec: `docs/specs/pr-loop.md`. A human merges every PR. Agents never merge, approve or enable auto-merge.

- **Template:** `.github/pull_request_template.md`. Every PR body fills it in, with exactly one `Spec: docs/specs/<slug>.md` line. The `open-pr` skill writes the same headings.
- **Review in session (default):** `open-pr` runs the `reviewer` subagent in session before the commit, with only the spec path and the base ref, and puts its verdict in the PR body under Commands run. It costs no CI run.
- **AI reviewer (opt-in example):** `.github/workflows/ai-review.yml` runs the `reviewer` agent only when a non-draft PR from this repository gets the `ai-review` label, and keeps one comment per PR. To review again, remove the label and add it back. It is advisory, not a required check. A missing or invalid `Spec:` line fails it with a `pr-spec-path:` message.
- The AI reviewer loads `.claude/` and `AGENTS.md` from the **base branch**: a change to the reviewer reaches CI only after it merges. Check its comments against the committed diff.
- It needs the `CLAUDE_CODE_OAUTH_TOKEN` repository secret, so it runs on the maintainer's Claude subscription (human setup: run `claude setup-token` locally, then `gh secret set CLAUDE_CODE_OAUTH_TOKEN` and paste the token at the prompt). Create the label once with `gh label create ai-review`.
- It runs the reviewer with the sandbox off: hosted runners lack `CAP_SYS_ADMIN` for the nested sandbox. The `--settings` JSON in `claude_args` turns the sandbox off and denies `pnpm`, `npm`, `npx` and `node`, so PR code (such as `scripts/check.mjs` behind `pnpm check`) does not run. The reviewer keeps its `--allowedTools`, and credential hiding is off in CI (see Known gaps under Guardrails). The job runs no `pnpm install`.
- **CODEOWNERS:** `.github/CODEOWNERS` requests the maintainer's review. Requested, not required.
- **Ruleset:** `docs/github/ruleset-main.json` blocks deletion and force-push on `main`, requires a PR and requires `check` to pass on an up-to-date branch. The maintainer applies it once, by hand; agents never do:

  ```sh
  gh api -X POST repos/sbush92/ai-bootstrap/rulesets --input docs/github/ruleset-main.json
  ```

- Merge only after every check has **finished** and is green. A check still running is not a pass.
- A project that copies the template changes `@sbush92` in `.github/CODEOWNERS`, and `sbush92/ai-bootstrap` in the ruleset command and the secret scanning command (Guardrails).

## Guardrails

Spec: `docs/specs/guardrails.md`. Set in `.claude/settings.json`; `checkGuardrails()` in `packages/harness/src/guardrails.ts` checks every value.

Sandbox (`sandbox`):

- `enabled: true`, `failIfUnavailable: true`, `allowUnsandboxedCommands: false`. Fails closed: Claude Code exits at startup if the sandbox can't start. On Linux it needs `bubblewrap` and `socat`. The CI reviewer is the exception: it runs with the sandbox off (see Pull requests).
- Shell commands write only in the repo and the temp directory. There is no `allowWrite` entry.
- Network allowlist (`network.allowedDomains`): `registry.npmjs.org`, `github.com`, `api.github.com`, `*.githubusercontent.com`. Any other host prompts the human.
- Excluded commands run outside the sandbox, but still pass the permission rules and the hooks: `git push *`, `git fetch *`, `git pull *`, `pnpm install*`, `docker *`, `pnpm test:e2e*`, `gh *`.
- A chained command (`a && b`) runs sandboxed unless every part matches an excluded command.
- Hidden from sandboxed commands (`credentials.envVars`, `mode: "deny"`): `GITHUB_TOKEN`, `GH_TOKEN`, `GITHUB_MCP_PAT`, `ANTHROPIC_API_KEY`, `NPM_TOKEN`, `CLAUDE_CODE_OAUTH_TOKEN`. Excluded commands still see them, so `gh` and `git push` work.
- Cloud threads in a claude.ai project don't apply the repo's `.claude/settings.json`. A single-repository cloud session outside a project does, and needs `bubblewrap` and `socat` in its setup script (human step); without them it fails at startup.

Permission rules (`permissions`):

- `allow`: `pnpm check`, `pnpm format`, `pnpm test`, `pnpm lint`, `pnpm typecheck`, read-only git (`status`, `diff`, `log`, `show`), and exactly `git branch`, `git branch --show-current`, `git branch -a`, `git branch -r`.
- `ask`: Edit and Write on `.claude/**`, `.github/workflows/**`, `.mcp.json`, `AGENTS.md`, `CLAUDE.md`, `scripts/**`, `docs/github/**`, `packages/harness/**`; and `pnpm install*`, `pnpm test:e2e*`.
- `deny`: Read, Edit and Write on `.env` and `.env.*` anywhere; `gh pr merge`, `gh pr review --approve`, force-push, and a push that names `main` or `master` as the target.
- `disableBypassPermissionsMode: "disable"`: `--dangerously-skip-permissions` is refused.
- `.env.example` is blocked too: deny beats allow. A project that needs it narrows the deny rule in settings and in `checkGuardrails()`.

Worktrees:

- Each agent session works in its own worktree: `claude --worktree`, or a worktree under `.claude/worktrees/` (ignored by git, Prettier and ESLint).
- Run `pnpm install` first in a new worktree.

Credential scan:

- `credentials.test.ts` runs `scanCredentials()` over every tracked file. `checkMcpConfig()` uses the same `TOKEN_SHAPES`.
- A test fixture that needs a fake token puts `credential-scan: allow` on that line.

Secret scanning (maintainer only, once; agents only give the command):

```sh
gh api -X PATCH repos/sbush92/ai-bootstrap -f "security_and_analysis[secret_scanning][status]=enabled" -f "security_and_analysis[secret_scanning_push_protection][status]=enabled"
```

Known gaps:

- `gh pr review -a` (the short approve flag) is not denied.
- Pushes to `main` written as `refs/heads/main`, or with options after the refspec, are not denied. `merge-guard` still catches the forms it knows.
- A bare `git push` may not match `git push *`, so it may run sandboxed. Use `git push origin <branch>`.
- Excluded commands run repo or dependency code without the sandbox, with tokens visible and no network fence: `pnpm install` (lifecycle scripts), `pnpm test:e2e` (any `*.e2e.test.ts`), `gh`, `git push`/`fetch`/`pull`, `docker`.
- `ask` covers Edit and Write only. A Bash write (`sed -i AGENTS.md`) is not prompted; the sandbox still limits it to the repo.
- The CI reviewer runs with the sandbox off, so nothing fences its writes: its allowed `git diff`/`log`/`show` accept `--output=<path>`, and its Read tool can read `/proc/self/environ` (the tokens). Only same-repository PRs run it; PR text can still carry prompt injection.
- The credential scan ignores a token right after a letter, digit, `+`, `/`, `_` or `-`, so base64 hashes in `pnpm-lock.yaml` don't match. A token in a URL path (`https://ghp_…@github.com`) is missed; GitHub push protection (AC-10) is the backstop.

## Learning loop

Spec: `docs/specs/learning-loop.md`. Turns hand fixes into harness rules, once a week.

- **Collector:** `pnpm retro:collect --since YYYY-MM-DD [--repo owner/name]` runs `scripts/retro-collect.mjs`. Read-only, Node built-ins only. It reads merged PRs, their commits, check runs and comments through `gh api` and prints a Markdown table: agent and human commits, CI and red runs, review rounds, bot comments, and a `human fix` / `red CI` flag. Errors are one `retro-collect:` line and exit 1.
- **Weekly issue:** `.github/workflows/retro.yml` runs the collector Mondays at 15:00 UTC (and on `workflow_dispatch`) and opens a `Retro: week of <date>` issue labelled `retro`. It uses only `GITHUB_TOKEN`; no AI model runs in CI. Job timeout: 10 minutes (no agent runs there, so it is not in Limits).
- **Retro:** a human runs the `retro` skill in session. It reads the issue, asks which tasks were fixed or steered by hand, finds each root cause, writes `docs/retros/<YYYY>-W<ww>.md` and adds to the lessons log in `docs/retros/README.md`. Small fixes go in the retro's PR; behaviour changes go through `write-spec`.
- **Sandbox:** in a sandboxed session `GH_TOKEN` and `GITHUB_TOKEN` are hidden, so `pnpm retro:collect` may fail locally. Read the weekly issue instead, or run the collector where `gh` is signed in outside the sandbox.
- **Human setup, once:** create the label, then try the workflow:

  ```sh
  gh label create retro
  gh workflow run retro.yml
  ```
