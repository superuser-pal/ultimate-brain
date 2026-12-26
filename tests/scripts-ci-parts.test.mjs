import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { parse } from "yaml";

import { checksPassed, ciJobsProblem, ciJobState } from "../scripts/common.mjs";
import { source, test } from "./scripts-helpers.mjs";

const { jobs } = parse(readFileSync(join(source, ".github/workflows/ci.yml"), "utf8"));
const NPM_TEST = JSON.parse(readFileSync(join(source, "package.json"), "utf8")).scripts.test;
const SPLIT = ["test", "test-windows", "test-macos"];
const RUNS_ON_MACOS = "!cancelled() && (github.event_name != 'pull_request' || needs.macos-needed.outputs.needed != 'false')";
const holds = (condition, { event, needed = "", cancelled = false }) => new Function("github", "needs", "cancelled", "always", `return ${condition.replace(/^\$\{\{ | \}\}$/g, "").replace("needs.macos-needed.", 'needs["macos-needed"].')}`)({ event_name: event }, { "macos-needed": { outputs: { needed } } }, () => cancelled, () => true);
const suiteStep = (job) => jobs[`${job}-part`].steps.map(({ run }) => run).find((run) => run?.includes("--test-shard"));

test("each part runs npm test's own command on its share, and the parts are numbered from 1 to their count (decision 0179)", () => {
  for (const job of SPLIT) {
    const { matrix, "fail-fast": failFast } = jobs[`${job}-part`].strategy;
    assert.deepEqual(matrix, { part: matrix.part.map((_, index) => index + 1) }, job);
    assert.equal(failFast, false);
    assert.equal(suiteStep(job).replace(" --test-shard=${{ matrix.part }}/${{ strategy.job-total }}", ""), NPM_TEST, job);
  }
});

