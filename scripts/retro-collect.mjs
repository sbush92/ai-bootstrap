// Weekly retro data: `pnpm retro:collect --since YYYY-MM-DD [--repo owner/name] [--input <file.json>]`.
// Read-only. Reads the PRs merged on or after --since, their commits, the check
// runs on those commits and their issue comments through `gh api` (REST), and
// prints a Markdown summary. `--input` reads the same data from a JSON file and
// never calls the network. Node built-ins only, so it runs before `pnpm install`.
// Spec: docs/specs/learning-loop.md.
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";

/**
 * @typedef {{ number: number, title: string, body?: string | null, merged_at?: string | null }} Pull
 * @typedef {{ sha: string, commit: { message: string } }} Commit
 * @typedef {{ name?: string, conclusion?: string | null }} CheckRun
 * @typedef {{ user?: { login?: string } | null }} Comment
 * @typedef {{
 *   pulls: Pull[],
 *   commits: Record<string, Commit[]>,
 *   checkRuns: Record<string, CheckRun[]>,
 *   comments: Record<string, Comment[]>,
 * }} RetroData
 */

const RED = new Set(["failure", "timed_out", "cancelled"]);
const AGENT_COMMIT = [/^Co-Authored-By: Claude/im, /^Claude-Session:/m];

class RetroError extends Error {}

/**
 * Parses the command line.
 * @param {string[]} argv
 * @returns {{ since?: string, repo?: string, input?: string }}
 */
function parseArgs(argv) {
  /** @type {{ since?: string, repo?: string, input?: string }} */
  const args = {};
  for (let i = 0; i < argv.length; i++) {
    const flag = argv[i];
    if (flag !== "--since" && flag !== "--repo" && flag !== "--input") {
      throw new RetroError(`unknown argument ${JSON.stringify(flag)}`);
    }
    const value = argv[i + 1];
    if (value === undefined || value.startsWith("--")) {
      throw new RetroError(`${flag} needs a value`);
    }
    args[/** @type {"since" | "repo" | "input"} */ (flag.slice(2))] = value;
    i++;
  }
  return args;
}

/**
 * Checks that `since` is a real calendar date written YYYY-MM-DD.
 * @param {string | undefined} since
 * @returns {string}
 */
function validateSince(since) {
  if (since === undefined) throw new RetroError("--since YYYY-MM-DD is required");
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(since);
  if (!match) throw new RetroError(`--since ${JSON.stringify(since)} is not YYYY-MM-DD`);
  const [year, month, day] = [Number(match[1]), Number(match[2]), Number(match[3])];
  const date = new Date(Date.UTC(year, month - 1, day));
  if (
    date.getUTCFullYear() !== year ||
    date.getUTCMonth() !== month - 1 ||
    date.getUTCDate() !== day
  ) {
    throw new RetroError(`--since ${since} is not a real date`);
  }
  return since;
}

/**
 * Reads the data from an `--input` JSON file.
 * @param {string} path
 * @returns {RetroData}
 */
function readInput(path) {
  let text;
  try {
    text = readFileSync(path, "utf8");
  } catch (error) {
    throw new RetroError(`cannot read --input ${path}: ${message(error)}`);
  }
  /** @type {Partial<RetroData>} */
  let data;
  try {
    data = JSON.parse(text);
  } catch (error) {
    throw new RetroError(`--input ${path} is not valid JSON: ${message(error)}`);
  }
  if (data === null || typeof data !== "object" || !Array.isArray(data.pulls)) {
    throw new RetroError(`--input ${path} has no "pulls" array`);
  }
  return {
    pulls: data.pulls,
    commits: data.commits ?? {},
    checkRuns: data.checkRuns ?? {},
    comments: data.comments ?? {},
  };
}

/**
 * The repository to read: --repo, then GITHUB_REPOSITORY, then the origin remote.
 * @param {string | undefined} repo
 * @returns {string}
 */
function resolveRepo(repo) {
  if (repo) return repo;
  if (process.env.GITHUB_REPOSITORY) return process.env.GITHUB_REPOSITORY;
  let url = "";
  try {
    url = execFileSync("git", ["remote", "get-url", "origin"], {
      encoding: "utf8",
      stdio: ["ignore", "pipe", "ignore"],
    }).trim();
  } catch {
    // Falls through to the error below.
  }
  const match = /github\.com[:/]([^/]+\/[^/]+?)(\.git)?\/?$/.exec(url);
  if (!match?.[1]) {
    throw new RetroError(
      "cannot find the repository: pass --repo owner/name or set GITHUB_REPOSITORY",
    );
  }
  return match[1];
}

/**
 * Calls `gh api` and returns the parsed JSON. `--paginate` with `--slurp` gives
 * an array of pages, which are flattened.
 * @param {string} path
 * @param {boolean} [paginate]
 * @returns {any}
 */
function ghApi(path, paginate = false) {
  const args = ["api", path, ...(paginate ? ["--paginate", "--slurp"] : [])];
  let out;
  try {
    out = execFileSync("gh", args, {
      encoding: "utf8",
      maxBuffer: 64 * 1024 * 1024,
      stdio: ["ignore", "pipe", "pipe"],
    });
  } catch (error) {
    const stderr = String(/** @type {{ stderr?: unknown }} */ (error).stderr ?? "").trim();
    const first = stderr.split(/\r?\n/)[0] || message(error).split(/\r?\n/)[0];
    throw new RetroError(`gh api ${path} failed: ${first}`);
  }
  try {
    const data = JSON.parse(out);
    return paginate && Array.isArray(data) ? data.flat() : data;
  } catch (error) {
    throw new RetroError(`gh api ${path} returned invalid JSON: ${message(error)}`);
  }
}

