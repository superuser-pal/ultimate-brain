import { spawnSync } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { releaseProblems as commentProblems } from "./comments.mjs";
import { packageHash } from "../eval/e2e/lib/verdict.mjs";
import { scenarios } from "../eval/e2e/lib/scenarios.mjs";
import { verdictGate } from "./release-verdict.mjs";
import { ciWorkflowState, command, donePrNumbers, fail, isPrerelease, ROOT, sleep, taskEntries, tryCommand } from "./common.mjs";

const CI_POLL_MS = Number(process.env.UB_CI_POLL_MS ?? 20000);
const CI_POLLS = Number(process.env.UB_CI_POLLS ?? 30);

const semver = /^\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?$/;
const { version, dryRun, partialReason, results, readings, usage } = parseArguments(process.argv.slice(2));
if (usage || !semver.test(version ?? "")) fail('Usage: node scripts/release.mjs <version> [--dry-run] [--allow-partial "<reason>"] [--results <file>]… [--reading "<scenario>[/<agent>]=<record>"]…');
else {
  const failures = [];
  const worktrees = command("git", ["worktree", "list", "--porcelain"]).split("\n\n");
  const mainBlock = worktrees.find((block) => block.includes("branch refs/heads/main"));
  const mainPath = mainBlock?.match(/^worktree (.+)$/m)?.[1];
  if (mainPath === undefined || realpathSync(process.cwd()) !== realpathSync(mainPath)) failures.push("must run from the main worktree");
  if (tryCommand("git", ["branch", "--show-current"]).stdout !== "main") failures.push("must run on main");
  if (command("git", ["status", "--porcelain"]) !== "") failures.push("working tree is not clean");
  if (command("git", ["rev-parse", "HEAD"]) !== command("git", ["rev-parse", "origin/main"])) failures.push("HEAD is not level with origin/main");
  const held = JSON.parse(readFileSync(resolve(ROOT, "package.json"), "utf8")).version;
  if (comparePrecedence(version, held) < 0 && !(isPrerelease(version) && !isPrerelease(held) && version.split("-")[0] === held)) {
    failures.push(`package.json is already ${held}; release ${held} or later`);
  }
  const entries = taskEntries();
  const tasks = entries.filter((entry) => entry.release === version && entry.status !== "dropped");
  const base = version.split("-")[0];
  if (!entries.some((entry) => entry.status !== "dropped" && (entry.release === version || entry.release === base))) {
    failures.push(`no task has **Release:** ${version}; merge its PR first`);
  }
  const ahead = laterWork(entries, base);
  if (ahead.length > 0 && partialReason === undefined) {
    const lowest = ahead.map((entry) => entry.release).sort(comparePrecedence)[0];
    failures.push(`done tasks of a later release are on main: ${ahead.map(described).join(", ")}; release ${lowest} or later, or pass --allow-partial "<reason>"`);
  }
  const partial = ahead.length > 0 ? partialReason : undefined;
  for (const task of tasks) {
    if (task.status !== "done") failures.push(`${task.id} is ${task.status}, not done`);
    if (task.changelog?.trim() === "") failures.push(`${task.id} has an empty **Changelog:** line`);
    if (task.changelog === undefined) failures.push(`${task.id} has no **Changelog:** line`);
    if (donePrNumbers(task.suffix) === undefined) failures.push(`${task.id} has an invalid done suffix`);
  }
  failures.push(...npmProblems(), ...existingRelease(version), ...commentProblems(version));
  const verdict = endToEndVerdict(version, results, readings);
  failures.push(...verdict.problems);
  const repo = tryCommand("gh", ["repo", "view", "--json", "nameWithOwner", "--jq", ".nameWithOwner"]);
  const head = command("git", ["rev-parse", "HEAD"]);
  const ciState = () => {
    const runs = repo.ok ? tryCommand("gh", ["api", `repos/${repo.stdout}/actions/runs?head_sha=${head}&per_page=100`, "--jq", ".workflow_runs[] | [.name,.event,.head_branch,.status,.conclusion] | @tsv"]) : repo;
    return runs.ok ? ciWorkflowState(runs.stdout) : "unreadable";
  };
  let ci = ciState();
  const waiting = () => ci === "pending" || ci === "missing" || (ci === "unreadable" && repo.ok);
  for (let poll = 0; poll < CI_POLLS && failures.length === 0 && waiting(); poll++) {
    if (poll === 0) process.stderr.write("Waiting for CI on HEAD…\n");
    sleep(CI_POLL_MS);
    ci = ciState();
  }
  if (ci !== "success") failures.push(`CI is not green on HEAD (${ci})`);
  for (const [program, args] of [["npm", ["test"]], ["npm", ["run", "typecheck"]], ["npm", ["run", "test:package"]]]) {
    const result = tryCommand(program, args, { stdio: "inherit" });
    if (!result.ok) failures.push(`${program} ${args.join(" ")} failed`);
  }
  const skills = gatesSkills(version) ? skillsGate(version, repo.ok && repo.stdout !== "" ? repo.stdout : undefined, dryRun) : { problems: [] };
  failures.push(...skills.problems);
  if (failures.length > 0) fail(`Release refused: ${failures.join("; ")}`);
  else if (dryRun) {
    process.stdout.write(`${releaseSection(version, tasks, "YYYY-MM-DD", skills.line)}\n`);
    if (verdict.lines.length > 0) process.stdout.write(`${verdict.lines.join("\n")}\n`);
    process.stdout.write(`Would release ${version}${isPrerelease(version) ? " to npm@next" : ""}${partial === undefined ? "" : `, partial (${ahead.map(described).join(", ")} stays out): ${partial}`}\n`);
  }
  else {
    command("npm", ["version", version, "--no-git-tag-version", ...(version === held ? ["--allow-same-version"] : [])], { stdio: "inherit" });
    const date = new Date().toISOString().slice(0, 10);
    const dated = writeReleaseSection(readFileSync(resolve(ROOT, "CHANGELOG.md"), "utf8"), version, releaseSection(version, tasks, date, skills.line));
    writeFileSync(resolve(ROOT, "CHANGELOG.md"), dated);
    const publishArgs = ["publish", ...(isPrerelease(version) ? ["--tag", "next"] : [])];
    const staged = tryCommand("git", ["add", "package.json", "package-lock.json", "CHANGELOG.md"]);
    const body = [...(partial === undefined ? [] : ["-m", `Partial release: ${partial}\nOn main and not in it: ${ahead.map(described).join(", ")}`]), ...(verdict.lines.length > 0 ? ["-m", verdict.lines.join("\n")] : [])];
    const committed = staged.ok ? tryCommand("git", ["commit", "-m", version, ...body]) : staged;
    const tagged = committed.ok ? tryCommand("git", ["tag", "-a", `v${version}`, "-m", version]) : committed;
    if (!tagged.ok) {
      fail(`Release stopped before publishing: ${tagged.message.split("\n")[0]}. Nothing was published or pushed.\n`
        + `The checkout holds only this release's edits${committed.ok ? ` and the commit ${version}` : ""}; undo with: git reset --hard origin/main`);
    }
    else if (!tryCommand("npm", publishArgs, { stdio: "inherit" }).ok) {
      fail(`npm ${publishArgs.join(" ")} failed. The commit ${version} and the tag v${version} exist only here; don't run release.mjs again.\n`
        + `Fix the cause (npm whoami, npm login), then from this checkout run: npm ${publishArgs.join(" ")} && UB_RELEASE=1 git push --follow-tags`);
    }
    else if (!tryCommand("git", ["push", "--follow-tags"], { env: { ...process.env, UB_RELEASE: "1" }, stdio: "inherit" }).ok) {
      fail(`${version} is published on npm, but the push failed. Fix the cause, then from this checkout run: UB_RELEASE=1 git push --follow-tags`);
    }
  }
}

