import assert from "node:assert/strict";
import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { test, type TestContext } from "node:test";

import { brain } from "./helpers.ts";
import { initBrain, productRoot, run, SNAPSHOTS, temp, type Run } from "./skills-fixtures.ts";

const NOW = "2026-12-16T09:00:00Z";
const LATER = "2026-12-16T10:00:00Z";
const A = join(SNAPSHOTS, "a");
const step = (over: Record<string, unknown> = {}) => ({ what: "Add the property Stage to Projects", who: "agent", target: "projects", before: null, undo: { by: "agent", how: "Remove the property Stage" }, ...over });

async function world(context: TestContext, options: { template?: string | null; migrations?: string[]; version?: string; source?: boolean } = {}) {
  const home = await temp(context);
  const product = await productRoot(context, A, "0.9.0");
  const addMigrations = async (root: string) => {
    if (options.migrations !== undefined && options.migrations.length === 0) return;
    await mkdir(join(root, "notion", "migrations"), { recursive: true });
    for (const name of options.migrations ?? ["0033-old.md", "0034-a-new-property.md", "0035-another.md", "README.md"]) await writeFile(join(root, "notion", "migrations", name), "# synthetic\n");
  };
  await addMigrations(product);
  const root = await initBrain(context, product, home);
  const config = JSON.parse(await readFile(join(root, "brain.json"), "utf8"));
  if (options.template !== null) config.notion.template_version = options.template ?? "0033";
  await writeFile(join(root, "brain.json"), `${JSON.stringify(config, null, 2)}\n`);
  const next = await productRoot(context, A, options.version ?? "0.9.0");
  await addMigrations(next);
  const cli = (args: string[], now = NOW) => run([...args, "--brain", root, "--now", now, "--json"], { product: next, home });
  let counter = 0;
  const record = async (input: unknown, number = "0034", now = NOW): Promise<Run> => {
    const path = join(home, `input-${counter++}.json`);
    await writeFile(path, JSON.stringify(input));
    return cli(["migration", "record", number, "--input", path], now);
  };
  const ok = async (input: unknown, number?: string, now?: string) => { const result = await record(input, number, now); assert.equal(result.code, 0, result.stdout); return result.json.data; };
  const refused = async (input: unknown, says: RegExp, number?: string) => { const result = await record(input, number); assert.deepEqual([result.code, result.json.error?.code], [4, "INPUT_INVALID"], result.stdout); assert.match(result.json.error.message, says); };
  const check = async () => {
    const { data } = (await cli(["status"])).json;
    return { check: data.version_check, warnings: data.attention.warnings.filter((warning: { key: string }) => ["migration-open", "version-mismatch", "skills-invalid"].includes(warning.key)) };
  };
  return { root, home, product, next, cli, record, ok, refused, check };
}

test("record writes the intent first, then each step's state, and applies only when every step is done (§13.11.10, cli.md §5.53)", async (context) => {
  const w = await world(context);
  const first = await w.ok({ step: step() });
  assert.deepEqual(first, { format: 1, migration: "0034", file: "0034-a-new-property.md", from: "0033", started: NOW, ended: null, outcome: null, steps: [{ n: 1, ...step(), state: "planned", at: NOW }] });
  assert.deepEqual(JSON.parse(await readFile(join(w.root, "_migrations/0034.json"), "utf8")), first);
  await w.ok({ step: { n: 1, state: "done" } });
  const second = await w.ok({ step: step({ what: "Rename Summary to About", before: "Summary", undo: null }) }, undefined, LATER);
  assert.deepEqual([second.steps[1].n, second.steps[1].state, second.steps[1].at, second.started], [2, "planned", LATER, NOW]);
  await w.refused({ outcome: "applied" }, /left: 2 \(planned\)/);
  await w.ok({ step: { n: 2, state: "failed" } });
  await w.refused({ outcome: "applied" }, /left: 2 \(failed\)/);
  await w.ok({ step: { n: 2, state: "done" } });
  const applied = await w.ok({ outcome: "applied" }, undefined, LATER);
  assert.deepEqual([applied.outcome, applied.ended], ["applied", LATER]);
  assert.deepEqual((await w.cli(["migration", "show", "0034"])).json.data, applied);
  assert.deepEqual((await w.cli(["migration", "show"])).json.data, { migrations: [{ migration: "0034", outcome: "applied", done: 2, steps: 2 }] });
  assert.equal((await w.cli(["lint"])).json.data.errors, 0);
});

test("an undo takes every step that can be undone, a planned step that never wrote is failed, and one without an undo stays done", async (context) => {
  const w = await world(context);
  await w.ok({ step: step() });
  await w.ok({ step: { n: 1, state: "done" } });
  await w.ok({ step: step({ undo: null, what: "Delete the old view, which can't be undone" }) });
  await w.ok({ step: { n: 2, state: "done" } });
  await w.ok({ step: step() });
  await w.refused({ outcome: "undone" }, /left: 1 \(done\), 3 \(planned\)/);
  await w.ok({ step: { n: 3, state: "failed" } });
  await w.ok({ step: { n: 1, state: "undone" } });
  assert.equal((await w.ok({ outcome: "undone" })).outcome, "undone");
  const reopened = await w.ok({ step: { n: 1, state: "planned" } });
  assert.deepEqual([reopened.outcome, reopened.ended], [null, null], "a step after an outcome opens the migration again");
});

