import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { test, source, run, command } from "./scripts-helpers.mjs";
import { FAKE } from "./secret-fixtures.ts";

test("a commit in the release scripts' tests starts no background git maintenance (CC-230)", (t) => {
  const root = mkdtempSync(join(tmpdir(), "ultimate-brain-git-env-"));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  command(root, ["init", "-q", "-b", "main"]);
  writeFileSync(join(root, "note.md"), "one\n");
  command(root, ["add", "-A"]);
  const commit = spawnSync("git", ["-c", "user.name=t", "-c", "user.email=t@example.com", "commit", "-q", "-m", "one"], { cwd: root, encoding: "utf8", env: { ...process.env, GIT_TRACE: "1" } });
  assert.equal(commit.status, 0, commit.stderr);
  assert.match(commit.stderr, /trace: built-in: git commit/);
  assert.doesNotMatch(commit.stderr, /maintenance run/);
});

test("the pre-commit hook refuses a staged hand edit of .agents/skills and accepts a skill edit staged with its rebuilt copy (skills-delivery §9.13)", (t) => {
  const root = mkdtempSync(join(tmpdir(), "ultimate-brain-hook-"));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  for (const folder of ["scripts", "src", "spec", ".githooks", "package.json", "brain", "skills-provenance", "snapshot.config.json", ".agents", ".gitattributes"]) execFileSync("cp", ["-R", join(source, folder), join(root, folder)]);
  execFileSync("ln", ["-s", join(source, "node_modules"), join(root, "node_modules")]);
  command(root, ["init", "-q", "-b", "main"]);
  command(root, ["add", "-A"]);
  command(root, ["-c", "user.name=t", "-c", "user.email=t@example.com", "commit", "-q", "--no-verify", "-m", "base"]);
  const hook = () => spawnSync("sh", [".githooks/pre-commit"], { cwd: root, encoding: "utf8", env: { ...process.env, HOME: root } });
  const copy = join(root, ".agents", "skills", "brain-howto", "SKILL.md");
  writeFileSync(copy, `${readFileSync(copy, "utf8")}\nOne more line.\n`);
  command(root, ["add", ".agents"]);
  const refused = hook();
  assert.equal(refused.status, 1, refused.stdout);
  assert.match(refused.stderr, /^\.agents\/skills is not the build of brain\/ \(file-mismatch: brain-howto\/SKILL\.md\)\. Skills are written in brain\/<name>\/: stage your change, then run npm run skills$/m);
  command(root, ["checkout", "--", ".agents"]);
  command(root, ["reset", "-q"]);
  const skill = join(root, "brain", "brain-howto", "SKILL.md");
  writeFileSync(skill, `${readFileSync(skill, "utf8")}\nOne more line.\n`);
  command(root, ["add", "brain"]);
  const stale = hook();
  assert.equal(stale.status, 1, stale.stdout);
  assert.match(stale.stderr, /\(manifest differs: integrity\)/);
  const built = spawnSync(process.execPath, ["--experimental-strip-types", "scripts/skills-snapshot.mjs", "build"], { cwd: root, encoding: "utf8", env: { ...process.env, UB_ROOT: root } });
  assert.equal(built.status, 0, built.stderr);
  command(root, ["add", ".agents"]);
  const accepted = hook();
  assert.equal(accepted.status, 0, accepted.stdout + accepted.stderr);
});

test("the pre-commit hook refuses a commit on a detached HEAD, but not during a rebase (CC-303)", (t) => {
  const root = mkdtempSync(join(tmpdir(), "ultimate-brain-hook-"));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  for (const folder of ["scripts", "src", "spec", ".githooks", "package.json"]) execFileSync("cp", ["-R", join(source, folder), join(root, folder)]);
  execFileSync("ln", ["-s", join(source, "node_modules"), join(root, "node_modules")]);
  command(root, ["init", "-q", "-b", "main"]);
  command(root, ["add", "-A"]);
  command(root, ["-c", "user.name=t", "-c", "user.email=t@example.com", "commit", "-q", "--no-verify", "-m", "base"]);
  const hook = () => spawnSync("sh", [".githooks/pre-commit"], { cwd: root, encoding: "utf8", env: { ...process.env, HOME: root } });
  assert.equal(hook().status, 0);
  command(root, ["checkout", "-q", "--detach", "HEAD"]);
  const refused = hook();
  assert.equal(refused.status, 1);
  assert.match(refused.stderr, /^HEAD is detached: this commit would be on no branch\. Go back to the task branch first/);
  mkdirSync(join(root, ".git", "rebase-merge"));
  assert.equal(hook().status, 0);
  rmSync(join(root, ".git", "rebase-merge"), { recursive: true });
  command(root, ["checkout", "-q", "main"]);
  assert.equal(hook().status, 0);
});

test("the pre-commit hook refuses a staged key by its rule, without printing it, and accepts the file once the key is out", (t) => {
  const root = mkdtempSync(join(tmpdir(), "ultimate-brain-hook-"));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  for (const folder of ["scripts", "src", ".githooks", "package.json"]) execFileSync("cp", ["-R", join(source, folder), join(root, folder)]);
  command(root, ["init", "-q", "-b", "main"]);
  const hook = () => spawnSync("sh", [".githooks/pre-commit"], { cwd: root, encoding: "utf8", env: { ...process.env, HOME: root } });
  writeFileSync(join(root, "note.md"), `token: ${FAKE["github-token"]}\n`);
  command(root, ["add", "note.md"]);
  const refused = hook();
  assert.equal(refused.status, 1);
  assert.equal(refused.stdout + refused.stderr, "note.md:1: github-token\n");
  writeFileSync(join(root, "note.md"), "token: in the keychain\n");
  command(root, ["add", "note.md"]);
  const accepted = hook();
  assert.equal(accepted.status, 0, accepted.stderr);
});
