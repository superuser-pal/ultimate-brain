import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import test from "node:test";

import { commentBlocks, stripComments } from "../scripts/comments.mjs";
import { disableGitAutoMaintenance } from "./git-env.ts";

disableGitAutoMaintenance();

const source = resolve(import.meta.dirname, "..");

function fixture(t, files) {
  const root = mkdtempSync(join(tmpdir(), "ultimate-brain-comments-"));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  execFileSync("git", ["init", "-q"], { cwd: root });
  for (const [path, content] of Object.entries(files)) write(root, path, content);
  return root;
}

function write(root, path, content) {
  mkdirSync(join(root, path, ".."), { recursive: true });
  writeFileSync(join(root, path), content);
  execFileSync("git", ["add", "--", path], { cwd: root });
}

function run(root, ...args) {
  return spawnSync(process.execPath, [join(source, "scripts/comments.mjs"), ...args], { cwd: root, encoding: "utf8", env: { ...process.env, UB_ROOT: root } });
}

test("strip removes line, block and trailing comments and keeps the code around them", () => {
  const input = [
    "#!/usr/bin/env node",
    "// header",
    "",
    "import a from \"a\";",
    "",
    "/**",
    " * doc",
    " */",
    "export function f() {",
    "  // first",
    "",
    "  const re = /a\\/\\/b/; // trailing",
    "  const url = \"http://x\"; /* block */",
    "  return g(/* inline */ 1, re, url);",
    "}",
    "",
  ].join("\n");
  assert.equal(stripComments("x.ts", input), [
    "#!/usr/bin/env node",
    "",
    "import a from \"a\";",
    "",
    "export function f() {",
    "  const re = /a\\/\\/b/;",
    "  const url = \"http://x\";",
    "  return g(1, re, url);",
    "}",
    "",
  ].join("\n"));
});

test("strip keeps directives and text that only looks like a comment", () => {
  const input = "// @ts-expect-error reason\nconst z: string = 1;\n/// <reference types=\"node\" />\nconst t = `// not ${1 /* gone */}`;\n";
  assert.equal(stripComments("x.ts", input), "// @ts-expect-error reason\nconst z: string = 1;\n/// <reference types=\"node\" />\nconst t = `// not ${1}`;\n");
});

test("strip keeps a license notice and the check does not count it", () => {
  const input = "// Adapted from upstream x.py at commit abc, MIT License, Copyright (c) 2026 Someone.\n// why\nexport const a = 1;\n";
  assert.equal(stripComments("x.ts", input), "// Adapted from upstream x.py at commit abc, MIT License, Copyright (c) 2026 Someone.\nexport const a = 1;\n");
  assert.equal(commentBlocks("x.ts", input).length, 1);
});

test("a comment naming a copyright below the file's header is counted and stripped like any other", () => {
  const input = "export const a = 1;\n// Copyright of this workaround is unclear\nexport const b = 2;\n";
  assert.equal(commentBlocks("x.ts", input).length, 1);
  assert.equal(stripComments("x.ts", input), "export const a = 1;\nexport const b = 2;\n");
});

test("strip leaves no blank line where a removed comment closed a block", () => {
  assert.equal(stripComments("x.mjs", "if (x) {\n  y();\n\n  // gone\n}\n"), "if (x) {\n  y();\n}\n");
  assert.equal(stripComments("x.mjs", "a();\n\n// one\n\nb();\n"), "a();\n\nb();\n");
});

test("list groups consecutive line comments into one block", () => {
  const blocks = commentBlocks("x.ts", "// one\n// two\nconst a = 1; // three\n");
  assert.deepEqual(blocks.map(({ line, endLine, whole, text }) => ({ line, endLine, whole, text })), [
    { line: 1, endLine: 2, whole: true, text: "// one\n// two" },
    { line: 3, endLine: 3, whole: false, text: "// three" },
  ]);
});

test("check fails a file over its baseline and names the decision", (t) => {
  const root = fixture(t, { "src/a.ts": "export const a = 1;\n", "scripts/comments-baseline.json": "{}\n" });
  assert.equal(run(root, "check").status, 0);
  write(root, "src/a.ts", "// why\nexport const a = 1;\n");
  const result = run(root, "check");
  assert.equal(result.status, 1);
  assert.match(result.stderr, /^src\/a\.ts: 1 comments, baseline 0: new code carries no comments \(decision 0126\)/);
});

test("check fails a file under its baseline until update lowers it", (t) => {
  const root = fixture(t, { "src/a.ts": "// one\n// two\nexport const a = 1;\n", "scripts/comments-baseline.json": "{\"src/a.ts\": 2}\n" });
  assert.equal(run(root, "check").status, 0);
  write(root, "src/a.ts", "// one\nexport const a = 1;\n");
  const under = run(root, "check");
  assert.equal(under.status, 1);
  assert.match(under.stderr, /^src\/a\.ts: 1 comments, baseline 2: run `node scripts\/comments\.mjs update`/);
  assert.equal(run(root, "update").status, 0);
  assert.deepEqual(JSON.parse(readFileSync(join(root, "scripts/comments-baseline.json"), "utf8")), { "src/a.ts": 1 });
  assert.equal(run(root, "check").status, 0);
});

