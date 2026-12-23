import { resolve } from "node:path";
import { fileURLToPath } from "node:url";

import { fail, MACOS_CI_JOB, readList, tryCommand } from "./common.mjs";

const LAST_ATTEMPT = 3;
const NO_RUNNER = /not acquired by Runner/i;

export function rerunRefusal({ run, jobs, messages, heads }) {
  const job = jobs.find(({ name }) => name === MACOS_CI_JOB);
  if (job?.conclusion !== "cancelled") return `${MACOS_CI_JOB} ended ${job?.conclusion ?? "without a result"}, not cancelled`;
  if (jobs.some(({ steps = [] }) => steps.some(({ conclusion }) => conclusion === "failure"))) return "a step of this run failed";
  if ((job.steps ?? []).length > 0 || !messages.some((message) => NO_RUNNER.test(message))) return "GitHub doesn't say that the job got no runner";
  if (run.event === "pull_request" && !heads.includes(run.head_sha)) return "no open PR has this commit as its head";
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

function main(repo, id) {
  const run = read(`repos/${repo}/actions/runs/${id}`);
  const jobs = listed(`repos/${repo}/actions/runs/${id}/jobs?per_page=100`).flatMap((page) => page.jobs);
  const job = jobs.find(({ name }) => name === MACOS_CI_JOB);
  const messages = job?.conclusion === "cancelled" ? listed(`repos/${repo}/check-runs/${job.id}/annotations`).map(({ message }) => message) : [];
  const heads = listed(`repos/${repo}/commits/${run.head_sha}/pulls`).filter(({ state }) => state === "open").map(({ head }) => head.sha);
  const refusal = rerunRefusal({ run, jobs, messages, heads });
  if (refusal !== undefined) return process.stdout.write(`Not rerun: ${refusal}\n`);
  const rerun = tryCommand("gh", ["api", "--method", "POST", `repos/${repo}/actions/jobs/${job.id}/rerun`]);
  if (!rerun.ok) throw new Error(`cannot rerun ${MACOS_CI_JOB}: ${rerun.message}`);
  process.stdout.write(`${MACOS_CI_JOB} got no runner in attempt ${run.run_attempt}: it runs again\n`);
}

if (process.argv[1] !== undefined && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try { main(process.env.GITHUB_REPOSITORY, process.argv[2]); } catch (error) { fail(error.message); }
}
