import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";

import { checkCopy } from "../scripts/skills-snapshot.mjs";
import { command, runAsync, test } from "./scripts-helpers.mjs";
import { HEX, OLD_NOTES, skill, skillsRelease, VERSION, write } from "./skills-release-fixture.mjs";

function folderBytes(folder, relative = "") {
  const out = new Map();
  for (const entry of readdirSync(join(folder, relative), { withFileTypes: true })) {
    const path = relative === "" ? entry.name : `${relative}/${entry.name}`;
    if (entry.isDirectory()) for (const [inner, bytes] of folderBytes(folder, path)) out.set(inner, bytes);
    else out.set(path, readFileSync(join(folder, path)));
  }
  return out;
}

const release = (fixture, args) => runAsync("release.mjs", args, { root: fixture.root, env: fixture.env });

test("a release dry run chooses the skills version and prepares its inputs, and writes nowhere outside the checkout (skills-delivery §10.7)", async (t) => {
  const fixture = skillsRelease(t);
  const result = await release(fixture, [VERSION, "--dry-run"]);
  assert.equal(result.status, 0, result.stderr);
  assert.match(result.stdout, /\n\nSkills: ultimate-brain-skills 1\.19\.0-rc\.1 \(sha256-[0-9a-f]{64}\)\n/);
  assert.deepEqual(fixture.gh().calls.filter((call) => call.startsWith("release")), []);
  assert.equal(execFileSync("git", ["ls-remote", "--tags", fixture.pub.bare], { encoding: "utf8" }), "");
  const record = JSON.parse(readFileSync(join(fixture.root, ".git", "ub-release", VERSION, "record.json"), "utf8"));
  assert.deepEqual([record.skills, record.source, record.parent, record.tag], ["1.19.0-rc.1", command(fixture.root, ["rev-parse", "HEAD"]).trim(), fixture.pub.main, "brain-v1.19.0-rc.1"]);
  assert.equal(command(fixture.root, ["status", "--porcelain"]), "");
});

test("a release commits the release copy, publishes the public tag and release, and the asset is the package's snapshot (skills-delivery §10.7)", async (t) => {
  const fixture = skillsRelease(t);
  const source = command(fixture.root, ["rev-parse", "HEAD"]).trim();
  const result = await release(fixture, [VERSION]);
  assert.equal(result.status, 0, result.stderr);
  assert.match(result.stdout, /Published brain-v1\.19\.0-rc\.1: pushed brain-v1\.19\.0-rc\.1, released brain-v1\.19\.0-rc\.1\n/);
  const manifest = JSON.parse(command(fixture.root, ["show", "HEAD:.agents/skills/snapshot.json"]));
  assert.deepEqual([manifest.version, manifest.cli, manifest.source], ["1.19.0-rc.1", ">=0.23.0-0 <0.24.0", { repository: "https://github.com/example/ultimate-brain", commit: source }]);
  assert.equal(command(fixture.root, ["rev-parse", "HEAD^"]).trim(), source);
  assert.equal(checkCopy(fixture.root, { commit: "HEAD" }).reason, null, "the release copy stays valid on main");
  assert.match(readFileSync(join(fixture.root, "CHANGELOG.md"), "utf8"), new RegExp(`\nSkills: ultimate-brain-skills 1\\.19\\.0-rc\\.1 \\(${manifest.integrity}\\)\n`));
  const tagged = execFileSync("git", ["-C", fixture.pub.bare, "rev-parse", "brain-v1.19.0-rc.1^{commit}"], { encoding: "utf8" }).trim();
  assert.equal(execFileSync("git", ["-C", fixture.pub.bare, "rev-parse", `${tagged}^`], { encoding: "utf8" }).trim(), fixture.pub.main);
  assert.equal(execFileSync("git", ["-C", fixture.pub.bare, "rev-parse", "main"], { encoding: "utf8" }).trim(), fixture.pub.main, "the public main is never written");
  assert.deepEqual(execFileSync("git", ["-C", fixture.pub.bare, "ls-tree", "-r", "--name-only", tagged], { encoding: "utf8" }).trim().split("\n"),
    ["LICENSE", "NOTICE.md", "README.md", "brain/brain-apply/SKILL.md", "brain/brain-query/SKILL.md", "skills/misc/tdd/SKILL.md", "snapshot.config.json", "upstream.json"]);
  const published = fixture.gh().releases.find((entry) => entry.tag_name === "brain-v1.19.0-rc.1");
  assert.equal(published.prerelease, true);
  assert.match(published.body, new RegExp(`^Product: ultimate-brain ${VERSION.replaceAll(".", "\\.")} at ${source}\nIntegrity: ${manifest.integrity}\nTarball-SHA256: [0-9a-f]{64}\nCLI: >=0\\.23\\.0-0 <0\\.24\\.0\n`, "m"));
  const unpacked = mkdtempSync(join(tmpdir(), "ub-asset-"));
  t.after(() => rmSync(unpacked, { recursive: true, force: true }));
  writeFileSync(join(unpacked, "asset.tar.gz"), Buffer.from(fixture.gh().assets["ultimate-brain-skills-1.19.0-rc.1.tar.gz"], "base64"));
  execFileSync("tar", ["-xzf", join(unpacked, "asset.tar.gz"), "-C", unpacked]);
  rmSync(join(unpacked, "asset.tar.gz"));
  const shipped = folderBytes(join(fixture.root, ".agents", "skills"));
  const asset = folderBytes(unpacked);
  assert.deepEqual([...asset.keys()].sort(), [...shipped.keys()].sort());
  for (const [path, bytes] of shipped) assert.ok(asset.get(path).equals(bytes), path);
});