function parseArguments(args) {
  const parsed = { version: undefined, dryRun: false, partialReason: undefined, results: [], readings: [], usage: false };
  for (let index = 0; index < args.length; index += 1) {
    const arg = args[index];
    const inline = /^--allow-partial=(.*)$/s.exec(arg);
    if (arg === "--dry-run" && !parsed.dryRun) parsed.dryRun = true;
    else if ((arg === "--allow-partial" || inline !== null) && parsed.partialReason === undefined) {
      const reason = inline === null ? args[++index] : inline[1];
      if (reason === undefined || reason.trim() === "" || reason.startsWith("--")) parsed.usage = true;
      else parsed.partialReason = reason.trim();
    }
    else if (arg === "--results" || arg === "--reading") {
      const value = args[++index];
      if (value === undefined || value.trim() === "" || value.startsWith("--")) parsed.usage = true;
      else parsed[arg === "--results" ? "results" : "readings"].push(value.trim());
    }
    else if (!arg.startsWith("--") && parsed.version === undefined) parsed.version = arg;
    else parsed.usage = true;
  }
  return parsed;
}

function endToEndVerdict(version, paths, readingTexts) {
  const name = JSON.parse(readFileSync(resolve(ROOT, "package.json"), "utf8")).name;
  const hashOf = (candidate) => {
    const folder = mkdtempSync(join(tmpdir(), "ub-release-candidate-"));
    try {
      const packed = tryCommand("npm", ["pack", `${name}@${candidate}`, "--pack-destination", folder, "--silent"], { cwd: folder });
      if (!packed.ok) return { problem: `cannot fetch ${name}@${candidate} from npm to read its hash: ${packed.message.split("\n")[0]}` };
      return { hash: packageHash(join(folder, packed.stdout.split("\n").pop())) };
    }
    catch (error) { return { problem: `cannot read the hash of ${name}@${candidate}: ${error.message.split("\n")[0]}` }; }
    finally { rmSync(folder, { recursive: true, force: true }); }
  };
  const tags = tryCommand("git", ["tag", "--points-at", "HEAD"]);
  const gate = verdictGate({ version, paths: paths.map((p) => resolve(p)), readingTexts, tags: tags.ok ? tags.stdout : "", hashOf, all: scenarios() });
  for (const warning of gate.warnings) process.stderr.write(`Warning: ${warning}\n`);
  return gate;
}

