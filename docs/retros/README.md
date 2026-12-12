# Retros

The learning loop turns the harness's own mistakes into better rules. Spec: `docs/specs/learning-loop.md`.

## How retros work

1. Every Monday at 15:00 UTC, `.github/workflows/retro.yml` runs `scripts/retro-collect.mjs` over the PRs merged in the last 7 days and opens a `Retro: week of <date>` issue labelled `retro`. No AI model runs in CI.
2. The maintainer runs the `retro` skill in a session. It reads the issue, asks which tasks the human fixed or steered by hand, and finds the root cause of each.
3. The skill writes `docs/retros/<YYYY>-W<ww>.md` from `_template.md` (ISO week number).
4. Small fixes (an `AGENTS.md` line, a skill step) go in the retro's own PR. Behaviour changes and new tests go through `write-spec`.
5. Each lesson gets a row in the lessons log below, with where it was encoded and a link.

To get the data by hand, where `gh` is signed in outside the sandbox:

```sh
pnpm retro:collect --since YYYY-MM-DD
```

## Lessons log

Newest first. Encoded in: the file, skill, test or spec that now carries the lesson.

| Date | Lesson | Encoded in | Link |
| ---- | ------ | ---------- | ---- |
