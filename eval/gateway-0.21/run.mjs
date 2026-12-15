import { spawnSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";
import { availableParallelism } from "node:os";
import { dirname, join, resolve } from "node:path";
import { performance } from "node:perf_hooks";
import { fileURLToPath } from "node:url";

import { openBrain } from "../../src/lib/brain.ts";
import { ARMS } from "./arms.mjs";
import { openWorld } from "./brain.mjs";
import { BUDGET, BUDGETS, compare, historyCheck, repeated } from "./compare.mjs";
import { auditCases } from "./score.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const args = process.argv.slice(2);
const option = (name) => (args.includes(name) ? args[args.indexOf(name) + 1] : null);
const USAGE = "usage: node --experimental-strip-types eval/gateway-0.21/run.mjs <out-dir> [--no-timings] [--write]";
if (args.length === 0 || args[0].startsWith("--")) {
  console.error(USAGE);
  process.exit(2);
}
const out = resolve(args[0]);
const set = JSON.parse(readFileSync(join(here, "cases.json"), "utf8"));

if (option("--once") !== null) {
  const c = set.cases.find((each) => each.id === option("--once"));
  const brain = await openBrain({ brainFlag: join(out, "brain") });
  await ARMS[option("--arm")](brain, { folder: join(out, "repos", c.caller) }, c, BUDGET);
  process.exit(0);
}

const world = await openWorld(out, set.callers);
const problems = auditCases(set, world);
if (problems.length > 0) {
  console.error(`The cases don't fit this brain:\n${problems.join("\n")}`);
  process.exit(1);
}

const rows = await compare(set, world);
const history = await historyCheck(world);
const of = (arm, budget, variant) => rows.filter((row) => row.arm === arm && row.budget === budget && row.variant === variant);
const mean = (values) => Math.round(values.reduce((sum, value) => sum + value, 0) / values.length);
const middle = (values) => Math.round([...values].sort((a, b) => a - b)[Math.floor(values.length / 2)]);

function cold(arm, c) {
  const start = performance.now();
  const run = spawnSync(process.execPath, ["--no-warnings", "--experimental-strip-types", fileURLToPath(import.meta.url), out, "--once", c.id, "--arm", arm], { encoding: "utf8" });
  if (run.status !== 0) throw new Error(run.stderr);
  return performance.now() - start;
}

const timings = [];
if (!args.includes("--no-timings")) {
  for (const arm of ["ordinary", "assembled"]) {
    const coldTimes = [];
    const repeatedTimes = [];
    for (const c of set.cases) {
      coldTimes.push(cold(arm, c));
      repeatedTimes.push(await repeated(world, arm, c));
    }
    timings.push({ arm, cold_ms: middle(coldTimes), repeated_ms: middle(repeatedTimes) });
  }
}

const NAMES = { ordinary: "(a) ordinary search and reads", assembled: "(b) one bounded read, simulated", operator: "operator workflow, for reference" };
const summary = (label, which) => `| ${label} | ${which.filter((row) => row.complete).length} of ${which.length} | ${which.reduce((sum, row) => sum + row.missing.length, 0)} | ${which.reduce((sum, row) => sum + row.unsupported.length, 0)} | ${which.reduce((sum, row) => sum + row.leaks.length, 0)} | ${which.reduce((sum, row) => sum + row.silent.length, 0)} | ${mean(which.map((row) => row.calls))} | ${mean(which.map((row) => row.tokens))} | ${Math.max(...which.map((row) => row.tokens))} |`;
const cell = (row) => `${row.complete ? "complete" : "**not complete**"} | ${row.calls} | ${row.tokens}`;
const reasons = (row) => [...row.missing.map((text) => `missing: ${text}`), ...row.unsupported.map((text) => `unsupported: ${text}`), ...row.leaks.map((text) => `leak: ${text}`)].join("; ");
const text = [
  "## Summary",
  "",
  "| Run | Complete | Missing facts | Unsupported facts | Leaks | Failed reads shown as empty | Calls, mean | Tokens, mean | Tokens, highest |",
  "|---|---|---|---|---|---|---|---|---|",
  ...BUDGETS.flatMap((budget) => ["ordinary", "assembled"].map((arm) => summary(`${NAMES[arm]}, ${budget} tokens`, of(arm, budget, "plain")))),
  ...["ordinary", "assembled"].map((arm) => summary(`${NAMES[arm]}, ${BUDGET} tokens, with the targeted second read`, of(arm, BUDGET, "second read"))),
  summary(`${NAMES.assembled}, ${BUDGET} tokens, three passages a note`, of("assembled", BUDGET, "three passages")),
  summary(`${NAMES.operator}, no budget`, of("operator", null, "plain")),
  "",
  `## Each case, ${BUDGET} tokens`,
  "",
  "| Case | (a) | Calls | Tokens | (b) | Calls | Tokens | Internal evidence returned, (a) and (b) |",
  "|---|---|---|---|---|---|---|---|",
  ...of("ordinary", BUDGET, "plain").map((row) => {
    const other = of("assembled", BUDGET, "plain").find((each) => each.id === row.id);
    return `| ${row.id} | ${cell(row)} | ${cell(other)} | ${row.internal.length} and ${other.internal.length} |`;
  }),
  "",
  ...["ordinary", "assembled"].flatMap((arm) => of(arm, BUDGET, "plain").filter((row) => !row.complete).map((row) => `- ${row.id}, ${arm === "ordinary" ? "(a)" : "(b)"}: ${reasons(row)}`)),
  "",
  "## History check",
  "",
  "| Folder | Predecessor | Place in the search | In the first ten | Targeted second read | Beside its successor | Pushed out of the first ten by that order |",
  "|---|---|---|---|---|---|---|",
  ...history.map((row) => `| ${row.caller} | ${row.old} | ${row.place ?? "none"} of ${row.found} | ${row.in_first_ten ? "yes" : "no"} | ${row.second_read} | ${row.beside} | ${row.displaced.join(", ") || "none"} |`),
  "",
  ...(timings.length === 0 ? [] : [
    "## Timings",
    "",
    `Median over the twelve cases at ${BUDGET} tokens. Cold is a new process; repeated is the same question again in one process. One machine (${process.platform}, ${availableParallelism()} threads, Node ${process.versions.node}) with other work running: compare the two rows, not the absolute numbers.`,
    "",
    "| Run | Cold, ms | Repeated, ms |",
    "|---|---|---|",
    ...timings.map((row) => `| ${NAMES[row.arm]} | ${row.cold_ms} | ${row.repeated_ms} |`),
    "",
  ]),
].join("\n");
console.log(text);
if (args.includes("--write")) {
  writeFileSync(join(here, "RESULTS.md"), `# Results of the twelve questions\n\nWritten by \`run.mjs --write\`. [README.md](README.md) says what each run does and what the numbers can't show.\n\n${text}`);
}
