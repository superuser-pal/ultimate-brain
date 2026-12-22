import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";

import { changeKind, chooseVersion, ghIo, nameClashes, publicReleases, publishSkills } from "../scripts/skills-release.mjs";

const SOURCE = "c".repeat(40);
const product = (version) => `Product: ultimate-brain ${version} at ${SOURCE}`;
const released = (version, body = "") => ({ version, prerelease: version.includes("-"), body });
const base = { version: "1.18.0", names: ["brain-apply", "brain-query"], cli: ">=0.22.0-0 <0.23.0" };

test("the skills version follows the change since the last stable public release (skills-delivery §10.6)", () => {
  const releases = [released("1.17.0"), released("1.18.0")];
  const choose = (productVersion, built) => chooseVersion({ productVersion, releases, base, built });
  assert.equal(changeKind(base, { names: base.names, cli: base.cli }), "patch");
  assert.equal(choose("0.23.0", { names: base.names, cli: base.cli }), "1.18.1");
  assert.equal(choose("0.23.0", { names: base.names, cli: ">=0.23.0-0 <0.24.0" }), "1.19.0");
  assert.equal(choose("0.23.0", { names: [...base.names, "brain-new"], cli: base.cli }), "1.19.0");
  assert.equal(choose("0.23.0", { names: ["brain-query"], cli: base.cli }), "2.0.0");
  assert.equal(choose("0.23.0", { names: ["brain-query", "brain-renamed"], cli: base.cli }), "2.0.0");
  assert.equal(chooseVersion({ productVersion: "0.23.0", releases: [], base: null, built: { names: ["brain-apply"], cli: base.cli } }), "1.0.0");
});

test("candidates take a prerelease of the intended version, advance it, and keep a base any candidate already used", () => {
  const built = { names: base.names, cli: ">=0.23.0-0 <0.24.0" };
  const choose = (productVersion, releases) => chooseVersion({ productVersion, releases, base, built });
  const history = [released("1.18.0")];
  assert.equal(choose("0.23.0-rc.1", history), "1.19.0-rc.1");
  history.push(released("1.19.0-rc.1", product("0.23.0-rc.1")));
  assert.equal(choose("0.23.0-rc.2", history), "1.19.0-rc.2");
  history.push(released("2.0.0-rc.1", product("0.23.0-rc.2")));
  assert.equal(choose("0.23.0-rc.3", history), "2.0.0-rc.2", "a later candidate of the series used a higher base");
  assert.equal(choose("0.23.0", history), "2.0.0");
  assert.equal(choose("0.24.0-rc.1", [released("1.18.0"), released("2.0.0-rc.1", product("0.23.0-rc.2"))]), "2.0.0-rc.2", "a prerelease of another series still counts for the sequence");
  assert.throws(() => choose("0.23.0", [released("1.18.0"), released("1.19.0")]), /skills version 1\.19\.0 is not above brain-v1\.19\.0/);
  assert.equal(choose("0.23.0", [released("1.18.0"), released("1.20.0-rc.1")]), "1.20.0", "above an abandoned candidate");
});

test("only brain-v releases that aren't drafts count", () => {
  assert.deepEqual(publicReleases([
    { tag_name: "brain-v1.18.0", body: "x", assets: [{ name: "a.tar.gz" }] },
    { tag_name: "brain-v1.19.0", draft: true },
    { tag_name: "v1.0.0" },
    { tag_name: "brain-vnext" },
  ]), [{ version: "1.18.0", prerelease: false, body: "x", assets: ["a.tar.gz"] }]);
});

test("a general skill may not take an operational skill's folder or frontmatter name", () => {
  assert.deepEqual(nameClashes(["brain-query", "brain-apply"], [
    { path: "skills/misc/tdd/SKILL.md", name: "tdd" },
    { path: "skills/misc/brain-query/SKILL.md", name: "other" },
    { path: "skills/other/asker/SKILL.md", name: "brain-apply" },
  ]), ["general skill skills/misc/brain-query/SKILL.md takes the operational name brain-query", "general skill skills/other/asker/SKILL.md takes the operational name brain-apply"]);
});

