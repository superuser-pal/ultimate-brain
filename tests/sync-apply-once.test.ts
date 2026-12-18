import assert from "node:assert/strict";
import { mkdir, readFile, readdir, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { test } from "node:test";

import { AGREED_PATH } from "../src/lib/agreed.ts";
import { openBrain } from "../src/lib/brain.ts";
import { parseFrontmatter, serializeFrontmatter } from "../src/lib/frontmatter.ts";
import { applyBoundPlan, parseVerified } from "../src/lib/sync-apply.ts";
import { bindPlan, planRunSaver, readPull, requireApplicable, type PlanRun } from "../src/lib/sync-pull.ts";
import { parsePlan } from "../src/lib/sync.ts";
import { textHash } from "../src/lib/wording.ts";
import { Workspace } from "../src/lib/workspace.ts";
import { faults } from "./faults.ts";
import { agreeAllNotes, approveNote } from "./helpers.ts";
import { EDITED, MARIA, MARIA_PATH, NOW, PROJECT, at, bench, mariaRow, projectRow, type Bench } from "./pull-bench.ts";

const QUESTION = "que-8n3v5x1d";
const TASK = "e1000000-0000-4000-8000-000000000001";
const ORG_PAGE = "e1000000-0000-4000-8000-000000000002";
const SEED = "## Why\n\nBecause the login must be simple.\n";
const ACCEPTED = "## Main content\n\nEmail login only.\n";
const DOCUMENT_PAGES = { based: "e1000000-0000-4000-8000-000000000003", unbased: "e1000000-0000-4000-8000-000000000004" };
const PLAIN = { record_only: false, skip_conflicted: false };

const orgRow = { database: "orgs", page_id: ORG_PAGE, last_edited: EDITED, properties: { Name: "Globex", Summary: "A new client." } };
const documentRow = (page: string) => ({ database: "documents", page_id: page, last_edited: EDITED, properties: {}, wording: { accepted: true, accepted_at: EDITED, page_edited_at: EDITED, body_markdown: ACCEPTED, unconvertible: false, pending_revision: false, pending_refresh: false } });

const PROMOTED = { origin: "promoted", promoted_from: "dec-7k2m9q4x" };
const FROM_WORKFLOW = { origin: "workflow", workflow: { id: "wf-3k7m2p9q", artifact: "art-2p8k4m6n" } };

async function document(b: Bench, title: string, page: string, baselines: boolean, origin: object): Promise<{ id: string; path: string }> {
  const { created } = await b.ok(["note", "new", "--input", await b.file({ notes: [{ type: "reference", title, frontmatter: { summary: title, ...origin }, body: SEED }] })]);
  await b.edit(created[0].path, (a) => { a.notion = page; if (baselines) a.notion_published = { "@content": textHash(SEED), "@notion_body": textHash(SEED), "@git_body": textHash(SEED) }; });
  return created[0];
}

async function everyKind(b: Bench) {
  await approveNote(b.dir, "knowledge/decisions/2026-12-03-use-supabase-for-auth.md");
  const based = await document(b, "Login page", DOCUMENT_PAGES.based, true, PROMOTED);
  const unbased = await document(b, "Sign-up page", DOCUMENT_PAGES.unbased, false, FROM_WORKFLOW);
  await b.publishedSummary();
  await b.edit(MARIA_PATH, (a) => { a.notion_published = { Role: "Product Manager" }; });
  await b.edit("knowledge/questions/who-owns-the-acme-mobile-app.md", (a) => { a.task = TASK; });
  const first = await b.planned([mariaRow({ Role: "Head of Product" })], at(-30));
  const [waiting] = (await b.ok(["sync", "apply", "--input", first.path], at(-30))).corrections;
  const { path, plan } = await b.planned([
    orgRow, mariaRow({ Role: "Product Manager", Email: "maria.lopez@acme.example" }), projectRow({ Summary: "Launching March 2027." }),
    { database: "tasks", page_id: TASK, last_edited: EDITED, properties: { Name: "Ask Carlos", Status: "Done" }, status_group: "complete" },
    documentRow(DOCUMENT_PAGES.based), documentRow(DOCUMENT_PAGES.unbased),
  ]);
  const entry = { fingerprint: textHash(ACCEPTED), page_edited_at: EDITED };
  const verified = { verified: [{ note: based.id, ...entry }, { note: unbased.id, ...entry, adopt: true }] };
  const orphans = plan.orphans.map((item: any) => `orphans/${item.orphan}/${item.page_id}`);
  const keys = [`create/${plan.create[0].id}`, `updates/${MARIA}`, `corrections/${PROJECT}/summary`, `withdrawn/${waiting.proposal}`, `tracked_tasks/${QUESTION}`, ...orphans, `accepted_wording/${based.id}`, `adopt/${unbased.id}`];
  return { path, plan, verified, verifiedPath: await b.file(verified), keys, based, unbased, org: plan.create[0].id as string };
}

const RESULTS = ["applied", "applied", "written", "withdrawn", "written", "written", "written", "written", "applied", "applied"];
const everyResult = (data: any): any[] => ["create", "updates", "corrections", "withdrawn", "tracked_tasks", "orphans", "accepted_wording"].flatMap((list) => data[list]);
const outcomes = async (b: Bench): Promise<Array<[string, string]>> => Object.entries((await b.record()).plans.at(-1)!.items).map(([key, item]) => [key, item.result]);

async function stopApply(b: Bench, planPath: string, verified: unknown, stop: (run: PlanRun, saves: number) => boolean, saved = false): Promise<void> {
  const opened = await openBrain({ brainFlag: b.dir, env: {} });
  const workspace = await Workspace.open(opened);
  const plan = parsePlan(JSON.parse(await readFile(planPath, "utf8")));
  const pulled = await readPull(opened.root);
  const resumed = requireApplicable(plan.binding!, pulled, PLAIN, workspace);
  const keep = planRunSaver(opened.root, plan.binding!.snapshot!, pulled, plan.binding!.id);
  let saves = 0;
  await assert.rejects(applyBoundPlan(workspace, {
    plan, id: plan.binding!.id, now: new Date(NOW), recordOnly: false, skipConflicted: false, dryRun: false, verified: parseVerified(verified), hold: [], resumed,
    save: async (run) => {
      const stopping = stop(run, saves);
      saves += 1;
      if (!stopping || saved) await keep(run);
      if (stopping) throw new Error("the machine stopped");
    },
  }), /the machine stopped/);
}

async function brainState(b: Bench) {
  const proposals = (await readdir(join(b.dir, "proposals"), { recursive: true }).catch(() => [] as string[])).filter((name) => name.endsWith(".md"));
  const notes = await Promise.all(proposals.map((name) => b.attributes(join("proposals", name))));
  return {
    proposals: notes.map((a) => `${a.kind} ${a.target} ${a.field ?? ""} ${a.status}`).sort(),
    orgs: (await readdir(join(b.dir, "knowledge/orgs"))).sort(),
    log: (await b.log()).split("\n").map((line) => line.replace(/(prp|org)-[0-9a-z]{8}/g, "$1")).sort(),
    maria: (await b.attributes(MARIA_PATH)).notion_fields.email,
  };
}

test("each item's outcome is recorded, in the order create, updates, corrections, withdrawn, tracked tasks, orphans, wording, adopt", async (context) => {
  const b = await bench(context);
  const { path, plan, verifiedPath, keys } = await everyKind(b);
  const data = await b.ok(["sync", "apply", "--input", path, "--verified", verifiedPath]);
  assert.equal(data.plan, plan.binding.id);
  assert.deepEqual(everyResult(data).map((item) => item.result), RESULTS);
  assert.equal(data.accepted_wording[1].adopt, true);
  const [run] = (await b.record()).plans;
  assert.deepEqual([run!.id, run!.options, run!.started, run!.finished], [plan.binding.id, PLAIN, NOW, NOW]);
  assert.deepEqual(await outcomes(b), keys.map((key, index) => [key, RESULTS[index]]));
  assert.equal(run!.items[keys[2]!]!.proposal, data.corrections[0].proposal);
  assert.equal(run!.notes[MARIA], textHash(await readFile(join(b.dir, MARIA_PATH), "utf8")));
  assert.doesNotMatch(JSON.stringify(await b.record()), /Globex|March|Email login|acme\.example/, "ids, times, hashes and codes only");
});

test("an apply stopped at any item resumes: earlier items aren't run again, and one written without its outcome is `already`", async (context) => {
  const b = await bench(context);
  const { path, verified, verifiedPath, keys } = await everyKind(b);
  b.keep();
  await b.ok(["sync", "apply", "--input", path, "--verified", verifiedPath]);
  const whole = await brainState(b);
  for (const [index, key] of keys.entries()) for (const written of [true, false]) {
    const name = `${key}, ${written ? "stopped between its files and its outcome" : "stopped after its outcome"}`;
    b.restore();
    await stopApply(b, path, verified, (run) => run.items[key] !== undefined, !written);
    const recorded = keys.slice(0, written ? index : index + 1);
    assert.deepEqual((await outcomes(b)).map(([done]) => done), recorded, name);
    assert.equal((await b.record()).plans[0]!.finished, null, name);
    assert.deepEqual(await b.refused(["sync", "render", "--changed", "--plan", path]), ["PULL_REQUIRED", "APPLY_UNFINISHED"], name);
    const left = verified.verified.filter((entry) => !recorded.some((done) => done.endsWith(`/${entry.note}`)));
    const data = await b.ok(["sync", "apply", "--input", path, "--verified", await b.file({ verified: left })]);
    const items = everyResult(data);
    assert.equal(items.length, keys.length, name);
    items.forEach((item, position) => {
      const earlier = position < recorded.length;
      const expected = written && position === index ? "already" : RESULTS[position];
      assert.deepEqual([item.result, item.earlier], [expected, earlier ? true : undefined], `${name}: item ${keys[position]}`);
      if (earlier || expected === "already") assert.deepEqual(item.changed, [], name);
    });
    assert.deepEqual(await brainState(b), whole, name);
    assert.equal((await b.run(["sync", "apply", "--input", path])).json.error.code, "PLAN_APPLIED", name);
  }
});

test("an apply whose files couldn't be put back waits for recover, then goes on from the item that failed", async (context) => {
  const b = await bench(context);
  const { path, verifiedPath, keys } = await everyKind(b);
  b.keep();
  const apply = ["sync", "apply", "--input", path, "--verified", verifiedPath];
  await b.ok(apply);
  const whole = await brainState(b);
  b.restore();

  let logs = 0;
  const fault = faults(context, (call, target) => {
    if (call === "appendFile" && target.includes("/log/")) logs += 1;
    return logs >= 2 && !target.includes("/_journal/") ? new Error("no more room") : undefined;
  });
  const stuck = (await b.run(apply)).json.error;
  fault.stop();
  assert.equal(stuck.code, "RECOVERY_NEEDED");
  assert.deepEqual([stuck.details.outcome, stuck.details.cause.message], ["not-restored", "no more room"]);
  const recorded = (await outcomes(b)).map(([key]) => key);
  assert.ok(recorded.length > 0 && recorded.length < keys.length, recorded.join());
  assert.equal((await b.run(apply)).json.error.code, "RECOVERY_NEEDED", "a second apply waits");
  await b.ok(["recover"]);
  const data = await b.ok(apply);
  assert.deepEqual(everyResult(data).map((item) => [item.result, item.earlier]), RESULTS.map((result, index) => [result, index < recorded.length ? true : undefined]));
  assert.deepEqual(await brainState(b), whole);
});

test("an apply stopped after two of five items runs the other three, and its own writes don't make it stale", async (context) => {
  const b = await bench(context);
  const rows = [1, 2, 3, 4, 5].map((n) => ({ ...orgRow, page_id: `e1000000-0000-4000-8000-00000000001${n}`, properties: { Name: `Client ${n}`, Summary: "New." } }));
  const { path } = await b.planned([...rows, mariaRow({ Email: "new@acme.example" })]);
  await stopApply(b, path, { verified: [] }, (run, saves) => saves === 3);
  assert.equal((await outcomes(b)).length, 2);
  const data = await b.ok(["sync", "apply", "--input", path]);
  assert.deepEqual(data.create.map((item: any) => [item.result, item.earlier === true]), [["applied", true], ["applied", true], ["already", false], ["applied", false], ["applied", false]]);
  assert.equal(data.summary.applied, 5);
  assert.equal(data.summary.already, 1);
  assert.equal(data.updates[0].result, "applied");
  assert.equal((await readdir(join(b.dir, "knowledge/orgs"))).filter((name) => name.startsWith("client-")).length, 5);
});

test("an update whose note the plan already changed is resumed, not refused as stale", async (context) => {
  const b = await bench(context);
  await b.publishedSummary();
  const { path } = await b.planned([mariaRow({ Email: "new@acme.example" }), projectRow({ Summary: "Launching March 2027." })]);
  await stopApply(b, path, { verified: [] }, (run, saves) => saves === 2);
  assert.deepEqual(await outcomes(b), [[`updates/${MARIA}`, "applied"]]);
  const data = await b.ok(["sync", "apply", "--input", path]);
  assert.deepEqual([data.updates[0].earlier, data.corrections[0].result], [true, "already"]);
});

test("nothing is applied when the plan can't be recorded as started", async (context) => {
  const b = await bench(context);
  const { path } = await b.planned([mariaRow({ Email: "new@acme.example" })]);
  const before = await readFile(join(b.dir, MARIA_PATH), "utf8");
  await stopApply(b, path, { verified: [] }, (_run, saves) => saves === 0);
  assert.equal(await readFile(join(b.dir, MARIA_PATH), "utf8"), before);
  assert.deepEqual((await b.record()).plans, []);
});

test("a second apply of a finished plan is PLAN_APPLIED and writes nothing, with --dry-run too; a plan with nothing to do is applied by its first apply", async (context) => {
  const b = await bench(context);
  for (const rows of [[mariaRow({ Email: "new@acme.example" })], []]) {
    const { path, plan } = await b.planned(rows);
    await b.ok(["sync", "apply", "--input", path]);
    const before = [await readFile(join(b.dir, MARIA_PATH), "utf8"), await b.record(), await b.log()];
    for (const flags of [[], ["--dry-run"]]) {
      const again = await b.run(["sync", "apply", "--input", path, ...flags], at(5));
      assert.deepEqual([again.code, again.json.error.code, again.json.error.details], [5, "PLAN_APPLIED", { plan: plan.binding.id, finished: NOW }]);
    }
    assert.deepEqual([await readFile(join(b.dir, MARIA_PATH), "utf8"), await b.record(), await b.log()], before);
  }
});

test("a failed item leaves the plan partly applied: the same command runs only that item again", async (context) => {
  const b = await bench(context);
  const { path, verifiedPath } = await everyKind(b);
  const failed = await b.run(["sync", "apply", "--input", path]);
  assert.deepEqual([failed.code, failed.json.data.accepted_wording.map((item: any) => [item.result, item.reason])], [1, [["failed", "UNVERIFIED"]]]);
  assert.equal((await b.record()).plans[0]!.finished, NOW);
  assert.equal((await b.run(["sync", "render", "--changed", "--plan", path])).json.error, undefined, "a failed item doesn't stop a publication");
  const data = await b.ok(["sync", "apply", "--input", path, "--verified", verifiedPath]);
  assert.deepEqual(everyResult(data).map((item) => item.earlier === true), RESULTS.map((_, index) => index < RESULTS.length - 2));
  assert.deepEqual(everyResult(data).map((item) => item.result), RESULTS);
});

test("a plan of another snapshot than the newest pull's, or with no readable record, is PLAN_OTHER_SNAPSHOT", async (context) => {
  const b = await bench(context);
  const { path } = await b.planned([mariaRow({ Email: "new@acme.example" })]);
  const before = await readFile(join(b.dir, MARIA_PATH), "utf8");
  await b.snapshot([], at(10));
  assert.equal((await b.refused(["sync", "apply", "--input", path]))[0], "PLAN_OTHER_SNAPSHOT");
  for (const text of ["{", "{}", JSON.stringify({ ...(await b.record()), version: 2 })]) {
    await writeFile(join(b.dir, "_runs", "sync.json"), text);
    assert.equal((await b.refused(["sync", "apply", "--input", path]))[0], "PLAN_OTHER_SNAPSHOT", text);
  }
  assert.equal(await readFile(join(b.dir, MARIA_PATH), "utf8"), before);
});

test("PLAN_INVALID: no binding (a plan of 0.19.0), edited, another brain's; a reformatted file is the same plan; a wrong shape is INPUT_INVALID first", async (context) => {
  const b = await bench(context);
  const { plan } = await b.planned([mariaRow({ Email: "new@acme.example" })]);
  const { binding, ...old } = plan;
  const apply = async (value: unknown) => b.refused(["sync", "apply", "--input", await b.file(value)]);
  assert.deepEqual(await apply(old), ["PLAN_INVALID", "NO_BINDING"]);
  assert.deepEqual(await apply({ ...plan, updates: [] }), ["PLAN_INVALID", "EDITED"]);
  assert.deepEqual(await apply({ ...plan, binding: { ...binding, brain: "other-00000000" } }), ["PLAN_INVALID", "EDITED"]);
  assert.deepEqual(await apply({ ...old, updates: {} }), ["INPUT_INVALID", undefined]);
  const other = await bench(context);
  assert.deepEqual(await other.refused(["sync", "apply", "--input", await b.file(plan)]), ["PLAN_INVALID", "OTHER_BRAIN"]);
  assert.deepEqual((await b.record()).plans, []);
  const reversed = Object.fromEntries(Object.entries(plan).reverse());
  const path = await b.file({});
  await writeFile(path, JSON.stringify(reversed, null, 4));
  await b.ok(["sync", "apply", "--input", path]);
});

test("a plan of 0.19.0 that was applied isn't applied twice: the new pull's plan finds everything done", async (context) => {
  const b = await bench(context);
  await b.publishedSummary();
  const rows = [orgRow, mariaRow({ Email: "new@acme.example" }), projectRow({ Summary: "Launching March 2027." })];
  await b.ok(["sync", "apply", "--input", (await b.planned(rows)).path]);
  const { plan } = await b.planned(rows, at(10));
  assert.deepEqual([plan.create, plan.updates.filter((item: any) => item.notion !== undefined || item.notion_fields?.email !== undefined), plan.corrections], [[], [], []]);
});

test("PLAN_STALE: a compared note changed or is gone, another plan was started, or a later one was", async (context) => {
  const b = await bench(context);
  const rows = [mariaRow({ Email: "new@acme.example" })];
  const { path, snapshot } = await b.planned(rows);
  b.keep();
  await b.edit(MARIA_PATH, (a) => { a.summary = "Changed in Git."; });
  assert.deepEqual(await b.refused(["sync", "apply", "--input", path]), ["PLAN_STALE", "BASELINE_CHANGED"]);
  const again = await b.file(await b.ok(["sync", "plan", "--input", snapshot]));
  await b.ok(["sync", "apply", "--input", again]);
  assert.deepEqual(await b.refused(["sync", "apply", "--input", path]), ["PLAN_STALE", "BASELINE_CHANGED"]);

  b.restore();
  await rm(join(b.dir, MARIA_PATH));
  assert.deepEqual(await b.refused(["sync", "apply", "--input", path]), ["PLAN_STALE", "BASELINE_CHANGED"], "a compared note that is gone counts as changed");

  b.restore();
  await stopApply(b, path, { verified: [] }, (_run, saves) => saves === 1);
  const later = await b.file(await b.ok(["sync", "plan", "--input", snapshot]));
  await b.ok(["sync", "apply", "--input", later]);
  assert.deepEqual(await b.refused(["sync", "apply", "--input", path]), ["PLAN_STALE", "OTHER_PLAN"]);
  assert.deepEqual(await b.refused(["sync", "render", "--changed", "--plan", path]), ["PULL_REQUIRED", "OTHER_PLAN"]);
});

test("a resumed plan takes the options it was started with, and no others", async (context) => {
  const b = await bench(context);
  const { path } = await b.planned([mariaRow({ Email: "new@acme.example" })]);
  await stopApply(b, path, { verified: [] }, (_run, saves) => saves === 1);
  for (const flag of ["--record-only", "--skip-conflicted"]) {
    const refused = await b.run(["sync", "apply", "--input", path, flag]);
    assert.deepEqual([refused.json.error.code, refused.json.error.details], ["PLAN_INVALID", { reason: "OTHER_OPTIONS", options: PLAIN }]);
  }
  await b.ok(["sync", "apply", "--input", path]);
});

test("a note something else changed while the plan ran is skipped, BASELINE_CHANGED: settled, and it doesn't stop a publication", async (context) => {
  const b = await bench(context);
  const { path, verified, verifiedPath, based, unbased } = await everyKind(b);
  await stopApply(b, path, verified, (_run, saves) => saves === 1);
  const append = async (note: string) => { const parsed = parseFrontmatter(await readFile(join(b.dir, note), "utf8")); parsed.body += "\nMeanwhile.\n"; await writeFile(join(b.dir, note), serializeFrontmatter(parsed)); };
  for (const note of [MARIA_PATH, based.path, unbased.path]) await append(note);
  const data = await b.ok(["sync", "apply", "--input", path, "--verified", verifiedPath]);
  assert.deepEqual([...data.updates, ...data.accepted_wording].map((item: any) => [item.result, item.reason, item.changed]), [1, 2, 3].map(() => ["skipped", "BASELINE_CHANGED", []]));
  assert.match(await readFile(join(b.dir, based.path), "utf8"), /Meanwhile/);
  assert.equal((await b.run(["sync", "apply", "--input", path])).json.error.code, "PLAN_APPLIED");
  assert.equal((await b.run(["sync", "render", "--changed", "--plan", path])).json.error, undefined);
});

test("a dry run makes the checks, returns what is left and neither writes nor starts the plan", async (context) => {
  const b = await bench(context);
  const { path, verified, verifiedPath } = await everyKind(b);
  const record = await b.record();
  const before = await brainState(b);
  const first = await b.ok(["sync", "apply", "--input", path, "--verified", verifiedPath, "--dry-run"]);
  assert.deepEqual([first.dry_run, everyResult(first).map((item) => item.result)], [true, RESULTS]);
  assert.deepEqual([await b.record(), await brainState(b)], [record, before]);
  await stopApply(b, path, verified, (_run, saves) => saves === 2);
  const stopped = await b.record();
  const partly = await b.ok(["sync", "apply", "--input", path, "--verified", verifiedPath, "--dry-run"]);
  assert.deepEqual(everyResult(partly).map((item) => [item.result, item.earlier === true]), RESULTS.map((result, index) => [index === 1 ? "already" : result, index === 0]));
  assert.deepEqual(await b.record(), stopped);
});

test("--hold leaves one wording item out, is recorded before the first item, and a resumed run needs no --hold", async (context) => {
  const b = await bench(context);
  await b.configure((config) => { config.notion.databases.documents = "d1000000-0000-4000-8000-000000000001"; });
  const { path, verified, based, unbased } = await everyKind(b);
  const adopted = await b.file({ verified: verified.verified.slice(1) });
  for (const [args, why] of [
    [["--hold", MARIA], "no such item"], [["--hold", unbased.id], "an adopt nobody asked for is no item"],
    [["--hold", based.id, "--verified", await b.file(verified)], "also verified"],
    [["--verified", await b.file({ verified: [{ ...verified.verified[0], note: MARIA }] })], "an entry with no item"],
    [["--verified", await b.file({ verified: [{ ...verified.verified[0], adopt: true }] })], "adopt with no adopt row"],
    [["--verified", await b.file({ verified: [verified.verified[0], verified.verified[0]] })], "the same note twice"],
    [["--verified", await b.file({ verified: [{ note: based.id }] })], "no fingerprint"],
    [["--verified", await b.file([])], "another shape"],
  ] as Array<[string[], string]>) assert.equal((await b.refused(["sync", "apply", "--input", path, ...args]))[0], "INPUT_INVALID", why);
  assert.deepEqual((await b.record()).plans, []);

  const data = await b.ok(["sync", "apply", "--input", path, "--hold", based.id, "--verified", adopted]);
  assert.deepEqual(data.accepted_wording.map((item: any) => [item.id, item.result, item.reason, item.earlier]), [[based.id, "skipped", "HELD", undefined], [unbased.id, "applied", undefined, undefined]]);
  assert.equal(Object.keys((await b.record()).plans[0]!.items)[0], `accepted_wording/${based.id}`);
  assert.equal((await b.run(["sync", "apply", "--input", path])).json.error.code, "PLAN_APPLIED");
  const rendered = await b.ok(["sync", "render", "--ids", based.id, "--plan", path]);
  assert.deepEqual([rendered.items, rendered.skipped], [[], [{ id: based.id, reason: "WORDING_PENDING" }]]);
});

test("--hold of a wording already imported is INPUT_INVALID", async (context) => {
  const b = await bench(context);
  const { path, verified, keys, based } = await everyKind(b);
  await stopApply(b, path, verified, (run) => run.items[keys.at(-1)!] !== undefined);
  assert.equal((await b.refused(["sync", "apply", "--input", path, "--hold", based.id]))[0], "INPUT_INVALID");
});

test("an accepted page with no baseline is imported only by an entry with adopt: without one the plan is fully applied", async (context) => {
  const b = await bench(context);
  await approveNote(b.dir, "knowledge/decisions/2026-12-03-use-supabase-for-auth.md");
  const { id, path: note } = await document(b, "Sign-up page", DOCUMENT_PAGES.unbased, false, FROM_WORKFLOW);
  const { path, plan } = await b.planned([documentRow(DOCUMENT_PAGES.unbased)]);
  assert.deepEqual([plan.accepted_wording, plan.wording_waiting[0].reason, plan.wording_waiting[0].adopt.markdown], [[], "NO_BASELINE", ACCEPTED]);
  b.keep();
  const unattended = await b.ok(["sync", "apply", "--input", path]);
  assert.deepEqual([unattended.accepted_wording, (await b.record()).plans[0]!.items], [[], {}]);
  assert.equal((await b.run(["sync", "apply", "--input", path])).json.error.code, "PLAN_APPLIED");

  b.restore();
  const entry = { note: id, fingerprint: textHash(ACCEPTED), page_edited_at: EDITED, adopt: true };
  const moved = await b.run(["sync", "apply", "--input", path, "--verified", await b.file({ verified: [{ ...entry, fingerprint: textHash("Another text.\n") }] })]);
  assert.deepEqual([moved.json.data.accepted_wording[0].result, moved.json.data.accepted_wording[0].reason], ["failed", "UNVERIFIED"]);
  const data = await b.ok(["sync", "apply", "--input", path, "--verified", await b.file({ verified: [entry] })]);
  assert.deepEqual(data.accepted_wording.map((item: any) => [item.id, item.adopt, item.result]), [[id, true, "applied"]]);
  assert.deepEqual(await outcomes(b), [[`adopt/${id}`, "applied"]]);
  assert.match(await readFile(join(b.dir, note), "utf8"), /Email login only/);
});

test("--skip-conflicted leaves a conflicted row's requests out and lists them in requests_skipped", async (context) => {
  const b = await bench(context);
  const report = await b.ok(["report", "new", "--input", await b.file({ title: "Where we stand", question: "Where does it stand?", body: "## Where it stands\n\nOn track.\n\n## Timeline\n\n- Dec 1: kickoff\n\n## Decisions in force\n\nNone.\n\n## Open questions and risks\n\nNone.\n\n## People involved\n\nAlex.\n\n## Gaps\n\nNone.\n" })]);
  await b.edit(report.path, (a) => { a.notion = DOCUMENT_PAGES.based; });
  const asks = (page: string) => ({ database: "documents", page_id: page, last_edited: EDITED, properties: { "Brain ID": report.id, "Refresh asked": true, "What to fix": "The date" } });
  const { path, plan } = await b.planned([asks(DOCUMENT_PAGES.based)]);
  assert.deepEqual([plan.refresh_requests.length, plan.report_fixes.length], [1, 1]);
  const { binding, ...open } = plan;
  const { version: _version, id: _id, ...bound } = binding;
  const conflicted = await b.file(bindPlan({ ...open, conflicts: [{ database: "documents", page_id: DOCUMENT_PAGES.based, brain_id: null, code: "BOTH_CHANGED", message: "x" }] }, bound));
  const dry = await b.ok(["sync", "apply", "--input", conflicted, "--skip-conflicted", "--dry-run"]);
  assert.deepEqual([dry.refresh_requests, dry.report_fixes], [[], []]);
  assert.deepEqual(dry.requests_skipped, ["refresh_requests", "report_fixes"].map((list) => ({ list, page_id: DOCUMENT_PAGES.based, reason: "ROW_CONFLICTED" })));
  const attended = await b.ok(["sync", "apply", "--input", path]);
  assert.deepEqual([attended.refresh_requests.length, attended.report_fixes.length, attended.requests_skipped], [1, 1, []]);
});

test("a note with new Notion fields and a baseline to set has one updates item", async (context) => {
  const b = await bench(context);
  await b.edit(MARIA_PATH, (a) => { a.notion_published = { Role: "Designer" }; });
  const { plan } = await b.planned([mariaRow({ Role: "Product Manager", Email: "new@acme.example" })]);
  assert.deepEqual(plan.updates.map((item: any) => [item.id, item.notion_fields.email, item.published.Role]), [[MARIA, "new@acme.example", "Product Manager"]]);
});

test("wording accepted in Notion is agreed with its item, and a resumed apply keeps it", async (context) => {
  const b = await bench(context);
  const { verified, based, unbased, keys } = await everyKind(b);
  for (const note of [based, unbased]) await approveNote(b.dir, note.path);
  await agreeAllNotes(b.dir);
  const agreedBodies = async () => {
    const { notes } = JSON.parse(await readFile(join(b.dir, AGREED_PATH), "utf8"));
    return [based, unbased].map((note) => notes[note.id].agreed.body);
  };
  const before = await agreedBodies();
  const planned = await b.planned([documentRow(DOCUMENT_PAGES.based), documentRow(DOCUMENT_PAGES.unbased)]);
  await stopApply(b, planned.path, verified, (run) => run.items[keys.at(-2)!] !== undefined, true);
  const stopped = await agreedBodies();
  assert.notEqual(stopped[0], before[0]);
  assert.equal(stopped[1], before[1]);
  const left = await b.file({ verified: verified.verified.slice(1) });
  await b.ok(["sync", "apply", "--input", planned.path, "--verified", left]);
  const after = await agreedBodies();
  assert.equal(after[0], stopped[0]);
  assert.notEqual(after[1], before[1]);
  const { issues } = (await b.run(["lint"])).json.data;
  assert.deepEqual(issues.filter((issue: any) => [based.path, unbased.path].includes(issue.path) && ["unmatched-edit", "agreed-state"].includes(issue.rule)), []);
});

test("an unreadable agreed state refuses the plan before its first item, with --dry-run too, unless no knowledge note is written", async (context) => {
  const b = await bench(context);
  const { path, verifiedPath } = await everyKind(b);
  await mkdir(join(b.dir, "_agreed"), { recursive: true });
  await writeFile(join(b.dir, AGREED_PATH), "{");
  const before = [await brainState(b), await b.record(), await readFile(join(b.dir, MARIA_PATH), "utf8")];
  for (const flags of [["--dry-run"], []]) assert.equal((await b.run(["sync", "apply", "--input", path, "--verified", verifiedPath, ...flags])).json.error?.code, "AGREED_UNREADABLE");
  assert.deepEqual([await brainState(b), await b.record(), await readFile(join(b.dir, MARIA_PATH), "utf8")], before);

  const empty = await b.planned([]);
  await b.ok(["sync", "apply", "--input", empty.path]);
});