test("every test file is where npm test looks, and the parts together run each file once (decision 0179)", (t) => {
  const files = readdirSync(join(source, "tests"), { recursive: true, withFileTypes: true }).filter((entry) => entry.isFile() && /\.test\.[cm]?[jt]s$/.test(entry.name));
  assert.deepEqual(files.filter(({ name, parentPath }) => parentPath !== join(source, "tests") || !/\.test\.(ts|mjs)$/.test(name)).map(({ name }) => name), []);
  const root = mkdtempSync(join(tmpdir(), "ultimate-brain-parts-"));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  mkdirSync(join(root, "tests"));
  const sample = files.map(({ name }) => name).sort().filter((_, index) => index % 12 === 0);
  for (const name of sample) writeFileSync(join(root, "tests", name), `import { appendFileSync } from "node:fs";\nimport { test } from "node:test";\ntest("one", () => appendFileSync("ran", "${name}\\n"));\n`);
  writeFileSync(join(root, "package.json"), '{"type":"module"}');
  const env = { ...process.env };
  delete env.NODE_TEST_CONTEXT;
  for (const job of SPLIT) {
    writeFileSync(join(root, "ran"), "");
    const { part: parts } = jobs[`${job}-part`].strategy.matrix;
    let counted = 0;
    for (const part of parts) {
      const command = suiteStep(job).replace("${{ matrix.part }}", part).replace("${{ strategy.job-total }}", parts.length);
      const result = spawnSync("sh", ["-c", command.replace("--test ", "--test --test-reporter=tap ")], { cwd: root, encoding: "utf8", env });
      assert.equal(result.status, 0, result.stdout + result.stderr);
      const count = Number(/^# tests (\d+)$/m.exec(result.stdout)[1]);
      assert.ok(count > 0, `${job} part ${part} is empty`);
      counted += count;
    }
    assert.equal(counted, sample.length, job);
    assert.deepEqual(readFileSync(join(root, "ran"), "utf8").trim().split("\n").sort(), sample, job);
  }
});

test("test and test-windows run always and pass only when every part and the package job passed (decision 0179)", () => {
  for (const job of ["test", "test-windows"]) {
    const last = jobs[job];
    assert.deepEqual(last.needs, [`${job}-part`, `${job}-package`]);
    assert.equal(last.if, "always()");
    assert.equal(last.steps.length, 1);
    assert.deepEqual([last["continue-on-error"], last.steps[0]["continue-on-error"], last.steps[0].if], [undefined, undefined, undefined]);
    for (const part of last.needs) assert.deepEqual([jobs[part].if, jobs[part]["continue-on-error"]], [undefined, undefined], part);
    const ends = (...results) => spawnSync("sh", ["-e", "-c", last.steps[0].run.replace("${{ join(needs.*.result, ' ') }}", results.join(" "))]).status;
    assert.equal(ends("success", "success"), 0);
    for (const bad of ["failure", "cancelled", "skipped", ""]) {
      assert.notEqual(ends("success", bad), 0, bad);
      assert.notEqual(ends(bad, "success"), 0, bad);
    }
    assert.notEqual(ends("success"), 0);
  }
});

test("test-macos is skipped with its parts when the PR doesn't need macOS, and otherwise passes only when all of them passed (decision 0184)", () => {
  const last = jobs["test-macos"];
  const parts = ["test-macos-part", "test-macos-package"];
  assert.deepEqual(last.needs, ["macos-needed", ...parts]);
  assert.equal(last.if, `\${{ ${RUNS_ON_MACOS.replace("!cancelled()", "always()")} }}`);
  assert.equal(last.steps.length, 1);
  assert.deepEqual([last["continue-on-error"], last.steps[0]["continue-on-error"], last.steps[0].if], [undefined, undefined, undefined]);
  for (const part of parts) {
    assert.deepEqual([jobs[part].if, jobs[part].needs, jobs[part]["continue-on-error"]], [`\${{ ${RUNS_ON_MACOS} }}`, ["macos-needed"], undefined], part);
    assert.equal(holds(jobs[part].if, { event: "pull_request", needed: "true", cancelled: true }), false, part);
  }
  for (const job of ["test-macos", ...parts]) {
    assert.equal(holds(jobs[job].if, { event: "push" }), true, job);
    for (const needed of ["true", ""]) assert.equal(holds(jobs[job].if, { event: "pull_request", needed }), true, `${job} ${needed}`);
    assert.equal(holds(jobs[job].if, { event: "pull_request", needed: "false" }), false, job);
  }
  for (const needed of ["true", ""]) assert.equal(holds(last.if, { event: "pull_request", needed, cancelled: true }), true, "a cancelled run still fails here");
  const ends = (...results) => spawnSync("sh", ["-e", "-c", parts.reduce((command, part, index) => command.replace(`\${{ needs.${part}.result }}`, results[index]), last.steps[0].run)]).status;
  assert.equal(ends("success", "success"), 0);
  for (const bad of ["failure", "cancelled", "skipped", ""]) {
    assert.notEqual(ends("success", bad), 0, bad);
    assert.notEqual(ends(bad, "success"), 0, bad);
  }
});

test("the leak check, typecheck, comment lint and package test run once per system, outside the parts (decision 0179)", () => {
  const systems = { test: ["leak-check", "typecheck", "lint:comments", "pretest", "test:package"], "test-macos": ["leak-check", "typecheck", "lint:comments", "pretest", "test:package"], "test-windows": ["typecheck", "pretest", "test:package", "core.autocrlf=true clone"] };
  for (const [job, checks] of Object.entries(systems)) {
    const runs = jobs[`${job}-package`].steps.map(({ run }) => run ?? "");
    const places = checks.map((check) => runs.findIndex((run) => run.includes(check)));
    assert.ok(places.every((place, index) => place >= 0 && (index === 0 || place > places[index - 1])), `${job}: ${places}`);
    const inParts = jobs[`${job}-part`].steps.map(({ run }) => run ?? "").join("\n");
    for (const check of checks) assert.ok(!inParts.includes(check), `${job}: ${check}`);
  }
});

const line = (name, conclusion, suite = 1) => `${name}\t${conclusion === "running" ? "in_progress\t" : `completed\t${conclusion}`}\t${suite}`;
const attempt = (own, parts, suite = 1) => [
  ...parts.map((conclusion, index) => line(index === 0 ? "test-package" : `test-part (${index})`, conclusion, suite)),
  ...(own === undefined ? [] : [line("test", own, suite)]),
];
const others = [line("test-windows", "success"), line("test-macos", "success")];
const problem = (...runs) => ciJobsProblem([...others, ...runs.flat()].join("\n"), "abcdef0");
const state = (...runs) => ciJobState(runs.flat().join("\n"), "test");
const PASSED = attempt("success", ["success", "success", "success"]);

test("a job with parts counts as passed only when it and its parts passed (decision 0179)", () => {
  assert.equal(problem(PASSED), undefined);
  assert.equal(state(PASSED), "passed");
  for (const [own, parts, text, read] of [
    ["failure", ["success", "failure", "success"], "test ended failure", "failed"],
    ["failure", ["success", "success", "success"], "test ended failure", "failed"],
    [undefined, ["success", "failure", "running"], "test ended failure", "failed"],
    ["cancelled", ["success", "failure", "cancelled"], "test ended failure", "failed"],
    [undefined, ["success", "success", "success"], "test has not run", "unfinished"],
    [undefined, ["success", "running", "success"], "test is running", "unfinished"],
    ["success", ["success", "running", "success"], "test is running", "unfinished"],
    ["failure", ["success", "cancelled", "success"], "test ended cancelled", "unfinished"],
    ["failure", ["success", "skipped", "success"], "test ended cancelled", "unfinished"],
    ["cancelled", ["cancelled", "cancelled", "cancelled"], "test ended cancelled", "unfinished"],
    ["skipped", ["success", "success", "success"], "test ended skipped", "failed"],
  ]) {
    assert.equal(problem(attempt(own, parts)), `CI at abcdef0: ${text}`, `${own} ${parts}`);
    assert.equal(state(attempt(own, parts)), read, `${own} ${parts}`);
  }
});

test("test-macos is read through its parts: skipped or cancelled ones never make it green, and a failed one blocks every PR (decision 0184)", () => {
  const macos = (own, ...parts) => [line("test", "success"), line("test-windows", "success"), ...(own === undefined ? [] : [line("test-macos", own)]), ...parts.map((conclusion, index) => line(index === 0 ? "test-macos-package" : `test-macos-part (${index})`, conclusion))].join("\n");
  const read = (tsv, macosNeeded) => [ciJobsProblem(tsv, "abcdef0", { macosNeeded })?.replace("CI at abcdef0: ", ""), checksPassed(tsv, { macosNeeded })];
  const passed = macos("success", "success", "success", "success");
  for (const needed of [true, false]) assert.deepEqual(read(passed, needed), [undefined, true]);
  assert.equal(ciJobState(passed, "test-macos"), "passed");
  for (const own of ["success", "failure"]) for (const conclusion of ["cancelled", "skipped"]) {
    const tsv = macos(own, "success", conclusion, "success");
    assert.deepEqual(read(tsv, true), ["test-macos ended cancelled", false], `${own} ${conclusion}`);
    assert.deepEqual(read(tsv, false), [undefined, true], `${own} ${conclusion}`);
    assert.equal(ciJobState(tsv, "test-macos"), "unfinished");
  }
  const running = macos(undefined, "success", "running", "success");
  assert.deepEqual([read(running, true), read(running, false)], [["test-macos is running", false], [undefined, true]]);
  for (const own of [undefined, "failure"]) for (const needed of [true, false]) assert.deepEqual(read(macos(own, "success", "failure", "cancelled"), needed), ["test-macos ended failure", false]);
  const notNeeded = `${macos("skipped", "skipped")}\n${line("test-macos-part", "skipped")}`;
  assert.equal(read(notNeeded, true)[0], "test-macos ended skipped");
  assert.deepEqual(read(notNeeded, false), [undefined, true]);
});

const inSuite = (job, own, suite, parts) => [line(job, own, suite), ...Object.entries(parts).map(([name, conclusion]) => line(`${job}-${name}`, conclusion, suite))];
const systemsWith = (job, ...runs) => [...SPLIT.filter((other) => other !== job).map((other) => line(other, "success")), ...runs.flat()].join("\n");
const ALL_PASSED = { "package": "success", "part (1)": "success", "part (2)": "success" };

test("a part without a number, left by an attempt cancelled before its parts were numbered, doesn't hold back the attempt that passed (decision 0184)", () => {
  for (const job of SPLIT) for (const left of ["cancelled", "skipped"]) {
    const rerun = systemsWith(job, inSuite(job, "success", 2, { part: left, ...ALL_PASSED }));
    assert.deepEqual([ciJobsProblem(rerun, "abcdef0"), checksPassed(rerun), ciJobState(rerun, job)], [undefined, true, "passed"], `${job} ${left}`);
    const failed = systemsWith(job, inSuite(job, "failure", 2, { part: left, ...ALL_PASSED, "part (2)": "failure" }));
    assert.deepEqual([ciJobsProblem(failed, "abcdef0"), checksPassed(failed)], [`CI at abcdef0: ${job} ended failure`, false], `${job} ${left}`);
    const again = systemsWith(job, inSuite(job, "failure", 2, { part: left, ...ALL_PASSED, "part (2)": "running" }));
    assert.equal(ciJobsProblem(again, "abcdef0"), `CI at abcdef0: ${job} is running`, `${job} ${left}`);
  }
});

test("a part without a number counts when no numbered one stands beside it in its run (decision 0184)", () => {
  for (const job of SPLIT) for (const conclusion of ["cancelled", "skipped"]) for (const own of ["success", "failure"]) {
    const alone = systemsWith(job, inSuite(job, own, 2, { "package": "success", part: conclusion }));
    assert.deepEqual([ciJobsProblem(alone, "abcdef0"), checksPassed(alone), ciJobState(alone, job)], [`CI at abcdef0: ${job} ended cancelled`, false, "unfinished"], `${job} ${conclusion} ${own}`);
    const besideAPassedRun = systemsWith(job, inSuite(job, "success", 1, ALL_PASSED), inSuite(job, own, 2, { "package": "success", part: conclusion }));
    assert.deepEqual([ciJobsProblem(besideAPassedRun, "abcdef0"), checksPassed(besideAPassedRun), ciJobState(besideAPassedRun, job)], [undefined, true, "passed"], `${job} ${conclusion} ${own}`);
  }
});

test("a replaced duplicate whose last job failed over cancelled parts doesn't hold a passed commit back; a failed part does (decisions 0176, 0179)", () => {
  const replaced = attempt("failure", ["success", "cancelled", "cancelled"], 2);
  assert.equal(problem(PASSED, replaced), undefined);
  assert.equal(problem(replaced, PASSED), undefined);
  assert.equal(state(PASSED, replaced), "passed");
  assert.equal(checksPassed([...others, ...PASSED, ...replaced].join("\n")), true);
  const failed = attempt("failure", ["success", "failure", "cancelled"], 2);
  assert.equal(problem(PASSED, failed), "CI at abcdef0: test ended failure");
  assert.equal(state(PASSED, failed), "failed");
  assert.equal(checksPassed([...others, ...PASSED, ...failed].join("\n")), false);
  assert.equal(problem(PASSED, attempt(undefined, ["running", "running", "running"], 2)), "CI at abcdef0: test is running");
});

test("a head from before the split, one job per system, is read as before (decision 0179)", () => {
  assert.equal(problem(line("test", "success")), undefined);
  for (const [conclusion, text] of [["running", "is running"], ["failure", "ended failure"], ["cancelled", "ended cancelled"], ["skipped", "ended skipped"]]) assert.equal(problem(line("test", conclusion)), `CI at abcdef0: test ${text}`);
  assert.equal(problem(), "CI at abcdef0: test has not run");
});

test("test-macos is required only when the changed files need it, and a failed one always blocks (decision 0179)", () => {
  const read = (conclusion, macosNeeded) => {
    const tsv = [line("test", "success"), line("test-windows", "success"), ...(conclusion === undefined ? [] : [line("test-macos", conclusion)])].join("\n");
    assert.equal(checksPassed(tsv, { macosNeeded }), !["failure", "timed_out"].includes(conclusion) && (!macosNeeded || conclusion === "success" || conclusion === undefined || conclusion === "skipped"), `${conclusion} ${macosNeeded}`);
    return ciJobsProblem(tsv, "abcdef0", { macosNeeded });
  };
  for (const [conclusion, text] of [[undefined, "has not run"], ["skipped", "ended skipped"], ["cancelled", "ended cancelled"], ["running", "is running"]]) {
    assert.equal(read(conclusion, true), `CI at abcdef0: test-macos ${text}`);
    assert.equal(read(conclusion, false), undefined, conclusion);
  }
  for (const conclusion of ["failure", "timed_out"]) for (const needed of [true, false]) assert.equal(read(conclusion, needed), `CI at abcdef0: test-macos ended ${conclusion}`);
  for (const needed of [true, false]) assert.equal(read("success", needed), undefined);
});