function laterWork(entries, base) {
  const changelogPath = resolve(ROOT, "CHANGELOG.md");
  const changelog = existsSync(changelogPath) ? readFileSync(changelogPath, "utf8") : "";
  const released = new Set([...changelog.matchAll(/^## (\S+) — \d{4}-\d{2}-\d{2}/gm)].map((match) => match[1]));
  return entries.filter((entry) => entry.status === "done" && semver.test(entry.release) && !released.has(entry.release)
    && !/^\s*development only\b/.test(entry.changelog ?? "") && comparePrecedence(base, entry.release) < 0);
}

function described(entry) { return `${entry.id} (${entry.release})`; }

function comparePrecedence(left, right) {
  const parse = (value) => { const [core, pre] = value.split(/-(.*)/s); return { core: core.split(".").map(Number), pre: pre === undefined ? [] : pre.split(".") }; };
  const [a, b] = [parse(left), parse(right)];
  for (let index = 0; index < 3; index += 1) if (a.core[index] !== b.core[index]) return a.core[index] - b.core[index];
  if (a.pre.length === 0 || b.pre.length === 0) return b.pre.length - a.pre.length;
  for (let index = 0; index < Math.min(a.pre.length, b.pre.length); index += 1) {
    const [x, y] = [a.pre[index], b.pre[index]];
    if (x === y) continue;
    const [xNumber, yNumber] = [/^\d+$/.test(x), /^\d+$/.test(y)];
    if (xNumber && yNumber) return Number(x) - Number(y);
    if (xNumber !== yNumber) return xNumber ? -1 : 1;
    return x < y ? -1 : 1;
  }
  return a.pre.length - b.pre.length;
}

function existingRelease(version) {
  const problems = [];
  if (tryCommand("git", ["tag", "-l", `v${version}`]).stdout) problems.push(`tag v${version} already exists here`);
  if (tryCommand("git", ["ls-remote", "--tags", "origin", `refs/tags/v${version}`]).stdout) problems.push(`tag v${version} already exists on origin`);
  const name = JSON.parse(readFileSync(resolve(ROOT, "package.json"), "utf8")).name;
  if (tryCommand("npm", ["view", `${name}@${version}`, "version"]).stdout) problems.push(`${name}@${version} is already on npm`);
  return problems;
}

function npmProblems() {
  const name = JSON.parse(readFileSync(resolve(ROOT, "package.json"), "utf8")).name;
  const user = tryCommand("npm", ["whoami"]);
  if (!user.ok || user.stdout === "") return [`npm is not logged in (npm whoami: ${user.ok ? "no user" : user.message.split("\n")[0]}); run npm login`];
  const owners = tryCommand("npm", ["owner", "ls", name]);
  if (!owners.ok) return /E404|404 Not Found/.test(owners.message) ? [] : [`cannot read the npm owners of ${name}: ${owners.message.split("\n")[0]}`];
  const names = owners.stdout.split("\n").map((line) => line.split(" ")[0]);
  return names.includes(user.stdout) ? [] : [`npm user ${user.stdout} is not an owner of ${name} (owners: ${names.filter(Boolean).join(", ")}); npm logout, then npm login as an owner`];
}

function gatesSkills(version) {
  const [major, minor] = version.split(".").map(Number);
  return major > 0 || minor >= 9;
}

function skillsGate(version, repo, dryRun) {
  const script = fileURLToPath(new URL("./skills-integration.mjs", import.meta.url));
  const args = ["--no-warnings", "--experimental-strip-types", script, "--json", "--root", ROOT, "--release", version, ...(repo === undefined ? [] : ["--repo", repo]), ...(dryRun ? ["--dry-run"] : [])];
  const run = spawnSync(process.execPath, args, { cwd: ROOT, encoding: "utf8" });
  let result;
  try { result = JSON.parse(run.stdout); } catch { return { problems: [`skills integration check failed: ${(run.stderr || run.error?.message || "no output").trim().split("\n")[0]}`] }; }
  for (const warning of result.warnings ?? []) process.stderr.write(`Warning: ${warning}\n`);
  const tested = result.block?.tested;
  const line = tested === undefined ? undefined : `Skills: ${tested.name} ${tested.name === "ultimate-brain" ? version : tested.version} (${tested.integrity})`;
  return { problems: result.problems, line };
}

function releaseSection(version, tasks, date, skillsLine) {
  const lines = tasks.map((task) => `- ${task.id} (${donePrNumbers(task.suffix).map((number) => `#${number}`).join(", ")}): ${task.changelog.trim()}`);
  return [`## ${version} — ${date}`, "", ...lines, ...(skillsLine === undefined ? [] : ["", skillsLine])].join("\n");
}

function writeReleaseSection(changelog, version, section) {
  const heading = `## ${version} — unreleased`;
  const start = changelog.indexOf(heading);
  if (start === -1) {
    const firstSection = changelog.search(/^## /m);
    const before = firstSection === -1 ? changelog : changelog.slice(0, firstSection);
    const after = firstSection === -1 ? "" : changelog.slice(firstSection);
    const separator = before === "" || before.endsWith("\n\n") ? "" : before.endsWith("\n") ? "\n" : "\n\n";
    return `${before}${separator}${section}\n\n${after}`;
  }
  const after = changelog.indexOf("\n## ", start + heading.length);
  return `${changelog.slice(0, start)}${section}${after === -1 ? "\n" : `\n\n${changelog.slice(after + 1)}`}`;
}