const TARBALL = Buffer.from("tarball bytes");
const RECORD = {
  product: "0.23.0-rc.1", source: SOURCE, skills: "1.19.0-rc.1", integrity: `sha256-${"1".repeat(64)}`, cli: ">=0.23.0-0 <0.24.0",
  tarball: { name: "ultimate-brain-skills-1.19.0-rc.1.tar.gz", sha256: createHash("sha256").update(TARBALL).digest("hex") },
  tag: "brain-v1.19.0-rc.1", target: "d".repeat(40), parent: "e".repeat(40), timestamp: "1700000000 +0000", identity: { name: "Tester", email: "tester@example.test" },
  notes: `Notes.\n\nProduct: ultimate-brain 0.23.0-rc.1 at ${SOURCE}\nIntegrity: sha256-${"1".repeat(64)}\nTarball-SHA256: ${createHash("sha256").update(TARBALL).digest("hex")}\nCLI: >=0.23.0-0 <0.24.0\n`,
};

function prepared(t) {
  const dir = mkdtempSync(join(tmpdir(), "ub-skills-release-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  mkdirSync(join(dir, "public.git"));
  writeFileSync(join(dir, "record.json"), `${JSON.stringify(RECORD, null, 2)}\n`);
  writeFileSync(join(dir, RECORD.tarball.name), TARBALL);
  return dir;
}

function fakeIo(world = {}) {
  const state = { tag: null, release: null, npm: true, productTag: true, writes: [], ...world };
  return {
    state,
    packageName: "ultimate-brain",
    async publicTag() { return state.tag; },
    async pushTag({ tag }) { if (state.pushFails) throw new Error("push refused"); state.writes.push(`push ${tag}`); state.tag = RECORD.target; },
    async release() { return state.release; },
    async createRelease({ tag, notes, prerelease, asset }) {
      state.writes.push(`create ${tag}${prerelease ? " prerelease" : ""} ${asset.endsWith(RECORD.tarball.name) ? "asset" : "?"}`);
      state.release = { body: notes, assets: state.dropAsset ? [] : [RECORD.tarball.name] };
      if (state.createFails) throw new Error("HTTP 502");
    },
    async uploadAsset({ tag }) { state.writes.push(`upload ${tag}`); state.release.assets.push(RECORD.tarball.name); },
    async npmHas() { return state.npm; },
    async productTag() { return state.productTag; },
  };
}

test("publication pushes the public tag, then the release, and reads every destination back (skills-delivery §10.7)", async (t) => {
  const io = fakeIo();
  const result = await publishSkills({ dir: prepared(t), io });
  assert.deepEqual([result.complete, result.steps, result.missing], [true, ["pushed brain-v1.19.0-rc.1", "released brain-v1.19.0-rc.1"], []]);
  assert.deepEqual(io.state.writes, ["push brain-v1.19.0-rc.1", "create brain-v1.19.0-rc.1 prerelease asset"]);
  const again = await publishSkills({ dir: prepared(t), io });
  assert.deepEqual([again.complete, again.steps], [true, []], "a retry of a complete release writes nothing");
  assert.equal(io.state.writes.length, 2);
});

test("a partial publication is incomplete until every destination reads back, and a retry does only what is missing", async (t) => {
  const dir = prepared(t);
  const io = fakeIo({ createFails: true, dropAsset: true });
  await assert.rejects(publishSkills({ dir, io }), /HTTP 502/);
  io.state.createFails = false;
  const retried = await publishSkills({ dir, io });
  assert.deepEqual([retried.complete, retried.steps], [true, ["uploaded ultimate-brain-skills-1.19.0-rc.1.tar.gz"]]);
  assert.deepEqual(io.state.writes, ["push brain-v1.19.0-rc.1", "create brain-v1.19.0-rc.1 prerelease asset", "upload brain-v1.19.0-rc.1"]);
  const unpublished = fakeIo({ npm: false, productTag: false });
  const missing = await publishSkills({ dir: prepared(t), io: unpublished });
  assert.deepEqual([missing.complete, missing.missing], [false, ["npm ultimate-brain@0.23.0-rc.1", "product tag v0.23.0-rc.1 on origin"]]);
});

test("a conflicting public tag or release stops the retry and replaces nothing", async (t) => {
  const moved = fakeIo({ tag: "f".repeat(40) });
  const tagged = await publishSkills({ dir: prepared(t), io: moved });
  assert.equal(tagged.conflict, `public tag brain-v1.19.0-rc.1 points to ${"f".repeat(40)}, not ${"d".repeat(40)}`);
  assert.deepEqual(moved.state.writes, []);
  for (const [line, label] of [["Integrity:", "Integrity:"], ["Tarball-SHA256:", "Tarball-SHA256:"], ["CLI:", "CLI:"]]) {
    const body = RECORD.notes.split("\n").map((entry) => (entry.startsWith(line) ? `${line} ${line === "CLI:" ? ">=0.1.0" : "0".repeat(64)}` : entry)).join("\n");
    const other = fakeIo({ tag: RECORD.target, release: { body, assets: [] } });
    const result = await publishSkills({ dir: prepared(t), io: other });
    assert.equal(result.conflict, `public release brain-v1.19.0-rc.1 has another ${label} line`);
    assert.deepEqual(other.state.writes, []);
  }
});

test("a retry refuses a record whose tarball is gone or changed", async (t) => {
  const dir = prepared(t);
  writeFileSync(join(dir, RECORD.tarball.name), "other bytes");
  await assert.rejects(publishSkills({ dir, io: fakeIo() }), /the prepared tarball ultimate-brain-skills-1\.19\.0-rc\.1\.tar\.gz is missing or changed/);
  rmSync(join(dir, "record.json"));
  await assert.rejects(publishSkills({ dir, io: fakeIo() }), /no prepared skills release at/);
});

test("publication reads npm under the package name it is given", async (t) => {
  const calls = [];
  const run = (program, args) => {
    calls.push([program, ...args].join(" "));
    if (program === "npm") return { ok: true, stdout: args[1] === "example-brain@0.23.0-rc.1" ? "0.23.0-rc.1" : "", message: "" };
    return { ok: true, stdout: "", message: "" };
  };
  const io = ghIo({ product: "example/ultimate-brain", packageName: "example-brain", run, remote: "unused" });
  assert.equal(await io.npmHas("0.23.0-rc.1"), true);
  assert.deepEqual(calls, ["npm view example-brain@0.23.0-rc.1 version"]);
  const result = await publishSkills({ dir: prepared(t), io: { ...fakeIo({ npm: false }), packageName: "example-brain" } });
  assert.ok(result.missing.includes("npm example-brain@0.23.0-rc.1"), result.missing.join("; "));
});

test("a general skill whose frontmatter has no readable name is refused, since its name can't be checked", async () => {
  const blobs = {
    a: "---\nname: tdd\ndescription: Test first.\n---\n# TDD\n",
    b: "---\nname: [broken\n---\n# Broken\n",
    c: "# No frontmatter\n",
  };
  const world = (paths) => (program, args) => {
    const path = args.at(-1);
    if (path.includes("/git/trees/main")) return { ok: true, stdout: JSON.stringify({ truncated: false, tree: paths.map(([file, sha]) => ({ type: "blob", path: file, sha })) }), message: "" };
    const sha = /\/git\/blobs\/(\w+)$/.exec(path)?.[1];
    return { ok: true, stdout: JSON.stringify({ content: Buffer.from(blobs[sha]).toString("base64") }), message: "" };
  };
  const general = (paths) => ghIo({ product: "example/ultimate-brain", packageName: "ultimate-brain", run: world(paths), remote: "unused" }).generalSkills();
  assert.deepEqual(await general([["skills/misc/tdd/SKILL.md", "a"]]), [{ path: "skills/misc/tdd/SKILL.md", name: "tdd" }]);
  for (const [file, sha] of [["skills/misc/broken/SKILL.md", "b"], ["skills/misc/bare/SKILL.md", "c"]]) {
    await assert.rejects(general([["skills/misc/tdd/SKILL.md", "a"], [file, sha]]), { message: `general skill ${file} has no readable name` });
  }
});
