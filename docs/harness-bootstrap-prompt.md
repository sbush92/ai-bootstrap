# Prompt: build an AI-led development harness for this repository

You are setting up an **AI-led development harness** in this repository. A harness is the set of files, checks, agents and rules that lets an AI coding agent plan, build, test and verify changes safely. The goal is to make the repository the agent's whole world: everything the agent needs lives in the repo and runs with one command, and a human stays in control of the one irreversible step (merging).

This prompt describes a harness that was built and tested in another repository (a TypeScript monorepo using Claude Code and GitHub). **Don't copy it file for file.** Learn what each layer is for, then design each layer for this repository's language, tools, size and risks. Where this prompt names a tool (pnpm, Vitest, ESLint, husky, Drizzle), use this repository's equivalent.

---

## 0. How to work

These rules apply to every step below.

1. **Discover before you build.** Read the repository first: README, build files, CI, tests, existing agent files (`CLAUDE.md`, `AGENTS.md`, `.claude/`, `.cursor/`, `.github/`). Write down the stack, the commands that already exist, how long they take, and what is missing.
2. **Pair with the human.** Build the harness one layer at a time. For each layer:
   - write a short spec;
   - ask the human to approve it, with concrete options and a recommended default;
   - write failing tests, implement until they pass, then review.
   Don't build the next layer until the current one is approved and merged.
3. **Ask, don't guess, when a decision changes scope or safety.** Examples: who reviews PRs, which hosts the sandbox may reach, whether CI may run an AI reviewer, what counts as a production credential. Offer 2–4 options with a recommended default.
4. **Never do the human's irreversible steps.** Agents never:
   - merge, approve PRs or enable auto-merge;
   - force-push or push to the default branch;
   - add the label that marks a database migration as reviewed;
   - read or print secrets.
   Commit, push and open PRs only when the human asks.
5. **Report honestly.** For each step, say what you ran and what the result was. Name skipped checks and anything a human must do by hand: create a label, add a secret, change a ruleset, install a package. Put those under "Risks" in the PR.
6. **Keep changes small.** One layer per PR. Leave unrelated fixes for their own PR.

---

## 1. The layers to build

Build them roughly in this order. Each layer below lists its **purpose**, **what to build** and the **lessons learned** the first time round. Turn the lessons into rules or tests from the start.

### Layer 1: Project memory (`AGENTS.md`)

**Purpose:** every agent session starts with the same context.

**Build:**
- A short root `AGENTS.md`. If the tool reads `CLAUDE.md`, make `CLAUDE.md` a one-line `@AGENTS.md` import, so there is a single source. It contains:
  - a one-paragraph description of the product;
  - a **Status** line saying what exists and what doesn't, with planned commands marked "planned";
  - **Commands:** every command an agent needs, one per line with a comment;
  - an **Architecture map** and **dependency rules** (what may import what);
  - **Conventions**;
  - **Definition of done**: a numbered checklist (spec, tests, check passes, migration reviewed, no secrets, risks reported);
  - **Boundaries:** never read secrets, never touch production, no destructive git without approval, don't push or open PRs unless asked;
  - sections for the later layers (Subagents, Limits, Guardrails, Hooks, Skills, Learning loop, Connected tools, Pull requests), filled in as each layer lands.
- One `AGENTS.md` per package or module, with its own commands, map, gotchas and specs.
- Use short sentences and lists. Agents follow concrete rules better than prose.

**Lesson:** keep a single "Limits" table that lists every cap on an agent run (subagent turns, CI turns, review rounds, fix rounds, job timeouts) and where each one is set. Scattered limits drift apart.

### Layer 2: Specs first (`docs/specs/`)

**Purpose:** agents work best from spec to tests to code. Acceptance criteria become tests.

**Build:**
- `docs/specs/README.md`, containing:
  - the workflow (copy the template, draft, human approves, failing tests, implement, mark implemented);
  - rules for acceptance criteria:
    - number them `AC-1`, `AC-2` and never renumber them;
    - write each as Given / When / Then with an observable value;
    - cover failure paths;
  - a status table (`draft`, `approved`, `implemented`, `superseded`);
  - an **index table** listing every spec with phase, packages and status.
- `docs/specs/_template.md`, with frontmatter (`status`, `phase`, `packages`) and these sections:
  - Problem;
  - Scope In and Out, where each Out item says where it goes instead;
  - Behaviour;
  - Acceptance criteria, naming each criterion's test file;
  - Open questions, each with a default answer;
  - Decisions;
  - Dependencies.
