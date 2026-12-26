import { resolve } from "node:path";
import { fileURLToPath } from "node:url";

import { fail, isPartOf, MACOS_CI_JOB, readList, REQUIRED_CI_JOBS, tryCommand } from "./common.mjs";

const LAST_ATTEMPT = 3;

const failedStep = ({ steps = [] }) => (steps ?? []).some(({ conclusion }) => conclusion === "failure");

export function rerunRefusal({ run, jobs, heads, otherRuns, otherJobs }) {
  const job = jobs.find(({ name }) => name === MACOS_CI_JOB);
  const parts = jobs.filter(({ name }) => isPartOf(MACOS_CI_JOB, name));
  const summingJobs = parts.length === 0 ? REQUIRED_CI_JOBS : [...REQUIRED_CI_JOBS, MACOS_CI_JOB];
  if (![job, ...parts].some((ended) => ended?.conclusion === "cancelled")) return `${MACOS_CI_JOB} ended ${job?.conclusion ?? "without a result"}, not cancelled`;
  if (jobs.some((ended) => !summingJobs.includes(ended.name) && failedStep(ended))) return "a step of this run failed";
  if (!heads.includes(run.head_sha)) return "this commit is neither an open PR's head nor main's newest";
  if (otherRuns.some(({ status }) => status !== "completed")) return "another CI run of this commit is still going";
  if (otherJobs.some(({ status, conclusion }) => status !== "completed" || conclusion === "success")) return `another ${MACOS_CI_JOB} of this commit is running or has passed`;
  if (run.run_attempt >= LAST_ATTEMPT) return `this was attempt ${run.run_attempt} of ${LAST_ATTEMPT}`;
  return undefined;
}

function read(path) {
  const result = tryCommand("gh", ["api", path]);
  if (!result.ok) throw new Error(`cannot read ${path}: ${result.message}`);
  return JSON.parse(result.stdout);
}

function listed(path) {
  const list = readList(path);
  if (!list.ok) throw new Error(`cannot read ${path}: ${list.message}`);
  return list.items;
}

function currentHeads(repo, { event, head_sha: sha }) {
  if (event !== "pull_request") return [read(`repos/${repo}/commits/main`).sha];
  return listed(`repos/${repo}/commits/${sha}/pulls`).filter(({ state }) => state === "open").map(({ head }) => head.sha);
}

function main(repo, id) {
  const run = read(`repos/${repo}/actions/runs/${id}`);
  const jobs = listed(`repos/${repo}/actions/runs/${id}/jobs?per_page=100`).flatMap((page) => page.jobs);
  const job = jobs.find(({ name }) => name === MACOS_CI_JOB);
  const otherRuns = listed(`repos/${repo}/actions/workflows/ci.yml/runs?head_sha=${run.head_sha}&per_page=100`).flatMap((page) => page.workflow_runs).filter((other) => other.id !== run.id);
  const otherJobs = listed(`repos/${repo}/commits/${run.head_sha}/check-runs?check_name=${MACOS_CI_JOB}&per_page=100`).flatMap((page) => page.check_runs).filter((other) => other.id !== job?.id);
  const refusal = rerunRefusal({ run, jobs, heads: currentHeads(repo, run), otherRuns, otherJobs });
  if (refusal !== undefined) return process.stdout.write(`Not rerun: ${refusal}\n`);
  const rerun = tryCommand("gh", ["api", "--method", "POST", `repos/${repo}/actions/runs/${id}/rerun-failed-jobs`]);
  if (!rerun.ok) throw new Error(`cannot rerun ${MACOS_CI_JOB}: ${rerun.message}`);
  process.stdout.write(`${MACOS_CI_JOB} was cancelled in attempt ${run.run_attempt}: the cancelled jobs run again\n`);
}

if (process.argv[1] !== undefined && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try { main(process.env.GITHUB_REPOSITORY, process.argv[2]); } catch (error) { fail(error.message); }
}
