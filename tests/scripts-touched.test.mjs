import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { delimiter, dirname, join, resolve } from "node:path";
import test from "node:test";

import { touchedTests } from "../scripts/test-reach.mjs";
import { pathWithoutBrain, report } from "../scripts/touched.mjs";
import { disableGitAutoMaintenance } from "./git-env.ts";

disableGitAutoMaintenance();
const source = resolve(import.meta.dirname, "..");
const HEAD = 'import { join } from "node:path";\nimport { readFileSync, readdirSync } from "node:fs";\nconst root = join(import.meta.dirname, "..");\n';
const OTHER = { "tests/other.test.ts": 'import "../src/other.ts";', "src/other.ts": "export {};" };

function picks(repository, ...changed) {
  const all = { ...OTHER, ...repository };
  return touchedTests({ files: Object.keys(all).filter((file) => all[file] !== null), changed, read: (file) => all[file] });
}
const names = (found) => [...found.picked.keys()].map((test) => /^tests\/(.+)\.test\./.exec(test)[1]);

test("a changed module picks each test that reaches it through any kind of import", () => {
  const repository = {
    "src/a.ts": "export const a = 1; export type A = number;",
    "src/b.ts": `export * from './a.ts';`,
    "src/c.ts": `import type { A } from './b.ts'; export type C = A;`,
    "tests/chain.test.ts": 'import "../src/c.ts";',
    "tests/dynamic.test.ts": 'const { a } = await import("../src/a.ts");',
    "tests/typed.test.ts": 'let a: import("../src/a.ts").A;',
    "tests/url.test.mjs": 'const FILE = new URL("../src/a.ts", import.meta.url); await import(FILE.href);',
    "tests/itself.test.ts": "export {};",
  };
  assert.deepEqual(names(picks(repository, "src/a.ts")), ["chain", "dynamic", "typed", "url"]);
  assert.deepEqual(names(picks(repository, "tests/itself.test.ts")), ["itself"]);
  assert.deepEqual(names(picks(repository)), []);
  assert.equal(picks(repository, "src/a.ts").picked.get("tests/chain.test.ts")[0].text, "tests/chain.test.ts > src/c.ts > src/b.ts:1 uses it");
});

test("a changed file picks each test that reads it or its folder, however the path is put together", () => {
  const repository = {
    "docs/guide.md": "", "docs/es/guide.md": "", "README.md": "",
    "tests/joined.test.ts": `${HEAD}readFileSync(join(root, "docs", "guide.md"));`,
    "tests/helper.test.ts": `${HEAD}const read = (path: string) => readFileSync(join(root, path), "utf8");\nread("docs/guide.md");`,
    "tests/loop.test.ts": `${HEAD}for (const name of ["guide", "none"]) readFileSync(join(root, "docs", \`\${name}.md\`));`,
    "tests/folder.test.ts": `${HEAD}const DOCS = join(root, "docs");\nfor (const name of readdirSync(DOCS)) readFileSync(join(DOCS, name));`,
    "tests/constant.test.ts": `import { GUIDE } from './paths.ts';\nimport { readFileSync } from "node:fs";\nreadFileSync(GUIDE);`,
    "tests/paths.ts": `${HEAD}export const GUIDE = join(root, "docs", "guide.md");`,
    "tests/handed.test.ts": `${HEAD}import { check } from "../scripts/check.mjs";\ncheck(root);`,
    "scripts/check.mjs": 'import { join } from "node:path";\nimport { readdirSync } from "node:fs";\nexport const check = (folder) => readdirSync(join(folder, "docs"));',
    "tests/readme.test.ts": `${HEAD}readFileSync(join(root, "README.md"));`,
  };
  assert.deepEqual(names(picks(repository, "docs/guide.md")), ["constant", "folder", "handed", "helper", "joined", "loop"]);
  assert.deepEqual(names(picks(repository, "docs/es/guide.md")), ["folder", "handed"]);
  assert.deepEqual(names(picks(repository, "docs/new.md")), ["folder", "handed"]);
  assert.deepEqual(names(picks(repository, "README.md")), ["readme"]);
});

test("a changed file picks each test that runs it as a child process, and what that process imports", () => {
  const repository = {
    "package.json": '{"scripts":{"tidy":"node scripts/tidy.mjs"}}',
    "scripts/tidy.mjs": 'import "../src/rules.ts";', "src/rules.ts": "export {};",
    "eval/prepare.sh": 'node "$ROOT/scripts/tidy.mjs"\n',
    "tests/child.test.ts": `${HEAD}spawnSync(process.execPath, [join(root, "scripts", "tidy.mjs")]);`,
    "tests/npm.test.ts": 'spawnSync("npm", ["run", "--silent", "tidy"]);',
    "tests/shell.test.ts": 'spawnSync("sh", ["-c", "sh eval/prepare.sh"]);',
  };
  assert.deepEqual(names(picks(repository, "src/rules.ts")), ["child", "npm", "shell"]);
});

