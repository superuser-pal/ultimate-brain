import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";

import { buildSnapshot, checkCopy, readSource, replaceCopy } from "../scripts/skills-snapshot.mjs";
import { command, fakeCommands, runAsync, source, temporaryRoot, test } from "./scripts-helpers.mjs";

const VERSION = "0.23.0-rc.1";
const HEX = (character) => character.repeat(40);
const skill = (name, body = "Body.\n") => `---\nname: ${name}\ndescription: Use it.\n---\n\n${body}`;
const OLD_NOTES = `Old.\n\nIntegrity: sha256-${"0".repeat(64)}\nTarball-SHA256: ${"0".repeat(64)}\nCLI: >=0.22.0-0 <0.23.0\n`;

function write(root, files) {
  for (const [path, text] of Object.entries(files)) {
    mkdirSync(dirname(join(root, path)), { recursive: true });
    writeFileSync(join(root, path), text);
  }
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

function gitIn(cwd, args) {
  return execFileSync("git", ["-c", "user.name=Tests", "-c", "user.email=tests@example.test", ...args], { cwd, encoding: "utf8" }).trim();
}

function publicRepository(t, root) {
  const work = mkdtempSync(join(tmpdir(), "ub-public-"));
  const bare = `${root}-public.git`;
  t.after(() => { rmSync(work, { recursive: true, force: true }); rmSync(bare, { recursive: true, force: true }); });
  gitIn(work, ["init", "-q", "-b", "main"]);
  write(work, { "README.md": "# Skills\n", "skills/misc/tdd/SKILL.md": skill("tdd"), "brain/brain-old/SKILL.md": skill("brain-old"), "snapshot.config.json": "{}\n", "LICENSE": "Old licence\n", "upstream.json": "{}\n" });
  gitIn(work, ["add", "-A"]);
  gitIn(work, ["commit", "-q", "-m", "public main"]);
  execFileSync("git", ["init", "-q", "--bare", bare]);
  gitIn(work, ["push", "-q", bare, "main"]);
  return { bare, main: gitIn(work, ["rev-parse", "HEAD"]) };
}

function skillsRelease(t, { edit = () => {}, gh = {}, npmFails = false } = {}) {
  const root = temporaryRoot();
  t.after(() => rmSync(root, { recursive: true, force: true }));
  write(root, {
    "package.json": '{\n  "name": "fixture",\n  "version": "0.22.0",\n  "repository": { "type": "git", "url": "git+https://github.com/example/ultimate-brain.git" }\n}\n',
    "CHANGELOG.md": `## ${VERSION} — unreleased\n`,
    "build/TASKS.md": `### CC-1 · One · \`done\` (#1)\n**Release:** ${VERSION}\n**Changelog:** One\n`,
    ".gitattributes": ".agents/skills/** -text\nbrain/** -text\n",
    "snapshot.config.json": '{\n  "cli": ">=0.23.0-0 <0.24.0",\n  "linked_repo": ["brain-query"]\n}\n',
    "skills-provenance/LICENSE": "MIT License\n",
    "skills-provenance/NOTICE.md": "# Notice\n",
    "skills-provenance/upstream.json": `{ "repository": "https://github.com/example/skills", "commit": "${HEX("a")}" }\n`,
    "skills-provenance/import.json": `{ "repository": "https://github.com/example/ultimate-brain-skills", "commit": "${HEX("b")}" }\n`,
    "brain/brain-query/SKILL.md": skill("brain-query"),
    "brain/brain-apply/SKILL.md": skill("brain-apply"),
  });
  const published = join(root, "..", `${root.split(/[\\/]/).pop()}-npm`);
  t.after(() => rmSync(published, { force: true }));
  const state = join(root, "..", `${root.split(/[\\/]/).pop()}-gh.json`);
  t.after(() => rmSync(state, { force: true }));
  writeFileSync(state, JSON.stringify({
    product: "example/ultimate-brain", public: "example/ultimate-brain-skills", ci: "CI\tpush\tmain\tcompleted\tsuccess\n", calls: [], assets: {},
    releases: [{ tag_name: "brain-v1.18.0", draft: false, prerelease: false, body: OLD_NOTES, assets: [{ name: "ultimate-brain-skills-1.18.0.tar.gz" }] }],
    trees: { "brain-v1.18.0": ["brain-apply", "brain-query"] }, general: [{ path: "skills/misc/tdd/SKILL.md", name: "tdd" }], ...gh,
  }));
  const path = fakeCommands(root, {
    gh: `exec "${process.execPath}" "${join(source, "tests", "fixtures", "fake-gh.mjs")}" "$@"`,
    npm: `case "$1" in
      whoami) printf tester ;;
      owner) printf "tester <t@example.test>\\n" ;;
      view) [ -f '${published}' ] && printf ${VERSION} || exit 1 ;;
      publish) ${npmFails ? "exit 1" : `touch '${published}'`} ;;
    esac`,
  });
  command(root, ["init", "-q", "-b", "main"]);
  command(root, ["config", "user.email", "tests@example.test"]);
  command(root, ["config", "user.name", "Tests"]);
  command(root, ["add", "-A"]);
  replaceCopy(root, buildSnapshot(readSource(root)).files);
  edit(root);
  command(root, ["add", "-A"]);
  command(root, ["commit", "-q", "-m", "fixture"]);
  const origin = `${root}-origin.git`;
  t.after(() => rmSync(origin, { recursive: true, force: true }));
  execFileSync("git", ["init", "-q", "--bare", origin]);
  command(root, ["remote", "add", "origin", origin]);
  command(root, ["push", "-q", "-u", "origin", "main"]);
  const pub = publicRepository(t, root);
  const env = { PATH: path, FAKE_GH_STATE: state, UB_SKILLS_REMOTE: pub.bare };
  const read = () => JSON.parse(readFileSync(state, "utf8"));
  const setGh = (change) => writeFileSync(state, JSON.stringify({ ...read(), ...change }));
  return { root, env, gh: read, setGh, pub };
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
  writeFileSync(join(fixture.root, "CHANGELOG.md"), "## 0.23.0 — unreleased\n");
  writeFileSync(join(fixture.root, "build", "TASKS.md"), "### CC-1 · One · `done` (#1)\n**Release:** 0.23.0\n**Changelog:** One\n");
  command(fixture.root, ["commit", "-q", "-am", "stable"]);
  command(fixture.root, ["push", "-q", "origin", "main"]);
  const result = await release(fixture, ["0.23.0", "--dry-run"]);
  assert.equal(result.status, 0, result.stderr);
  assert.match(result.stdout, /Skills: ultimate-brain-skills 1\.19\.0 \(/);
});
