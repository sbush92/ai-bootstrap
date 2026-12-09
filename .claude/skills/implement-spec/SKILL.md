---
name: implement-spec
description: Builds an approved spec by running the four subagents in order, with a human approving the plan. Use when a spec in docs/specs/ has status approved and the human asks to build it.
---

# implement-spec

You are the main session. You run the subagents in `.claude/agents/` one after another, pass each the right inputs, and check their claims yourself. Subagents never start subagents.

## Read first

- The spec. Its frontmatter must say `status: approved`.
- `AGENTS.md`: Subagents, Limits, Definition of done, Boundaries.
- `docs/specs/subagents.md`: what each agent gets and returns.
- The agent files: `.claude/agents/planner.md`, `.claude/agents/test-writer.md`, `.claude/agents/implementer.md`, `.claude/agents/reviewer.md`.

## Steps

1. Check the spec says `status: approved`. Fetch the base ref, so the reviewer diffs against current main:

   ```sh
   git fetch origin main
   ```

2. Run `planner` with the spec path. It returns a plan with an AC → test map, the files in order, and questions.
3. Show the plan to the human, with each question, its options and your recommended default. **Wait for the human to approve the plan.** Save the approved plan and the answers to a file in the scratchpad, so later agents read it instead of a retelling.
4. Run `test-writer` with the spec path and the approved plan. It writes failing `AC-n:` tests and shows why each fails.
5. Re-run the new tests yourself and confirm they fail for the reason the report gives (a missing module or a missing file, not a typo in the test).
6. Run `implementer` with the spec path, the approved plan and the test report. It changes source and docs until `pnpm check` passes. It never edits tests, fixtures or criteria.
7. Run `reviewer` with **only** the spec path and the base ref (for example `docs/specs/<slug>.md` and origin/main). Never pass it a summary, the plan, the test report or your reasoning.
8. Blocking findings about code or docs go back to `implementer`; test gaps go to `test-writer`. Then run `reviewer` again, again with only the spec path and the base ref. After 2 review rounds that still have blocking findings, stop and ask the human.
9. When an agent hits its maxTurns (see Limits in `AGENTS.md`), its output is partial. Tell the human what is done and ask before going on.
10. Verify it yourself. A report is a claim, not proof:

    ```sh
    pnpm check
    git status
    git diff
    ```

    Read the whole diff. Check that no test was edited after the test-writer's run, every criterion has its `AC-n:` test (`grep -rn "AC-n:" packages`), and the docs the change affects are updated.

11. If the spec has a live-procedure criterion, note it for the human: it is run and recorded after merge.
12. Ask the human whether to commit and open a PR. If yes, use `open-pr`.

## Never

- Never start on a spec that is not `approved`, or before the human approves the plan.
- Never give `reviewer` anything but the spec path and the base ref.
- Never run more than 2 review rounds with blocking findings without asking the human.
- Never edit tests yourself to make them pass, and never let `implementer` do it.
- Never tell the human the work is done before you ran `pnpm check` and read the diff.
- Never commit or push here. That is `open-pr`, when the human asks.

## Stop and report if

- The spec is not `approved`, or the human rejects the plan.
- `test-writer` or `implementer` reports a test that looks wrong. Show the test and the criterion to the human.
- A change is needed outside the plan's files or the spec's scope.
- Blocking findings remain after 2 review rounds.
- An agent stops at its turn limit.
- `pnpm check` fails for a reason unrelated to the change.

## Report

Tell the human:

- the spec path, and the plan's approval;
- the tests written and that they failed first, with the reason;
- the files changed;
- each review round and its blocking findings, and how they were fixed;
- the last line of `pnpm check`, from your own run;
- open items: live procedures after merge, human setup, partial agent runs.