test("record refuses what isn't a step or an outcome, a second open migration, an unknown one and a long before, and writes nothing", async (context) => {
  const w = await world(context);
  await w.refused({}, /isn't a step or an outcome/);
  await w.refused({ step: step(), outcome: "applied" }, /isn't a step or an outcome/);
  await w.refused({ step: { ...step(), state: "done" } }, /isn't a step or an outcome/);
  await w.refused({ step: step() }, /has no Notion migration 0099/, "0099");
  await w.refused({ outcome: "applied" }, /has no record yet/);
  await w.refused({ step: { n: 1, state: "done" } }, /has no record yet/);
  await w.refused({ step: step({ before: "x".repeat(2001) }) }, /longer than 2000 characters/);
  assert.equal((await w.cli(["migration", "show", "0034"])).json.error.code, "INPUT_INVALID");
  assert.deepEqual((await w.cli(["migration", "show"])).json.data, { migrations: [] });
  await w.ok({ step: step({ before: "x".repeat(2000) }) });
  await w.refused({ step: { n: 4, state: "done" } }, /has no step 4/);
  await w.refused({ step: { n: 1, what: "Another thing" } }, /isn't a step or an outcome/);
  await w.refused({ step: step() }, /0034 is still open/, "0035");
  for (const args of [["record"], ["record", "34"], ["show", "x"]]) assert.equal((await w.cli(["migration", ...args])).json.error.code, "USAGE");
  await writeFile(join(w.root, "_migrations/0034.json"), "{ half");
  const damaged = await w.record({ step: { n: 1, state: "done" } });
  assert.deepEqual([damaged.code, damaged.json.error.code], [5, "MIGRATION_RECORD_INVALID"]);
  assert.equal(await readFile(join(w.root, "_migrations/0034.json"), "utf8"), "{ half");
  assert.equal((await w.check()).check.state, "migration_open", "a record that can't be read counts as open");
});

test("version_check names the one thing to fix, in the order to fix it (§13.11.10, cli.md §5.2)", async (context) => {
  const states: Array<[Parameters<typeof world>[1], string, string | null, string | null]> = [
    [{ version: "0.8.9" }, "cli_older", "npm install -g ultimate-brain@0.9.0", "This brain was last upgraded by 0.9.0, and the installed version is 0.8.9: run npm install -g ultimate-brain@0.9.0."],
    [{ version: "0.9.1" }, "brain_older", "brain upgrade", "The installed version is 0.9.1, and this brain was last upgraded by 0.9.0: run brain upgrade."],
    [{ template: "0036" }, "space_newer", "npm install -g ultimate-brain@latest", "Your Notion space has migration 0036, and this version knows them up to 0035: npm install -g ultimate-brain@latest."],
    [{ template: "0034" }, "space_older", 'say "apply the Notion migrations"', 'Your Notion space is 1 migration behind: say "apply the Notion migrations".'],
    [{ template: "0033" }, "space_older", 'say "apply the Notion migrations"', 'Your Notion space is 2 migrations behind: say "apply the Notion migrations".'],
    [{ template: "0035" }, "ok", null, null],
    [{ template: null }, "ok", null, null],
    [{ template: "0033", migrations: [] }, "ok", null, null],
  ];
  for (const [options, state, fix, message] of states) {
    const w = await world(context, options);
    const { check, warnings } = await w.check();
    assert.deepEqual([check.state, check.fix], [state, fix], JSON.stringify(options));
    assert.deepEqual(Object.keys(check), ["state", "running", "recorded", "template", "newest_migration", "open_migration", "fix"]);
    assert.deepEqual(warnings.filter((warning: any) => warning.key !== "skills-invalid").map((warning: any) => [warning.key, warning.message]), message === null || warnings.some((warning: any) => warning.key === "skills-invalid") ? [] : [["version-mismatch", message]], JSON.stringify(options));
  }
});

test("an open migration is named before the space, and can't be acknowledged; a mismatch can; an applied record behind the version names the undo", async (context) => {
  const w = await world(context);
  await w.ok({ step: step() });
  const open = await w.check();
  assert.deepEqual([open.check.state, open.check.open_migration, open.check.fix], ["migration_open", "0034", 'say "continue Notion migration 0034"']);
  assert.deepEqual(open.warnings.map((warning: any) => [warning.key, warning.message]), [["migration-open", 'Notion migration 0034 stopped halfway: say "continue Notion migration 0034", or "undo" it.']]);
  assert.notEqual((await w.cli(["ack", "migration-open"])).code, 0);
  await w.ok({ step: { n: 1, state: "done" } });
  await w.ok({ outcome: "applied" });
  assert.equal((await w.check()).check.state, "space_older");
  const ack = await w.cli(["ack", "version-mismatch"]);
  assert.equal(ack.code, 0, ack.stdout);
  assert.deepEqual((await w.check()).warnings, []);

  const config = JSON.parse(await readFile(join(w.root, "brain.json"), "utf8"));
  config.notion.template_version = "0034";
  await writeFile(join(w.root, "brain.json"), `${JSON.stringify(config, null, 2)}\n`);
  const older = await productRoot(context, A, "0.9.0");
  await mkdir(join(older, "notion", "migrations"), { recursive: true });
  await writeFile(join(older, "notion", "migrations", "0033-old.md"), "# synthetic\n");
  const status = await run(["status", "--brain", w.root, "--now", NOW, "--json"], { product: older, home: w.home });
  assert.deepEqual([status.json.data.version_check.state, status.json.data.version_check.fix], ["space_newer", 'say "undo Notion migration 0034"']);
});

test("a source checkout skips the program's two states, and no lock at all is brain_older", async (context) => {
  const w = await world(context, { template: "0035", version: "0.9.1" });
  const source = await brain(["status", "--brain", w.root, "--now", NOW, "--json"], w.home, w.next, true);
  assert.equal(source.json.data.version_check.state, "ok");
  const fresh = await world(context, { template: "0035" });
  await rm(join(fresh.root, "skills.lock.json"));
  const { check } = await fresh.check();
  assert.deepEqual([check.state, check.recorded], ["brain_older", null]);
});
