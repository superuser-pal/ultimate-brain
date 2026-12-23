import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdir, mkdtemp, readdir, readFile, realpath, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { test, type TestContext } from "node:test";

import { runCli } from "../src/cli.ts";
import { GOVERNING_COMMANDS, WRITING_COMMANDS } from "../src/lib/command-lists.ts";
import { setInstalledProductRootForTests } from "../src/lib/skills.ts";
import { note, snapshot, world } from "./assistant-world.ts";
import { committedFixture, tempRepo } from "./fixture-templates.ts";
import { fixtureCopy, testPackageRoot } from "./helpers.ts";
import { emptyPlan } from "./pull-fixture.ts";
import { homeOf, prepare, prose } from "./weekly-world.ts";

const NOW = "2026-12-10T09:00:00Z";
const SLOT = "2026-12-10T07:30:00Z";
const AREA = "area-2m7c4h8n";
const PAGE = "6f1e2d3c-4b5a-4987-8a6b-5c4d3e2f1a0b";
const FACTORY = "fac-7k2m9q4x";
const CATCH_UP = { UB_RUN_JOB: "catch-up", UB_RUN_SLOT: SLOT, UB_RUN_ID: "run-7k2m9q4x" };
const WEEKLY = { ...CATCH_UP, UB_RUN_JOB: "weekly-review" };
const GOVERNING_FAMILIES = ["config", "switch", "secrets", "schedule", "modules", "upgrade", "database", "pull rule"];

const ARGUMENTS: Record<string, string[]> = {
  init: ["new-brain", "--owner", "Sam Example", "--no-git", "--set-default"],
  "config set": ["settings.publish", '"auto"'],
  "config unset": ["settings.publish"],
  "modules on": ["domains"],
  "modules off": ["orgs"],
  "switch on": ["slack"],
  "switch off": ["gmail"],
  "secrets allow": [`sha256:${"a".repeat(64)}`, "--reason", "A sample key"],
  "schedule install": ["catch-up", "--at", "07:30"],
  "schedule remove": ["catch-up"],
  "schedule dismiss": ["catch-up"],
  "status-line on": ["--agent", "claude"],
  pack: ["chatgpt"],
};

async function cli(args: readonly string[], env: NodeJS.ProcessEnv, home: string) {
  setInstalledProductRootForTests(await testPackageRoot());
  const out: string[] = [];
  const err: string[] = [];
  const code = await runCli(args, {
    io: { stdout: { write: (value) => out.push(value) }, stderr: { write: (value) => err.push(value) } },
    env, homeDirectory: home, currentFolder: home, stdin: { isTTY: true, read: async () => "" },
  });
  return { code, stdout: out.join(""), stderr: err.join(""), json: args.includes("--json") && out.length > 0 ? JSON.parse(out.join("")) : undefined };
}

async function bytesOf(folder: string): Promise<string> {
  const hash = createHash("sha256");
  const entries = await readdir(folder, { recursive: true, withFileTypes: true });
  for (const path of entries.filter((entry) => entry.isFile()).map((entry) => join(entry.parentPath, entry.name)).sort()) {
    hash.update(path).update("\0").update(await readFile(path)).update("\0");
  }
  return hash.digest("hex");
}

const configOf = async (root: string) => JSON.parse(await readFile(join(root, "brain.json"), "utf8"));

async function inputFile(root: string, value: unknown): Promise<string> {
  const path = join(dirname(root), "input.json");
  await writeFile(path, JSON.stringify(value));
  return path;
}

