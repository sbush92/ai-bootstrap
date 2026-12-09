import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { parseFrontmatter, tableUnder } from "./markdown.js";

export const SPEC_STATUSES = ["draft", "approved", "implemented", "superseded"] as const;

const NOT_SPECS = new Set(["README.md", "_template.md"]);

/**
 * Checks that every spec in `specsDir` is listed in the README's Index table,
 * has a known status, and that the index status (its first word) matches the
 * frontmatter. Returns one message per problem; empty means consistent.
 */
export function checkSpecIndex(specsDir: string): string[] {
  const errors: string[] = [];
  const readme = readFileSync(join(specsDir, "README.md"), "utf8");
  const indexStatus = new Map<string, string>();
  for (const row of tableUnder(readme, "Index")) {
    const slug = /\[([^\]]+)\]/.exec(row.Spec ?? "")?.[1];
    if (slug) indexStatus.set(slug, (row.Status ?? "").split(/\s+/)[0] ?? "");
  }

  const files = readdirSync(specsDir).filter((f) => f.endsWith(".md") && !NOT_SPECS.has(f));
  for (const file of files.sort()) {
    const slug = file.slice(0, -".md".length);
    const status = String(
      parseFrontmatter(readFileSync(join(specsDir, file), "utf8")).data.status ?? "",
    );
    if (!(SPEC_STATUSES as readonly string[]).includes(status)) {
      errors.push(
        `${slug}: unknown status "${status}" (expected one of ${SPEC_STATUSES.join(", ")})`,
      );
    }
    const listed = indexStatus.get(slug);
    if (listed === undefined) {
      errors.push(`${file}: not listed in the Index table of docs/specs/README.md`);
    } else if (listed !== status) {
      errors.push(`${slug}: index says "${listed}" but frontmatter says "${status}"`);
    }
  }
  return errors;
}