- Name each test after its criterion, such as `it('AC-3: …')`, inside a `describe('<spec-slug>')`, so `grep "AC-3:"` finds the proof.
- **Only implement `approved` specs.** Every harness layer below also gets its own spec.

**Lessons:**
- A criterion that only a human can check (a live CI run, a GitHub setting) is a "live procedure". The spec gives the exact commands to run and the expected output. After merge, the agent records the results in the spec and the index shows it as "approved (AC-n pending after merge)" until they're in.
- Record each product-owner decision in the spec's Decisions section, with the date.

### Layer 3: Fast feedback (one check command)

**Purpose:** the agent loop only works if checking a change is cheap and the same everywhere.

**Build:**
- **One command** (for example `pnpm check`, `make check` or `just check`) that runs formatting, lint, typecheck and unit tests, cheapest first, and stops at the first failure. Target: about a minute on a warm machine.
- New modules or packages are picked up automatically, with no root config change.
- A **pre-commit hook** that runs the check. Tell agents never to skip it with `--no-verify`.
- **CI** runs the same command on every PR and on pushes to the default branch:
  - with a frozen lockfile;
  - with the language version pinned in the repo (`.nvmrc`, `.python-version`, `rust-toolchain`).
- Pin the toolchain versions.

**Verify with a throwaway module, one failure at a time.** For each of format, lint, typecheck and test: break that one step, run the check, confirm it exits non-zero and names the file, then delete the module. Also confirm that a commit with a broken file staged is blocked. Record the results, timings included, in the spec.

**Lessons:**
- Make sure the check's toolchain can be found by the pre-commit hook and by any shell the agent's sandbox starts. Hooks get a bare PATH without your shell profile.
  - For version managers (fnm, nvm, pyenv, asdf): link the active `node` and package manager into a directory already on PATH, such as `~/.local/bin`, or have the hook launcher find them.
  - Otherwise the hook fails with "command not found", and the human ends up running every commit.
- If the package manager checks that installed dependencies match the workspace before running scripts, a new package needs an install first. Write that into `AGENTS.md`.

### Layer 4: Test pyramid

**Purpose:** agents check their work at the lowest level that proves it, and never touch live sites or services.

**Build:**
- Tiers, each with a filename convention, a command and the place it runs:

  | Tier | Command | Runs in |
  | --- | --- | --- |
  | unit | the check command | pre-commit, CI |
  | fixture (saved inputs, no network) | the check command | pre-commit, CI |
  | integration (local database or queue in Docker) | separate command, for example `test:int` | CI |
  | end-to-end (browser) | separate command | CI |

  Document the tiers in `docs/testing.md` with a "pick the lowest tier that proves the criterion" rule.
- A **network guard** in unit tests: any request to a non-local host fails the test.
- A **fixture format and loader**, if the product processes external inputs (pages, files, API responses), plus an integrity test that runs in the check. Seed it with a few hand-written fixtures.
- Local services in `docker compose`, with non-default host ports so they don't clash.

**Lesson:** tests that spawn git or repo scripts must clear inherited environment variables (`GIT_*`, and CI event variables such as `GITHUB_EVENT_NAME`, `GITHUB_EVENT_PATH` and `GITHUB_OUTPUT`). Git exports `GIT_DIR` and `GIT_INDEX_FILE` to hooks, and always does so in linked worktrees. Without the cleanup, tests' temporary repos act on the real repository and fail only under `git commit`. Write one shared `cleanEnv()` helper and use it everywhere.

### Layer 5: Subagents (`.claude/agents/`)

**Purpose:** split the work so each step has a narrow job. A reviewer that doesn't see the author's reasoning catches more.

**Build four agents.** Each has frontmatter for `name`, `description`, `tools`, `model` and `maxTurns`, and a body with Inputs, Steps, Never, Stop-and-report-if and a Report format.

| Agent | Access | Job |
| --- | --- | --- |
| `planner` | read-only | Gets the approved spec path. Returns a plan with files, order, risks and an **AC → test map**. In the first phase, a human approves the plan. |
| `test-writer` | edits only test and fixture files | Writes failing `AC-n:` tests and shows that they fail. |
| `implementer` | edits source | Makes the tests pass until the check command is green. **Never edits tests, fixtures or acceptance criteria.** Stops and reports a test it believes is wrong. |
| `reviewer` | read-only | Gets **only** the spec path and the base ref, never a summary, the plan or the author's reasoning. Reads the diff itself. Reports blocking, should-fix and nit findings, plus an AC → proving-test table, with MISSING where a criterion has no test. |

