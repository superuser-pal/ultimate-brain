import { appendFileSync } from "node:fs";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";

import { checkRunsAt, ciJobState, readList } from "./common.mjs";

export const PLANNING_FILES = ["build/TASKS.md", "build/HISTORY.md"];

const changesOnlyPlanning = (files) => files.length > 0 && files.every(({ filename, status }) => status === "modified" && PLANNING_FILES.includes(filename));

export function passedCommit({ job, head, commits, filesOf, stateAt }) {
  const byCommit = new Map(commits.map(({ sha, parents }) => [sha, parents.map((parent) => parent.sha)]));
  for (let sha = head; ;) {
    const parents = byCommit.get(sha) ?? [];
    if (parents.length !== 1 || !byCommit.has(parents[0])) return { reason: `no earlier commit of this PR that only planning files separate from the head has passed ${job}` };
    if (!changesOnlyPlanning(filesOf(sha))) return { reason: `${sha.slice(0, 7)} changes more than ${PLANNING_FILES.join(" and ")}` };
    sha = parents[0];
    const state = stateAt(sha, job);
    if (state === "passed") return { sha };
    if (state === "failed") return { reason: `${job} did not pass at ${sha.slice(0, 7)}` };
  }
}

function listed(path) {
  const list = readList(path);
  if (!list.ok) throw new Error(`cannot read ${path}: ${list.message}`);
  return list.items;
}

function stateOnGitHub(repo) {
  return (sha, job) => {
    const runs = checkRunsAt(repo, sha);
    if (!runs.ok) throw new Error(`cannot read the check runs of ${sha.slice(0, 7)}: ${runs.message}`);
    return ciJobState(runs.stdout, job);
  };
}

function main([pr, head]) {
  const { GITHUB_REPOSITORY: repo, GITHUB_JOB: job, GITHUB_OUTPUT: output } = process.env;
  let found;
  try {
    found = passedCommit({
      job, head,
      commits: listed(`repos/${repo}/pulls/${pr}/commits?per_page=100`),
      filesOf: (sha) => listed(`repos/${repo}/commits/${sha}`).flatMap((page) => page.files ?? []),
      stateAt: stateOnGitHub(repo),
    });
  } catch (error) {
    found = { reason: error.message };
  }
  if (found.sha === undefined) process.stdout.write(`The full suite runs: ${found.reason}\n`);
  else {
    appendFileSync(output, `passed=${found.sha}\n`);
    process.stdout.write(`The full suite is left out: ${job} passed at ${found.sha}, and only ${PLANNING_FILES.join(" and ")} changed since\n`);
  }
}

if (process.argv[1] !== undefined && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main(process.argv.slice(2));
