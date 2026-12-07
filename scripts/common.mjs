import { execFileSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

// Tests provide UB_ROOT to exercise the scripts against an isolated repository.
export const ROOT = process.env.UB_ROOT ?? resolve(dirname(fileURLToPath(import.meta.url)), "..");

/** Room for a large command output: Node's 1 MB default is too small for a release's history file (CC-419). */
const MAX_OUTPUT = 64 * 1024 * 1024;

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

/** build/TASKS.md followed by build/HISTORY.md, the done releases moved out of it (CC-94), when that exists. */
export function taskFiles() {
  const history = resolve(ROOT, "build/HISTORY.md");
  return readFileSync(resolve(ROOT, "build/TASKS.md"), "utf8") + (existsSync(history) ? `\n${readFileSync(history, "utf8")}` : "");
}

/** A file's text at a commit, or "" when the file is not there; for build/HISTORY.md, which older commits lack. */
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

/**
 * The first thing wrong with a branch's task rows (`head`) against the rows it started from (`base`), or undefined: its own task has no
 * row, a row or a `**Changelog:**` line of the base is gone, or its own `**Changelog:**` line is missing or empty. CI's pr-format and the
 * pre-push hook (`task.mjs check`, CC-301) both ask this.
 */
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

export function slug(value) {
  return value.normalize("NFKD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
}

export function isPrerelease(version) { return version.includes("-"); }

export function donePrNumbers(suffix) {
  const match = /^ \(#(\d+(?:, #\d+)*)(?:; .+)?\)$/.exec(suffix);
  return match?.[1].split(", #").map(Number);
}

/** A commit's check runs, one `name\tstatus\tconclusion` line each (GitHub's newest run of each check in each suite). Read by `merge.mjs` and `readinessProblems`. */
export function checkRunsAt(repo, sha) {
  return tryCommand("gh", ["api", `repos/${repo}/commits/${sha}/check-runs`, "--paginate", "--jq", ".check_runs[] | [.name,.status,.conclusion] | @tsv"]);
}

function checkRuns(tsv) {
  return tsv.split("\n").filter(Boolean).map((line) => line.split("\t")).map(([name, status, conclusion = ""]) => ({ name, status, conclusion }));
}

/** CI passed when every check run (`checkRunsAt`'s lines) completed as success, skipped or neutral, and at least one succeeded (a job that doesn't apply to the event is skipped). */
export function checksPassed(tsv) {
  const runs = checkRuns(tsv);
  return runs.some(({ conclusion }) => conclusion === "success")
    && runs.every(({ status, conclusion }) => status === "completed" && ["success", "skipped", "neutral"].includes(conclusion));
}

/** The CI jobs `merge-ready` waits for on a PR's head commit (decision 0124). */
export const REQUIRED_CI_JOBS = ["test", "test-windows"];

/**
 * What keeps `REQUIRED_CI_JOBS` from having passed at `sha`, as one problem naming each job, or undefined (decision 0124). `tsv` is `checkRunsAt`'s.
 * Every run of a job counts (CI runs on `push` and on `pull_request`), and each must end `success`: unlike `checksPassed`, a skipped or neutral job
 * is no pass, since neither job has a condition that skips it on a PR. A job still running is named as running even beside a failed run of it.
 */
export function ciJobsProblem(tsv, sha) {
  const runs = checkRuns(tsv);
  const states = REQUIRED_CI_JOBS.map((job) => {
    const own = runs.filter(({ name }) => name === job);
    if (own.length === 0) return `${job} has not run`;
    if (own.some(({ status }) => status !== "completed")) return `${job} is running`;
    const failed = own.find(({ conclusion }) => conclusion !== "success");
    return failed === undefined ? undefined : `${job} ended ${failed.conclusion || "without a conclusion"}`;
  }).filter((state) => state !== undefined);
  return states.length === 0 ? undefined : `CI at ${String(sha).slice(0, 7)}: ${states.join(", ")}`;
}

/**
 * True when the newest `push` run of the `CI` workflow on branch `main` finished green. `tsv` is one `name\tevent\tbranch\tstatus\tconclusion` line per
 * workflow run, newest first. Other workflows (`merge-ready` runs on comments and attaches to main's HEAD) and runs for a tag or another branch at the same
 * SHA do not count: `main-guard` runs only for `refs/heads/main`.
 */
export function ciWorkflowPassed(tsv) {
  return ciWorkflowState(tsv) === "success";
}

/** The newest `CI` push run on `main` in `tsv` (as for `ciWorkflowPassed`): `missing`, `pending` (not completed), `success` or `failure`. */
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

/** The note `merge.mjs --reviewed-by-user` writes into the merge commit body; main-guard accepts it in place of a pass. */
export const REVIEW_OVERRIDE_NOTE = "Review gate overridden by user.";

/** A file's text at a commit, read through the GitHub contents API. */
/** A file at a ref, in the contents API's raw form: its JSON form leaves out the content of a file over 1 MB (CC-419). Not trimmed. */
export function contentAt(repo, path, ref) {
  try {
    const stdout = execFileSync("gh", ["api", `repos/${repo}/contents/${path}?ref=${ref}`, "-H", "Accept: application/vnd.github.raw"], { cwd: ROOT, encoding: "utf8", maxBuffer: MAX_OUTPUT, stdio: ["ignore", "pipe", "pipe"] });
    return { ok: true, stdout: String(stdout ?? "") };
  } catch (error) { return { ok: false, message: String(error.stderr || error.message).trim() }; }
}

/** Who may pass a PR, by its branch prefix: never the author. A `claude/` PR is passed by Codex or by the Claude reviewer sub-agent (decision 0063). */
export function reviewersFor(author) {
  return author === "codex" ? ["Claude Code"] : ["Codex", "Claude reviewer"];
}

/**
 * True when a reviewer for `author` (the branch prefix) posted `Review (<reviewer>): pass at <sha>` naming `head` (decisions 0038, 0063).
 * Only the repo owner's account counts: every agent posts through it (Codex on #154, Claude Code on #91, #94 and #99), so a comment from anyone else is no review. An operational assumption (build/TASKS.md, CC-85):
 * the check sees the verdict's text, not which agent wrote it (decision 0063).
 */
export function hasOtherAgentPass(repo, pr, head, author) {
  const endpoint = [`repos/${repo}/pulls/${pr}/reviews`, `repos/${repo}/issues/${pr}/comments`];
  const verdict = new RegExp(`^Review \\((?:${reviewersFor(author).join("|")})\\): pass at ([0-9a-f]{7,})\\b`, "i");
  return endpoint.some((path) => {
    const result = tryCommand("gh", ["api", path, "--paginate", "--slurp"]);
    if (!result.ok) return false;
    try {
      return JSON.parse(result.stdout).flat().some((item) => {
        const match = verdict.exec(item.body ?? "");
        return item.user?.login?.toLowerCase() === repo.split("/")[0].toLowerCase() && match !== null && head.toLowerCase().startsWith(match[1].toLowerCase());
      });
    } catch {
      return false;
    }
  });
}

/** Block this process for `ms` milliseconds. */
export function sleep(ms) {
  Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);
}

/**
 * What must hold before a PR is merged, besides mergeability, which GitHub shows itself (decision 0040): the branch and title format, a base of `main`,
 * every box ticked, CI's `test` and `test-windows` passed on the head commit (decision 0124), the task `done` with this PR's number, and a reviewer's
 * pass naming the head. `skipPass` drops the last one (`merge.mjs --reviewed-by-user`). Returns the problems, empty when ready.
 */
export function readinessProblems(repo, pr, details, { skipPass = false } = {}) {
  const problems = [];
  const branch = /^(claude|codex)\/((?:CC|CX)-\d+)-/.exec(details.headRefName ?? "");
  if (branch === null) problems.push("branch must be claude|codex/<CC|CX>-N-…");
  else if (!new RegExp(`^${branch[2]}:`).test(details.title ?? "")) problems.push("title must start with its task id and colon");
  if (/^- \[ \]/m.test(details.body ?? "")) problems.push("unticked checklist boxes");
  // A stacked PR merges only once the PR below it is merged and it is retargeted to main (decision 0046).
  if (details.baseRefName !== undefined && details.baseRefName !== "main") problems.push(`base is ${details.baseRefName}: merge the PR below first, then retarget this one to main`);
  const checks = checkRunsAt(repo, details.headRefOid);
  const ci = checks.ok ? ciJobsProblem(checks.stdout, details.headRefOid) : `cannot read CI's check runs: ${checks.message}`;
  if (ci !== undefined) problems.push(ci);
  if (branch !== null) {
    // The row may have moved to build/HISTORY.md (CC-94), as when a PR only corrects a done row.
    const tasks = contentAt(repo, "build/TASKS.md", details.headRefOid);
    const history = tasks.ok ? optionalContentAt(repo, "build/HISTORY.md", details.headRefOid) : tasks;
    const rows = history.ok ? { ok: true, stdout: `${tasks.stdout}\n${history.stdout}` } : history;
    const task = rows.ok ? taskEntries(rows.stdout).find((entry) => entry.id === branch[2]) : undefined;
    if (!rows.ok) problems.push(`cannot read PR task row: ${rows.message}`);
    else if (task?.status !== "done" || !donePrNumbers(task.suffix)?.includes(Number(pr))) {
      problems.push(`${branch[2]} is ${task === undefined ? "missing" : `\`${task.status}\`${task.suffix}`}, not \`done\` (#${pr})`);
    }
    if (!skipPass && !hasOtherAgentPass(repo, pr, details.headRefOid, branch[1])) {
      problems.push(`no pass from the other agent (${reviewersFor(branch[1]).join(" or ")}) at ${String(details.headRefOid).slice(0, 7)}`);
    }
  }
  return problems;
}
