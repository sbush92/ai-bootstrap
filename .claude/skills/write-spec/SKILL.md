---
name: write-spec
description: Drafts a spec from the template and gets a human to approve it. Use when a human asks for a feature, fix or harness layer that has no approved spec in docs/specs/.
---

# write-spec

Every change starts as a spec. You draft it; a human approves it. Nothing is built until the spec says `status: approved`.

## Read first

- `docs/specs/README.md`: workflow, acceptance criteria rules, status values, the index.
- `docs/specs/_template.md`: the sections every spec has.
- `AGENTS.md`: Conventions, Definition of done, Boundaries.
- `docs/harness-plan.md` when the spec is a harness layer: the layer row and the product owner's decisions.
- `docs/testing.md`: test tiers, so each criterion names a test file at the lowest tier that proves it.
- Two or three existing specs in `docs/specs/`, for tone and size.

## Steps

1. Check that no spec already covers the request: read the index in `docs/specs/README.md`. If one exists and is `draft`, continue it. If it is `approved` or `implemented`, ask the human whether to change it or write a new one.
2. Pick a kebab-case slug. It becomes the file name and the test `describe('<slug>')`.
3. Copy the template:

   ```sh
   cp docs/specs/_template.md docs/specs/<slug>.md
   ```

4. Fill in the frontmatter: `status: draft`, the phase, and the packages it touches.
5. Write **Problem** (two or three sentences, for whom), **Scope** (In, and Out with where each item goes instead) and **Behaviour** (inputs, outputs, errors, seen from outside).
6. Write the **Acceptance criteria**:
   - number them AC-1, AC-2, …; never renumber;
   - each is Given / When / Then with an observable value (exit code, output line, file);
   - cover failure paths, not only the happy path;
   - each names the test file that proves it;
   - a criterion only a human or a live system can check is a **live procedure**: give the exact commands and the expected output.
7. Write **Open questions**, each with a default that applies if nobody answers. Write **Dependencies**.
8. Add a row to the index in `docs/specs/README.md` with status `draft`.
9. Run `pnpm format`, then `pnpm check`. The spec index test fails if the row and the file disagree.
10. Ask the human to approve. Show:
    - the spec path and a one-paragraph summary;
    - each open question with its options and your recommended default;
    - any human-only step the spec needs (a secret, a label, a repository setting), with the exact commands the human will run.
11. When the human approves, set `status: approved`, write their answers under **Decisions** with today's date (YYYY-MM-DD), update the index row, and run `pnpm check` again.
12. If the human asks for changes, edit the spec, keep it `draft`, and ask again.

## Never

- Never set `status: approved` without the human's explicit approval in this conversation.
- Never write tests or code for the spec. That is `implement-spec`, after approval.
- Never renumber or delete an acceptance criterion. Strike a dropped one through.
- Never put secrets, tokens or real credentials in a spec, not even as examples.
- Never leave an open question without a default.

## Stop and report if

- The request contradicts `AGENTS.md`, `docs/harness-plan.md` or another approved spec. Name both and ask which wins.
- A criterion cannot be proved by any test tier and cannot be written as a live procedure.
- The request is really two changes. Propose two specs.
- `pnpm check` fails for a reason unrelated to the spec.

## Report

Tell the human, in this order:

- the spec path and its status (`draft`, waiting for approval; or `approved` with the decision date);
- the acceptance criteria, one line each;
- the open questions, each with options and the recommended default;
- human-only steps, each with the exact commands to run;
- the last line of `pnpm check`.