/**
 * Fetches the data from GitHub for the PRs merged on or after `since`.
 * @param {string} repo
 * @param {string} since
 * @returns {RetroData}
 */
function fetchData(repo, since) {
  /** @type {Pull[]} */
  const pulls = ghApi(`repos/${repo}/pulls?state=closed&per_page=100`, true).filter(
    (/** @type {Pull} */ pr) => mergedSince(pr, since),
  );
  /** @type {RetroData} */
  const data = { pulls, commits: {}, checkRuns: {}, comments: {} };
  for (const pr of pulls) {
    /** @type {Commit[]} */
    const commits = ghApi(`repos/${repo}/pulls/${pr.number}/commits?per_page=100`, true);
    data.commits[pr.number] = commits;
    for (const { sha } of commits) {
      /** @type {{ check_runs: CheckRun[] }[]} */
      const pages = ghApi(`repos/${repo}/commits/${sha}/check-runs?filter=all&per_page=100`, true);
      data.checkRuns[sha] = pages.flatMap((page) => page.check_runs ?? []);
    }
    data.comments[pr.number] = ghApi(
      `repos/${repo}/issues/${pr.number}/comments?per_page=100`,
      true,
    );
  }
  return data;
}

/**
 * True when the PR was merged on or after `since` (a UTC date).
 * @param {Pull} pr
 * @param {string} since
 */
function mergedSince(pr, since) {
  return typeof pr.merged_at === "string" && pr.merged_at.slice(0, 10) >= since;
}

/**
 * The review round from the PR body's `Reviewer (in session): … round N` line, or `?`.
 * HTML comments are stripped first, so the template's placeholder does not count.
 * @param {string | null | undefined} body
 */
function reviewRounds(body) {
  const text = (body ?? "").replace(/<!--[\s\S]*?-->/g, "");
  return /Reviewer \(in session\):.*\bround (\d+)/.exec(text)?.[1] ?? "?";
}

/**
 * Makes text safe for one Markdown table cell.
 * @param {string} text
 */
function cell(text) {
  return text.replace(/\r?\n/g, " ").replace(/\|/g, "\\|");
}

/**
 * Builds the Markdown summary.
 * @param {RetroData} data
 * @param {string} since
 * @param {string} today
 */
function render(data, since, today) {
  const pulls = data.pulls.filter((pr) => mergedSince(pr, since));
  const lines = [`## Retro data: ${since} to ${today}`, ""];
  if (pulls.length === 0) {
    lines.push(`No PRs merged since ${since}.`);
    return lines.join("\n");
  }

  const totals = { agent: 0, human: 0, runs: 0, red: 0, bots: 0, flagged: 0 };
  const rows = pulls.map((pr) => {
    const commits = data.commits[pr.number] ?? [];
    let agent = 0;
    let human = 0;
    let humanFix = false;
    for (const { commit } of commits) {
      const msg = commit?.message ?? "";
      if (AGENT_COMMIT.some((re) => re.test(msg))) agent++;
      else {
        human++;
        if (agent > 0) humanFix = true;
      }
    }
    const runs = commits.flatMap(({ sha }) => data.checkRuns[sha] ?? []);
    const red = runs.filter((r) => RED.has(r.conclusion ?? "")).length;
    const bots = (data.comments[pr.number] ?? []).filter((c) =>
      (c.user?.login ?? "").endsWith("[bot]"),
    ).length;
    const flags = [...(humanFix ? ["human fix"] : []), ...(red > 0 ? ["red CI"] : [])];

    totals.agent += agent;
    totals.human += human;
    totals.runs += runs.length;
    totals.red += red;
    totals.bots += bots;
    if (flags.length > 0) totals.flagged++;

    const values = [
      `#${pr.number}`,
      cell(pr.title ?? ""),
      agent,
      human,
      runs.length,
      red,
      reviewRounds(pr.body),
      bots,
      flags.join(", "),
    ];
    return `| ${values.join(" | ")} |`;
  });

  lines.push(
    `Totals: ${pulls.length} PRs, ${totals.agent} agent commits, ${totals.human} human commits, ` +
      `${totals.runs} CI runs, ${totals.red} red runs, ${totals.bots} bot comments, ${totals.flagged} flagged.`,
    "",
    "| PR | Title | Agent commits | Human commits | CI runs | Red runs | Review rounds | Bot comments | Flag |",
    "| --- | --- | --- | --- | --- | --- | --- | --- | --- |",
    ...rows,
  );
  return lines.join("\n");
}

/**
 * The message of an unknown thrown value.
 * @param {unknown} error
 */
function message(error) {
  return error instanceof Error ? error.message : String(error);
}

try {
  const args = parseArgs(process.argv.slice(2));
  const since = validateSince(args.since);
  const data = args.input ? readInput(args.input) : fetchData(resolveRepo(args.repo), since);
  const today = new Date().toISOString().slice(0, 10);
  console.log(render(data, since, today));
} catch (error) {
  const text = error instanceof RetroError ? error.message : `unexpected error: ${message(error)}`;
  console.error(`retro-collect: ${text.split(/\r?\n/)[0]}`);
  process.exit(1);
}
