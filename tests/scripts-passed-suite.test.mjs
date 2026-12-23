import assert from "node:assert/strict";
import { existsSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";

import { ciJobState } from "../scripts/common.mjs";
import { passedCommit } from "../scripts/passed-suite.mjs";
import { fakeCommands, run, temporaryRoot, test } from "./scripts-helpers.mjs";

const TASKS = { filename: "build/TASKS.md", status: "modified" };
const HISTORY = { filename: "build/HISTORY.md", status: "modified" };
const CODE = { filename: "src/cli.ts", status: "modified" };

function world({ files = {}, checks = {}, parents = {}, commits = ["c1", "c2", "c3"] }) {
  const before = { c1: ["base"], c2: ["c1"], c3: ["c2"], ...parents };
  return passedCommit({
    job: "test", head: "c3",
    commits: commits.map((sha) => ({ sha, parents: before[sha].map((parent) => ({ sha: parent })) })),
    filesOf: (sha) => files[sha] ?? [TASKS],
    stateAt: (sha, job) => ciJobState(checks[sha] ?? "", job),
  });
}

const PASSED = "test\tcompleted\tsuccess";
const left = (options) => world(options).sha;

test("the suite is left out when the job passed on an earlier commit and only the task list changed since (0177)", () => {
  assert.equal(left({ checks: { c2: PASSED } }), "c2");
  assert.equal(left({ checks: { c1: PASSED }, files: { c2: [TASKS, HISTORY] } }), "c1");
  for (const between of ["test\tcompleted\tcancelled", "test\tin_progress\t", "test\tqueued\t", ""]) assert.equal(left({ checks: { c1: PASSED, c2: between } }), "c1", between);
  assert.equal(left({ checks: { c2: `${PASSED}\ntest\tcompleted\tcancelled` } }), "c2", "a cancelled duplicate of a passed run (0176)");
});

test("the suite runs when no earlier commit of the PR passed the same job (0177)", () => {
  for (const checks of ["", "test\tcompleted\tcancelled", "test\tcompleted\tfailure", "test\tcompleted\tskipped", "test\tcompleted\ttimed_out", "test\tin_progress\t", "test\tqueued\t", "test-macos\tcompleted\tsuccess", `${PASSED}\ntest\tin_progress\t`]) {
    assert.equal(left({ checks: { c1: checks, c2: checks } }), undefined, checks);
  }
  assert.equal(left({ checks: { c3: PASSED } }), undefined, "the head's own result is no earlier commit's");
  assert.equal(left({ checks: { base: PASSED } }), undefined, "a commit outside the PR");
  assert.equal(left({ checks: { c1: PASSED, c2: "test\tcompleted\tfailure" } }), undefined, "a failure since that pass");
  assert.equal(left({ checks: { c2: PASSED }, commits: ["c1", "c2"] }), undefined, "a head GitHub doesn't list");
});

test("a part leaves its tests out only after a pass of the whole job, never of parts alone (decisions 0177, 0179)", () => {
  const parts = (...conclusions) => conclusions.map((conclusion, index) => `${index === 0 ? "test-package" : `test-part (${index})`}\t${conclusion === "running" ? "in_progress\t" : `completed\t${conclusion}`}\t1`).join("\n");
  const all = parts("success", "success", "success");
  assert.equal(left({ checks: { c2: `${all}\n${PASSED}\t1` } }), "c2");
  assert.equal(left({ checks: { c2: all } }), undefined, "the parts passed and the last job never ran");
  assert.equal(left({ checks: { c2: `${all}\ntest\tcompleted\tfailure\t1` } }), undefined);
  const replaced = `${parts("success", "cancelled", "cancelled")}\ntest\tcompleted\tfailure\t1`;
  assert.equal(left({ checks: { c1: PASSED, c2: replaced } }), "c1", "a run replaced by a newer push is no result");
  assert.equal(left({ checks: { c1: PASSED, c2: parts("success", "running", "success") } }), "c1");
  assert.equal(left({ checks: { c1: PASSED, c2: parts("success", "failure", "cancelled") } }), undefined, "a part failed since that pass");
});

test("the suite runs when anything else changed since the pass, and after any merge (0177)", () => {
  const checks = { c1: PASSED };
  for (const changed of [[CODE], [TASKS, CODE], [{ filename: "decisions/0143-one.md", status: "modified" }], [{ filename: "build/NOTES.md", status: "added" }], [{ ...TASKS, status: "removed" }], [{ filename: "build/HISTORY.md", previous_filename: "src/cli.ts", status: "renamed" }], []]) {
    assert.equal(left({ checks, files: { c2: changed } }), undefined, JSON.stringify(changed));
    assert.equal(left({ checks, files: { c3: changed } }), undefined, JSON.stringify(changed));
  }
  for (const merge of ["c2", "c3"]) assert.equal(left({ checks: { c1: PASSED, c2: PASSED }, parents: { [merge]: [merge === "c2" ? "c1" : "c2", "main"] } }), merge === "c2" ? "c2" : undefined, merge);
  assert.equal(left({ checks: { c1: PASSED }, parents: { c2: ["c1", "main"] } }), undefined);
});

test("the CI step names the passed commit, and never does when GitHub can't be read (0177)", (t) => {
  const root = temporaryRoot();
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const output = join(root, "output");
  const step = (answers) => {
    rmSync(output, { force: true });
    writeFileSync(output, "");
    const gh = `case "$2" in\n${Object.entries({
      "repos/owner/repo/pulls/12/commits?per_page=100": `printf '[[{"sha":"c1","parents":[{"sha":"base"}]},{"sha":"c2","parents":[{"sha":"c1"}]}]]'`,
      "repos/owner/repo/commits/c2": `printf '[{"files":[{"filename":"build/TASKS.md","status":"modified"}]}]'`,
      "repos/owner/repo/commits/c1/check-runs": `printf 'test\\tcompleted\\tsuccess\\n'`,
      ...answers,
    }).map(([path, answer]) => `'${path}') ${answer} ;;`).join("\n")}\n*) echo "unexpected $*" >&2; exit 1 ;;\nesac`;
    const result = run("passed-suite.mjs", ["test", "12", "c2"], { root, env: { PATH: fakeCommands(root, { gh }), UB_READ_RETRY_MS: "1", GITHUB_REPOSITORY: "owner/repo", GITHUB_JOB: "test-part", GITHUB_OUTPUT: output } });
    assert.equal(result.status, 0, result.stderr);
    return { stdout: result.stdout, output: existsSync(output) ? readFileSync(output, "utf8") : "" };
  };
  const passed = step({});
  assert.equal(passed.output, "passed=c1\n");
  assert.equal(passed.stdout, "The full suite is left out: test passed at c1, and only build/TASKS.md and build/HISTORY.md changed since\n");
  for (const path of ["repos/owner/repo/pulls/12/commits?per_page=100", "repos/owner/repo/commits/c2", "repos/owner/repo/commits/c1/check-runs"]) {
    for (const answer of ["echo 'HTTP 502' >&2; exit 1", "printf '<html>'", "printf '{}'"]) {
      const unread = step({ [path]: answer });
      assert.equal(unread.output, "", `${path}: ${answer}`);
      assert.match(unread.stdout, /^The full suite runs: /);
    }
  }
});
