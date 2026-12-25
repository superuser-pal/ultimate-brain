import { execFile } from "node:child_process";
import { realpath } from "node:fs/promises";
import { promisify } from "node:util";

import type { Warning } from "./command.ts";
import { workTreeTop } from "./repos.ts";
import { branchTexts, withEnglish, type InBoth } from "../text/status.ts";

const exec = promisify(execFile);

export type WorkingFrom = "origin-head" | "only-branch" | "main" | "master" | "unborn";

export interface BranchStatus {
  working: string | null;
  from: WorkingFrom | null;
  current: string | null;
  on_working: boolean;
  unmerged: Array<{ branch: string | null; commits: number }>;
}

async function readBranches(root: string): Promise<{ branch: BranchStatus; count: number } | null> {
  const top = await workTreeTop(root);
  if (top === null || top !== await realpath(root)) return null;

  const branches = (await gitOut(root, ["for-each-ref", "--format=%(refname)", "refs/heads"]) ?? "")
    .split("\n").filter((ref) => ref.startsWith("refs/heads/")).map((ref) => ref.slice("refs/heads/".length)).sort(byName);
  const headRef = await gitOut(root, ["symbolic-ref", "--quiet", "HEAD"]);
  const current = headRef !== null && headRef.startsWith("refs/heads/") ? headRef.slice("refs/heads/".length) : null;

  let working: string | null = null;
  let from: WorkingFrom | null = null;
  const originHead = await gitOut(root, ["symbolic-ref", "--quiet", "refs/remotes/origin/HEAD"]);
  const named = originHead !== null && originHead.startsWith("refs/remotes/origin/") ? originHead.slice("refs/remotes/origin/".length) : null;
  if (named !== null && branches.includes(named)) [working, from] = [named, "origin-head"];
  else if (branches.length === 1) [working, from] = [branches[0], "only-branch"];
  else if (branches.includes("main")) [working, from] = ["main", "main"];
  else if (branches.includes("master")) [working, from] = ["master", "master"];
  else if (branches.length === 0 && current !== null) {
    return { branch: { working: current, from: "unborn", current, on_working: true, unmerged: [] }, count: 0 };
  }

  const unmerged: BranchStatus["unmerged"] = [];
  if (working !== null) {
    const base = `refs/heads/${working}`;
    if (current === null) {
      const commits = await countAhead(root, base, "HEAD");
      if (commits > 0) unmerged.push({ branch: null, commits });
    }
    for (const name of branches) {
      if (name === working) continue;
      const commits = await countAhead(root, base, `refs/heads/${name}`);
      if (commits > 0) unmerged.push({ branch: name, commits });
    }
  }
  return { branch: { working, from, current, on_working: current !== null && current === working, unmerged }, count: branches.length };
}

export type BranchWarning = Warning & InBoth;

export async function branchCheck(root: string): Promise<{ branch: BranchStatus | null; warning: BranchWarning | null }> {
  const found = await readBranches(root);
  return found === null ? { branch: null, warning: null } : { branch: found.branch, warning: branchWarning(found.branch, found.count) };
}

function branchWarning(branch: BranchStatus, count: number): BranchWarning | null {
  const warn = (make: (said: ReturnType<typeof branchTexts>) => string): BranchWarning => ({ code: "BRAIN_OFF_WORKING_BRANCH", ...withEnglish(() => make(branchTexts())) });
  const { working, current } = branch;
  if (working === null) return warn((said) => said.no_working(count, said.fix));
  if (current === null) return warn((said) => said.detached(working, said.fix));
  if (!branch.on_working) return warn((said) => said.elsewhere(current, working, said.fix));
  const named = branch.unmerged.filter((entry) => entry.branch !== null);
  if (named.length === 0) return null;
  const [first] = named;
  return warn((said) => said.unmerged(String(first!.branch), first!.commits, working, named.length > 1 ? said.more(named.length - 1) : "", said.fix));
}

function byName(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0;
}

async function countAhead(root: string, base: string, tip: string): Promise<number> {
  const out = await gitOut(root, ["rev-list", "--count", `${base}..${tip}`]);
  return out === null ? 0 : Number(out) || 0;
}

async function gitOut(root: string, args: string[]): Promise<string | null> {
  try {
    return (await exec("git", args, { cwd: root, encoding: "utf8" })).stdout.trim();
  } catch {
    return null;
  }
}
