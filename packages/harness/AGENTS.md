# packages/harness

Dev-only tests that check the harness configuration itself. Nothing imports this package.

## Commands

```sh
pnpm --filter @ai-bootstrap/harness test       # fast tests (also run by pnpm check)
pnpm test:e2e                                  # slow drills, from the repo root
```

## Map

| Path                        | What it is                                                                             |
| --------------------------- | -------------------------------------------------------------------------------------- |
| `src/repo.ts`               | `repoRoot`: absolute path of the repository root.                                      |
| `src/markdown.ts`           | Frontmatter, heading and table parsers for the docs tests.                             |
| `src/specs.ts`              | `checkSpecIndex()`: specs index matches spec files and statuses.                       |
| `src/packages.ts`           | Package checks: network guard loaded, one `cleanEnv`, no harness imports.              |
| `src/skills.ts`             | `checkSkills()`: skill frontmatter, sections, backticked repo paths exist.             |
| `src/mcp.ts`                | `checkMcpConfig()`: per-server read-only rules for `.mcp.json`.                        |
| `src/credentials.ts`        | `TOKEN_SHAPES` and `scanCredentials()`. `mcp.ts` takes its prefixes from here.         |
| `src/guardrails.ts`         | `checkGuardrails()`: sandbox and permission rules in `.claude/settings.json`.          |
| `src/sandbox.ts`            | `copyRepo()`: throwaway copy of the repo (no `.git`, linked `node_modules`).           |
| `test/*.test.ts`            | Fast tests. Run in `pnpm check`.                                                       |
| `test/*.e2e.test.ts`        | Slow drills. Run in `pnpm test:e2e` and CI.                                            |
| `test/hooks-helpers.ts`     | `runHook()` runs `.claude/hooks/run.sh` like Claude Code; fixture loaders.             |
| `test/fixtures/hooks/`      | Hand-written deny and allow cases for `secrets-guard` and `merge-guard`.               |
| `test/fixtures/mcp/`        | Hand-written good and bad `.mcp.json` configs; `cases.json` lists the bad ones.        |
| `test/fixtures/guardrails/` | Bad `.claude/settings.json` variants; `cases.json` lists them.                         |
| `test/fixtures/pr-loop/`    | PR bodies for `scripts/pr-spec-path.mjs`; `spec-lines.json` lists the cases.           |
| `test/fixtures/retro/`      | `--input` JSON for `scripts/retro-collect.mjs`; `README.md` lists the expected counts. |
| `vitest.config.ts`          | Fast config: excludes `*.e2e.test.ts`.                                                 |
| `vitest.e2e.config.ts`      | Drill config: long timeouts, one file at a time.                                       |

## Specs

- `docs/specs/harness-foundation.md` → `test/foundation.test.ts`
- `docs/specs/fast-feedback.md` → `test/ci.test.ts`, `test/check.e2e.test.ts`
- `docs/specs/subagents.md` → `test/agents.test.ts` (checker: `src/agents.ts`)
- `docs/specs/skills.md` → `test/skills.test.ts` (checker: `src/skills.ts`)
- `docs/specs/hooks.md` → `test/hooks-*.test.ts`, `test/hooks-*.e2e.test.ts` (hooks: `.claude/hooks/`)
- `docs/specs/mcp.md` → `test/mcp.test.ts`, `test/mcp-config.test.ts` (checker: `src/mcp.ts`)
- `docs/specs/pr-loop.md` → `test/pr-loop.test.ts`, `test/pr-spec-path.test.ts` (script: `scripts/pr-spec-path.mjs`)
- `docs/specs/guardrails.md` → `test/guardrails.test.ts`, `test/credentials.test.ts` (checkers: `src/guardrails.ts`, `src/credentials.ts`)
- `docs/specs/learning-loop.md` → `test/retro.test.ts`, `test/retro-collect.test.ts`, `test/retro-collect.e2e.test.ts` (script: `scripts/retro-collect.mjs`)
- `docs/specs/test-pyramid.md` → `test/testing-doc.test.ts`, `test/test-config.test.ts`, `test/ci.test.ts`

## Gotchas

- `tsconfig.json` has `allowJs` and `checkJs`, so the `.claude/hooks/*.mjs` that tests import are type-checked through their JSDoc.
- Vitest caches transformed modules in `node_modules/.vitest-cache`. A test written before the file it imports existed can keep failing with `Cannot find module '/…'` after the file is added; run `pnpm exec vitest --clearCache` in the package.
- Drills never break files in the real checkout. Use `copyRepo()`, and its `git()` for commits (it sets a throwaway identity and turns signing off).
- Every child process that runs git or repo scripts gets `cleanEnv()` from `@ai-bootstrap/test-utils`. Under `git commit`, git exports `GIT_INDEX_FILE` and friends; without the cleanup a temp repo acts on the real one.
- Fixture files in drills must already be Prettier-formatted, or the format step fails before the step under test.
- The drills' `tmp-x` package has no `node_modules`, so its `vitest.config.ts` loads the guard by relative path (`../test-utils/src/network-guard.ts`).
