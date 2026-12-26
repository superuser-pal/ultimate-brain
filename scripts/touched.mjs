import { spawnSync } from "node:child_process";
import { copyFileSync, existsSync, linkSync, mkdirSync, mkdtempSync, readdirSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { extname, join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { parseArgs } from "node:util";

import { command, fail, ROOT, tryCommand } from "./common.mjs";
import { readerOf, touchedTests } from "./test-reach.mjs";

const USAGE = `Usage: npm run touched [-- [<base>] [--all] [--list] [--why]]
  Runs the test files nearest to the changes since <base>, committed or not: those that
  read, import or run a changed file themselves. The joined full suite runs the rest.
  <base>   a branch or commit; without it, main
  --all    run every test file that the changes can affect, however far
  --list   print the test files and run nothing
  --why    print also why each one was picked`;

const INSTALLED = /^(?:ultimate-)?brain(?:\.(?:cmd|ps1|exe|bat))?$/i;
const paths = (text) => text.split("\0").filter(Boolean);
const git = (...args) => command("git", args);

function mergeBase(given) {
  const found = (given === undefined ? ["main", "origin/main"] : [given])
    .map((name) => tryCommand("git", ["merge-base", "HEAD", name])).filter(({ ok }) => ok)
    .map(({ stdout }) => ({ commit: stdout, distance: Number(git("rev-list", "--count", `${stdout}..HEAD`)) }));
  if (found.length === 0) throw new Error(`no commit in common with ${given ?? "main"}`);
  return found.sort((a, b) => a.distance - b.distance)[0].commit;
}

export function changesSince(base) {
  const commit = mergeBase(base);
  const changed = [...new Set([
    ...paths(git("diff", "--name-only", "--no-renames", "-z", commit)),
    ...paths(git("ls-files", "--others", "--exclude-standard", "-z")),
  ])].sort();
  const files = [...new Set(paths(git("ls-files", "--cached", "--others", "--exclude-standard", "-z")))].filter((file) => existsSync(resolve(ROOT, file)));
  return { commit, changed, files };
}

function standIn(folder, name, bin, platform) {
  const target = join(folder, name);
  if (platform !== "win32") return symlinkSync(target, join(bin, name));
  const kind = extname(name).toLowerCase();
  if (kind === ".exe" || kind === ".dll") {
    try { return linkSync(target, join(bin, name)); }
    catch { return copyFileSync(target, join(bin, name)); }
  }
  if (kind === ".cmd" || kind === ".bat") return writeFileSync(join(bin, name), `@call "${target}" %*\r\n`);
  if (kind === "") return writeFileSync(join(bin, name), `#!/bin/sh\nexec "${target.replaceAll("\\", "/")}" "$@"\n`);
  return undefined;
}

export function pathWithoutBrain(path, scratch, platform = process.platform) {
  const separator = platform === "win32" ? ";" : ":";
  return path.split(separator).map((folder, index) => {
    let entries;
    try { entries = readdirSync(folder || ".", { withFileTypes: true }); }
    catch { return folder; }
    if (!entries.some(({ name }) => INSTALLED.test(name))) return folder;
    const bin = join(scratch, `bin-${index}`);
    mkdirSync(bin);
    for (const entry of entries) if (!entry.isDirectory() && !INSTALLED.test(entry.name)) standIn(resolve(folder || "."), entry.name, bin, platform);
    return bin;
  }).join(separator);
}

function runTests(tests) {
  const scratch = mkdtempSync(join(tmpdir(), "ultimate-brain-touched-"));
  try {
    const env = { ...process.env };
    delete env.NODE_TEST_CONTEXT;
    const key = Object.keys(env).find((name) => name.toUpperCase() === "PATH") ?? "PATH";
    env[key] = pathWithoutBrain(env[key] ?? "", scratch);
    return spawnSync(process.execPath, ["--experimental-strip-types", "--test", ...tests], { cwd: ROOT, env, stdio: "inherit" }).status ?? 1;
  } finally {
    rmSync(scratch, { recursive: true, force: true });
  }
}

const count = (number, one, many = `${one}s`) => `${number} ${number === 1 ? one : many}`;

export function report({ commit, changed, tests, picked, near, every, unread }, { all = false, list = false, why = false } = {}) {
  const chosen = all ? picked : near;
  const further = picked.size - chosen.size;
  const uncertain = [...picked.values()].filter((reasons) => reasons.every(({ file }) => file === undefined)).length;
  const lines = [`Picked ${chosen.size} of ${count(tests.length, "test file")}, ${all ? "all that can be affected by" : "the nearest to"} ${count(changed.length, "changed file")} since ${commit.slice(0, 8)}.`];
  if (further > 0) lines.push(`NOT RUN HERE: ${further} more could be affected, through other modules. The joined full suite runs them; --all runs them now.`);
  if (every.length > 0) lines.push(`${every.join(", ")} can change what any test does.`);
  if (uncertain > 0 && (all || why)) lines.push(`${uncertain} of ${all ? "them" : "those that could be affected"} ${uncertain === 1 ? "is" : "are"} counted at every change: which files they read can't be told from their code.`);
  if (unread.length > 0) lines.push(`No test is known to read ${unread.length === 1 ? "this changed file" : "these changed files"}: ${unread.join(", ")}`);
  if (list || why) {
    for (const [test, reasons] of chosen) {
      lines.push(test);
      if (why) for (const { file, text } of reasons) lines.push(`    ${file === undefined ? "" : `${file}: `}${text}`);
    }
  }
  lines.push("This doesn't replace the full suite or CI, which run every test (decision 0179).");
  return `${lines.join("\n")}\n`;
}

function main(args) {
  const { values, positionals } = parseArgs({ args, allowPositionals: true, options: { all: { type: "boolean" }, list: { type: "boolean" }, why: { type: "boolean" }, help: { type: "boolean" } } });
  if (values.help) return void process.stdout.write(`${USAGE}\n`);
  if (positionals.length > 1) throw new Error(USAGE);
  const { commit, changed, files } = changesSince(positionals[0]);
  const found = touchedTests({ files, changed, read: readerOf(ROOT) });
  process.stdout.write(report({ commit, changed, ...found }, values));
  const chosen = values.all ? found.picked : found.near;
  if (values.list || chosen.size === 0) return undefined;
  process.exitCode = runTests([...chosen.keys()].sort());
  return undefined;
}

if (process.argv[1] !== undefined && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  try { main(process.argv.slice(2)); }
  catch (error) { fail(error.message); }
}