test("an interrupted skills publication is reported incomplete, and --publish-skills finishes it from the same bytes", async (t) => {
  const fixture = skillsRelease(t, { gh: { createFails: true, dropAsset: true } });
  const failed = await release(fixture, [VERSION]);
  assert.equal(failed.status, 1);
  assert.match(failed.stderr, new RegExp(`${VERSION.replaceAll(".", "\\.")} is published on npm and pushed\\. The skills release is incomplete: .*HTTP 502.*node scripts/release\\.mjs ${VERSION.replaceAll(".", "\\.")} --publish-skills`));
  const target = JSON.parse(readFileSync(join(fixture.root, ".git", "ub-release", VERSION, "record.json"), "utf8")).target;
  fixture.setGh({ createFails: false, dropAsset: false });
  const retried = await release(fixture, [VERSION, "--publish-skills"]);
  assert.equal(retried.status, 0, retried.stderr);
  assert.equal(retried.stdout, "Published brain-v1.19.0-rc.1: uploaded ultimate-brain-skills-1.19.0-rc.1.tar.gz\n");
  assert.equal(execFileSync("git", ["-C", fixture.pub.bare, "rev-parse", "brain-v1.19.0-rc.1^{commit}"], { encoding: "utf8" }).trim(), target);
  const again = await release(fixture, [VERSION, "--publish-skills"]);
  assert.equal(again.stdout, "Published brain-v1.19.0-rc.1 (already complete)\n");
  assert.equal(fixture.gh().calls.filter((call) => call.startsWith("release create")).length, 1);
});

test("a public tag already on another commit stops the publication and replaces nothing", async (t) => {
  const fixture = skillsRelease(t);
  execFileSync("git", ["-C", fixture.pub.bare, "tag", "brain-v1.19.0-rc.1", fixture.pub.main]);
  const result = await release(fixture, [VERSION]);
  assert.equal(result.status, 1);
  assert.match(result.stderr, new RegExp(`The skills release stopped: public tag brain-v1\\.19\\.0-rc\\.1 points to ${fixture.pub.main}, not [0-9a-f]{40}\\. Nothing was replaced`));
  assert.equal(execFileSync("git", ["-C", fixture.pub.bare, "rev-parse", "brain-v1.19.0-rc.1"], { encoding: "utf8" }).trim(), fixture.pub.main);
  assert.deepEqual(fixture.gh().calls.filter((call) => call.startsWith("release")), []);
});

test("the release refuses a copy that isn't the build of brain/, a range that excludes it, a name clash and an unreadable public repository, before any write", async (t) => {
  for (const [options, message] of [
    [{ edit: (root) => writeFileSync(join(root, ".agents", "skills", "brain-apply", "SKILL.md"), "edited\n") }, /Release refused: skills copy: file-mismatch: brain-apply\/SKILL\.md/],
    [{ edit: (root) => {
      writeFileSync(join(root, "snapshot.config.json"), '{\n  "cli": ">=0.24.0-0 <0.25.0",\n  "linked_repo": ["brain-query"]\n}\n');
    } }, /Release refused: skills range >=0\.24\.0-0 <0\.25\.0 excludes 0\.23\.0-rc\.1: set snapshot\.config\.json/],
    [{ gh: { general: [{ path: "skills/misc/ask/SKILL.md", name: "brain-query" }] } }, /Release refused: general skill skills\/misc\/ask\/SKILL\.md takes the operational name brain-query/],
    [{ gh: { down: true } }, /Release refused: public skills releases unreadable \(gh: HTTP 503\)/],
  ]) {
    const fixture = skillsRelease(t, options);
    const head = command(fixture.root, ["rev-parse", "HEAD"]);
    const result = await release(fixture, [VERSION]);
    assert.equal(result.status, 1, result.stdout);
    assert.match(result.stderr, message);
    assert.equal(command(fixture.root, ["rev-parse", "HEAD"]), head);
    assert.equal(execFileSync("git", ["ls-remote", "--tags", fixture.pub.bare], { encoding: "utf8" }), "");
  }
});

test("a stable release ships a stable skills version above the candidates", async (t) => {
  const fixture = skillsRelease(t, { gh: { releases: [
    { tag_name: "brain-v1.18.0", draft: false, body: OLD_NOTES, assets: [] },
    { tag_name: "brain-v1.19.0-rc.2", draft: false, body: OLD_NOTES.replace("CLI: >=0.22.0-0 <0.23.0", "CLI: >=0.23.0-0 <0.24.0"), assets: [] },
  ] } });
  writeFileSync(join(fixture.root, "CHANGELOG.md"), "## 0.23.1 — unreleased\n");
  writeFileSync(join(fixture.root, "build", "TASKS.md"), "### CC-1 · One · `done` (#1)\n**Release:** 0.23.1\n**Changelog:** One\n");
  command(fixture.root, ["commit", "-q", "-am", "stable"]);
  command(fixture.root, ["push", "-q", "origin", "main"]);
  const result = await release(fixture, ["0.23.1", "--dry-run"]);
  assert.equal(result.status, 0, result.stderr);
  assert.match(result.stdout, /Skills: ultimate-brain-skills 1\.19\.0 \(/);
});
