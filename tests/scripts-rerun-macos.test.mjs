import assert from "node:assert/strict";
import { existsSync, readFileSync, rmSync } from "node:fs";
import { join } from "node:path";

import { parse } from "yaml";

import { rerunRefusal } from "../scripts/rerun-macos.mjs";
import { fakeCommands, run as runScript, source, temporaryRoot, test } from "./scripts-helpers.mjs";

const NO_RUNNER = "The job was not acquired by Runner of type hosted even after multiple attempts";
const macos = { id: 7, name: "test-macos", conclusion: "cancelled", steps: [] };
const passed = { id: 8, name: "test-part (1)", conclusion: "success", steps: [{ conclusion: "success" }] };
const run = { event: "pull_request", head_sha: "abc", run_attempt: 1 };
const refusal = (change = {}) => rerunRefusal({ run, jobs: [passed, macos], messages: ["Due to capacity constraints", NO_RUNNER], heads: ["abc"], ...change });

test("test-macos runs again only when GitHub never gave it a runner (decision 0179)", () => {
  assert.equal(refusal(), undefined);
  assert.equal(refusal({ run: { ...run, event: "push" }, heads: [] }), undefined, "a push to main");
  assert.match(refusal({ messages: ["Canceling since a higher priority waiting request for ci-12 exists"] }), /no runner/, "replaced by a newer push");
  assert.match(refusal({ messages: ["The run was canceled by @owner."] }), /no runner/);
  assert.match(refusal({ messages: [] }), /no runner/);
  assert.match(refusal({ heads: ["def"] }), /as its head/, "a newer push since");
  assert.match(refusal({ heads: [] }), /as its head/, "a closed PR");
  assert.match(refusal({ jobs: [macos, { ...passed, conclusion: "failure", steps: [{ conclusion: "failure" }] }] }), /a step of this run failed/);
  assert.match(refusal({ jobs: [passed, { ...macos, steps: [{ conclusion: "cancelled" }] }] }), /no runner/, "it had a runner");
  for (const conclusion of ["success", "failure", "skipped", null]) assert.match(refusal({ jobs: [passed, { ...macos, conclusion }] }), /not cancelled/);
  assert.match(refusal({ jobs: [passed] }), /without a result/);
});

test("test-macos has three attempts in all (decision 0179)", () => {
  assert.equal(refusal({ run: { ...run, run_attempt: 2 } }), undefined);
  for (const attempt of [3, 4]) assert.match(refusal({ run: { ...run, run_attempt: attempt } }), /attempt . of 3/);
});

test("the script asks GitHub for a rerun of that one job, and for none when it can't read the run (decision 0179)", (t) => {
  const root = temporaryRoot();
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const asked = join(root, "asked");
  const answers = {
    "repos/owner/repo/actions/runs/5": JSON.stringify(run),
    "repos/owner/repo/actions/runs/5/jobs?per_page=100": JSON.stringify([{ jobs: [passed] }, { jobs: [macos] }]),
    "repos/owner/repo/check-runs/7/annotations": JSON.stringify([[{ message: NO_RUNNER }]]),
    "repos/owner/repo/commits/abc/pulls": JSON.stringify([[{ state: "open", head: { sha: "abc" } }]]),
  };
  const rerun = (change = {}) => {
    rmSync(asked, { force: true });
    const cases = Object.entries({ ...answers, ...change }).map(([path, answer]) => `"api ${path}"*) ${answer === null ? "echo 'HTTP 502' >&2; exit 1" : `printf '%s' '${answer}'`} ;;`);
    const gh = `case "$*" in\n"api --method POST "*) echo "$4" >> '${asked}' ;;\n${cases.reverse().join("\n")}\n*) exit 9 ;;\nesac`;
    const result = runScript("rerun-macos.mjs", ["5"], { root, env: { PATH: fakeCommands(root, { gh }), UB_READ_RETRY_MS: "1", GITHUB_REPOSITORY: "owner/repo" } });
    return { ...result, asked: existsSync(asked) ? readFileSync(asked, "utf8") : "" };
  };
  const done = rerun();
  assert.equal(done.status, 0, done.stderr);
  assert.equal(done.asked, "repos/owner/repo/actions/jobs/7/rerun\n");
  const newer = rerun({ "repos/owner/repo/commits/abc/pulls": JSON.stringify([[{ state: "open", head: { sha: "def" } }]]) });
  assert.deepEqual([newer.status, newer.asked], [0, ""]);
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
