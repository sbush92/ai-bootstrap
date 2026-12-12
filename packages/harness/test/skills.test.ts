import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { parseFrontmatter, sectionText, tableUnder } from "../src/markdown.js";
import { repoRoot } from "../src/repo.js";

/** The checker under test. Loaded per test, so each test fails on its own. */
const load = () => import("../src/skills.js");

const skillsDir = join(repoRoot, ".claude/skills");
const agentsMd = readFileSync(join(repoRoot, "AGENTS.md"), "utf8");
const NAMES = ["write-spec", "implement-spec", "add-package", "open-pr", "retro"] as const;
const SECTIONS = ["Read first", "Steps", "Never", "Stop and report if", "Report"];

/** A skill's SKILL.md text, or "" when the file does not exist. */
function skill(name: string): string {
  const path = join(skillsDir, name, "SKILL.md");
  return existsSync(path) ? readFileSync(path, "utf8") : "";
}

/** A valid SKILL.md for `name`, with optional overrides. */
function skillFile(
  name: string,
  opts: { frontmatterName?: string; skipSection?: string; body?: string } = {},
): string {
  const sections = SECTIONS.filter((s) => s !== opts.skipSection)
    .map((s) => `## ${s}\n\n- something\n`)
    .join("\n");
  const body = opts.body ? `${opts.body}\n\n` : "";
  return `---\nname: ${opts.frontmatterName ?? name}\ndescription: Use when testing ${name}.\n---\n\n# ${name}\n\n${body}${sections}`;
}