**Rules for the main session:**
- Run the agents in order. Subagents never start other subagents.
- Send blocking findings back to the implementer, or to the test-writer for test gaps.
- **After 2 review rounds that still have blocking findings, stop and ask a human.**
- When an agent hits `maxTurns`, treat its output as partial: report and ask before going on.
- Verify agent reports yourself, for example by running the check. A report is a claim, not proof.

**Add a harness test** that parses every agent file and checks its frontmatter, tools, read-only status and turn caps. Config files drift; tests stop the drift.

### Layer 6: Skills (`.claude/skills/<name>/SKILL.md`)

**Purpose:** turn recurring work into one reliable procedure.

**Build:**
- One skill per repeatable task, each with a `description` that says when to use it. Good first skills:
  - `write-spec`: a draft spec from the template; a human approves it.
  - `open-pr`:
    1. Branch and commit.
    2. Write the PR body from the template.
    3. Watch CI.
    4. Fix failures, at most 2 rounds, then ask a human.
    5. Read the AI reviewer's comment and fix blocking findings only.
    6. Hand the merge to a human.
  - `add-migration`, if the project has a database: a generated migration, flagged for human review.
  - `retro`: see Layer 11.
  - One skill per domain-specific recurring task, such as adding a parser or an endpoint.
- Each skill has Read first, Steps, Never, Stop-and-report-if and Report sections.
- Add a harness test that checks every skill has the required sections and that the files it names exist.

**Lessons:**
- Skills should tell the agent to give the human the **exact commands** for any step only a human can do.
- Skills should list required human setup (secrets, labels, settings) under the PR's Risks section.

### Layer 7: Hooks (`.claude/settings.json` plus `.claude/hooks/`)

**Purpose:** enforce rules the agent might forget, at the moment it acts.

**Build:**

| When | Hook | Behaviour |
| --- | --- | --- |
| Before Read, Edit, Write, Grep and Bash | **secrets guard** | Denies access to `.env` and `.env.*` files, except `.env.example`. Covers paths, Grep globs, and Bash commands that name a secrets file directly, through quoting, through brace expansion, or through dot-file globs that could match one. Fails closed: any internal error blocks the call. |
| Before Bash | **merge guard** | Denies `gh pr merge`, auto-merge, `gh pr review --approve`, merge API calls, pushes to the default branch, force-pushes, and adding the migration-reviewed label. Give each kind of denial its own message, and allow read-only commands such as listing labels. |
| After Edit and Write | **after-edit** | Formats the file, then typechecks its package. Returns errors as `file:line` with the error code, so the agent fixes them right away. |
| On Stop | **stop-check** | If the tree has uncommitted changes, runs the check command. Blocks the stop **once** on failure, then allows it with a warning, so it can't loop forever. |

- Run every hook through one **launcher script**. Hooks start in a bare `/bin/sh` without the user's profile, so the launcher must find the right language runtime itself, through the version manager and the pinned version. If the launcher can't find the runtime, the fail-closed secrets guard blocks *every* tool. Document the unlock command (for example, renaming `settings.json`).
- Write a large hooks test suite with fixtures for every deny and allow case, including false positives. Every false positive you find (`jq '.field[]'`, `--template '{{.x}}'`) becomes an allow test.
- Hooks prevent accidents. They are not a security boundary. Say so in the spec.

### Layer 8: Connected tools (MCP, `.mcp.json`)

**Purpose:** the agent checks facts instead of guessing.

**Build:** read-only servers only.
- **GitHub:** issues, PRs and CI runs. Use a fine-grained, read-only token scoped to this repository, set in the user's own shell and never in a file. Set a read-only header and limit the toolsets. Writes stay with the `gh` CLI, only when asked.
- **Database:** connect as a SELECT-only role, in restricted mode, local database only. Add an idempotent script that creates the role.
- **Browser** (Playwright or similar): headless, a throwaway profile, local origins only.
- **Error tracking** (Sentry or similar): defer until the apps send errors.

Add a harness test that parses `.mcp.json` and checks each server's read-only settings.

**Lesson:** tell humans to load tokens with `read -rs TOKEN && export TOKEN`, never in `~/.bashrc` or shell history.

### Layer 9: Pull-request loop

**Purpose:** agents do the work, CI and an AI reviewer check it, and a human merges.

**Build:**
- `.github/pull_request_template.md` with these sections:
  - What changed and why;
  - **Spec**, with a `Spec: docs/specs/<slug>.md` line that the reviewer workflow reads;
  - Acceptance criteria table;
  - Commands run, with their results;
  - Migrations;
  - Risks;
  - Reviewer checklist for the human: signed commits, no secrets, migration SQL read before labelling, docs updated;
  - a footer saying a human merges.