async function contractLists(): Promise<{ refused: string[]; allowed: string[] }> {
  const spec = await readFile(join(import.meta.dirname, "..", "spec", "cli.md"), "utf8");
  const listOf = (label: string) => [...new RegExp(`^- \\*\\*${label} while a job runs:\\*\\*\\n((?:  - \`[^\`]+\`\\n)+)`, "m").exec(spec)![1]!.matchAll(/`([^`]+)`/g)].map((match) => match[1]!);
  return { refused: listOf("Refused"), allowed: listOf("Allowed") };
}

const withoutALine = (writing: readonly string[], lists: { refused: string[]; allowed: string[] }) =>
  writing.filter((name) => Number(lists.refused.includes(name)) + Number(lists.allowed.includes(name)) !== 1);

const wronglyAllowed = (writing: readonly string[], governing: readonly string[]) =>
  writing.filter((name) => GOVERNING_FAMILIES.some((family) => name === family || name.startsWith(`${family} `)) && !governing.includes(name));

test("every writing command has its line in cli.md §4.2, and the refused ones are the code's governing commands", async () => {
  const lists = await contractLists();
  assert.deepEqual(withoutALine(WRITING_COMMANDS, lists), [], "a writing command is in neither list of cli.md §4.2, or in both");
  assert.deepEqual([...lists.refused, ...lists.allowed].filter((name) => !WRITING_COMMANDS.includes(name)), [], "cli.md §4.2 names a command that isn't a writing one");
  assert.deepEqual(lists.refused, GOVERNING_COMMANDS);
  assert.deepEqual(wronglyAllowed(WRITING_COMMANDS, GOVERNING_COMMANDS), [], "a command of a governing family is allowed while a job runs");
});

test("a new command of the databases registry fails the check until it is a governing one", async () => {
  const lists = await contractLists();
  const writing = [...WRITING_COMMANDS.filter((name) => name !== "database add"), "database add"];
  const before = { refused: lists.refused.filter((name) => name !== "database add"), allowed: lists.allowed };
  assert.deepEqual(withoutALine(writing, before), ["database add"]);
  assert.deepEqual(wronglyAllowed(writing, before.refused), ["database add"]);
  const after = [...before.refused, "database add"];
  assert.deepEqual([withoutALine(writing, { ...before, refused: after }), wronglyAllowed(writing, after)], [[], []]);
});

for (const name of GOVERNING_COMMANDS) {
  test(`while a job runs, brain ${name} is refused and changes nothing`, async (context) => {
    const root = await realpath(await fixtureCopy(context));
    const home = dirname(root);
    const before = await bytesOf(home);
    const given = name === "init" ? [join(home, "new-brain"), ...ARGUMENTS.init!.slice(1)] : [...(ARGUMENTS[name] ?? []), "--brain", root];
    for (const env of [CATCH_UP, WEEKLY]) {
      const run = await cli([...name.split(" "), ...given, "--json"], env, home);
      assert.equal(run.code, 5, run.stdout);
      assert.equal(run.json.error.code, "NOT_IN_A_JOB");
      assert.deepEqual(run.json.error.details, { command: name, job: env.UB_RUN_JOB });
      assert.equal(run.json.brain, name === "init" ? null : root);
    }
    assert.equal(await bytesOf(home), before);
  });
}

test("the same commands run with no job, and with an empty UB_RUN_JOB", async (context) => {
  for (const env of [{}, { UB_RUN_JOB: "" }]) {
    const root = await fixtureCopy(context);
    for (const name of ["config set", "modules on", "switch on", "secrets allow"]) {
      const before = await bytesOf(root);
      const run = await cli([...name.split(" "), ...ARGUMENTS[name]!, "--brain", root, "--json"], env, dirname(root));
      assert.equal(run.code, 0, `${name}: ${run.stdout}`);
      assert.notEqual(await bytesOf(root), before, name);
    }
  }
});

test("the refusal names the command and the job in words, reading the same settings is allowed, and --help prints the help", async (context) => {
  const root = await fixtureCopy(context);
  const refused = await cli(["switch", "on", "slack", "--brain", root], CATCH_UP, dirname(root));
  assert.equal(refused.code, 5);
  assert.match(refused.stderr, /^error: Nothing was changed: brain switch on .*catch-up.*session with the user\.\n$/);
  for (const args of [["switch"], ["config", "get"], ["modules"], ["schedule", "show"]]) {
    assert.equal((await cli([...args, "--brain", root, "--json"], CATCH_UP, dirname(root))).code, 0, args.join(" "));
  }
  assert.equal((await cli(["switch", "on", "--help"], CATCH_UP, dirname(root))).code, 0);
});

test("inside another brain, WRONG_BRAIN comes before the job's refusal", async (context) => {
  const root = await fixtureCopy(context);
  const other = await fixtureCopy(context);
  const home = await mkdtemp(join(tmpdir(), "unattended-home-"));
  context.after(() => rm(home, { recursive: true, force: true, maxRetries: 10, retryDelay: 50 }));
  await mkdir(join(home, ".config", "ultimate-brain"), { recursive: true });
  await writeFile(join(home, ".config", "ultimate-brain", "config.json"), JSON.stringify({ brain: root }));
  setInstalledProductRootForTests(await testPackageRoot());
  const out: string[] = [];
  await runCli(["switch", "on", "slack", "--json"], { io: { stdout: { write: (value) => out.push(value) }, stderr: { write: () => {} } }, env: CATCH_UP, homeDirectory: home, currentFolder: other });
  assert.equal(JSON.parse(out.join("")).error.code, "WRONG_BRAIN");
});

test("exception: the weekly job's mechanical clean-up is applied", async (context) => {
  const root = await world(context, [note({ id: "per-3h8w2n6c", type: "person", title: "Lena Hart", aliases: ["Lena", "Lena"] })]);
  const person = "knowledge/people/per-3h8w2n6c.md";
  const git = (...args: string[]) => execFileSync("git", ["-C", root, ...args]);
  git("init", "-q");
  git("config", "user.email", "test@example.com");
  git("config", "user.name", "Test");
  git("add", "-A");
  git("commit", "-q", "-m", "a repeated alias");
  const config = await configOf(root);
  const run = await cli(["cleanup", "apply", "--brain", root, "--now", NOW, "--json"], WEEKLY, dirname(root));
  assert.equal(run.code, 0, run.stdout);
  assert.ok(run.json.data.applied.some((item: any) => item.tidy === "repeated_value"), run.stdout);
  assert.match(await readFile(join(root, person), "utf8"), /aliases: \[Lena\]/);
  assert.deepEqual(await configOf(root), config);
});

test("exception: a Factory's publication fields are recorded, and nothing else of brain.json changes", async (context) => {
  const work = await mkdtemp(join(tmpdir(), "unattended-factory-"));
  context.after(() => rm(work, { recursive: true, force: true, maxRetries: 10, retryDelay: 50 }));
  await writeFile(join(work, "PLAN.md"), "- [ ] One\n");
  const root = await committedFixture(context, { message: "factory", edit: (config) => {
    config.modules = { domains: false, orgs: true, documents: true, reports: true, tasks: true, planning: true, factories: true };
    config.notion.databases.factories = "a1000000-0000-4000-8000-0000000000fa";
    config.factories = [{ id: FACTORY, name: "Workshop kit", path: work, area: AREA, projects: [], plan: ["PLAN.md"] }];
  } });
  const before = await configOf(root);
  const run = async (...args: string[]) => {
    const result = await cli([...args, "--brain", root, "--now", NOW, "--json"], CATCH_UP, dirname(root));
    assert.equal(result.code, 0, result.stdout);
    return result.json.data;
  };
  const overview = ["factory", "overview", FACTORY, "--input", await inputFile(root, { by: "catch-up", plan: "One thing." })];
  await run(...overview, "--written", (await run(...overview)).sha256);
  const plan = join(dirname(root), "plan.json");
  await emptyPlan(root, NOW, plan);
  const [row] = (await run("sync", "render", "--ids", FACTORY, "--plan", plan)).items;
  const recorded = await run("sync", "record", "--input", await inputFile(root, { records: [{ id: FACTORY, notion: PAGE, synced_at: NOW, published: row.published }] }));
  assert.deepEqual(recorded.records, [{ id: FACTORY, result: "recorded", changed: ["brain.json"] }]);
  const after = await configOf(root);
  const { overview: written, notion, last_synced, published, ...rest } = after.factories[0];
  assert.deepEqual([written.by, notion, last_synced, published], ["catch-up", PAGE, NOW, row.published]);
  assert.deepEqual({ ...after, factories: [rest] }, before);
});

test("exception: the job's log line, with its slot, and how far it read a linked repo are recorded", async (context) => {
  const repo = await tempRepo(context);
  const commit = await repo.commit("2026-12-01T10:00:00Z", { "decisions/0001-one.md": "# One\n" });
  const root = await committedFixture(context, { message: "repo", edit: (config) => {
    config.repos = [{ name: "acme-api", path: repo.root, area: AREA, patterns: ["decisions/**"], commit: "" }];
  } });
  const before = await configOf(root);
  const logged = await cli(["log", "catch-up", "-", "mode=unattended", "inputs=1", "left=0", "skipped=0", "failed=0", "report=no", "notes_read=3", "seconds=40", "--brain", root, "--now", NOW, "--json"], CATCH_UP, dirname(root));
  assert.equal(logged.code, 0, logged.stdout);
  assert.ok((await readFile(join(root, "log", "2026-12.md"), "utf8")).includes(`slot=${SLOT}`));
  const recorded = await cli(["repo", "record", "acme-api", "--commit", commit, "--brain", root, "--now", NOW, "--json"], CATCH_UP, dirname(root));
  assert.equal(recorded.code, 0, recorded.stdout);
  assert.deepEqual(await configOf(root), { ...before, repos: [{ ...before.repos[0], commit }] });
});

test("exception: a job plans and records the pull of a connected database, and only its check changes in brain.json", async (context) => {
  const root = await committedFixture(context, { message: "database", edit: (config) => {
    config.settings = { ...config.settings, switches: { "database:clients": "on" } };
    config.databases = [{
      name: "clients", title: "Clients", app: "notion", id: "4d5e6f70-8192-4a3b-9c4d-5e6f708192a3", area: AREA, purpose: "Our clients", write: "no", state: "source",
      map: { title: { name: "Name", id: "title" }, tag: { name: "For the brain", id: "t" } }, check: { state: "new" },
    }];
  } });
  const before = await configOf(root);
  const run = async (word: string, input: unknown) => {
    const result = await cli(["pull", word, "database:clients", "--input", await inputFile(root, input), "--brain", root, "--now", NOW, "--json"], CATCH_UP, dirname(root));
    assert.equal(result.code, 0, result.stdout);
    return result.json.data;
  };
  const plan = await run("plan", { items: [{ id: PAGE, tags: ["checked"], values: { title: "Acme" } }] });
  assert.deepEqual(await configOf(root), before);
  await run("record", { plan, failed: [`notion:${PAGE}`] });
  assert.deepEqual(await configOf(root), { ...before, databases: [{ ...before.databases[0], check: { state: "passed", at: NOW } }] });
  assert.equal(JSON.parse(await readFile(join(root, "_connected", "passed.json"), "utf8")).skipped.length, 1);
});

test("exception: the weekly job records its report and its state", async (context) => {
  const root = await world(context, [note({ id: "dec-2p9f6h1r", type: "decision", title: "Launch in March", date: "2026-11-05", created: "2026-11-05" })]);
  const now = "2026-11-09T08:00:00Z";
  const prepared = await prepare(root, snapshot(), now);
  const plan = prepared.plan.json.data;
  const input = { input_hash: plan.input_hash, proposals: prepared.proposals, ...prose(plan), cleaned: [], mode: "unattended", publish: false, failures: [], notes_read: 1, seconds: 60 };
  const config = await configOf(root);
  const run = await cli(["weekly", "record", "--input", await inputFile(root, input), "--brain", root, "--now", now, "--json"], WEEKLY, homeOf(root));
  assert.equal(run.code, 0, run.stdout);
  assert.equal(typeof JSON.parse(await readFile(join(root, "_weekly", "state.json"), "utf8")), "object");
  assert.deepEqual(await configOf(root), config);
});

test("exception: run-due keeps working when it is started with a job in its environment", async (context) => {
  const root = await fixtureCopy(context);
  const run = await cli(["run-due", "--brain", root, "--now", NOW, "--json"], CATCH_UP, dirname(root));
  assert.equal(run.code, 0, run.stdout);
});
