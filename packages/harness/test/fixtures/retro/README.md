# Retro fixtures

Hand-written `--input` files for `scripts/retro-collect.mjs`. Written on 2026-12-11 for `docs/specs/learning-loop.md` (AC-1 to AC-6). Nothing here was fetched from GitHub or copied from a real PR. The SHAs are 64-hex values (this repo uses SHA-256 object IDs), made up for the fixtures.

| Path                        | What it is                                                                       | Criteria         |
| --------------------------- | -------------------------------------------------------------------------------- | ---------------- |
| `week.json`                 | Three PRs merged since 2026-12-07, plus one closed unmerged and one merged older | AC-1, AC-3, AC-4 |
| `shared-branch.json`        | Two PRs on one branch name, different SHAs; one SHA has a re-run check           | AC-2             |
| `empty-week.json`           | One PR, merged 2026-12-05, before the window                                     | AC-5             |
| `template-placeholder.json` | One PR whose body still has the PR template's `Reviewer (in session)` comment    | AC-4             |
| `not-json.txt`              | Plain text, for the invalid-JSON error                                           | AC-6             |

## Shape of the JSON files

It mirrors the REST responses `gh api` returns, keyed the way the collector fetches them:

```json
{
  "pulls": [
    {
      "number": 1,
      "title": "…",
      "body": "…",
      "merged_at": "2026-12-07T16:00:00Z",
      "head": { "ref": "branch" }
    }
  ],
  "commits": { "1": [{ "sha": "<64 hex>", "commit": { "message": "…" } }] },
  "checkRuns": { "<64 hex>": [{ "name": "check", "conclusion": "success" }] },
  "comments": { "1": [{ "user": { "login": "github-actions[bot]" } }] }
}
```

## What `week.json` implies (since 2026-12-07)

| PR   | Agent commits | Human commits | CI runs | Red runs | Review rounds | Bot comments | Flag                |
| ---- | ------------- | ------------- | ------- | -------- | ------------- | ------------ | ------------------- |
| #101 | 2             | 0             | 3       | 0        | 2             | 0            | (none)              |
| #102 | 1             | 1             | 3       | 2        | 1             | 0            | `human fix, red CI` |
| #103 | 1             | 1             | 2       | 0        | ?             | 1            | (none)              |

- #101: one agent commit marked by `Co-Authored-By: Claude …`, one by `Claude-Session:`. A `skipped` check run counts as a run, not a red run.
- #102: an agent commit, then a human commit. Its first commit has a `failure` and a `cancelled` run.
- #103: a human commit (its subject mentions Claude Code but has no trailer), then an agent commit. A human commit before the first agent commit is not a hand fix. No `Reviewer (in session)` line. One `[bot]` comment and one human comment.
- #100 (`merged_at: null`) and #99 (merged 2026-12-04) are not in the output. Totals: 3 PRs, 4 agent commits, 2 human commits, 8 CI runs, 2 red runs, 1 bot comments, 1 flagged.

## What `shared-branch.json` implies

- #110 and #111 share the head branch `claude/project-thread-alfdcq`.
- #110: one commit, whose `check` failed and was re-run green: 2 CI runs, 1 red.
- #111: two commits, with 2 and 1 check runs (one `timed_out`): 3 CI runs, 1 red.
- Matching by branch name would give both PRs 5 runs.
