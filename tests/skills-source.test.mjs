import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { test } from "node:test";

import { buildSnapshot, checkCopy, readSource, replaceCopy, resolveInput } from "../scripts/skills-snapshot.mjs";
import { computeIntegrity, serializeManifest, sha256, validateSnapshot } from "../src/lib/skills-snapshot.ts";
import { disableGitAutoMaintenance } from "./git-env.ts";

disableGitAutoMaintenance();

const REPO = join(import.meta.dirname, "..");
const SCRIPT = join(REPO, "scripts", "skills-snapshot.mjs");
const IDENTITY = { GIT_AUTHOR_NAME: "Test", GIT_AUTHOR_EMAIL: "test@example.com", GIT_COMMITTER_NAME: "Test", GIT_COMMITTER_EMAIL: "test@example.com", GIT_CONFIG_NOSYSTEM: "1" };
const HEX = (character) => character.repeat(40);

function git(cwd, args, input) {
  return execFileSync("git", args, { cwd, input, encoding: "utf8", env: { ...process.env, ...IDENTITY }, stdio: ["pipe", "pipe", "pipe"] });
}

function temporary(t) {
  const dir = mkdtempSync(join(tmpdir(), "ub-skills-source-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  return dir;
}

function write(root, files) {
  for (const [path, text] of Object.entries(files)) {
    const full = join(root, ...path.split("/"));
    mkdirSync(dirname(full), { recursive: true });
    writeFileSync(full, text);
  }
}

const skill = (name, body = "Body.\n") => `---\nname: ${name}\ndescription: Use it.\n---\n\n${body}`;

function sourceFiles(extra = {}) {
  return {
    ".gitattributes": ".agents/skills/** -text\nbrain/** -text\nsnapshot.config.json -text\nskills-provenance/** -text\n",
    "package.json": '{\n  "name": "fixture",\n  "version": "0.23.0",\n  "repository": { "type": "git", "url": "git+https://github.com/example/ultimate-brain.git" }\n}\n',
    "snapshot.config.json": '{\n  "cli": ">=0.23.0-0 <0.24.0",\n  "linked_repo": ["brain-query"]\n}\n',
    "skills-provenance/LICENSE": "MIT License\n",
    "skills-provenance/NOTICE.md": "# Notice\n",
    "skills-provenance/upstream.json": `{ "repository": "https://github.com/example/skills", "commit": "${HEX("a")}" }\n`,
    "skills-provenance/import.json": `{ "repository": "https://github.com/example/ultimate-brain-skills", "commit": "${HEX("b")}" }\n`,
    "brain/brain-query/SKILL.md": skill("brain-query", "Line one.\nLine two.\n"),
    "brain/brain-query/references/report.md": "Report.\n",
    "brain/brain-apply/SKILL.md": skill("brain-apply"),
    ...extra,
  };
}

function sourceRepo(t, extra = {}) {
  const root = temporary(t);
  git(root, ["init", "--quiet", "--initial-branch=main"]);
  git(root, ["config", "core.autocrlf", "false"]);
  write(root, sourceFiles(extra));
  git(root, ["add", "-A"]);
  git(root, ["commit", "--quiet", "-m", "source"]);
  return root;
}

function folderBytes(folder, relative = "") {
  const out = new Map();
  for (const entry of readdirSync(join(folder, relative), { withFileTypes: true })) {
    const path = relative === "" ? entry.name : `${relative}/${entry.name}`;
    if (entry.isDirectory()) for (const [inner, bytes] of folderBytes(folder, path)) out.set(inner, bytes);
    else out.set(path, readFileSync(join(folder, path)));
  }
  return out;
}

const sameFiles = (a, b) => a.size === b.size && [...a].every(([path, bytes]) => b.get(path)?.equals(bytes) === true);

test("a build from the index and from a commit of the same source is byte-identical, twice (skills-delivery §9.13)", (t) => {
  const root = sourceRepo(t);
  const fromIndex = buildSnapshot(readSource(root));
  const again = buildSnapshot(readSource(root));
  const fromCommit = buildSnapshot(readSource(root, resolveInput(root, { commit: "HEAD" })));
  assert.ok(sameFiles(fromIndex.files, again.files));
  assert.ok(sameFiles(fromIndex.files, fromCommit.files));
  assert.deepEqual(fromIndex.manifest.source, { repository: "https://github.com/example/ultimate-brain-skills", commit: HEX("b") });
  assert.equal(fromIndex.manifest.version, "0.0.0-local");
  assert.equal(fromIndex.manifest.cli, ">=0.23.0 <0.24.0");
  assert.deepEqual(fromIndex.manifest.skills.map((entry) => [entry.name, entry.targets]), [["brain-apply", ["brain"]], ["brain-query", ["brain", "linked_repo"]]]);
  assert.deepEqual([...fromIndex.files.keys()].sort(), ["LICENSE", "NOTICE.md", "brain-apply/SKILL.md", "brain-query/SKILL.md", "brain-query/references/report.md", "snapshot.json"]);
});

test("a checkout that converts line endings builds the same bytes (skills-delivery §9.13)", (t) => {
  const origin = sourceRepo(t);
  const builds = ["false", "true"].map((autocrlf) => {
    const clone = join(temporary(t), "clone");
    git(dirname(clone), ["-c", `core.autocrlf=${autocrlf}`, "clone", "--quiet", origin, clone]);
    git(clone, ["config", "core.autocrlf", autocrlf]);
    assert.equal(readFileSync(join(clone, "brain", "brain-query", "SKILL.md"), "utf8").includes("\r\n"), false, `autocrlf=${autocrlf} rewrote a -text file`);
    return [buildSnapshot(readSource(clone)), buildSnapshot(readSource(clone, resolveInput(clone, { commit: "HEAD" })))];
  }).flat();
  for (const other of builds.slice(1)) assert.ok(sameFiles(builds[0].files, other.files));
});

test("the build refuses what §10.2 refuses", (t) => {
  const cases = [
    [(root) => write(root, { "brain/notes.md": "x\n" }), /brain\/notes\.md: only skill folders belong directly in brain\//],
    [(root) => write(root, { "brain/Brain-Bad/SKILL.md": skill("Brain-Bad") }), /brain\/Brain-Bad: a skill folder name is lowercase kebab-case/],
    [(root) => write(root, { "brain/brain-empty/notes.md": "x\n" }), /brain\/brain-empty: no SKILL\.md/],
    [(root) => write(root, { "snapshot.config.json": '{ "cli": ">=0.23.0 <0.24.0", "linked_repo": ["brain-gone"] }\n' }), /linked_repo names brain-gone, which is not a folder in brain\//],
    [(root) => write(root, { "snapshot.config.json": '{ "cli": "^0.23.0", "linked_repo": [] }\n' }), /breaks the range grammar/],
    [(root) => write(root, { "snapshot.config.json": '{ "cli": ">=0.23.0 <0.24.0", "linked_repo": [], "extra": 1 }\n' }), /unknown keys: extra/],
    [(root) => rmSync(join(root, "skills-provenance", "NOTICE.md")), /skills-provenance\/NOTICE\.md is missing/],
  ];
  for (const [edit, message] of cases) {
    const root = sourceRepo(t);
    edit(root);
    git(root, ["add", "-A"]);
    assert.throws(() => readSource(root), message);
  }
  const root = sourceRepo(t);
  const blob = git(root, ["hash-object", "-w", "--stdin"], "SKILL.md").trim();
  git(root, ["update-index", "--add", "--cacheinfo", `120000,${blob},brain/brain-apply/link.md`]);
  assert.throws(() => readSource(root), /brain\/brain-apply\/link\.md: a symbolic link can't be part of a snapshot/);
});

function withCopy(t, extra = {}) {
  const root = sourceRepo(t, extra);
  replaceCopy(root, buildSnapshot(readSource(root)).files);
  git(root, ["add", "-A"]);
  git(root, ["commit", "--quiet", "-m", "copy"]);
  return root;
}

const reasons = (root) => [checkCopy(root).reason, checkCopy(root, { staged: true }).reason, checkCopy(root, { commit: "HEAD" }).reason];

function rewriteManifest(root, edit) {
  const path = join(root, ".agents", "skills", "snapshot.json");
  const manifest = JSON.parse(readFileSync(path, "utf8"));
  edit(manifest);
  manifest.integrity = computeIntegrity(manifest.skills);
  writeFileSync(path, serializeManifest(manifest));
}

test("the development copy passes the check from the working tree, the index and a commit", (t) => {
  const root = withCopy(t);
  assert.deepEqual(reasons(root), [null, null, null]);
});

test("the committed development copy has no integrity line, its reader computes it, and a copy that carries one is not the build (§2.2)", (t) => {
  const root = withCopy(t);
  const folder = join(root, ".agents", "skills");
  const committed = JSON.parse(readFileSync(join(folder, "snapshot.json"), "utf8"));
  assert.equal("integrity" in committed, false);
  const read = validateSnapshot(folder);
  assert.deepEqual([read.reason, read.manifest.integrity], [null, computeIntegrity(committed.skills)]);
  rewriteManifest(root, () => {});
  assert.deepEqual([validateSnapshot(folder).reason, checkCopy(root).reason], [null, "changed: snapshot.json"]);
  writeFileSync(join(folder, "snapshot.json"), JSON.stringify({ ...committed, integrity: `sha256-${"0".repeat(64)}` }));
  assert.equal(validateSnapshot(folder).reason, "integrity");
});

test("a release copy carries its integrity, and is refused without it or with a wrong one (§2.2, §2.3)", (t) => {
  const root = sourceRepo(t);
  const source = readSource(root);
  const built = buildSnapshot(source, { version: "1.19.0", cli: source.config.cli, source: { repository: "https://github.com/example/ultimate-brain", commit: HEX("c") } });
  replaceCopy(root, built.files);
  const folder = join(root, ".agents", "skills");
  const path = join(folder, "snapshot.json");
  const { integrity, ...rest } = JSON.parse(readFileSync(path, "utf8"));
  assert.equal(integrity, computeIntegrity(rest.skills));
  writeFileSync(path, JSON.stringify(rest));
  assert.equal(validateSnapshot(folder).reason, "manifest-schema");
  writeFileSync(path, JSON.stringify({ ...rest, integrity: `sha256-${"0".repeat(64)}` }));
  assert.equal(validateSnapshot(folder).reason, "integrity");
});

test("a hand edit of .agents/skills fails the check, even when it rewrites the manifest to match (skills-delivery §9.13)", (t) => {
  const edited = withCopy(t);
  writeFileSync(join(edited, ".agents", "skills", "brain-apply", "SKILL.md"), skill("brain-apply", "Edited by hand.\n"));
  git(edited, ["add", "-A"]);
  assert.deepEqual(reasons(edited).slice(0, 2), ["file-mismatch: brain-apply/SKILL.md", "file-mismatch: brain-apply/SKILL.md"]);
  const matched = withCopy(t);
  const text = skill("brain-apply", "Edited by hand.\n");
  writeFileSync(join(matched, ".agents", "skills", "brain-apply", "SKILL.md"), text);
  rewriteManifest(matched, (manifest) => { manifest.skills[0].files[0] = { path: "SKILL.md", sha256: sha256(text), bytes: Buffer.byteLength(text) }; });
  git(matched, ["add", "-A"]);
  git(matched, ["commit", "--quiet", "-m", "hand"]);
  assert.deepEqual(reasons(matched), ["manifest differs: integrity", "manifest differs: integrity", "manifest differs: integrity"]);
  const extra = withCopy(t);
  writeFileSync(join(extra, ".agents", "skills", "brain-apply", "notes.md"), "x\n");
  assert.equal(checkCopy(extra).reason, "unlisted-entry: brain-apply/notes.md");
  const readme = withCopy(t);
  writeFileSync(join(readme, ".agents", "skills", "README.md"), "x\n");
  git(readme, ["add", "-A"]);
  assert.deepEqual(reasons(readme).slice(0, 2), ["extra: README.md", "extra: README.md"]);
  const notice = withCopy(t);
  writeFileSync(join(notice, ".agents", "skills", "NOTICE.md"), "# Edited\n");
  assert.equal(checkCopy(notice).reason, "changed: NOTICE.md");
});

test("a skill edit passes once the copy is rebuilt, and fails while it is unstaged or the copy is stale", (t) => {
  const root = withCopy(t);
  writeFileSync(join(root, "brain", "brain-apply", "SKILL.md"), skill("brain-apply", "Changed.\n"));
  assert.equal(checkCopy(root).reason, "unstaged: brain/brain-apply/SKILL.md");
  git(root, ["add", "-A"]);
  assert.equal(checkCopy(root).reason, "manifest differs: integrity");
  assert.equal(checkCopy(root, { staged: true }).reason, "manifest differs: integrity");
  const built = spawnSync(process.execPath, ["--experimental-strip-types", SCRIPT, "build"], { cwd: root, encoding: "utf8", env: { ...process.env, UB_ROOT: root } });
  assert.equal(built.status, 0, built.stderr);
  assert.match(built.stdout, /^built ultimate-brain-skills 0\.0\.0-local \(sha256-[0-9a-f]{64}\): 2 skills\n$/);
  assert.equal(checkCopy(root).reason, null);
  git(root, ["add", "-A"]);
  assert.equal(checkCopy(root, { staged: true }).reason, null);
  write(root, { "brain/brain-new/SKILL.md": skill("brain-new") });
  assert.equal(checkCopy(root).reason, "unstaged: brain/brain-new/SKILL.md");
});

test("a failed build leaves the copy as it was, and the command's usage is strict", (t) => {
  const root = withCopy(t);
  const before = folderBytes(join(root, ".agents", "skills"));
  write(root, { "brain/notes.md": "x\n" });
  git(root, ["add", "-A"]);
  const run = (args) => spawnSync(process.execPath, ["--experimental-strip-types", SCRIPT, ...args], { cwd: root, encoding: "utf8", env: { ...process.env, UB_ROOT: root } });
  const failed = run(["build"]);
  assert.equal(failed.status, 1);
  assert.equal(failed.stderr, "skills-snapshot: brain/notes.md: only skill folders belong directly in brain/\n");
  assert.ok(sameFiles(before, folderBytes(join(root, ".agents", "skills"))));
  const refused = run(["check"]);
  assert.equal(refused.status, 1);
  assert.equal(refused.stderr, ".agents/skills is not the build of brain/ (brain/notes.md: only skill folders belong directly in brain/). Skills are written in brain/<name>/: stage your change, then run npm run skills\n");
  for (const args of [[], ["check", "--staged", "--commit", "HEAD"], ["build", "--staged"], ["check", "--online"]]) assert.equal(run(args).status, 2, args.join(" "));
});

test("a copy from a product release stays valid while it is the build of the current source (skills-delivery §9.12)", (t) => {
  const root = sourceRepo(t);
  const source = readSource(root);
  const release = { version: "1.19.0", cli: source.config.cli, source: { repository: "https://github.com/example/ultimate-brain", commit: HEX("c") } };
  replaceCopy(root, buildSnapshot(source, release).files);
  git(root, ["add", "-A"]);
  git(root, ["commit", "--quiet", "-m", "release"]);
  assert.deepEqual(reasons(root), [null, null, null]);
  for (const [edit, reason] of [
    [(manifest) => { manifest.cli = ">=0.23.0 <0.24.0"; }, "manifest differs: cli"],
    [(manifest) => { manifest.source.repository = "https://github.com/example/ultimate-brain-skills"; }, "manifest differs: source"],
    [(manifest) => { manifest.upstream.commit = HEX("d"); }, "manifest differs: upstream"],
    [(manifest) => { manifest.skills[1].targets = ["brain"]; }, "manifest differs: skills"],
  ]) {
    const copy = sourceRepo(t);
    replaceCopy(copy, buildSnapshot(readSource(copy), release).files);
    rewriteManifest(copy, edit);
    assert.equal(checkCopy(copy).reason, reason);
  }
  write(root, { "snapshot.config.json": '{\n  "cli": ">=0.24.0-0 <0.25.0",\n  "linked_repo": ["brain-query"]\n}\n' });
  git(root, ["add", "-A"]);
  assert.equal(checkCopy(root).reason, "manifest differs: cli");
});
