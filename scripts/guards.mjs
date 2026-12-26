import { spawn } from "node:child_process";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { stripVTControlCharacters } from "node:util";

import { ROOT } from "./common.mjs";

const TEST = "node --experimental-strip-types --test";
const SHOWN_LINES = 40;

export const CHECKS = [
  { name: "types", run: "npm run --silent typecheck", repair: "fix the type errors" },
  { name: "comments", run: "npm run --silent lint:comments", repair: "take the new comments out, or lower the baseline with node scripts/comments.mjs update" },
  { name: "private text", run: "node --no-warnings --experimental-strip-types scripts/leak-check.mjs", repair: "replace the text on each line named with a made-up one" },
  { name: "skills copy and style", run: "npm run --silent pretest", repair: "fix brain/<name>/, stage it, then npm run skills" },
  { name: "language", run: "npm run --silent language", repair: "follow spec/language.md §8; npm run words rebuilds the word list" },
  { name: "task rows", run: "node scripts/task.mjs check", repair: "fix the task's row in build/TASKS.md and commit it (this check reads the last commit)" },
  { name: "macOS list", run: `${TEST} tests/scripts-macos-tests.test.mjs`, repair: "add each file named to MACOS_FILES in scripts/macos-tests.mjs, in order" },
  { name: "word budget", run: `${TEST} tests/scripts-word-budget.test.mjs`, repair: "shorten the skill, or node scripts/word-budget.mjs update with the reason in the PR" },
  { name: "test files", run: `${TEST} tests/scripts-ci-parts.test.mjs`, repair: "put each test file in tests/, named *.test.ts or *.test.mjs" },
  { name: "Git in tests", run: `${TEST} tests/test-git-env.test.ts`, repair: "import tests/git-env.ts in each test file that runs Git" },
  { name: "command index", run: `${TEST} tests/cli-contract-index.test.ts`, repair: "list each command section of spec/cli/ in the index of spec/cli.md" },
  { name: "public names", run: `${TEST} tests/surface.test.ts`, repair: "make spec/surface.md and the code hold the same names" },
  { name: "settings commands", run: `${TEST} tests/config-commands.test.ts`, repair: "print a brain config command as the program takes it: a key of spec/schemas/brain.schema.json, and a JSON value ('\"es\"')" },
  { name: "guides", run: `${TEST} "tests/guides-*.test.ts"`, repair: "make the README and docs/setup.md say what the product says" },
];

function outcomeOf(status, output) {
  if (status !== 0) return "FAILED";
  const plain = stripVTControlCharacters(output);
  const count = (word) => Number(new RegExp(`^(?:ℹ|#) ${word} (\\d+)$`, "m").exec(plain)?.[1] ?? 0);
  return count("tests") > 0 && count("tests") === count("skipped") ? "not run on this system" : "ok";
}

function runCheck({ name, run, repair }) {
  const started = performance.now();
  return new Promise((done) => {
    const child = spawn(run, { cwd: ROOT, shell: true, stdio: ["ignore", "pipe", "pipe"] });
    let output = "";
    for (const stream of [child.stdout, child.stderr]) stream.setEncoding("utf8").on("data", (text) => { output += text; });
    child.on("error", (error) => { output += error.message; });
    child.on("close", (status) => done({ name, run, repair, output, outcome: outcomeOf(status, output), seconds: (performance.now() - started) / 1000 }));
  });
}

export async function runGuards(checks = CHECKS, write = (text) => process.stdout.write(text)) {
  const started = performance.now();
  const results = await Promise.all(checks.map(async (check) => {
    const result = await runCheck(check);
    const repair = result.outcome === "FAILED" ? `: ${result.repair}` : "";
    write(`${result.outcome}  ${result.name} (${result.seconds.toFixed(1)} s)${repair}\n`);
    return result;
  }));
  const failed = results.filter(({ outcome }) => outcome === "FAILED");
  for (const { name, run, output } of failed) write(`\n--- ${name}: ${run}\n${output.trimEnd().split("\n").slice(-SHOWN_LINES).join("\n")}\n`);
  write(`\n${failed.length === 0 ? "Guards passed" : `Guards failed: ${failed.map(({ name }) => name).join(", ")}`} in ${((performance.now() - started) / 1000).toFixed(1)} s\n`);
  return failed.length === 0;
}

if (process.argv[1] !== undefined && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  if (!(await runGuards())) process.exitCode = 1;
}