- CI jobs: `check`, plus `integration` and `e2e` if those tiers exist.
- An **AI reviewer workflow**, for example `anthropics/claude-code-action`, that:
  - runs on PR opened and synchronize events, and skips drafts and forks;
  - reads the spec path from the PR body and validates it against a strict pattern (the PR body is untrusted text);
  - loads the reviewer agent's instructions;
  - posts **one** review comment;
  - has `--max-turns` set, a job timeout, and a tool allowlist limited to read, grep, `git diff`/`log`/`show`, `gh pr diff` and `gh pr comment`.
- A **CODEOWNERS** file, so GitHub requests reviews from the maintainers automatically. GitHub never requests the PR's author. Decide with the human whether owner review is *required* or only *requested*.
- Branch protection or a ruleset on the default branch:
  - required status checks;
  - required signed commits, if wanted;
  - no force-push or deletion.

**Lessons:**
- **Merge only after every check has finished.** Merging during a run, or past a red check, puts what it would have caught on `main`.
- When a required check fails for an infrastructure reason (a missing secret, a broken step), fix that first, in its own PR. A check that is red by default stops being trusted.
- The AI reviewer action loads `.claude/` and `AGENTS.md` from the **base branch**, so a change to them reaches CI only after it merges. Its comments may mention working-tree "changes" that are only the base version: check against the committed diff.
- If a Claude step in CI does nothing, run it once with full output turned on before guessing at the cause.
- Hosted CI runners usually can't start the agent's local sandbox (for example, bubblewrap needs unprivileged user namespaces). Turn the sandbox off **in CI only**, with a settings flag on the command line, and say why in the guardrails spec. An action's `settings` input may rank below project settings, so check which one actually wins.
- If the repo uses SHA-256 object IDs, `actions/checkout` must be v7 or later, and some `gh` commands, such as `gh pr update-branch`, may fail on it.
- Commit signing: if the ruleset requires signed commits, set up signing once (an SSH signing key added on GitHub **as a signing key**, not only as an authentication key) and verify it on a test PR. Don't let anyone get used to an admin bypass.

### Layer 10: Guardrails

**Purpose:** limit the cost of a bad run.

**Build:**
- **Sandbox** for the agent's shell commands, for example Claude Code's `sandbox` settings with bubblewrap on Linux. It must **fail closed**, so a session won't start without it.
  - Writes are allowed only in the repo and the temp directory.
  - Network access is limited to an allowlist: the package registry and GitHub hosts. Any other host prompts a human.
  - **Excluded commands** that must run outside the sandbox go in a short, explicit list: docker, `git push`/`fetch`/`pull`, dependency install, integration and e2e tests, database migrate, dev server. They still go through permissions and hooks.
- **Permission rules:**
  - `allow`: routine read and check commands.
  - `ask`: edits to settings, hooks, agents, CI workflows and migrations.
  - `deny`: secrets files, the merge command, and any destructive database push command.
  - Turn bypass-permissions mode off.
- **Hide credential variables** (API tokens, OAuth tokens) from sandboxed commands.
- A **harness test that scans tracked files for credential shapes.** Keep GitHub secret scanning and push protection on.
- **Iteration caps:**
  - subagent `maxTurns`;
  - CI reviewer `--max-turns`;
  - 2 review rounds;
  - 2 CI fix rounds;
  - the stop-check blocks only once;
  - CI job timeouts of 10–15 minutes.
- **Migration review** (if there is a database): a required CI check fails any PR that changes migrations unless a human added a `migration-reviewed` label after reading the SQL. It also fails if an existing migration was edited or deleted. A push that adds or changes a migration after labelling removes the label. Agents never add the label: the merge guard denies it.
- Document the sandbox's side effects in `AGENTS.md`. Typical ones:
  - `.git/config` and `.claude/` are read-only to shell commands. Create branches with `git switch --no-track -c <branch> origin/main`, and push with `git push origin <branch>` (no `-u`).
  - `git stash`, rebase, and switching to a branch whose `.claude/` differs fail halfway. Recover with `git reset -q` and `git restore .`. Park work by copying it to the temp directory.
  - Stage named files and commit with `git commit -F <file>`. Never use `git commit -a`, because it sets `GIT_INDEX_FILE`.
  - Merging a default-branch change to `.claude/hooks` or `.claude/skills` must be done by the human from their own shell.

