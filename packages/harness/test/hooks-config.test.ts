import { existsSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { sectionText } from "../src/markdown.js";
import { repoRoot } from "../src/repo.js";
import { HOOKS } from "./hooks-helpers.js";

const read = (path: string) => readFileSync(join(repoRoot, path), "utf8");

/** The Scope table of docs/specs/hooks.md, as event, matched tools and hook. */
const EXPECTED = [
  { event: "PreToolUse", tools: ["Bash", "Edit", "Grep", "Read", "Write"], hook: "secrets-guard" },
  { event: "PreToolUse", tools: ["Bash"], hook: "merge-guard" },
  { event: "PostToolUse", tools: ["Edit", "Write"], hook: "after-edit" },
  { event: "Stop", tools: [], hook: "stop-check" },
];

/** The launcher command, relative to the project directory (plan decision 2). */
const COMMAND = /^"\$CLAUDE_PROJECT_DIR"\/\.claude\/hooks\/run\.sh ([a-z-]+)$/;

interface HookEntry {
  type?: string;
  command?: string;
}
interface MatcherGroup {
  matcher?: string;
  hooks?: HookEntry[];
}
interface Settings {
  hooks?: Record<string, MatcherGroup[]>;
}

describe("hooks", () => {
  it("AC-1: settings.json registers exactly the four hooks with their events and matchers, each through .claude/hooks/run.sh <hook>", () => {
    const settings = JSON.parse(read(".claude/settings.json")) as Settings;
    expect(settings.hooks, ".claude/settings.json has no hooks key").toBeTypeOf("object");

    const registered: Array<{ event: string; tools: string[]; hook: string }> = [];
    for (const [event, groups] of Object.entries(settings.hooks ?? {})) {
      for (const group of groups) {
        const tools = (group.matcher ?? "")
          .split("|")
          .map((t) => t.trim())
          .filter(Boolean)
          .sort();
        for (const entry of group.hooks ?? []) {
          expect(entry.type, `${event} hook type`).toBe("command");
          const match = COMMAND.exec(entry.command ?? "");
          expect(match, `${event} command ${JSON.stringify(entry.command)}`).not.toBeNull();
          registered.push({ event, tools, hook: match![1]! });
        }
      }
    }
    const key = (r: { event: string; hook: string }) => `${r.event} ${r.hook}`;
    expect([...registered].sort((a, b) => key(a).localeCompare(key(b)))).toEqual(
      [...EXPECTED].sort((a, b) => key(a).localeCompare(key(b))),
    );

    // The launcher and every hook it names exist, and the launcher is executable.
    const runSh = join(repoRoot, ".claude/hooks/run.sh");
    expect(existsSync(runSh), ".claude/hooks/run.sh exists").toBe(true);
    expect(statSync(runSh).mode & 0o111, "run.sh has its executable bit set").not.toBe(0);
    for (const hook of HOOKS) {
      expect(existsSync(join(repoRoot, `.claude/hooks/${hook}.mjs`)), `${hook}.mjs exists`).toBe(
        true,
      );
    }
  });

  it("AC-12: the AGENTS.md Hooks section names the four hooks, says they are not a security boundary, and gives the unlock", () => {
    const section = sectionText(read("AGENTS.md"), "Hooks");
    expect(section, "AGENTS.md has a Hooks section").not.toBe("");
    for (const hook of HOOKS) expect(section).toContain(hook);
    expect(section).toMatch(/not a security boundary/i);
    expect(section).toContain("AI_BOOTSTRAP_HOOKS=off");
    expect(section).toContain(".claude/settings.json");
    expect(section).toMatch(/renam/i);
  });
});
