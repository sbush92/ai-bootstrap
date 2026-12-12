import { spawnSync } from "node:child_process";
import { join } from "node:path";
import { cleanEnv } from "@ai-bootstrap/test-utils";
import { describe, expect, it } from "vitest";
import { repoRoot } from "../src/repo.js";

const fixturesDir = join(import.meta.dirname, "fixtures/retro");
const fixture = (name: string) => join(fixturesDir, name);

const SINCE = "2026-12-07";
const HEADING = /^## Retro data: 2026-12-07 to \d{4}-\d{2}-\d{2}$/m;
const COLUMNS = [
  "PR",
  "Title",
  "Agent commits",
  "Human commits",
  "CI runs",
  "Red runs",
  "Review rounds",
  "Bot comments",
  "Flag",
];
/** What "no flag" may look like in the Flag cell. */
const NO_FLAG = ["", "-", "—"];

/** Runs the collector from the repo root, the way `pnpm retro:collect` does. */
const collect = (args: string[]) =>
  spawnSync(process.execPath, ["scripts/retro-collect.mjs", ...args], {
    cwd: repoRoot,
    env: cleanEnv(),
    encoding: "utf8",
  });

const detail = (r: ReturnType<typeof collect>) =>
  `status: ${r.status}\nstdout: ${JSON.stringify(r.stdout)}\nstderr: ${JSON.stringify(r.stderr)}`;

/** Splits a Markdown table line into trimmed cells. */
const cells = (line: string) =>
  line
    .trim()
    .replace(/^\|/, "")
    .replace(/\|$/, "")
    .split("|")
    .map((c) => c.trim());

/** The output's table: its header cells and one object per row, keyed by header. */
function table(stdout: string): { header: string[]; rows: Array<Record<string, string>> } {
  const lines = stdout.split(/\r?\n/).filter((l) => l.trim().startsWith("|"));
  const [header = "", , ...rows] = lines;
  const keys = cells(header);
  return {
    header: keys,
    rows: rows.map((r) => {
      const values = cells(r);
      return Object.fromEntries(keys.map((k, i) => [k, values[i] ?? ""]));
    }),
  };
}

/** The row whose PR cell names PR `n` (`101`, `#101` or a link to it). */
function row(stdout: string, n: number): Record<string, string> | undefined {
  return table(stdout).rows.find((r) => new RegExp(`(^|\\D)${n}(\\D|$)`).test(r.PR ?? ""));
}

/** Runs the collector on a fixture and checks it exited 0. */
function collectOk(name: string) {
  const result = collect(["--since", SINCE, "--input", fixture(name)]);
  expect(result.status, detail(result)).toBe(0);
  return result;
}

/** Checks a failed run: exit 1, exactly one stderr line, starting `retro-collect:`. */
function expectError(result: ReturnType<typeof collect>) {
  expect(result.status, detail(result)).toBe(1);
  const lines = result.stderr.split(/\r?\n/).filter((l) => l.trim() !== "");
  expect(lines, `exactly one stderr line\n${detail(result)}`).toHaveLength(1);
  expect(lines[0], detail(result)).toMatch(/^retro-collect:/);
}

