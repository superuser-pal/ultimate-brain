import assert from "node:assert/strict";
import { existsSync, readFileSync, rmSync } from "node:fs";
import { join } from "node:path";

import { parse } from "yaml";

import { rerunRefusal } from "../scripts/rerun-macos.mjs";
import { fakeCommands, run as runScript, source, temporaryRoot, test } from "./scripts-helpers.mjs";

const macos = { id: 7, name: "test-macos", status: "completed", conclusion: "cancelled", steps: [] };
const passed = { id: 8, name: "test-part (1)", conclusion: "success", steps: [{ conclusion: "success" }] };
const failed = { id: 9, conclusion: "failure", steps: [{ conclusion: "failure" }] };
const run = { id: 5, event: "pull_request", head_sha: "abc", run_attempt: 1 };
const refusal = (change = {}) => rerunRefusal({ run, jobs: [passed, macos], heads: ["abc"], otherRuns: [], otherJobs: [], ...change });

test("a cancelled test-macos runs again unless a step failed (decision 0179)", () => {
  assert.equal(refusal(), undefined, "it never got a runner");
  assert.equal(refusal({ jobs: [passed, { ...macos, steps: [{ conclusion: "success" }, { conclusion: "cancelled" }] }] }), undefined, "cancelled while it ran");
  assert.equal(refusal({ jobs: [{ ...passed, conclusion: "cancelled", steps: [] }, macos, { ...failed, name: "test" }, { ...failed, name: "test-windows" }] }), undefined, "test and test-windows fail over cancelled parts");
  assert.match(refusal({ jobs: [passed, { ...macos, steps: [{ conclusion: "failure" }] }] }), /a step of this run failed/);
  assert.match(refusal({ jobs: [macos, { ...failed, name: "test-part (1)" }, { ...failed, name: "test" }] }), /a step of this run failed/);
  for (const conclusion of ["success", "failure", "skipped", null]) assert.match(refusal({ jobs: [passed, { ...macos, conclusion }] }), /not cancelled/);
  assert.match(refusal({ jobs: [passed] }), /without a result/);
});

test("a cancelled part of test-macos starts the run's cancelled jobs again, unless a part failed (decision 0184)", () => {
  const sum = { ...failed, name: "test-macos" };
  const part = (index, conclusion, steps = []) => ({ id: 20 + index, name: `test-macos-part (${index})`, status: "completed", conclusion, steps });
  const pack = { ...passed, id: 30, name: "test-macos-package" };
  assert.equal(refusal({ jobs: [passed, pack, part(1, "success"), part(2, "cancelled"), sum] }), undefined, "it never got a runner");
  assert.equal(refusal({ jobs: [passed, pack, part(1, "cancelled"), part(2, "cancelled", [{ conclusion: "cancelled" }]), sum] }), undefined, "two parts");
  assert.equal(refusal({ jobs: [passed, { ...pack, conclusion: "cancelled", steps: [] }, part(1, "success"), sum] }), undefined, "the package job");
  assert.equal(refusal({ jobs: [passed, pack, part(1, "success"), macos] }), undefined, "the summing job itself");
  assert.match(refusal({ jobs: [passed, pack, part(1, "failure", [{ conclusion: "failure" }]), part(2, "cancelled"), sum] }), /a step of this run failed/);
  assert.match(refusal({ jobs: [passed, pack, part(1, "failure", [{ conclusion: "failure" }]), sum] }), /ended failure, not cancelled/);
  assert.match(refusal({ jobs: [passed, pack, part(1, "success"), { ...macos, conclusion: "success" }] }), /ended success, not cancelled/);
  assert.match(refusal({ jobs: [passed, { ...pack, conclusion: "skipped" }, { ...macos, conclusion: "skipped" }] }), /ended skipped, not cancelled/);
});

test("a replaced commit, or one that another run covers, is never rerun (decision 0179)", () => {
  assert.match(refusal({ heads: ["def"] }), /neither an open PR's head nor main's newest/);
  assert.match(refusal({ heads: [] }), /neither an open PR's head nor main's newest/);
  assert.match(refusal({ otherRuns: [{ status: "in_progress" }] }), /another CI run/);
  assert.equal(refusal({ otherRuns: [{ status: "completed" }], otherJobs: [macos] }), undefined);
  for (const other of [{ status: "queued" }, { status: "in_progress" }, { status: "completed", conclusion: "success" }]) assert.match(refusal({ otherJobs: [other] }), /running or has passed/);
});

