import { spawnSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { cleanEnv } from "@ai-bootstrap/test-utils";
import { repoRoot } from "../src/repo.js";

/** The four hooks in `.claude/hooks/`, by the name `run.sh` takes. */
export const HOOKS = ["secrets-guard", "merge-guard", "after-edit", "stop-check"] as const;
export type HookName = (typeof HOOKS)[number];

/** One hand-written hook input from `test/fixtures/hooks/*.json`. */
export interface HookCase {
  tool_name: string;
  tool_input: Record<string, unknown>;
  kind?: string;
  currentBranch?: string;
  note?: string;
  knownFalsePositive?: boolean;
}

export interface HookFixtures {
  deny: HookCase[];
  allow: HookCase[];
}

/** Loads `test/fixtures/hooks/<name>.json`. */
export function loadFixtures(name: "secrets" | "merge"): HookFixtures {
  const path = join(import.meta.dirname, "fixtures/hooks", `${name}.json`);
  return JSON.parse(readFileSync(path, "utf8")) as HookFixtures;
}

/** PreToolUse hook input for a fixture case, the shape Claude Code sends on stdin. */
export function preToolUse(c: Pick<HookCase, "tool_name" | "tool_input">, cwd = repoRoot) {
  return {
    session_id: "test",
    transcript_path: "/dev/null",
    cwd,
    hook_event_name: "PreToolUse",
    tool_name: c.tool_name,
    tool_input: c.tool_input,
  };
}

/** A short test title for a fixture case. */
export function caseTitle(c: HookCase): string {
  const input = c.tool_input;
  const subject =
    typeof input.command === "string"
      ? input.command
      : JSON.stringify(input.file_path ?? { path: input.path, glob: input.glob });
  const branch = c.currentBranch ? ` (on ${c.currentBranch})` : "";
  const fp = c.knownFalsePositive ? " (known false positive)" : "";
  return `${c.tool_name} ${subject.replace(/\n/g, "\\n")}${branch}${fp}`;
}

export interface HookResult {
  status: number | null;
  stdout: string;
  stderr: string;
}

export interface RunHookOptions {
  /** Environment for the launcher. Defaults to `cleanEnv()`. */
  env?: NodeJS.ProcessEnv;
  /** Working directory of the launcher. Defaults to the repo root. */
  cwd?: string;
  /** Repo whose `.claude/hooks/run.sh` runs. Defaults to this repo. */
  root?: string;
  /** Kill the launcher after this many ms. */
  timeout?: number;
}

/**
 * Runs `/bin/sh <root>/.claude/hooks/run.sh <hook>` the way Claude Code does,
 * with `stdin` (an object is sent as JSON).
 */
export function runHook(hook: HookName, stdin: unknown, options: RunHookOptions = {}): HookResult {
  const root = options.root ?? repoRoot;
  const script = join(root, ".claude/hooks/run.sh");
  // `sh` exits 2 when it cannot open the script, which would read as a deny.
  if (!existsSync(script)) throw new Error(`launcher missing: ${script}`);
  const result = spawnSync("/bin/sh", [script, hook], {
    cwd: options.cwd ?? root,
    env: options.env ?? cleanEnv(),
    input: typeof stdin === "string" ? stdin : JSON.stringify(stdin),
    encoding: "utf8",
    timeout: options.timeout ?? 60_000,
  });
  return { status: result.status, stdout: result.stdout ?? "", stderr: result.stderr ?? "" };
}

export interface Decision {
  /** Exit 2: the tool call is denied (or, for after-edit, sent back to the agent). */
  denied: boolean;
  /** What the hook wrote on stderr, trimmed: the deny reason. */
  reason: string;
  /** stdout and stderr together, for assertion messages. */
  output: string;
}

/** Reads a launcher run as a PreToolUse decision: deny = exit 2 with the reason on stderr. */
export function decision(result: HookResult): Decision {
  return {
    denied: result.status === 2,
    reason: result.stderr.trim(),
    output: `status ${result.status}\nstdout: ${result.stdout}\nstderr: ${result.stderr}`,
  };
}

/** The JSON object a hook printed on stdout, or `undefined` if stdout is empty. */
export function stdoutJson(result: HookResult): Record<string, unknown> | undefined {
  const text = result.stdout.trim();
  if (text === "") return undefined;
  return JSON.parse(text) as Record<string, unknown>;
}

/** Type of `.claude/hooks/secrets-guard.mjs`. */
export type SecretsGuard = typeof import("../../../.claude/hooks/secrets-guard.mjs");
/** Type of `.claude/hooks/merge-guard.mjs`. */
export type MergeGuard = typeof import("../../../.claude/hooks/merge-guard.mjs");

/**
 * The guards are imported when a test runs, not at file load, so that each
 * test fails on its own while a hook file is missing.
 */
export const loadSecretsGuard = (): Promise<SecretsGuard> =>
  import("../../../.claude/hooks/secrets-guard.mjs");
export const loadMergeGuard = (): Promise<MergeGuard> =>
  import("../../../.claude/hooks/merge-guard.mjs");
