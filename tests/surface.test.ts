import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { test, type TestContext } from "node:test";
import { promisify } from "node:util";

import { comparePrecedence } from "../src/lib/skills-range.ts";
import { changesBetween, setSurfaceChangesForTests, SURFACE_CHANGES, SURFACE_FIELDS, SURFACE_FRONTMATTER, SURFACE_PROPERTIES, surfaceLine, type SurfaceChange } from "../src/lib/surface.ts";
import { committedFixture } from "./fixture-templates.ts";
import { brain, withPassages } from "./helpers.ts";
import { git, initBrain, productRoot, run, SNAPSHOTS, temp } from "./skills-fixtures.ts";

const exec = promisify(execFile);
const REPO = join(import.meta.dirname, "..");
const NOW = "2026-12-10T09:00:00Z";
const AREA = "area-2m7c4h8n";
const PROJECT = "prj-9x4t1b7e";

interface Surface { fields: Record<string, string[]>; frontmatter: Record<string, string[]>; properties: Record<string, string[]>; changes: SurfaceChange[] }

const section = (text: string, heading: string) => {
  const from = text.indexOf(`\n${heading}`);
  assert.notEqual(from, -1, heading);
  const next = text.slice(from + heading.length + 1).search(/\n##/);
  return next === -1 ? text.slice(from) : text.slice(from, from + heading.length + 1 + next);
};
const rows = (text: string) => text.split("\n").filter((line) => /^\| ?(?!-)/.test(line)).map((line) => line.slice(1, line.trimEnd().endsWith("|") ? line.trimEnd().length - 1 : undefined).split("|").map((cell) => cell.trim())).slice(1);
const ticked = (text: string) => [...text.matchAll(/`([^`]+)`/g)].map((match) => match[1]!);

function fieldNames(cell: string): string[] {
  let list = "";
  return cell.split(";").flatMap((part) => {
    list = "";
    return ticked(part).map((name) => {
      if (name.startsWith(".")) return `${list}${name.slice(1)}`;
      list = /^.*\[\]\./.exec(name)?.[0] ?? "";
      return name;
    });
  });
}

function readSurface(text: string): Surface {
  const frontmatter: Record<string, string[]> = {};
  for (const line of section(text, "### 1.3").split("\n").filter((entry) => entry.startsWith("- "))) {
    const [label, rest] = line.slice(2).split(":**") as [string, string];
    const name = label.replaceAll("*", "").replaceAll("`", "");
    if (name !== "by type") { frontmatter[name.startsWith("in an ") ? name.slice(3) : name] = ticked(rest); continue; }
    for (const part of rest.split(";").filter((piece) => piece.trim() !== "")) frontmatter[/^\s*(\w+)/.exec(part)![1]!] = ticked(part);
  }
  return {
    fields: Object.fromEntries(rows(section(text, "### 1.2")).map(([command, fields]) => [ticked(command!)[0]!, fieldNames(fields!)])),
    frontmatter,
    properties: Object.fromEntries(rows(section(text, "### 1.4")).map(([database, names]) => [database!, names!.split(", ")])),
    changes: rows(section(text, "## 2.")).map(([release, kind, where, old, now, what]) => ({ release: release!, kind: kind as SurfaceChange["kind"], where: where!, old: old!, new: now!, do: what! })),
  };
}

const spec = readSurface(await readFile(join(REPO, "spec/surface.md"), "utf8"));

test("the code's lists equal surface.md's (§4.1)", () => {
  assert.deepEqual(SURFACE_FIELDS, spec.fields);
  assert.deepEqual(SURFACE_FRONTMATTER, spec.frontmatter);
  assert.deepEqual(SURFACE_PROPERTIES, spec.properties);
  assert.deepEqual(SURFACE_CHANGES, spec.changes);
});

function holdsField(data: unknown, path: string): boolean {
  let at = [data];
  for (const part of path.split(".")) {
    const name = part.replace(/\[\]$/, "");
    if (at.length === 0 || !at.some((value) => typeof value === "object" && value !== null && name in value)) return false;
    at = at.flatMap((value) => (typeof value === "object" && value !== null && name in value ? [(value as Record<string, unknown>)[name]] : []));
    if (part.endsWith("[]")) at = at.flatMap((value) => (Array.isArray(value) ? value : []));
  }
  return at.length > 0;
}