describe("skills", () => {
  const dirs: string[] = [];
  afterEach(() => {
    for (const dir of dirs.splice(0)) rmSync(dir, { recursive: true, force: true });
  });

  /** A temp root with `docs/real.md`, and a skills dir inside it. */
  function fakeRoot(skills: Record<string, string>): { root: string; dir: string } {
    const root = mkdtempSync(join(tmpdir(), "skills-"));
    dirs.push(root);
    mkdirSync(join(root, "docs"));
    writeFileSync(join(root, "docs/real.md"), "# real\n");
    const dir = join(root, "skills");
    for (const [name, text] of Object.entries(skills)) {
      mkdirSync(join(dir, name), { recursive: true });
      writeFileSync(join(dir, name, "SKILL.md"), text);
    }
    return { root, dir };
  }

  it('AC-1: exactly the five skills exist, each with name equal to its directory and a "Use when" description', async () => {
    for (const name of NAMES) {
      const text = skill(name);
      expect(text, `.claude/skills/${name}/SKILL.md exists`).not.toBe("");
      const { data } = parseFrontmatter(text);
      expect(data.name, `${name} frontmatter name`).toBe(name);
      expect(String(data.description ?? ""), `${name} description`).toContain("Use when");
    }
    const { checkSkills } = await load();
    const errors = checkSkills(skillsDir, repoRoot).filter((e) =>
      /missing|unexpected|name|description/.test(e),
    );
    expect(errors).toEqual([]);

    // An extra skill directory and a skill directory with no SKILL.md are
    // each reported, by directory name.
    const { root, dir } = fakeRoot({
      "write-spec": skillFile("write-spec"),
      "implement-spec": skillFile("implement-spec"),
      "add-package": skillFile("add-package"),
      "open-pr": skillFile("open-pr"),
      retro: skillFile("retro"),
      "extra-skill": skillFile("extra-skill"),
    });
    rmSync(join(dir, "open-pr", "SKILL.md"));
    const fakeErrors = checkSkills(dir, root);
    expect(
      fakeErrors.some((e) => e.startsWith("extra-skill") && e.includes("unexpected")),
      "extra skill directory reported as unexpected",
    ).toBe(true);
    expect(
      fakeErrors.some((e) => e.startsWith("open-pr") && e.includes("missing SKILL.md")),
      "skill directory without SKILL.md reported",
    ).toBe(true);
  });

  it("AC-2: every SKILL.md has the five required sections", async () => {
    const { checkSkills, SKILL_SECTIONS } = await load();
    expect(SKILL_SECTIONS).toEqual(SECTIONS);
    expect(checkSkills(skillsDir, repoRoot).filter((e) => e.includes("missing section"))).toEqual(
      [],
    );
  });

  it("AC-3: every backticked repo path in a skill exists", async () => {
    const { checkSkills } = await load();
    expect(checkSkills(skillsDir, repoRoot).filter((e) => e.includes("missing file"))).toEqual([]);
    expect(checkSkills(skillsDir, repoRoot)).toEqual([]);

    // Path rules, against a temp root: fenced code, placeholders, globs and
    // non-paths are skipped; anchors, `:line` and a trailing `/` are stripped.
    const ok = [
      "Read `docs/real.md`, `docs/real.md#intro`, `docs/real.md:3` and `docs/`.",
      "Placeholders `packages/<name>/x.ts` and `packages/*/y.ts` are skipped.",
      "Words like `pnpm check` and `planner` are not paths.",
      "```sh\ncat docs/fenced-missing.md `docs/fenced-missing.md`\n```",
    ].join("\n\n");
    const good = fakeRoot({
      "write-spec": skillFile("write-spec", { body: ok }),
      "implement-spec": skillFile("implement-spec"),
      "add-package": skillFile("add-package"),
      "open-pr": skillFile("open-pr"),
      retro: skillFile("retro"),
    });
    expect(checkSkills(good.dir, good.root)).toEqual([]);

    const bad = fakeRoot({
      "write-spec": skillFile("write-spec", { body: "See `docs/gone.md` and `scripts/gone.mjs`." }),
      "implement-spec": skillFile("implement-spec"),
      "add-package": skillFile("add-package"),
      "open-pr": skillFile("open-pr"),
      retro: skillFile("retro"),
    });
    const errors = checkSkills(bad.dir, bad.root);
    expect(errors.some((e) => e.startsWith("write-spec") && e.includes("docs/gone.md"))).toBe(true);
    expect(errors.some((e) => e.startsWith("write-spec") && e.includes("scripts/gone.mjs"))).toBe(
      true,
    );
  });

  it("AC-4: the checker reports a name mismatch, a missing section and a missing file, by skill", async () => {
    const { checkSkills } = await load();
    const { root, dir } = fakeRoot({
      "write-spec": skillFile("write-spec", { frontmatterName: "write-specs" }),
      "implement-spec": skillFile("implement-spec", { skipSection: "Never" }),
      "add-package": skillFile("add-package", { body: "Read `docs/does-not-exist.md`." }),
      "open-pr": skillFile("open-pr", { body: "Read `docs/real.md`." }),
      retro: skillFile("retro"),
    });

    const errors = checkSkills(dir, root);
    expect(errors.some((e) => e.startsWith("write-spec") && e.includes("name"))).toBe(true);
    expect(errors.some((e) => e.startsWith("implement-spec") && e.includes("Never"))).toBe(true);
    expect(
      errors.some((e) => e.startsWith("add-package") && e.includes("docs/does-not-exist.md")),
    ).toBe(true);
    expect(errors.filter((e) => e.startsWith("open-pr"))).toEqual([]);
  });

  it("AC-5: open-pr forbids merge/approve/auto-merge/force-push/push to main, caps CI fix rounds at 2, commits with git commit -F - and checks the commit; Limits row agrees", () => {
    const openPr = skill("open-pr");
    const never = sectionText(openPr, "Never").toLowerCase();
    for (const word of ["merg", "approv", "auto-merge", "force-push", "push to `main`"]) {
      expect(never, `open-pr Never mentions ${word}`).toContain(word);
    }

    const steps = sectionText(openPr, "Steps");
    const commit = steps.indexOf("git commit -F -");
    expect(commit, "Steps commit with git commit -F -").toBeGreaterThanOrEqual(0);
    expect(steps.indexOf("git show", commit), "Steps check the commit after it").toBeGreaterThan(
      commit,
    );
    expect(steps).toMatch(/\b2\b[^\n]*CI fix round|CI fix rounds?[^\n]*\b2\b/i);

    const row = tableUnder(agentsMd, "Limits").find((r) => r.Limit?.includes("CI fix rounds"));
    expect(row, "Limits has a CI fix rounds row").toBeDefined();
    expect(row?.Value).toBe("2");
    expect(row?.["Set in"]).toContain(".claude/skills/open-pr/SKILL.md");
  });

  it("AC-6: open-pr and write-spec require exact commands for human-only steps; open-pr lists human setup under Risks", () => {
    for (const name of ["open-pr", "write-spec"]) {
      const lines = skill(name)
        .split("\n")
        .filter((l) => l.toLowerCase().includes("exact commands"));
      expect(lines.length, `${name} asks for exact commands`).toBeGreaterThan(0);
      expect(
        lines.some((l) => l.toLowerCase().includes("human")),
        `${name} ties exact commands to human-only steps`,
      ).toBe(true);
    }
    // The PR body template's `## Risks` heading (indented inside a list item)
    // runs to the next `## ` heading; human setup must sit inside it.
    const risks = /^[ \t]*## Risks[ \t]*\n([\s\S]*?)(?=^[ \t]*## )/m.exec(skill("open-pr"));
    expect(risks, "open-pr has a ## Risks heading followed by another ## heading").not.toBeNull();
    expect(risks?.[1]?.toLowerCase() ?? "", "human setup is listed under Risks").toContain(
      "human setup",
    );
  });

  it("AC-7: implement-spec Steps run planner, test-writer, implementer, reviewer in order, reviewer gets only spec path and base ref, review rounds capped at 2", () => {
    const steps = sectionText(skill("implement-spec"), "Steps");
    const agents = ["planner", "test-writer", "implementer", "reviewer"];
    const positions = agents.map((a) => steps.indexOf(`\`${a}\``));
    expect(
      positions.every((p) => p >= 0),
      "all four agents named",
    ).toBe(true);
    expect([...positions].sort((a, b) => a - b)).toEqual(positions);
    expect(steps, "reviewer gets only the spec path and the base ref").toMatch(
      /only the spec path and the base ref/i,
    );
    expect(steps).toContain("2 review rounds");
  });

  it("AC-8: AGENTS.md Skills section names the five skills", () => {
    const section = sectionText(agentsMd, "Skills");
    for (const name of NAMES) {
      expect(section, `Skills section names ${name}`).toContain(`\`${name}\``);
    }
  });
});