**Lesson: one git worktree per agent session.** Parallel sessions in one checkout share uncommitted files and the current branch, so one session's branch switch or commit can carry another session's work. Have each session work in its own worktree (`claude --worktree`, or a worktree under `.claude/worktrees/`). If worktrees live **inside** the repo:
- add them to `.gitignore`;
- add them to the formatter's and linter's ignore lists. Otherwise the main checkout's linter scans full repo copies and fails, for example with typescript-eslint's "multiple candidate TSConfigRootDirs".

A new worktree needs a dependency install first.

### Layer 11: Learning loop

**Purpose:** the harness improves from its own mistakes as the project grows.

**Build:**
- A read-only **collector script**, for example `retro:collect --since YYYY-MM-DD`. Through `gh`, it summarizes the week's merged PRs:
  - commits by humans versus the agent;
  - CI runs counted per PR commit (not per branch name, which double-counts);
  - red runs;
  - review rounds;
  - review comments from the bot.
  It flags PRs that needed a human fix. It must exit non-zero when it fails, including when run through the package manager.
- A **weekly workflow** (for example Mondays) that runs the collector and opens a "Retro: week of <date>" issue. No AI model runs there. Use the smallest permissions: contents read, issues write, pull-requests read, actions read.
- A `retro` skill. A human runs it, reading the issue. The skill:
  1. collects the data;
  2. **asks the human which tasks they fixed or steered by hand**, because nothing else records hook lockouts, rejected plans or chat corrections;
  3. finds the **root cause** of each (the missing rule, skill step or test, not just the symptom);
  4. writes `docs/retros/<YYYY>-W<ww>.md` from a template;
  5. makes small fixes (an `AGENTS.md` line, a skill step) in the retro's own PR, and sends behaviour changes and new tests through `write-spec`;
  6. adds each lesson to a **lessons log** table in `docs/retros/README.md`, with date, lesson, where it was encoded, and a link.
- **A retro never:**
  - edits a test to make it pass;
  - weakens a guardrail without the human agreeing;
  - edits an approved spec's acceptance criteria.

---

## 2. The workflow, once the harness exists

For each feature:

1. `write-spec`: a draft. A human approves it.
2. `planner`: a plan. In the early phase, a human approves the plan too.
3. `test-writer`: failing `AC-n:` tests.
4. `implementer`: code until the check command passes.
5. `reviewer`: gets the spec path and base ref only. Fix blocking findings, at most 2 rounds, then ask a human.
6. Verify the result yourself: run the check, and read the diff.
7. When the human asks, `open-pr`: CI and the AI reviewer run, and a human merges.
8. Mark the spec `implemented`, recording any live-procedure results after merge.

**Autonomy ladder.** Each step is earned by the step before it working:
1. **Pair:** the human approves each step while the harness is built.
2. **Plan, then build:** the human approves the plan, and the agent implements it with tests.
3. **Issue to PR:** the agent takes labelled issues and opens PRs.
4. **Scheduled agents:** nightly dependency updates, flaky-test triage and self-healing fixes, each still proposed as a PR.

**Exit gate for the harness phase:** an agent opens a PR that passes CI and the AI review with no human edits.

---

## 3. Harness tests

Keep a dev-only harness package or test folder whose tests check the harness configuration itself, all inside the normal check command:
- agent frontmatter and turn caps;
- skill sections and that the paths they reference exist;
- hook registrations, plus a test that each hook command runs from a bare `/bin/sh` without the user profile;
- deny and allow fixtures for the hooks;
- MCP server settings;
- sandbox and permission settings;
- workflow pins and settings (action versions, `--max-turns`, timeouts, triggers, no `show_full_output`);
- the PR template's sections;
- CODEOWNERS;
- the credential-shape scan;
- dependency rules between modules.

These tests are what stop the harness drifting as agents edit it.

---

## 4. What to produce first

Before writing any harness file, reply with:

1. **Discovery summary:**
   - stack, package manager, language version;
   - existing commands and how long they take;
   - existing CI, tests, agent configuration and branch protection;
   - number of maintainers;
   - whether there is a database or migrations;
   - what touches external services.
2. **A layer-by-layer plan for this repository.** For each of the 11 layers, say what you'll build, what you'll adapt or skip and why, and the tools you'll use.
3. **Questions for the human**, each with options and a recommended default. Examples:
   - Which AI reviewer runs in CI, and with which secret?
   - Who are the code owners, and is their review required or only requested?
   - Must commits be signed?
   - Which network hosts may the sandbox reach?
   - Which commands must run outside the sandbox?
   - Is there a migration-review rule?
   - Who runs the weekly retro?
4. **The first spec to approve:** usually `fast-feedback`, the one check command.

Then wait for the human's approval before you build anything.