test("a skill's source picks the tests that read its build, and a deleted file those that name it", () => {
  const repository = {
    "brain/one/SKILL.md": "", ".agents/skills/one/SKILL.md": "", "docs/gone.md": null,
    "tests/built.test.ts": `${HEAD}readFileSync(join(root, ".agents", "skills", "one", "SKILL.md"));`,
    "tests/gone.test.ts": `${HEAD}readFileSync(join(root, "docs/gone.md"));`,
  };
  assert.deepEqual(names(picks(repository, "brain/one/SKILL.md")), ["built"]);
  assert.deepEqual(names(picks(repository, "docs/gone.md")), ["gone"]);
});

test("what can't be told picks more tests, never fewer, and the report says so", () => {
  const repository = {
    "docs/a.md": "", "docs/unread.md": "", "package.json": "{}",
    "tests/environment.test.ts": `${HEAD}readFileSync(join(root, process.env.FILE));`,
    "tests/git.test.ts": `${HEAD}execFileSync("git", ["ls-files"], { cwd: root });`,
    "tests/imports.test.ts": "await import(process.env.FILE);",
    "tests/listing.test.ts": `${HEAD}readdirSync(root);`,
    "tests/package.test.ts": `${HEAD}import tool from "some-package";\ntool.scan(root);`,
  };
  const found = picks(repository, "docs/unread.md");
  assert.deepEqual(names(found), ["environment", "git", "imports", "listing", "package"]);
  assert.deepEqual(found.unread, ["docs/unread.md"]);
  assert.deepEqual([...found.near.keys()], ["tests/git.test.ts", "tests/listing.test.ts"]);
  const said = report({ commit: "abcdef0123", changed: ["docs/unread.md"], ...found }, { all: true, why: true });
  assert.match(said, /^Picked 5 of 6 test files, all that can be affected by 1 changed file since abcdef01\.$/m);
  assert.match(said, /^5 of them are counted at every change: /m);
  assert.match(said, /^No test is known to read this changed file: docs\/unread\.md$/m);
  assert.match(said, /^ {4}tests\/listing\.test\.ts:4 reads the whole repository$/m);
  assert.match(said, /^This doesn't replace the full suite or CI/m);
  const every = picks(repository, "package.json");
  assert.equal(every.picked.size, every.tests.length);
  assert.match(report({ commit: "abcdef0123", changed: ["package.json"], ...every }), /^package\.json can change what any test does\.$/m);
});

test("without --all it picks the tests that read, import or run the changed file themselves, and says how many it left out", () => {
  const command = (name) => `export const one = { name: "${name}", usage: "brain ${name}" };`;
  const repository = {
    "src/cli.ts": 'import "./commands/note.ts"; import "./commands/lint.ts"; export const runCli = 1;',
    "src/commands/note.ts": `import "../lib/title.ts"; ${command("note new")}`,
    "src/commands/lint.ts": command("lint"),
    "src/lib/title.ts": 'import "./deep.ts";', "src/lib/deep.ts": "export {};",
    "tests/helpers.ts": 'import "../src/cli.ts";',
    "tests/note-world.ts": 'import "../src/commands/note.ts";',
    "tests/note.test.ts": `import { brain } from './helpers.ts'; brain(["note", "new", "--json"]);`,
    "tests/lint.test.ts": `import { brain } from './helpers.ts'; brain(["lint"]);`,
    "tests/world.test.ts": 'import "./note-world.ts";',
    "tests/title.test.ts": 'import "../src/lib/title.ts";',
    "tests/sources.test.ts": `${HEAD}readdirSync(join(root, "src"), { recursive: true });`,
    "tests/listing.test.ts": `${HEAD}readdirSync(root);`,
  };
  const near = (...changed) => [...picks(repository, ...changed).near.keys()].map((test) => test.slice(6, -8));
  assert.deepEqual(near("src/commands/note.ts"), ["listing", "note", "sources", "world"]);
  assert.deepEqual(near("src/lib/title.ts"), ["listing", "sources", "title"]);
  assert.deepEqual(near("build/TASKS.md"), []);
  const found = picks(repository, "src/lib/title.ts");
  assert.deepEqual(names(found), ["lint", "listing", "note", "sources", "title", "world"]);
  const said = report({ commit: "abcdef0123", changed: ["src/lib/title.ts"], ...found });
  assert.match(said, /^Picked 3 of 7 test files, the nearest to 1 changed file since abcdef01\.$/m);
  assert.match(said, /^NOT RUN HERE: 3 more could be affected, through other modules\. The joined full suite runs them; --all runs them now\.$/m);
  delete repository["tests/sources.test.ts"];
  delete repository["tests/title.test.ts"];
  assert.deepEqual(near("src/lib/deep.ts"), ["listing", "note", "world"]);
});

test("the tests that builders missed in 0.24.0 are picked (CC-721)", () => {
  const files = execFileSync("git", ["ls-files", "-z", "--cached", "--others", "--exclude-standard"], { cwd: source, encoding: "utf8" }).split("\0").filter((file) => file !== "" && existsSync(join(source, file)));
  const read = (file) => readFileSync(join(source, file), "utf8");
  const picked = (changed) => touchedTests({ files, changed: [changed], read }).near;
  assert.ok(picked("brain/brain-setup/references/es.md").has("tests/setup-spanish.test.ts"));
  for (const file of ["src/lib/schedule-test.ts", "src/lib/attention.ts"]) assert.ok(picked(file).has("tests/databases.test.ts"), file);
});

test("the installed brain is out of PATH, and the other programs beside it stay", (t) => {
  const root = mkdtempSync(join(tmpdir(), "touched-path-"));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const [bin, plain, scratch] = ["bin", "plain", "scratch"].map((name) => join(root, name));
  for (const folder of [bin, plain, scratch]) mkdirSync(folder);
  const program = (folder, name, says) => { writeFileSync(join(folder, name), `#!/bin/sh\necho ${says}\n`); chmodSync(join(folder, name), 0o755); };
  program(bin, "brain", "installed");
  program(bin, "ultimate-brain", "installed");
  program(bin, "beside", "kept");
  program(plain, "alone", "kept");
  const folders = pathWithoutBrain([bin, plain, join(root, "missing")].join(delimiter), scratch).split(delimiter);
  assert.deepEqual(folders.slice(1), [plain, join(root, "missing")]);
  assert.deepEqual(readdirSync(folders[0]), ["beside"]);
  if (process.platform !== "win32") assert.equal(execFileSync(join(folders[0], "beside"), { encoding: "utf8" }), "kept\n");
  const windows = join(root, "windows");
  mkdirSync(windows);
  mkdirSync(join(root, "npm"));
  for (const name of ["brain", "brain.cmd", "brain.ps1", "npm.cmd", "npm", "node.exe"]) writeFileSync(join(root, "npm", name), "");
  assert.deepEqual(readdirSync(pathWithoutBrain(join(root, "npm"), windows, "win32")).sort(), ["node.exe", "npm", "npm.cmd"]);
  assert.match(readFileSync(join(windows, "bin-0", "npm.cmd"), "utf8"), /^@call ".*npm\.cmd" %\*\r\n$/);
});

test("the command reads committed, uncommitted and new files, runs only what it picked without the installed brain, and fails with it", (t) => {
  const root = mkdtempSync(join(tmpdir(), "touched-run-"));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const write = (file, text) => { mkdirSync(dirname(join(root, file)), { recursive: true }); writeFileSync(join(root, file), text); };
  const git = (...args) => execFileSync("git", ["-c", "user.name=Tests", "-c", "user.email=tests@example.test", ...args], { cwd: root, encoding: "utf8" });
  const run = (...args) => {
    const env = { ...process.env, UB_ROOT: root };
    delete env.NODE_TEST_CONTEXT;
    const key = Object.keys(env).find((name) => name.toUpperCase() === "PATH");
    env[key] = `${join(root, "installed")}${delimiter}${env[key]}`;
    return spawnSync(process.execPath, [join(source, "scripts/touched.mjs"), ...args], { cwd: root, encoding: "utf8", env });
  };
  const listed = (...args) => run("--list", ...args).stdout.split("\n").filter((line) => line.startsWith("tests/"));
  write("package.json", '{"type":"module"}');
  write(".gitignore", "installed\n");
  write("installed/brain", "#!/bin/sh\n");
  write("installed/brain.cmd", "");
  for (const name of ["one", "two", "three"]) {
    write(`src/${name}.mjs`, "export const value = 1;\n");
    write(`tests/${name}.test.mjs`, `import { existsSync } from "node:fs";\nimport { delimiter, join } from "node:path";\nimport { test } from "node:test";\nimport { value } from "../src/${name}.mjs";\ntest("ran ${name}", () => { if (value !== 1) throw new Error("wrong value"); const folders = (process.env.PATH ?? process.env.Path).split(delimiter); if (folders.some((folder) => existsSync(join(folder, "brain")))) throw new Error("brain is on PATH"); });\n`);
  }
  git("init", "-q", "-b", "main");
  git("add", ".");
  git("commit", "-qm", "start");
  assert.match(run().stdout, /^Picked 0 of 3 test files, the nearest to 0 changed files/);
  git("checkout", "-qb", "work");
  write("src/one.mjs", "export const value = 1; \n");
  git("commit", "-qam", "one");
  assert.deepEqual(listed(), ["tests/one.test.mjs"]);
  write("src/two.mjs", "export const value = 1; \n");
  assert.deepEqual(listed(), ["tests/one.test.mjs", "tests/two.test.mjs"]);
  assert.deepEqual(listed("HEAD"), ["tests/two.test.mjs"]);
  write("tests/new.test.mjs", 'import "../src/three.mjs";\n');
  assert.deepEqual(listed("HEAD"), ["tests/new.test.mjs", "tests/two.test.mjs"]);
  const passed = run();
  assert.equal(passed.status, 0, passed.stdout + passed.stderr);
  assert.match(passed.stdout, /ran one/);
  assert.doesNotMatch(passed.stdout, /ran three/);
  write("src/two.mjs", "export const value = 2;\n");
  assert.equal(run().status, 1);
  const wrong = run("no-such-branch");
  assert.equal(wrong.status, 1);
  assert.match(wrong.stderr, /^no commit in common with no-such-branch$/m);
});
