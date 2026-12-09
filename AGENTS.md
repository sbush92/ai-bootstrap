# AGENTS.md

## Product

`ai-bootstrap` is a **template repository** for AI-led development. It holds no product. It holds the harness: the files, checks, agents and rules that let a coding agent plan, build, test and verify changes safely while a human keeps control of merging. Projects copy it and then add their own packages.

## Status

- **Exists:** this file, `CLAUDE.md`, the spec system (`docs/specs/`) and the harness plan (`docs/harness-plan.md`).
- **Planned:** everything else, one layer per PR, in the order in `docs/harness-plan.md`. Commands below marked *planned* do not work yet.

## Commands

```sh
pnpm install            # planned (fast-feedback): install deps; run first in a new worktree or after adding a package
pnpm check              # planned (fast-feedback): format → lint → typecheck → unit tests, stops at first failure
pnpm test:harness-e2e   # planned (fast-feedback): slow drills that break a throwaway package and run the real check
grep -rn "AC-3:" packages   # find the test that proves a criterion
```

## Architecture map

| Path | What it is |
| --- | --- |
| `AGENTS.md` | Project memory. Single source; `CLAUDE.md` only imports it. |
| `docs/specs/` | Specs. `README.md` has the workflow and the index; `_template.md` is the template. |
| `docs/harness-plan.md` | Layer plan and the product owner's harness decisions. |
| `docs/harness-bootstrap-prompt.md` | The original brief this harness follows. Reference only. |
| `packages/harness/` | *planned:* dev-only tests that check the harness config itself. |
| `.claude/` | *planned:* agents, skills, hooks and settings. |
| `.github/` | *planned:* CI, AI reviewer, PR template, CODEOWNERS. |

## Dependency rules

- `packages/harness` may read any file in the repo. No other package may import it.
- Product packages (added by projects that copy the template) never import harness code.

## Conventions

- Short sentences and lists. Concrete rules, not prose.
- Spec first: only implement specs with `status: approved`.
- Tests are named after criteria: `describe('<spec-slug>')`, `it('AC-n: …')`.
- Acceptance criteria are never renumbered.
- One layer or feature per PR. Unrelated fixes get their own PR.
- This repo uses **SHA-256 object IDs**. Use `actions/checkout` v7 or later. `gh pr update-branch` may fail.

## Definition of done

1. An approved spec exists and is linked from the PR.
2. Every acceptance criterion has a named `AC-n:` test, or a recorded live procedure.
3. `pnpm check` passes (once it exists). Its output is quoted in the PR.
4. Docs that the change affects are updated (`AGENTS.md`, spec index).
5. No secrets in the diff.
6. Skipped checks, manual steps and human setup are listed under **Risks** in the PR.

## Boundaries

- Never read, print or copy secrets (`.env`, `.env.*` except `.env.example`, tokens, keys).
- Never touch production systems or services.
- Never merge, approve PRs, enable auto-merge, force-push or push to `main`.
- No destructive git (`reset --hard` on shared work, branch deletion, history rewrites) without approval.
- Commit, push and open PRs only when the human asks.
- Never skip the pre-commit hook (`--no-verify`).

## Limits

Every cap on an agent run lives here. Change it here and where it is set, together.

| Limit | Value | Set in |
| --- | --- | --- |
| Review rounds with blocking findings before asking a human | 2 | this file (planned: subagents layer) |
| CI fix rounds before asking a human | 2 | planned: `open-pr` skill |
| Subagent `maxTurns` | planned | planned: `.claude/agents/*.md` |
| CI reviewer `--max-turns` | planned | planned: `.github/workflows/` |
| Stop-check blocks per stop | 1 | planned: `.claude/hooks/` |
| CI job timeout | 10–15 min | planned: `.github/workflows/` |

## Subagents

Planned (Layer 5).

## Skills

Planned (Layer 6).

## Hooks

Planned (Layer 7).

## Connected tools

Planned (Layer 8).

## Pull requests

Planned (Layer 9). Until then: a human merges every PR.

## Guardrails

Planned (Layer 10).

## Learning loop

Planned (Layer 11).
