import assert from "node:assert/strict";
import { readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { test } from "node:test";

import { area, areaPage, areaRow, domain, findings, keys, project, projectPage, projectRow, snapshot, task, taskPage, world, daysAgo } from "./assistant-world.ts";
import { fixtureCopy } from "./helpers.ts";
import { brain } from "./pull-fixture.ts";

// Decision 0119 §3 and §4 (0.19.0, CC-431): a project can be Cancelled (spec/assistant.md §3.1, §3.4), and a Waiting On task names the
// person you wait on through a People relation (spec/cli.md §5.14.5, spec/schema.md §12). Synthetic brains only.

const NOW = "2026-12-10T09:00:00Z";
const MARIA = "per-3h8w2n6c"; // published
const MARIA_PAGE = "7a8b9c0d-1e2f-4a3b-8c4d-5e6f7a8b9c0d";
const CARLOS = "per-9t2c6m4a"; // no page yet
const MEETING = "mtg-8c4n2p7w";
const QUESTION = "que-8n3v5x1d";

const CLIENTS = area("area-aaaaaaa1", "Clients", { domain: "dom-aaaaaaa1", notion: areaPage(1) });

test("a Cancelled project is closed: no stalled, no-next-step or done-but-open finding, and a task naming only it has no project", async (context) => {
  // Two old, idle projects in one Area: Old pitch with an open task, Wrapped with every task done.
  const old = { created: daysAgo(90), updated: daysAgo(90) };
  const root = await world(context, [
    domain("dom-aaaaaaa1", "Work"), CLIENTS,
    project("prj-ddddddd1", "Old pitch", "area-aaaaaaa1", { notion: projectPage(1), ...old }),
    project("prj-ddddddd2", "Launch", "area-aaaaaaa1", { notion: projectPage(2), updated: daysAgo(1) }),
    project("prj-ddddddd4", "Wrapped", "area-aaaaaaa1", { notion: projectPage(4), updated: daysAgo(1) }),
  ]);
  const at = (status: string) => findings(root, snapshot({
    tasks: [
      task(1, "Send the deck", { projects: [projectPage(1)] }), task(2, "Draft the plan", { projects: [projectPage(3)] }), task(3, "Ship it", { projects: [projectPage(2)] }),
      task(4, "Close out", { status: "Done", projects: [projectPage(4)] }),
    ],
    projects: [
      projectRow(1, "prj-ddddddd1", "Old pitch", { status }),
      projectRow(2, "prj-ddddddd2", "Launch"),
      // A row that isn't in the brain: Cancelled closes it as Done does.
      projectRow(3, null, "Side thing", { status }),
      projectRow(4, "prj-ddddddd4", "Wrapped", { status }),
    ],
    areas: [areaRow(1, "area-aaaaaaa1", "Clients")],
  }));
  // The control: Active, the same projects raise their findings and their tasks have a project.
  const active = await at("Active");
  assert.equal(active.code, 0, active.stdout);
  const before = keys(active);
  for (const key of ["project_stalled:prj-ddddddd1", "project_done_but_open:prj-ddddddd4"]) assert.ok(before.includes(key), before.join(", "));
  assert.ok(!before.includes(`task_no_project:notion:${taskPage(1)}`), before.join(", "));
  const run = await at("Cancelled");
  assert.equal(run.code, 0, run.stdout);
  const found = keys(run);
  assert.ok(!found.some((key) => key.endsWith(":prj-ddddddd1") || key.endsWith(":prj-ddddddd4")), found.join(", "));
  assert.ok(found.includes(`task_no_project:notion:${taskPage(1)}`), found.join(", "));
  assert.ok(found.includes(`task_no_project:notion:${taskPage(2)}`), found.join(", "));
  assert.ok(!found.includes(`task_no_project:notion:${taskPage(3)}`), found.join(", "));
});

test("set Status to Cancelled is offered as d only where Projects · Status has the option, and never first", async (context) => {
  const root = await world(context, [
    domain("dom-aaaaaaa1", "Work"), CLIENTS,
    project("prj-ddddddd3", "Idle", "area-aaaaaaa1", { notion: projectPage(1), updated: daysAgo(1) }),
  ]);
  const base = snapshot({ projects: [projectRow(1, "prj-ddddddd3", "Idle")], areas: [areaRow(1, "area-aaaaaaa1", "Clients")] });
  const labels = async (snap: unknown) => {
    const run = await findings(root, snap);
    assert.equal(run.code, 0, run.stdout);
    const finding = run.json.data.findings.find((f: { key: string }) => f.key === "project_no_next_step:prj-ddddddd3");
    return finding.recommendations.map((r: { letter: string; label: string }) => `${r.letter} ${r.label}`);
  };
  assert.deepEqual(await labels(base), ["a add a next step", "b set Status to On Hold", "c set Status to Done"]);
  assert.deepEqual(await labels({ ...base, project_statuses: ["Planned", "Active", "On Hold", "Done"] }), ["a add a next step", "b set Status to On Hold", "c set Status to Done"]);
  assert.deepEqual(await labels({ ...base, project_statuses: ["Planned", "Active", "On Hold", "Done", " cancelled "] }),
    ["a add a next step", "b set Status to On Hold", "c set Status to Done", "d set Status to Cancelled"]);
  // Brain only, the snapshot carries no statuses at all.
  const blind = await findings(root, { as_of: base.as_of, notion: "unreachable", repos: [], project_statuses: ["Cancelled"] });
  assert.notEqual(blind.code, 0, blind.stdout);
});

async function peopleBrain(context: Parameters<typeof fixtureCopy>[0], ownerType?: string): Promise<string> {
  const dir = await fixtureCopy(context);
  const path = join(dir, "brain.json");
  const config = JSON.parse(await readFile(path, "utf8"));
  config.notion.tasks.properties.owner = "People";
  if (ownerType !== undefined) config.notion.tasks.owner_type = ownerType;
  await writeFile(path, JSON.stringify(config, null, 2));
  return dir;
}

async function tasks(dir: string, mode: string[], items: unknown[]) {
  const file = join(dir, "..", `tasks-${Math.random().toString(36).slice(2)}.json`);
  await writeFile(file, JSON.stringify({ items }));
  return brain(["sync", "tasks", "--brain", dir, ...mode, "--input", file, "--now", NOW, "--json"]);
}

test("owner_type relation: a Waiting On task names the person's page; your own tasks leave People empty", async (context) => {
  const dir = await peopleBrain(context, "relation");
  const run = await tasks(dir, ["--direct"], [
    { title: "Maria sends the plan", status: "waiting_on", owner: "Maria", owner_person: MARIA },
    { title: "Carlos sends the build", status: "waiting_on", owner: "Carlos Ruiz", owner_person: CARLOS },
    { title: "Read the brief", owner: "Maria", owner_person: MARIA },
  ]);
  assert.equal(run.code, 0, run.stdout);
  const [maria, carlos, own] = run.json.data.items;
  assert.deepEqual(maria.properties.People, { type: "relation", value: [MARIA_PAGE] });
  assert.equal(carlos.properties.People, undefined);
  assert.deepEqual(carlos.pending_relations, [{ property: "People", ids: [CARLOS] }]);
  assert.equal(own.properties.People, undefined);
  assert.deepEqual(own.pending_relations, []);
  assert.deepEqual(run.json.warnings ?? [], []);

  const meeting = await tasks(dir, ["--meeting", MEETING], [{ title: "Book the room", owner: "Maria", owner_person: MARIA }, { title: "Maria reviews", status: "waiting_on", owner: "Maria", owner_person: MARIA }]);
  assert.equal(meeting.code, 0, meeting.stdout);
  assert.equal(meeting.json.data.items[0].properties.People, undefined, "an owner who isn't waited on is not sent as a relation");
  assert.deepEqual(meeting.json.data.items[1].properties.People, { type: "relation", value: [MARIA_PAGE] });
});

test("owner_type relation: a Waiting On name that matched no person, or two, sends no owner and warns TASK_OWNER_NOT_SET", async (context) => {
  const dir = await peopleBrain(context, "relation");
  // The skill gives owner_person only for exactly one match (cli §5.14.5), so none and two reach the CLI alike: without it.
  const run = await tasks(dir, ["--direct"], [
    { title: "Ana sends the quote", status: "waiting_on", owner: "Ana" },
    { title: "Mar sends the logo", status: "waiting_on", owner: "Mar" },
  ]);
  assert.equal(run.code, 0, run.stdout);
  for (const item of run.json.data.items) { assert.equal(item.properties.People, undefined); assert.deepEqual(item.pending_relations, []); }
  const warnings = run.json.warnings as Array<{ code: string; message: string }>;
  assert.deepEqual(warnings.map((w) => w.code), ["TASK_OWNER_NOT_SET", "TASK_OWNER_NOT_SET"]);
  assert.match(warnings[0].message, /^Item 1 "Ana sends the quote"/);
  assert.match(warnings[1].message, /^Item 2 "Mar sends the logo"/);
});

test("owner_type relation on a database without People mapped: nothing is sent and nothing warns", async (context) => {
  const dir = await peopleBrain(context, "relation");
  const path = join(dir, "brain.json");
  const config = JSON.parse(await readFile(path, "utf8"));
  config.notion.tasks.properties.owner = "";
  await writeFile(path, JSON.stringify(config, null, 2));
  const run = await tasks(dir, ["--direct"], [{ title: "Maria sends the plan", status: "waiting_on", owner: "Maria", owner_person: MARIA }, { title: "Ana sends the quote", status: "waiting_on", owner: "Ana" }]);
  assert.equal(run.code, 0, run.stdout);
  for (const item of run.json.data.items) { assert.deepEqual(Object.keys(item.properties).filter((name) => name === "People" || name === ""), []); assert.deepEqual(item.pending_relations, []); }
  assert.deepEqual(run.json.warnings ?? [], []);
});

test("owner_person must name a person note in every mode, and on a question task needs waiting_on", async (context) => {
  for (const ownerType of ["relation", undefined]) {
    const dir = await peopleBrain(context, ownerType);
    const bad = async (owner_person: unknown, code: string) => {
      const run = await tasks(dir, ["--direct"], [{ title: "x", status: "waiting_on", owner: "Maria", owner_person }]);
      assert.equal(run.json.error?.code, code, run.stdout);
      assert.match(run.stdout, /\/items\/0\/owner_person/);
    };
    await bad("per-zzzzzzzz", "UNKNOWN_ID");
    await bad("prj-9x4t1b7e", "INPUT_INVALID");
    await bad(7, "INPUT_INVALID");
  }
  const dir = await peopleBrain(context, "relation");
  const question = await tasks(dir, ["--question", QUESTION], [{ owner_person: MARIA }]);
  assert.equal(question.json.error?.code, "INPUT_INVALID", question.stdout);
  assert.match(question.stdout, /\/items\/0\/owner_person/);
  const waiting = await tasks(dir, ["--question", QUESTION], [{ status: "waiting_on", owner: "Maria", owner_person: MARIA }]);
  assert.equal(waiting.code, 0, waiting.stdout);
  assert.deepEqual(waiting.json.data.items[0].properties.People, { type: "relation", value: [MARIA_PAGE] });
});

test("owner_type person_name (or absent) keeps sending the name as before; owner_person is checked, not sent", async (context) => {
  const dir = await peopleBrain(context);
  const run = await tasks(dir, ["--direct"], [{ title: "Maria sends the plan", status: "waiting_on", owner: "Maria López", owner_person: MARIA }, { title: "Mine", owner: "Sam" }]);
  assert.equal(run.code, 0, run.stdout);
  assert.deepEqual(run.json.data.items[0].properties.People, { type: "person_name", value: "Maria López" });
  assert.deepEqual(run.json.data.items[0].pending_relations, []);
  assert.equal(run.json.data.items[1].properties.People, undefined);
  const meeting = await tasks(dir, ["--meeting", MEETING], [{ title: "Book the room", owner: "Maria" }]);
  assert.deepEqual(meeting.json.data.items[0].properties.People, { type: "person_name", value: "Maria" });
});