test("what each command really prints has every listed field (§4.2)", async (context) => {
  const dir = await committedFixture(context, { message: "surface", edit: (config) => {
    config.modules = { ...config.modules, planning: true, tasks: true, factories: true };
    config.notion.databases.factories = "a1000000-0000-4000-8000-0000000000fa";
    config.notion.tasks.properties.factory = "Factory";
  } });
  const printed: Record<string, any> = {};
  let counter = 0;
  const input = async (value: unknown) => { const path = join(dirname(dir), `in-${counter++}.json`); await writeFile(path, JSON.stringify(value)); return path; };
  const call = async (name: string, args: string[]) => {
    const result = await brain([...args, "--brain", dir, "--now", NOW, "--json"]);
    assert.ok(result.json?.ok, `${args.join(" ")}: ${result.stdout}`);
    assert.deepEqual(["ok", "command", "brain", "data", "warnings"].filter((field) => !(field in result.json)), [], name);
    printed[name] = result.json.data;
    return result.json.data;
  };

  const folder = await temp(context, "surface-factory-");
  await writeFile(join(folder, "TASKS.md"), "- [ ] Ship it\n- [x] Start\n");
  const factory = await call("factory add", ["factory", "add", "--path", folder, "--name", "Workshop", "--area", AREA, "--plan", "TASKS.md"]);
  await call("factory list", ["factory", "list"]);
  await call("factory read", ["factory", "read", factory.id]);
  await call("status", ["status"]);
  await call("query --candidates", ["query", "--candidates", "Acme"]);
  await call("query --read", ["query", "--read", PROJECT]);
  await call("recall --search", ["recall", "--search", "Acme"]);
  await call("recall --list", ["recall", "--list"]);
  await call("id new", ["id", "new", "reference"]);
  await call("note new --input", ["note", "new", "--input", await input({ notes: [{ type: "person", title: "Nora Vale", frontmatter: { summary: "Prints the labels.", sources: ["mtg-8c4n2p7w"] }, body: "Prints the labels.\n" }] })]);
  await call("proposal new --input", ["proposal", "new", "--input", await input(withPassages({ proposals: [{ kind: "update_fact", title: "Acme budget", target: PROJECT, field: "budget", after: "95000 EUR", why: "Raised.", source: "mtg-8c4n2p7w" }] }))]);
  await call("proposal list", ["proposal", "list"]);
  await call("proposal list --waiting", ["proposal", "list", "--waiting"]);
  await call("index", ["index"]);
  await call("views", ["views"]);
  await writeFile(join(dir, "knowledge", "loose.md"), "---\nid: ref-1a2b3c4d\ntype: reference\n---\n");
  const lint = await brain(["lint", "--brain", dir, "--now", NOW, "--json"]);
  printed.lint = lint.json.data;
  await call("log", ["log", "note", "--title", "A line"]);
  await call("log find", ["log", "find", "proposal-new"]);
  await call("database list", ["database", "list"]);

  const missing = Object.entries(SURFACE_FIELDS).flatMap(([command, fields]) => fields.filter((field) => !holdsField(printed[command], field)).map((field) => `${command}: ${field}`));
  assert.deepEqual(missing, []);
  const failed = await brain(["note", "new", "--input", await input({ notes: [{ type: "person" }] }), "--brain", dir, "--json"]);
  assert.notEqual(failed.code, 0);
  for (const field of ["code", "message", "details"]) assert.ok(field in failed.json.error, field);
});

test("the frontmatter fields are in note.schema.json, under their type (§4.3)", async () => {
  const schema = JSON.parse(await readFile(join(REPO, "spec/schemas/note.schema.json"), "utf8"));
  const propertiesOf = (node: any): string[] => [
    ...Object.keys(node?.properties ?? {}),
    ...[...(node?.allOf ?? []), ...(node?.oneOf ?? []), ...(node?.anyOf ?? [])].flatMap(propertiesOf),
    ...(typeof node?.$ref === "string" ? propertiesOf(schema.$defs[node.$ref.split("/").at(-1)]) : []),
  ];
  for (const [type, fields] of Object.entries(SURFACE_FRONTMATTER)) {
    const node = type === "every note" ? { properties: schema.properties } : type === "knowledge notes" ? schema.$defs.knowledge : type === "an entry of timeline" ? schema.$defs.timelineEntry : schema.$defs[type];
    const known = propertiesOf(node);
    assert.deepEqual(fields.filter((field) => !known.includes(field)), [], type);
  }
});