test("test-macos has three attempts in all (decision 0179)", () => {
  assert.equal(refusal({ run: { ...run, run_attempt: 2 } }), undefined);
  for (const attempt of [3, 4]) assert.match(refusal({ run: { ...run, run_attempt: attempt } }), /attempt . of 3/);
});

test("the script asks GitHub once to rerun the run's cancelled jobs, and never when it can't read the run (decisions 0179, 0184)", (t) => {
  const root = temporaryRoot();
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const asked = join(root, "asked");
  const answers = {
    "repos/owner/repo/actions/runs/5": JSON.stringify(run),
    "repos/owner/repo/actions/runs/5/jobs?per_page=100": JSON.stringify([{ jobs: [passed] }, { jobs: [macos] }]),
    "repos/owner/repo/actions/workflows/ci.yml/runs?head_sha=abc&per_page=100": JSON.stringify([{ workflow_runs: [{ id: 5, status: "completed" }] }]),
    "repos/owner/repo/commits/abc/check-runs?check_name=test-macos&per_page=100": JSON.stringify([{ check_runs: [macos] }]),
    "repos/owner/repo/commits/abc/pulls": JSON.stringify([[{ state: "open", head: { sha: "abc" } }]]),
  };
  const rerun = (change = {}) => {
    rmSync(asked, { force: true });
    const cases = Object.entries({ ...answers, ...change }).map(([path, answer]) => `"api ${path}"|"api ${path} "*) ${answer === null ? "echo 'HTTP 502' >&2; exit 1" : `printf '%s' '${answer}'`} ;;`);
    const gh = `case "$*" in\n"api --method POST "*) echo "$4" >> '${asked}' ;;\n${cases.reverse().join("\n")}\n*) exit 9 ;;\nesac`;
    const result = runScript("rerun-macos.mjs", ["5"], { root, env: { PATH: fakeCommands(root, { gh }), UB_READ_RETRY_MS: "1", GITHUB_REPOSITORY: "owner/repo" } });
    return { ...result, asked: existsSync(asked) ? readFileSync(asked, "utf8") : "" };
  };
  const done = rerun();
  assert.equal(done.status, 0, done.stderr);
  assert.equal(done.asked, "repos/owner/repo/actions/runs/5/rerun-failed-jobs\n");
  const newer = rerun({ "repos/owner/repo/commits/abc/pulls": JSON.stringify([[{ state: "open", head: { sha: "def" } }]]) });
  assert.deepEqual([newer.status, newer.asked], [0, ""]);
  const push = { "repos/owner/repo/actions/runs/5": JSON.stringify({ ...run, event: "push" }) };
  assert.equal(rerun({ ...push, "repos/owner/repo/commits/main": JSON.stringify({ sha: "abc" }) }).asked, "repos/owner/repo/actions/runs/5/rerun-failed-jobs\n");
  assert.equal(rerun({ ...push, "repos/owner/repo/commits/main": JSON.stringify({ sha: "def" }) }).asked, "", "main moved on");
  assert.equal(rerun({ "repos/owner/repo/commits/abc/check-runs?check_name=test-macos&per_page=100": JSON.stringify([{ check_runs: [macos, { id: 70, status: "completed", conclusion: "success" }] }]) }).asked, "");
  assert.equal(rerun({ "repos/owner/repo/actions/workflows/ci.yml/runs?head_sha=abc&per_page=100": JSON.stringify([{ workflow_runs: [{ id: 5, status: "completed" }, { id: 6, status: "queued" }] }]) }).asked, "");
  for (const path of Object.keys(answers)) {
    const unread = rerun({ [path]: null });
    assert.deepEqual([unread.status, unread.asked], [1, ""], path);
  }
});

test("the workflow follows CI, stops at the third attempt and holds no other permission (decision 0179)", () => {
  const workflow = parse(readFileSync(join(source, ".github/workflows/rerun-macos.yml"), "utf8"));
  assert.deepEqual(workflow.on, { workflow_run: { workflows: ["CI"], types: ["completed"] } });
  const job = workflow.jobs["rerun-macos"];
  assert.equal(job.if, "github.event.workflow_run.conclusion != 'success' && github.event.workflow_run.run_attempt < 3");
  assert.deepEqual(job.permissions, { contents: "read", actions: "write", checks: "read", "pull-requests": "read" });
});
