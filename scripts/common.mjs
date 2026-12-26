import { execFileSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

export const ROOT = process.env.UB_ROOT ?? resolve(dirname(fileURLToPath(import.meta.url)), "..");

const MAX_OUTPUT = 64 * 1024 * 1024;
const READ_TRIES = 3;
const READ_RETRY_MS = Number(process.env.UB_READ_RETRY_MS ?? 2000);

export function command(command, args, options = {}) {
  return String(execFileSync(command, args, { cwd: ROOT, encoding: "utf8", maxBuffer: MAX_OUTPUT, stdio: ["ignore", "pipe", "pipe"], ...options }) ?? "").trim();
}

export function tryCommand(commandName, args, options = {}) {
  try { return { ok: true, stdout: command(commandName, args, options) }; }
  catch (error) { return { ok: false, message: String(error.stderr || error.message).trim() }; }
}

export function fail(message) {
  process.stderr.write(`${message}\n`);
  process.exitCode = 1;
}

export function taskFiles() {
  const history = resolve(ROOT, "build/HISTORY.md");
  return readFileSync(resolve(ROOT, "build/TASKS.md"), "utf8") + (existsSync(history) ? `\n${readFileSync(history, "utf8")}` : "");
}

export function optionalContentAt(repo, path, ref) {
  const result = contentAt(repo, path, ref);
  return result.ok || !/\(HTTP 404\)/.test(result.message) ? result : { ok: true, stdout: "" };
}

export function taskEntries(tasks = taskFiles()) {
  const entries = [];
  const pattern = /^### ((?:CC|CX)-\d+) · (.+?) · `([^`]+)`([^\n]*)\n\*\*Release:\*\* ([^\n]+)(?:\n\*\*Changelog:\*\*(.*))?$/gm;
  for (const match of tasks.matchAll(pattern)) {
    entries.push({
      id: match[1],
      title: match[2],
      status: match[3],
      suffix: match[4],
      release: match[5],
      changelog: match[6],
      offset: match.index,
    });
  }
  return entries;
}

export function taskRowProblem(id, base, head) {
  const task = head.find((entry) => entry.id === id);
  const missingHeadings = base.filter((entry) => !head.some((headTask) => headTask.id === entry.id)).map((entry) => entry.id);
  const missingChangelog = base.filter((entry) => entry.changelog !== undefined && head.find((headTask) => headTask.id === entry.id)?.changelog === undefined).map((entry) => entry.id);
  if (task === undefined) return `PR has no row for its task ${id}: keep its row in build/TASKS.md`;
  if (missingHeadings.length > 0) return `PR loses task heading(s): ${missingHeadings.join(", ")}`;
  if (missingChangelog.length > 0) return `PR loses **Changelog:** line(s): ${missingChangelog.join(", ")}: the line sits directly below **Release:**`;
  if (task.changelog === undefined) return `PR task ${id} has no **Changelog:** line`;
  return task.changelog.trim() === "" ? `PR task ${id} has an empty **Changelog:** line` : undefined;
}

export function liveOnlyChecks(release, tasks = taskFiles()) {
  return taskEntries(tasks).filter((entry) => entry.release === release && entry.status !== "dropped").flatMap(({ id, offset }) => {
    const row = tasks.slice(offset).split(/\n(?=#{2,3} )/, 1)[0];
    return [...row.matchAll(/^\*\*Live-only:\*\* (.+)$/gm)].map((match) => ({ id, check: match[1] }));
  });
}

export function statusColumnProblem(tasks) {
  const lines = tasks.split("\n").flatMap((line, index) => (/^\| Task \|.*\| Status \|\s*$/.test(line) ? [`build/TASKS.md:${index + 1}`] : []));
  return lines.length === 0 ? undefined : `PR has a task table with a Status column (${lines.join(", ")}): a task's status is only in its heading`;
}

function tableRowLines(files) {
  const lines = new Map();
  for (const { path, text } of files) {
    text.split("\n").forEach((line, index) => {
      const id = /^\|\s*((?:CC|CX)-\d+)\s*\|/.exec(line)?.[1];
      if (id !== undefined) lines.set(id, [...(lines.get(id) ?? []), `${path}:${index + 1}`]);
    });
  }
  return lines;
}

export function repeatedTableRowProblem(baseFiles, headFiles) {
  const before = tableRowLines(baseFiles);
  const repeated = [...tableRowLines(headFiles)].filter(([id, lines]) => lines.length > Math.max(1, before.get(id)?.length ?? 0));
  if (repeated.length === 0) return undefined;
  return `PR has more than one table row for ${repeated.map(([id, lines]) => `${id} (${lines.join(", ")})`).join("; ")}: keep one row per task`;
}

export function sharedDecisionNumberProblem({ start, main, head }) {
  const [inStart, inMain, inHead] = [start, main, head].map((paths) => new Set(paths));
  const merged = [...new Set([...main, ...head])].filter((path) => !inStart.has(path) || (inMain.has(path) && inHead.has(path)));
  const byNumber = new Map();
  for (const path of merged.sort()) {
    const number = /^decisions\/(\d{4})-[^/]*\.md$/.exec(path)?.[1];
    if (number !== undefined) byNumber.set(number, [...(byNumber.get(number) ?? []), path]);
  }
  const shared = [...byNumber].filter(([, paths]) => paths.length > 1 && paths.some((path) => !inMain.has(path)));
  if (shared.length === 0) return undefined;
  return `PR merged into main has more than one decision numbered ${shared.map(([number, paths]) => `${number} (${paths.join(", ")})`).join("; ")}: take a free number (node scripts/task.mjs next-id)`;
}

export function slug(value) {
  return value.normalize("NFKD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
}

export function isPrerelease(version) { return version.includes("-"); }

export function donePrNumbers(suffix) {
  const match = /^ \(#(\d+(?:, #\d+)*)(?:; .+)?\)$/.exec(suffix);
  return match?.[1].split(", #").map(Number);
}

export function checkRunsAt(repo, sha) {
  return tryCommand("gh", ["api", `repos/${repo}/commits/${sha}/check-runs`, "--paginate", "--jq", ".check_runs[] | [.name,.status,.conclusion,.check_suite.id] | @tsv"]);
}

function checkRuns(tsv) {
  return tsv.split("\n").filter(Boolean).map((line) => line.split("\t")).map(([name, status, conclusion = "", suite = ""]) => ({ name, status, conclusion, suite }));
}

export const REQUIRED_CI_JOBS = ["test", "test-windows"];
export const MACOS_CI_JOB = "test-macos";
const JOB_PARTS = new Map([...REQUIRED_CI_JOBS, MACOS_CI_JOB].map((job) => [job, new RegExp(`^${job}-(?:part(?: \\(\\d+\\))?|package)$`)]));
export const isPartOf = (job, name) => JOB_PARTS.get(job).test(name);
const jobOfPart = (name) => [...JOB_PARTS.keys()].find((job) => isPartOf(job, name));
const SAYS_NOTHING = ["cancelled", "skipped", ""];

const saysSomething = ({ status, conclusion }) => status === "completed" && !SAYS_NOTHING.includes(conclusion);
const hasFailed = (run) => saysSomething(run) && run.conclusion !== "success";

function jobFromParts(job, own, parts) {
  if (parts.some(hasFailed)) return [{ name: job, status: "completed", conclusion: "failure" }];
  if (parts.some(({ status }) => status !== "completed")) return [{ name: job, status: "in_progress", conclusion: "" }];
  if (parts.every(({ conclusion }) => conclusion === "success")) return own;
  return own.map((run) => (saysSomething(run) ? { ...run, conclusion: "cancelled" } : run));
}

function withoutUnnumberedLeftovers(runs) {
  const numbered = new Set(runs.filter(({ name }) => / \(\d+\)$/.test(name)).map(({ name, suite }) => `${suite} ${name.replace(/ \(\d+\)$/, "")}`));
  return runs.filter(({ name, suite }) => jobOfPart(name) === undefined || !numbered.has(`${suite} ${name}`));
}

function readThroughParts(runs) {
  let read = runs;
  for (const job of JOB_PARTS.keys()) {
    for (const suite of new Set(runs.map((run) => run.suite))) {
      const parts = runs.filter((run) => run.suite === suite && isPartOf(job, run.name));
      if (parts.length === 0) continue;
      const isOwn = (run) => run.suite === suite && run.name === job;
      read = [...read.filter((run) => !isOwn(run)), ...jobFromParts(job, runs.filter(isOwn), parts).map((run) => ({ ...run, suite }))];
    }
  }
  return read;
}

function withoutCancelledDuplicates(runs) {
  const passed = new Set(runs.filter(({ conclusion }) => conclusion === "success").map(({ name }) => name));
  return runs.filter(({ name, conclusion }) => conclusion !== "cancelled" || !(passed.has(name) || passed.has(jobOfPart(name))));
}

const countedRuns = (tsv) => withoutCancelledDuplicates(readThroughParts(withoutUnnumberedLeftovers(checkRuns(tsv))));

export function checksPassed(tsv, { macosNeeded = true } = {}) {
  const runs = countedRuns(tsv).filter((run) => macosNeeded || (run.name !== MACOS_CI_JOB && !isPartOf(MACOS_CI_JOB, run.name)) || hasFailed(run));
  return runs.some(({ conclusion }) => conclusion === "success")
    && runs.every(({ status, conclusion }) => status === "completed" && ["success", "skipped", "neutral"].includes(conclusion));
}

export function ciJobsProblem(tsv, sha, { macosNeeded = true } = {}) {
  const runs = countedRuns(tsv);
  const states = [...REQUIRED_CI_JOBS, MACOS_CI_JOB].map((job) => {
    const own = runs.filter(({ name }) => name === job);
    const failed = own.find(hasFailed) ?? own.find(({ status, conclusion }) => status === "completed" && conclusion !== "success");
    if (job === MACOS_CI_JOB && !macosNeeded) return failed !== undefined && hasFailed(failed) ? `${job} ended ${failed.conclusion}` : undefined;
    if (own.length === 0) return `${job} has not run`;
    if (own.some(({ status }) => status !== "completed")) return `${job} is running`;
    return failed === undefined ? undefined : `${job} ended ${failed.conclusion || "without a conclusion"}`;
  }).filter((state) => state !== undefined);
  return states.length === 0 ? undefined : `CI at ${String(sha).slice(0, 7)}: ${states.join(", ")}`;
}

export function ciJobState(tsv, job) {
  const own = countedRuns(tsv).filter(({ name }) => name === job);
  if (own.some(({ status, conclusion }) => status === "completed" && !["success", "cancelled"].includes(conclusion))) return "failed";
  return own.length > 0 && own.every(({ conclusion }) => conclusion === "success") ? "passed" : "unfinished";
}

export function ciWorkflowPassed(tsv) {
  return ciWorkflowState(tsv) === "success";
}

export function ciWorkflowState(tsv) {
  const runs = tsv.split("\n").filter(Boolean).map((line) => line.split("\t"));
  const latest = runs.find(([name, event, branch]) => name === "CI" && event === "push" && branch === "main");
  if (latest === undefined) return "missing";
  if (latest[3] !== "completed") return "pending";
  return latest[4] === "success" ? "success" : "failure";
}

export function packageVersion() {
  const file = resolve(ROOT, "package.json");
  return existsSync(file) ? JSON.parse(readFileSync(file, "utf8")).version : undefined;
}

export const REVIEW_OVERRIDE_NOTE = "Review gate overridden by user.";

export function contentAt(repo, path, ref) {
  try {
    const stdout = execFileSync("gh", ["api", `repos/${repo}/contents/${path}?ref=${ref}`, "-H", "Accept: application/vnd.github.raw"], { cwd: ROOT, encoding: "utf8", maxBuffer: MAX_OUTPUT, stdio: ["ignore", "pipe", "pipe"] });
    return { ok: true, stdout: String(stdout ?? "") };
  } catch (error) { return { ok: false, message: String(error.stderr || error.message).trim() }; }
}

export function reviewersFor(author) {
  return author === "codex" ? [] : ["Codex", "Claude reviewer"];
}

export function readList(path) {
  let message;
  for (let attempt = 1; attempt <= READ_TRIES; attempt++) {
    if (attempt > 1) sleep(READ_RETRY_MS);
    const result = tryCommand("gh", ["api", path, "--paginate", "--slurp"]);
    if (!result.ok) { message = result.message; continue; }
    try { return { ok: true, items: JSON.parse(result.stdout).flat() }; }
    catch { message = "GitHub's answer is not JSON"; }
  }
  return { ok: false, message };
}

function passProblem(repo, pr, head, author) {
  const reviewers = reviewersFor(author).join("|");
  const verdict = new RegExp(`^Review \\((?:${reviewers})\\): pass at ([0-9a-f]{7,})\\b`, "i");
  const isPass = (item) => {
    const match = verdict.exec(item.body ?? "");
    return item.user?.login?.toLowerCase() === repo.split("/")[0].toLowerCase() && match !== null && head.toLowerCase().startsWith(match[1].toLowerCase());
  };
  let unread;
  for (const path of [`repos/${repo}/pulls/${pr}/reviews`, `repos/${repo}/issues/${pr}/comments`]) {
    const list = readList(path);
    if (list.ok && list.items.some(isPass)) return undefined;
    if (!list.ok) unread ??= list.message;
  }
  if (unread !== undefined) return `cannot read the PR's reviews and comments: ${unread}`;
  return `no pass from the other agent (${reviewersFor(author).join(" or ")}) at ${String(head).slice(0, 7)}`;
}

export function sleep(ms) {
  Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);
}

export function readinessProblems(repo, pr, details, { skipPass = false, macosNeeded = true } = {}) {
  const problems = [];
  const branch = /^(claude|codex)\/((?:CC|CX)-\d+)-/.exec(details.headRefName ?? "");
  if (branch === null) problems.push("branch must be claude|codex/<CC|CX>-N-…");
  else if (!new RegExp(`^${branch[2]}:`).test(details.title ?? "")) problems.push("title must start with its task id and colon");
  if (/^- \[ \]/m.test(details.body ?? "")) problems.push("unticked checklist boxes");
  if (details.baseRefName !== undefined && details.baseRefName !== "main") problems.push(`base is ${details.baseRefName}: merge the PR below first, then retarget this one to main`);
  const checks = checkRunsAt(repo, details.headRefOid);
  const ci = checks.ok ? ciJobsProblem(checks.stdout, details.headRefOid, { macosNeeded }) : `cannot read CI's check runs: ${checks.message}`;
  if (ci !== undefined) problems.push(ci);
  if (branch !== null) {
    const tasks = contentAt(repo, "build/TASKS.md", details.headRefOid);
    const history = tasks.ok ? optionalContentAt(repo, "build/HISTORY.md", details.headRefOid) : tasks;
    const rows = history.ok ? { ok: true, stdout: `${tasks.stdout}\n${history.stdout}` } : history;
    const task = rows.ok ? taskEntries(rows.stdout).find((entry) => entry.id === branch[2]) : undefined;
    if (!rows.ok) problems.push(`cannot read PR task row: ${rows.message}`);
    else if (task?.status !== "done" || !donePrNumbers(task.suffix)?.includes(Number(pr))) {
      problems.push(`${branch[2]} is ${task === undefined ? "missing" : `\`${task.status}\`${task.suffix}`}, not \`done\` (#${pr})`);
    }
    if (!skipPass && reviewersFor(branch[1]).length > 0) {
      const pass = passProblem(repo, pr, details.headRefOid, branch[1]);
      if (pass !== undefined) problems.push(pass);
    }
  }
  return problems;
}
