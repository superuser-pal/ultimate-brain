import assert from "node:assert/strict";
import { existsSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";

import { parse } from "yaml";

import { MACOS_FILES, macosNeedOf } from "../scripts/macos-tests.mjs";
import { claudeTask, command, fakeCommands, mergeReadyPath, run, source, temporaryRoot, test } from "./scripts-helpers.mjs";

const MAC_ONLY = /launchctl|launch_?agents|keychain|\/usr\/bin\/security|["'`]security["'`]|osascript|plutil|caffeinate|UB_SCHEDULE_PLATFORM|["']darwin["']/i;
const REAL_PATHS = /\brealpath/;
const SCHEDULER_NAME = /schedul|run-due|secure-store/;

test("every file that uses launchd, the keychain, the scheduler or real paths is on the list that brings macOS into a PR (decision 0179)", () => {
  const files = command(source, ["ls-files", "--cached", "--others", "--exclude-standard", "--", "src", "templates", "tests", "scripts", "bin", ".githooks", "eval", ":!*.md"]).trim().split("\n").filter((file) => existsSync(join(source, file)));
  assert.ok(files.length > 300, "git listed the files");
  const uses = (file) => {
    const text = readFileSync(join(source, file), "utf8");
    return MAC_ONLY.test(text) || SCHEDULER_NAME.test(file) || REAL_PATHS.test(text);
  };
  assert.deepEqual(files.filter((file) => uses(file) && !MACOS_FILES.includes(file)), [], "add each one to MACOS_FILES in scripts/macos-tests.mjs");
  for (const file of [".github/workflows/ci.yml", "scripts/macos-tests.mjs", "package.json", "package-lock.json", "tests/brain-path.test.ts"]) assert.ok(MACOS_FILES.includes(file), file);
  assert.deepEqual(MACOS_FILES.filter((file) => !existsSync(join(source, file))), [], "files that are gone");
  assert.deepEqual(MACOS_FILES, [...new Set(MACOS_FILES)].sort());
});

test("what the package test imports is on the list with it (decision 0179)", () => {
  const imports = (file) => [...readFileSync(join(source, file), "utf8").matchAll(/^import .* from "(\.[^"]+)";$/gm)].map(([, path]) => join(dirname(file), path));
  const reached = new Set(["scripts/test-package.mjs", "scripts/test-extension.mjs"]);
  for (const file of reached) for (const next of imports(file)) if (next.startsWith("scripts") || next.startsWith("eval")) reached.add(next);
  assert.ok(reached.has("scripts/package-setup-path.mjs") && reached.has("eval/e2e/lib/setup-path.mjs"));
  assert.deepEqual([...reached].filter((file) => !MACOS_FILES.includes(file)), []);
});

test("a PR needs macOS when it changes, adds, removes or renames a listed file (decision 0179)", () => {
  const needed = (...files) => macosNeedOf(files).needed;
  assert.equal(needed({ filename: "docs/setup.md" }, { filename: "src/lib/query.ts" }), false);
  assert.equal(needed({ filename: "docs/setup.md" }, { filename: "src/lib/schedule.ts" }), true);
  assert.equal(needed({ filename: "src/lib/timer.ts", previous_filename: "src/lib/schedule.ts", status: "renamed" }), true);
  assert.equal(needed({ filename: ".github/workflows/ci.yml" }), true);
  assert.equal(macosNeedOf([{ filename: "src/cli.ts" }]).reason, "test-macos is needed: src/cli.ts");
});

const files = (names) => `printf '%s' '${JSON.stringify([names.map((filename) => ({ filename }))])}'`;
const pull = (count, sha = "abcdef0") => `printf '%s' '{"changed_files":${count},"head":{"sha":"${sha}"}}'`;
const UNREAD = {
  "the PR can't be read": ["echo 'HTTP 502' >&2; exit 1", files(["docs/a.md"])],
  "the PR's answer is not JSON": ["printf '<html>'", files(["docs/a.md"])],
  "the files can't be read": [pull(1), "echo 'HTTP 502' >&2; exit 1"],
  "the files are not JSON": [pull(1), "printf '<html>'"],
  "the list is cut off": [pull(3001), files(["docs/a.md"])],
  "the list is empty": [pull(0), files([])],
  "a file has no name": [pull(1), "printf '[[{}]]'"],
  "the head moved": [pull(1, "1234567"), files(["docs/a.md"])],
};

test("CI's step says whether macOS is needed, and that it is whenever the changed files can't be told (decision 0179)", (t) => {
  const root = temporaryRoot();
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const output = join(root, "output");
  const step = ([pullAnswer, filesAnswer]) => {
    writeFileSync(output, "");
    const gh = `case "$2" in\n"repos/owner/repo/pulls/12") ${pullAnswer} ;;\n"repos/owner/repo/pulls/12/files?per_page=100") ${filesAnswer} ;;\n*) exit 9 ;;\nesac`;
    const result = run("macos-tests.mjs", ["12", "abcdef0"], { root, env: { PATH: fakeCommands(root, { gh }), UB_READ_RETRY_MS: "1", GITHUB_REPOSITORY: "owner/repo", GITHUB_OUTPUT: output } });
    assert.equal(result.status, 0, result.stderr);
    return readFileSync(output, "utf8");
  };
  assert.equal(step([pull(2), files(["docs/a.md", "src/lib/query.ts"])]), "needed=false\n");
  assert.equal(step([pull(2), files(["docs/a.md", "src/lib/secure-store.ts"])]), "needed=true\n");
  for (const [name, answers] of Object.entries(UNREAD)) assert.equal(step(answers), "needed=true\n", name);
});

test("test-macos runs on every push to main, and on a PR unless the list says it isn't needed (decision 0179)", () => {
  const { jobs } = parse(readFileSync(join(source, ".github/workflows/ci.yml"), "utf8"));
  for (const job of ["test-macos-part", "test-macos-package"]) {
    assert.equal(jobs[job].if, "${{ !cancelled() && (github.event_name != 'pull_request' || needs.macos-needed.outputs.needed != 'false') }}", job);
    assert.deepEqual(jobs[job].needs, ["macos-needed"], job);
  }
  assert.equal(jobs["macos-needed"].if, "github.event_name == 'pull_request'");
  assert.deepEqual(jobs["macos-needed"].outputs, { needed: "${{ steps.files.outputs.needed }}" });
  const step = jobs["macos-needed"].steps.find(({ id }) => id === "files");
  assert.match(step.run, /^node scripts\/macos-tests\.mjs "\$\{\{ github\.event\.pull_request\.number \}\}" "\$\{\{ github\.event\.pull_request\.head\.sha \}\}"$/);
});

test("merge-ready decides from the changed files, never from test-macos having been skipped (decision 0179)", (t) => {
  const root = temporaryRoot();
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const status = (macos, [pullAnswer, filesAnswer]) => {
    const path = mergeReadyPath(root, { task: claudeTask, branch: "claude/CC-1-one", review: '[[{"user":{"login":"owner"},"body":"Review (Claude reviewer): pass at abcdef0"}]]', checks: `test\\tcompleted\\tsuccess\\ntest-windows\\tcompleted\\tsuccess\\n${macos}`, pull: pullAnswer, files: filesAnswer });
    const result = run("merge-ready.mjs", ["12"], { root, env: { PATH: path, UB_READ_RETRY_MS: "1" } });
    assert.equal(result.status, 0, result.stderr);
    return readFileSync(join(root, "status"), "utf8");
  };
  const skipped = "test-macos\\tcompleted\\tskipped\\n";
  const plain = [pull(1), files(["docs/a.md"])];
  const listed = [pull(1), files(["src/lib/schedule.ts"])];
  assert.match(status(skipped, plain), /^state=success$/m);
  assert.match(status("", plain), /^state=success$/m);
  assert.match(status(skipped, listed), /^description=CI at abcdef0: test-macos ended skipped$/m);
  assert.match(status("", listed), /^description=CI at abcdef0: test-macos has not run$/m);
  assert.match(status("test-macos\\tcompleted\\tsuccess\\n", listed), /^state=success$/m);
  for (const [name, answers] of Object.entries(UNREAD)) assert.match(status(skipped, answers), /^state=failure$/m, name);
});
