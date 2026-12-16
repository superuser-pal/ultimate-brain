import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { copyFileSync, mkdtempSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import test from "node:test";

import { SECRET_RULES } from "../src/lib/secret-rules.ts";
import { FAKE, NEAR_MISSES } from "./secret-fixtures.ts";
import { disableGitAutoMaintenance } from "./git-env.ts";

disableGitAutoMaintenance();

const source = resolve(import.meta.dirname, "..");

function fixture(t) {
  const root = mkdtempSync(join(tmpdir(), "ultimate-brain-leak-"));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  execFileSync("git", ["init"], { cwd: root });
  return root;
}

function write(root, path, content) {
  mkdirSync(join(root, path, ".."), { recursive: true });
  writeFileSync(join(root, path), content);
}

function track(root, path) {
  execFileSync("git", ["add", "--", path], { cwd: root });
}

function run(root, { staged = false, home, product = source } = {}) {
  return spawnSync(process.execPath, ["--no-warnings", "--experimental-strip-types", join(product, "scripts/leak-check.mjs"), ...(staged ? ["--staged"] : [])], {
    cwd: root,
    encoding: "utf8",
    env: { ...process.env, UB_ROOT: root, ...(home === undefined ? {} : { HOME: home }) },
  });
}

test("leak check catches a synthetic UUID", (t) => {
  const root = fixture(t);
  write(root, "docs/value.md", "id: 01234567-89ab-cdef-0123-456789abcdef\n");
  track(root, "docs/value.md");
  const result = run(root);
  assert.equal(result.status, 1);
  assert.match(result.stderr, /^docs\/value\.md:1: UUID\n$/);
  assert.doesNotMatch(result.stderr, /01234567/);
});

test("leak check catches a non-example email", (t) => {
  const root = fixture(t);
  write(root, "docs/value.md", "contact: allowed@example, person@company.test\n");
  track(root, "docs/value.md");
  const result = run(root);
  assert.equal(result.status, 1);
  assert.match(result.stderr, /^docs\/value\.md:1: EMAIL\n$/);
  assert.doesNotMatch(result.stderr, /person@/);
});

test("staged leak check catches a denylist term", (t) => {
  const root = fixture(t);
  const home = join(root, "home");
  write(root, "docs/value.md", "A forbidden customer appears here.\n");
  write(home, ".config/ultimate-brain/denylist", "# local terms\ncustomer\n");
  track(root, "docs/value.md");
  const result = run(root, { staged: true, home });
  assert.equal(result.status, 1);
  assert.match(result.stderr, /^docs\/value\.md:1: DENYLIST\n$/);
  assert.doesNotMatch(result.stderr, /customer/i);
});

test("leak check excludes sources, node_modules, and NUL files", (t) => {
  const root = fixture(t);
  write(root, "sources/private.md", "id: 01234567-89ab-cdef-0123-456789abcdef\n");
  write(root, "node_modules/private/index.js", "person@company.test\n");
  write(root, "docs/binary.bin", "\0person@company.test\n");
  track(root, "sources/private.md");
  track(root, "node_modules/private/index.js");
  track(root, "docs/binary.bin");
  const result = run(root);
  assert.equal(result.status, 0, result.stderr);
});

test("the made-up keys cover every rule of the CLI's secret scan (cli.md §5.45.1)", () => {
  assert.deepEqual(Object.keys(FAKE).sort(), SECRET_RULES.map((rule) => rule.id).sort());
});

for (const [rule, key] of Object.entries(FAKE)) {
  test(`leak check refuses a ${rule} in a staged file and in a full scan, and never prints it`, (t) => {
    const root = fixture(t);
    write(root, "docs/value.md", `# Setup\n\nHere it is: ${key} and again ${key} (pasted)\n`);
    track(root, "docs/value.md");
    for (const staged of [true, false]) {
      const result = run(root, { staged, home: root });
      assert.equal(result.status, 1, `staged: ${staged}`);
      assert.equal(result.stderr, `docs/value.md:3: ${rule}\n`);
      assert.equal(result.stdout, "");
    }
  });
}

test("leak check passes the near misses of the secret scan's rules", (t) => {
  const root = fixture(t);
  write(root, "docs/value.md", `${NEAR_MISSES.join("\n")}\n`);
  track(root, "docs/value.md");
  for (const staged of [true, false]) {
    const result = run(root, { staged, home: root });
    assert.equal(result.status, 0, result.stderr);
  }
});

test("leak check allows a key-like line only in the file its allowlist entry names, and excludes tests", (t) => {
  const root = fixture(t);
  const line = `example: ${FAKE["slack-token"]}\n`;
  for (const path of ["docs/allowed.md", "docs/other.md", "tests/value.md"]) write(root, path, line);
  write(root, "scripts/leak-allow.txt", "docs/allowed.md:^example: xoxb-\n");
  track(root, ".");
  for (const staged of [true, false]) {
    const result = run(root, { staged, home: root });
    assert.equal(result.status, 1);
    assert.equal(result.stderr, "docs/other.md:1: slack-token\n");
  }
});

test("leak check has no key rules of its own: it follows the CLI's module when that changes", (t) => {
  const product = fixture(t);
  for (const path of ["scripts/leak-check.mjs", "scripts/common.mjs", "src/lib/secret-rules.ts"]) {
    mkdirSync(join(product, path, ".."), { recursive: true });
    copyFileSync(join(source, path), join(product, path));
  }
  write(product, "package.json", '{ "type": "module" }\n');
  const rules = join(product, "src/lib/secret-rules.ts");
  const root = fixture(t);
  write(root, "docs/value.md", `${Object.values(FAKE).join("\n")}\nmade-up-format-42\n`);
  track(root, "docs/value.md");
  const before = run(root, { product });
  assert.equal(before.stderr, Object.keys(FAKE).map((rule, index) => `docs/value.md:${index + 1}: ${rule}\n`).join(""));
  writeFileSync(rules, 'export function findSecrets(line: string) {\n  return line.includes("made-up-format-42") ? [{ rule: "made-up", value: line }] : [];\n}\n');
  const after = run(root, { product });
  assert.equal(after.stderr, `docs/value.md:${Object.keys(FAKE).length + 1}: made-up\n`);
});
