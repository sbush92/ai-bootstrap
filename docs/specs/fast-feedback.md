---
status: approved
phase: harness
packages: [root, harness]
---

# fast-feedback: one check command

Covers harness Layer 3.

## Problem

Agents need one cheap way to check a change that works the same in the terminal, the pre-commit hook and CI.

## Scope

**In:**

- `pnpm check` at the root.
- Pinned toolchain: `.nvmrc` (Node 22) and the `packageManager` field (pnpm 10).
- Workspaces from `packages/*`, picked up with no root config change.
- `packages/harness`: a dev-only package for harness tests, with its own `AGENTS.md`.
- Pre-commit hook through `simple-git-hooks`.
- CI `check` job on PRs and on pushes to `main`.
- Tests for harness-foundation AC-1 to AC-7.

**Out:**

- Integration and e2e tiers, network guard, `cleanEnv()` → test-pyramid (Layer 4). The drills below get a local `cleanEnv()` that Layer 4 moves to a shared helper.
- AI reviewer, PR template, CODEOWNERS, ruleset → pr-loop (Layer 9).
- Claude Code hooks → hooks (Layer 7).

## Behaviour

- `pnpm check` runs `format:check` (Prettier), then `lint` (ESLint), then `typecheck` (`tsc -b`), then `test` (Vitest), across all workspaces. It stops at the first failure, exits non-zero, and the output names the failing file.
- Target: 60 s or less on a warm machine.
- `pnpm test:harness-e2e` runs the slow drills (AC-2 to AC-7) that create a throwaway package, break it and run the real check. It is not part of `pnpm check`.
- The pre-commit hook runs `pnpm check`.
- CI installs with `--frozen-lockfile`, reads Node from `.nvmrc`, and uses `actions/checkout` v7 or later (the repo uses SHA-256 object IDs).

## Acceptance criteria

- **AC-1:** Given a clean tree, when `pnpm check` runs, then it exits 0. — `packages/harness/test/check.e2e.test.ts`
- **AC-2:** Given a new `packages/tmp-x` with a format error, when `pnpm check` runs, then it exits non-zero, the output names the file, and lint, typecheck and test do not run. — `packages/harness/test/check.e2e.test.ts`
- **AC-3:** Given a lint error, the same, and typecheck and test do not run. — same file
- **AC-4:** Given a type error, the same, and test does not run. — same file
- **AC-5:** Given a failing test, then `pnpm check` exits non-zero and names the test file. — same file
- **AC-6:** Given a new package under `packages/`, when `pnpm check` runs, then it is checked with no root config edit. — same file
- **AC-7:** Given a staged file that fails the check, when `git commit` runs, then the commit is blocked and HEAD is unchanged. — same file
- **AC-8:** Given `.github/workflows/ci.yml`, when parsed, then the `check` job runs on `pull_request` and on `push` to `main`, uses `actions/checkout` v7 or later, reads `node-version-file: .nvmrc`, installs with `--frozen-lockfile`, and has `timeout-minutes` of 15 or less. — `packages/harness/test/ci.test.ts`
- **AC-9 (live procedure):** After merge, a human runs `gh run list --workflow ci.yml --branch main --limit 1` and sees `completed success`. The run URL and the `check` step's duration are recorded below.

## Open questions

None open.

## Decisions

- 2026-12-09: Formatter is Prettier (default accepted).
- 2026-12-09: Git hook tool is `simple-git-hooks` (default accepted).
- 2026-12-09: The slow drills live in `pnpm test:harness-e2e`, outside `pnpm check` (default accepted). They run in CI.

## Dependencies

- harness-foundation merged.

## Live procedure results

Pending.