test("update never raises the baseline, and writes it when it is missing", (t) => {
  const root = fixture(t, { "src/a.ts": "// one\nexport const a = 1;\n", ".agents/skills/x.mjs": "// vendored\n" });
  assert.equal(run(root, "update").status, 0);
  assert.deepEqual(JSON.parse(readFileSync(join(root, "scripts/comments-baseline.json"), "utf8")), { "src/a.ts": 1 });
  write(root, "src/b.ts", "// new\nexport const b = 1;\n");
  const raised = run(root, "update");
  assert.equal(raised.status, 1);
  assert.match(raised.stderr, /^src\/b\.ts: 1 comments, baseline 0: the baseline only goes down/);
});

test("strip on the command line rewrites the files and reports each count", (t) => {
  const root = fixture(t, { "src/a.ts": "// one\nexport const a = 1; // two\n" });
  const result = run(root, "strip", "src/a.ts");
  assert.equal(result.status, 0, result.stderr);
  assert.equal(result.stdout, "src/a.ts: 2 removed\n");
  assert.equal(readFileSync(join(root, "src/a.ts"), "utf8"), "export const a = 1;\n");
});

function commit(root, message, files) {
  for (const [path, content] of Object.entries(files)) write(root, path, content);
  execFileSync("git", ["-c", "user.name=t", "-c", "user.email=t@example.com", "commit", "-q", "--allow-empty", "-m", message], { cwd: root });
}

function tag(root, name) {
  execFileSync("git", ["tag", name], { cwd: root });
}

const baseline = (counts) => `${JSON.stringify(counts)}\n`;

test("release passes with no stable tag before it, or a tag with no baseline", (t) => {
  const root = fixture(t, {});
  commit(root, "one", { "src/a.ts": "export const a = 1;\n" });
  assert.equal(run(root, "release", "0.2.0").status, 0);
  tag(root, "v0.1.0");
  commit(root, "two", { "scripts/comments-baseline.json": baseline({ "src/a.ts": 3 }) });
  const result = run(root, "release", "0.2.0");
  assert.equal(result.status, 0, result.stderr);
});

test("a planned release, or its candidate, that lowers no comment is refused, naming 0132", (t) => {
  const root = fixture(t, {});
  commit(root, "one", { "scripts/comments-baseline.json": baseline({ "src/a.ts": 3 }) });
  tag(root, "v0.1.0");
  for (const version of ["0.2.0", "0.2.0-rc.1", "1.0.0"]) {
    const result = run(root, "release", version);
    assert.equal(result.status, 1, version);
    assert.match(result.stderr, /^scripts\/comments-baseline\.json holds 3 comments, 3 at v0\.1\.0: a planned release lowers it \(decision 0132\)/);
  }
  assert.equal(run(root, "release", "0.1.1").status, 0, "a patch only may not raise it");
  commit(root, "two", { "scripts/comments-baseline.json": baseline({ "src/a.ts": 2 }) });
  assert.equal(run(root, "release", "0.2.0").status, 0);
});

test("release refuses a count raised by hand since the last stable release, on a patch too", (t) => {
  const root = fixture(t, {});
  commit(root, "one", { "scripts/comments-baseline.json": baseline({ "src/a.ts": 3, "src/b.ts": 5 }) });
  tag(root, "v0.1.0");
  commit(root, "two", { "scripts/comments-baseline.json": baseline({ "src/a.ts": 4, "src/c.ts": 1 }) });
  for (const version of ["0.1.1", "0.2.0"]) {
    const result = run(root, "release", version);
    assert.equal(result.status, 1, version);
    assert.match(result.stderr, /^src\/a\.ts has 4 comments in scripts\/comments-baseline\.json, 3 at v0\.1\.0: the baseline only goes down/m);
    assert.match(result.stderr, /^src\/c\.ts has 1 comments in scripts\/comments-baseline\.json, 0 at v0\.1\.0/m);
  }
});

test("release compares with the newest stable tag, never a candidate's, and passes once the baseline is empty", (t) => {
  const root = fixture(t, {});
  commit(root, "one", { "scripts/comments-baseline.json": baseline({ "src/a.ts": 9 }) });
  tag(root, "v0.9.0");
  commit(root, "two", { "scripts/comments-baseline.json": baseline({ "src/a.ts": 2 }) });
  tag(root, "v0.10.0");
  commit(root, "three", { "scripts/comments-baseline.json": baseline({ "src/a.ts": 1 }) });
  tag(root, "v0.11.0-rc.1");
  assert.equal(run(root, "release", "0.11.0").status, 0, "1 is below v0.10.0's 2, though not below the candidate's 1");
  commit(root, "four", { "scripts/comments-baseline.json": baseline({}) });
  tag(root, "v0.11.0");
  assert.equal(run(root, "release", "0.12.0").status, 0);
});