describe("learning-loop", () => {
  it("AC-1: week.json gives the heading, the totals line and one row per merged PR with the counts the fixture implies", () => {
    const result = collectOk("week.json");
    const out = result.stdout;
    expect(out, detail(result)).toMatch(HEADING);
    expect(out, detail(result)).toContain(
      "Totals: 3 PRs, 4 agent commits, 2 human commits, 8 CI runs, 2 red runs, 1 bot comments, 1 flagged.",
    );

    const { header, rows } = table(out);
    expect(header, "table columns").toEqual(COLUMNS);
    expect(rows, "one row per PR merged since 2026-12-07").toHaveLength(3);
    expect(row(out, 100), "#100 was closed without merging").toBeUndefined();
    expect(row(out, 99), "#99 was merged before --since").toBeUndefined();

    const expected = {
      101: ["Add widget check", "2", "0", "3", "0", "2", "0"],
      102: ["Fix spec index parser", "1", "1", "3", "2", "1", "0"],
      103: ["Docs: clarify hook unlock", "1", "1", "2", "0", "?", "1"],
    };
    for (const [pr, [title, agent, human, ci, red, rounds, bots]] of Object.entries(expected)) {
      const r = row(out, Number(pr));
      expect(r, `row for #${pr}\n${detail(result)}`).toBeDefined();
      expect(r?.Title, `#${pr} title`).toContain(title);
      expect(r?.["Agent commits"], `#${pr} agent commits`).toBe(agent);
      expect(r?.["Human commits"], `#${pr} human commits`).toBe(human);
      expect(r?.["CI runs"], `#${pr} CI runs`).toBe(ci);
      expect(r?.["Red runs"], `#${pr} red runs`).toBe(red);
      expect(r?.["Review rounds"], `#${pr} review rounds`).toBe(rounds);
      expect(r?.["Bot comments"], `#${pr} bot comments`).toBe(bots);
    }
  });

  it("AC-2: PRs that share a branch name count only the check runs on their own commit SHAs, re-runs included", () => {
    const result = collectOk("shared-branch.json");
    const out = result.stdout;
    expect(out, detail(result)).toMatch(HEADING);
    expect(table(out).rows).toHaveLength(2);

    const first = row(out, 110);
    expect(first, `row for #110\n${detail(result)}`).toBeDefined();
    expect(first?.["CI runs"], "#110: failed check plus its green re-run").toBe("2");
    expect(first?.["Red runs"], "#110: the failed run").toBe("1");

    const second = row(out, 111);
    expect(second, `row for #111\n${detail(result)}`).toBeDefined();
    expect(second?.["CI runs"], "#111: runs on its two commits only").toBe("3");
    expect(second?.["Red runs"], "#111: the timed_out run").toBe("1");
  });

  it("AC-3: a human commit after an agent commit is flagged `human fix` (with `red CI` for red runs); agent-only and green has no flag", () => {
    const result = collectOk("week.json");
    const out = result.stdout;

    expect(row(out, 102)?.Flag, `#102 flag\n${detail(result)}`).toBe("human fix, red CI");
    expect(NO_FLAG, `#101 (agent only, green) has no flag\n${detail(result)}`).toContain(
      row(out, 101)?.Flag,
    );
    // #103's human commit comes before its first agent commit: not a hand fix.
    expect(NO_FLAG, `#103 (human commit first, green) has no flag\n${detail(result)}`).toContain(
      row(out, 103)?.Flag,
    );
  });

  it("AC-4: review rounds are `?` with no `Reviewer (in session)` line, and 2 for `round 2 of 2`", () => {
    const result = collectOk("week.json");
    expect(row(result.stdout, 103)?.["Review rounds"], "#103 has no Reviewer line").toBe("?");
    expect(row(result.stdout, 101)?.["Review rounds"], "#101 says round 2 of 2").toBe("2");
  });

  it("AC-4: the PR template's unfilled `Reviewer (in session)` placeholder reads as `?`", () => {
    const result = collectOk("template-placeholder.json");
    expect(row(result.stdout, 120)?.["Review rounds"], detail(result)).toBe("?");
  });

  it("AC-5: no PRs merged since the date prints `No PRs merged since 2026-12-07.` and exits 0", () => {
    const result = collectOk("empty-week.json");
    expect(result.stdout, detail(result)).toContain("No PRs merged since 2026-12-07.");
    expect(table(result.stdout).rows, "no table rows").toHaveLength(0);
  });

  it("AC-6: no --since exits 1 with one retro-collect: line", () => {
    expectError(collect(["--input", fixture("week.json")]));
  });

  it("AC-6: --since 2026-13-40 exits 1 with one retro-collect: line", () => {
    expectError(collect(["--since", "2026-13-40", "--input", fixture("week.json")]));
  });

  it("AC-6: --since yesterday exits 1 with one retro-collect: line", () => {
    expectError(collect(["--since", "yesterday", "--input", fixture("week.json")]));
  });

  it("AC-6: a missing --input file exits 1 with one retro-collect: line", () => {
    expectError(collect(["--since", SINCE, "--input", fixture("does-not-exist.json")]));
  });

  it("AC-6: an --input file that is not JSON exits 1 with one retro-collect: line", () => {
    expectError(collect(["--since", SINCE, "--input", fixture("not-json.txt")]));
  });
});