test("the properties are in notion-space-design.md §3, under their database (§4.4)", async () => {
  const design = await readFile(join(REPO, "docs/notion-space-design.md"), "utf8");
  for (const [database, names] of Object.entries(SURFACE_PROPERTIES)) {
    const heading = new RegExp(`^### 3\\.\\d+ ${database}\\b.*$`, "m").exec(design);
    assert.ok(heading, database);
    const text = design.slice(heading.index + heading[0].length);
    const own = text.slice(0, text.search(/^### /m)).split("\n").flatMap((line) => /^\| ([^|]+?) \|/.exec(line)?.[1] ?? []);
    const common = ["Name"];
    assert.deepEqual(names.filter((name) => !own.includes(name) && !common.includes(name)), [], database);
  }
});

const listed = (surface: Surface) => new Set([
  ...Object.entries(surface.fields).flatMap(([command, names]) => names.map((name) => `field|${command}|${name}`)),
  ...Object.entries(surface.frontmatter).flatMap(([type, names]) => names.map((name) => `frontmatter|${type}|${name}`)),
  ...Object.entries(surface.properties).flatMap(([database, names]) => names.map((name) => `property|${database}|${name}`)),
]);

function broken(before: Surface, after: Surface): string[] {
  const lines = after.changes.map((line) => JSON.stringify(line));
  const gone = before.changes.map((line) => JSON.stringify(line)).filter((line) => !lines.includes(line));
  const now = listed(after);
  const named = new Set(after.changes.map(({ kind, old }) => `${kind}|${old}`));
  return [...gone, ...[...listed(before)].filter((name) => { const [kind, , old] = name.split("|"); return !now.has(name) && !named.has(`${kind}|${old}`); })];
}

test("the table only grows since the last released tag, and a name that went has its line (§4.5)", async (context) => {
  const one: SurfaceChange = { release: "9.9.0", kind: "field", where: "status", old: "owner", new: "person", do: "Read person." };
  const without = { ...spec, fields: { ...spec.fields, status: spec.fields.status!.filter((name) => name !== "owner") } };
  assert.deepEqual(broken(spec, without), ["field|status|owner"]);
  assert.deepEqual(broken(spec, { ...without, changes: [one] }), []);
  assert.deepEqual(broken({ ...spec, changes: [one] }, spec), [JSON.stringify(one)]);
  const tags = (await exec("git", ["tag", "--list", "v*", "--merged", "HEAD"], { cwd: REPO })).stdout.split("\n").filter((tag) => /^v\d+\.\d+\.\d+$/.test(tag)).sort((a, b) => comparePrecedence(a.slice(1), b.slice(1)));
  if (tags.length === 0) { context.skip("no released tag is fetched here; CI fetches them"); return; }
  let released: string;
  try { released = (await exec("git", ["show", `${tags.at(-1)}:spec/surface.md`], { cwd: REPO })).stdout; } catch { return; }
  assert.deepEqual(broken(readSurface(released), spec), []);
});

const FIELD: SurfaceChange = { release: "0.9.1", kind: "field", where: "proposal list --waiting", old: "counts.waiting", new: "counts.open", do: "Read counts.open; it also counts held decisions." };
const COMMAND: SurfaceChange = { release: "0.9.1", kind: "command", where: "-", old: "old thing", new: "none", do: "Take it out." };

test("a name is found as §3 says, at its first line, and the lines that apply are the releases between", () => {
  const cases: Array<[Partial<SurfaceChange>, string, number | null]> = [
    [{}, "brain proposal list --json --waiting\njq .data.counts.waiting\n", 2],
    [{}, "jq .waiting\nbrain proposal list --waiting\n", 1],
    [{}, "brain proposal list\njq .counts.waiting\n", null],
    [{}, "brain proposal list --waiting\nawaiting\n", null],
    [COMMAND, "run\nbrain old thing now\n", 2],
    [COMMAND, "brain old things\n", null],
    [{ kind: "option", where: "query", old: "--deep", new: "none" }, "brain query x --deep\n", 1],
    [{ kind: "option", where: "query", old: "--deep", new: "none" }, "brain query x --deeper\n", null],
    [{ kind: "frontmatter", where: "-", old: "summary", new: "gist" }, "brain note new --input x\nsummary: y\n", 2],
    [{ kind: "frontmatter", where: "-", old: "summary", new: "gist" }, "summary: y\n", null],
    [{ kind: "property", where: "Projects", old: "Key Facts", new: "Facts" }, "In Projects,\nread Key Facts.\n", 2],
    [{ kind: "property", where: "Projects", old: "Key Facts", new: "Facts" }, "In Projects, read key facts.\n", null],
  ];
  for (const [change, text, line] of cases) assert.equal(surfaceLine(text, { ...FIELD, ...change }), line, JSON.stringify([change, text]));
});

test("the releases that apply run from the recorded version to the running one, a candidate as its release", (context) => {
  context.after(() => setSurfaceChangesForTests(undefined));
  setSurfaceChangesForTests(["0.21.0", "0.22.0", "0.23.0"].map((release) => ({ ...FIELD, release })));
  const releases = (from: string | null, to: string) => changesBetween(from, to).map((line) => line.release);
  assert.deepEqual(releases("0.21.0", "0.22.0"), ["0.22.0"]);
  assert.deepEqual(releases("0.21.0", "0.22.0-rc.1"), ["0.22.0"]);
  assert.deepEqual(releases("0.22.0-rc.1", "0.22.0"), ["0.22.0"]);
  assert.deepEqual(releases(null, "0.23.0"), ["0.21.0", "0.22.0", "0.23.0"]);
  assert.deepEqual(releases("0.23.0", "0.23.0"), []);
});

async function gitFolder(context: TestContext, files: Record<string, string>): Promise<string> {
  const root = await temp(context, "surface-repo-");
  for (const [path, text] of Object.entries(files)) { await mkdir(dirname(join(root, path)), { recursive: true }); await writeFile(join(root, path), text); }
  await git(root, ["init", "-q"]);
  await git(root, ["add", "--all"]);
  return root;
}

test("a removed name your skill or your Factory uses stops the upgrade with nothing written, and --anyway goes on and names it again (§3, cli.md §5.15.1)", async (context) => {
  context.after(() => setSurfaceChangesForTests(undefined));
  setSurfaceChangesForTests([FIELD, COMMAND]);
  const home = await temp(context);
  const a = await productRoot(context, join(SNAPSHOTS, "a"), "0.9.0");
  const b = await productRoot(context, join(SNAPSHOTS, "b"), "0.9.1");
  const root = await initBrain(context, a, home);
  const uses = "#!/bin/sh\nbrain proposal list --waiting --json | jq .data.counts.waiting\n";
  const factory = await gitFolder(context, {
    "brain-kit.json": `${JSON.stringify({ never_read: ["secret/**"] })}\n`,
    "AGENTS.md": "Mine.\n\nRun brain old thing.\n",
    "scripts/report.sh": uses,
    "secret/report.sh": uses,
  });
  await writeFile(join(factory, "untracked.sh"), uses);
  const gone = join(factory, "..", "not-here");
  const config = JSON.parse(await readFile(join(root, "brain.json"), "utf8"));
  config.factories = [
    { id: "fac-1a2b3c4d", name: "Site", path: factory, area: AREA },
    { id: "fac-2a2b3c4d", name: "Elsewhere", path: gone, area: AREA },
    { id: "fac-3a2b3c4d", name: "Old", path: factory, area: AREA, archived: true },
  ];
  await writeFile(join(root, "brain.json"), `${JSON.stringify(config, null, 2)}\n`);
  for (const tree of [".agents/skills", ".claude/skills"]) {
    await mkdir(join(root, tree, "my-report"), { recursive: true });
    await writeFile(join(root, tree, "my-report", "SKILL.md"), "---\nname: my-report\ndescription: Mine.\n---\nRun brain old thing.\n");
  }
  await git(root, ["add", "--all"]);
  await git(root, ["commit", "-q", "-m", "mine"]);
  const call = (args: string[]) => run([...args, "--brain", root, "--now", NOW, "--json"], { product: b, home });
  const state = async () => [await git(root, ["rev-parse", "HEAD"]), await git(root, ["ls-files", "-s"]), await git(root, ["status", "--porcelain", "--ignored"])];
  const before = await state();

  const stopped = await call(["upgrade"]);
  assert.equal(stopped.json.error.code, "UPGRADE_NEEDS_YOU", stopped.stdout);
  const items = stopped.json.error.details.items;
  assert.deepEqual(items.map((item: any) => [item.kind, item.where, item.path, item.line, item.old]), [
    ["surface", "Site", "AGENTS.md", 3, "old thing"],
    ["surface", "Site", "scripts/report.sh", 2, "counts.waiting"],
    ["surface", "my-report", ".agents/skills/my-report/SKILL.md", 5, "old thing"],
    ["surface", "my-report", ".claude/skills/my-report/SKILL.md", 5, "old thing"],
  ]);
  const { where: _w, ...field } = FIELD;
  const { kind, ...change } = field;
  assert.deepEqual(items[1], { kind: "surface", skill: null, paths: ["scripts/report.sh"], answers: [FIELD.do, "brain upgrade --anyway"], where: "Site", path: "scripts/report.sh", line: 2, ...change, name_kind: kind, not_checked: ["Elsewhere"] });
  assert.deepEqual(await state(), before);
  const human = await run(["upgrade", "--brain", root, "--now", NOW], { product: b, home });
  assert.ok(human.stderr.includes("  Your Factory Site uses a name that 0.9.1 changed: counts.waiting is now counts.open (scripts/report.sh:2).\n    Read counts.open; it also counts held decisions. Or go on as it is: brain upgrade --anyway\n"), human.stderr);
  assert.ok(human.stderr.includes("  Your skill my-report uses a name that 0.9.1 changed: old thing is gone (.agents/skills/my-report/SKILL.md:5).\n"), human.stderr);

  const dry = await call(["upgrade", "--dry-run"]);
  assert.equal(dry.json.data.would_refuse, "UPGRADE_NEEDS_YOU");
  assert.equal(dry.json.data.needs_you.length, 4);

  const edit = join(root, ".claude/skills/brain-query/SKILL.md");
  const pinned = await readFile(edit, "utf8");
  await writeFile(edit, `${pinned}Mine.\n`);
  const both = await call(["upgrade", "--anyway"]);
  assert.deepEqual(both.json.error?.details.items.map((item: any) => item.kind), ["edited"], "--anyway passes the changed names and nothing else");
  await writeFile(edit, pinned);

  const anyway = await call(["upgrade", "--anyway"]);
  assert.ok(anyway.json.data.commit, anyway.stdout);
  assert.equal(anyway.json.data.needs_you.length, 4);
  assert.deepEqual(anyway.json.warnings.filter((warning: any) => warning.code === "SURFACE_NOT_CHECKED").map((warning: any) => warning.message), ["Elsewhere isn't at its folder on this computer, or can't be read there, so it wasn't checked for the names this release changed."]);
  const again = await call(["upgrade"]);
  assert.deepEqual([again.json.ok, again.json.data.needs_you], [true, []], "the recorded version moved, so the lines are behind it");
});

test("changing the name answers it, and a Factory that isn't here stops nothing (cli.md §5.15.1)", async (context) => {
  context.after(() => setSurfaceChangesForTests(undefined));
  setSurfaceChangesForTests([COMMAND]);
  const home = await temp(context);
  const a = await productRoot(context, join(SNAPSHOTS, "a"), "0.9.0");
  const b = await productRoot(context, join(SNAPSHOTS, "b"), "0.9.1");
  const root = await initBrain(context, a, home);
  const factory = await temp(context, "surface-plain-");
  await writeFile(join(factory, "AGENTS.md"), "Run brain old thing.\n");
  await writeFile(join(factory, "other.md"), "Run brain old thing.\n");
  const config = JSON.parse(await readFile(join(root, "brain.json"), "utf8"));
  config.factories = [{ id: "fac-1a2b3c4d", name: "Plain", path: factory, area: AREA }];
  await writeFile(join(root, "brain.json"), `${JSON.stringify(config, null, 2)}\n`);
  await git(root, ["commit", "-qam", "mine"]);
  const upgrade = () => run(["upgrade", "--brain", root, "--now", NOW, "--json"], { product: b, home });
  assert.deepEqual((await upgrade()).json.error.details.items.map((item: any) => item.path), ["AGENTS.md"], "without Git, only the files §3 names");
  await writeFile(join(factory, "AGENTS.md"), "Run brain new thing.\n");
  assert.ok((await upgrade()).json.data.commit);

  const broken = await initBrain(context, a, home);
  await writeFile(join(factory, ".git"), "gitdir: nowhere\n");
  await writeFile(join(broken, "brain.json"), `${JSON.stringify(config, null, 2)}\n`);
  await git(broken, ["commit", "-qam", "mine"]);
  const unread = await run(["upgrade", "--brain", broken, "--now", NOW, "--json"], { product: b, home });
  assert.ok(unread.json.warnings.some((warning: any) => warning.code === "SURFACE_NOT_CHECKED"), "a Factory whose files Git can't list is named, never read as having none");

  const away = await initBrain(context, a, home);
  await rename(factory, `${factory}-moved`);
  context.after(() => rename(`${factory}-moved`, factory).catch(() => undefined));
  await writeFile(join(away, "brain.json"), `${JSON.stringify(config, null, 2)}\n`);
  await git(away, ["commit", "-qam", "mine"]);
  const elsewhere = await run(["upgrade", "--brain", away, "--now", NOW, "--json"], { product: b, home });
  assert.ok(elsewhere.json.data.commit, elsewhere.stdout);
  assert.ok(elsewhere.json.warnings.some((warning: any) => warning.code === "SURFACE_NOT_CHECKED"));
});
