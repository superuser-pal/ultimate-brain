import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { cpSync, readdirSync } from "node:fs";
import { mkdir, rm, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";

const git = (dir: string, ...args: string[]): string => execFileSync("git", args, { cwd: dir, encoding: "utf8" });

export async function interrupt(dir: string, write: () => Promise<unknown>, left: "staged" | "unstaged" = "staged"): Promise<string> {
  const saved = join(dir, "..", "saved-journal");
  const hook = join(dir, ".git", "hooks", "pre-commit");
  await mkdir(dirname(hook), { recursive: true });
  await writeFile(hook, `#!/bin/sh\ncp -R _journal ../saved-journal\n`, { mode: 0o755 });
  await write();
  await rm(hook);
  git(dir, "reset", "-q", left === "staged" ? "--soft" : "--mixed", "HEAD~1");
  cpSync(saved, join(dir, "_journal"), { recursive: true });
  await rm(saved, { recursive: true });
  const names = readdirSync(join(dir, "_journal")).filter((name) => name.endsWith(".json"));
  assert.equal(names.length, 1);
  return names[0]!.replace(/\.json$/, "");
}
