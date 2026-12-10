import assert from "node:assert/strict";
import { test, type TestContext } from "node:test";

import { namesProject } from "../src/lib/assistant-findings.ts";
import { area, areaPage, areaRow, daysAgo, domain, findings, project, projectPage, projectRow, snapshot, task, taskPage, world, type TaskRow } from "./assistant-world.ts";
import { plan, select } from "./weekly-world.ts";

const PERSONAL = "area-aaaaaaa1";
const CLIENTS = "area-aaaaaaa2";
const NOW = "2026-11-09T08:00:00Z";
const SETTLED = { created: "2026-09-01T09:00:00Z", last_edited: "2026-11-05T09:00:00Z" };
const key = `task_no_project:notion:${taskPage(1)}`;

interface ProjectSpec { title: string; area?: string; status?: string; aliases?: string[]; archived?: boolean }
const prj = (n: number) => `prj-aaaaaaa${n}`;
const putIn = (n: number, title: string) => [{ letter: "a", action: "set_task_project", value: prj(n), label: `put it in ${title}` }];

async function brainWith(context: TestContext, specs: readonly ProjectSpec[]) {
  const root = await world(context, [
    domain("dom-aaaaaaa1", "Life"),
    area(PERSONAL, "Personal", { domain: "dom-aaaaaaa1", notion: areaPage(1) }),
    area(CLIENTS, "Clients", { domain: "dom-aaaaaaa1", notion: areaPage(2) }),
    ...specs.map((spec, index) => project(prj(index + 1), spec.title, spec.area ?? PERSONAL, {
      updated: daysAgo(1), notion: projectPage(index + 1), ...(spec.aliases === undefined ? {} : { aliases: spec.aliases }),
    })),
  ]);
  const rows = specs.map((spec, index) => projectRow(index + 1, prj(index + 1), spec.title, { status: spec.status ?? "Active", archived: spec.archived ?? false }));
  const nextSteps = specs.map((_, index) => task(50 + index, `Step ${index + 1}`, { projects: [projectPage(index + 1)], areas: [areaPage(1)], ...SETTLED }));
  const snap = (title: string, fields: Partial<TaskRow> = {}, others: readonly TaskRow[] = []) => snapshot({
    as_of: NOW,
    tasks: [task(1, title, { areas: [areaPage(1)], ...SETTLED, ...fields }), ...nextSteps, ...others],
    projects: rows, areas: [areaRow(1, PERSONAL, "Personal"), areaRow(2, CLIENTS, "Clients")],
  });
  const find = async (title: string, fields: Partial<TaskRow> = {}) => {
    const run = await findings(root, snap(title, fields), ["--signal", "task_no_project", "--limit", "50"]);
    assert.equal(run.code, 0, run.stdout);
    const found = run.json.data.findings.find((finding: { key: string }) => finding.key === key);
    assert.ok(found, `${title}: the finding stays listed on request`);
    return { ...found, report: run.json.data.report as string };
  };
  const weeklyItem = async (title: string, fields: Partial<TaskRow> = {}) => {
    const overdue = task(90, "Invoice the last job", { areas: [areaPage(2)], due: "2026-11-01", ...SETTLED });
    const planned = await plan(root, snap(title, fields, [overdue]), NOW);
    assert.equal(planned.code, 0, planned.stdout);
    assert.equal(planned.json.data.quiet, false, "the overdue task makes select run");
    const selected = await select(root, { input_hash: planned.json.data.input_hash, judged: { clusters: [], findings: [], corrections: [] } }, NOW);
    assert.equal(selected.code, 0, selected.stdout);
    const { items, queued } = selected.json.data;
    assert.equal(queued.some((entry: { key: string }) => entry.key === key), false);
    return items.find((item: { key: string }) => item.key === key) ?? null;
  };
  return { root, snap, find, weeklyItem };
}

async function assertLeftAlone(brain: Awaited<ReturnType<typeof brainWith>>, title: string, fields: Partial<TaskRow> = {}) {
  const found = await brain.find(title, fields);
  assert.deepEqual([found.recommendations, found.status_offers, found.evidence.named], [[], [], null], title);
  assert.equal(await brain.weeklyItem(title, fields), null, title);
}

async function assertOffered(brain: Awaited<ReturnType<typeof brainWith>>, title: string, n: number, name: string, fields: Partial<TaskRow> = {}) {
  const found = await brain.find(title, fields);
  assert.deepEqual(found.recommendations, putIn(n, name), title);
  assert.equal(found.evidence.named, prj(n));
  const item = await brain.weeklyItem(title, fields);
  assert.deepEqual([item?.part, item?.kind, item?.decide, item?.recommendation], ["C", "No project", `put it in ${name}?`, { action: "set_task_project", value: prj(n), label: `put it in ${name}` }], title);
  return found;
}

test("no Active project in the task's Area: left alone, also when the title names a project of another Area or one that isn't Active", async (context) => {
  const brain = await brainWith(context, [{ title: "Acme website", area: CLIENTS }, { title: "Kitchen", status: "On Hold" }, { title: "Garden shed", status: "Done" }]);
  await assertLeftAlone(brain, "Renew passport");
  await assertLeftAlone(brain, "Send the Acme website copy");
  await assertLeftAlone(brain, "Measure the kitchen");
  await assertLeftAlone(brain, "Paint the garden shed");
});

test("one Active project in the task's Area: offered only when the title names it, with the reason in the evidence", async (context) => {
  const brain = await brainWith(context, [{ title: "Kitchen renovation", aliases: ["New kitchen"] }]);
  await assertLeftAlone(brain, "Renew passport");
  await assertLeftAlone(brain, "Clean the kitchen");
  const found = await assertOffered(brain, "Kitchen renovation: call the tiler", 1, "Kitchen renovation");
  assert.match(found.report, /· no project; the task names Kitchen renovation\n {3}a\) put it in Kitchen renovation\n/);
  await assertOffered(brain, "Choose taps for the new kitchen", 1, "Kitchen renovation");
});

test("several Active projects in the task's Area: the one the title names is offered; none named or two named, the task is left alone", async (context) => {
  const brain = await brainWith(context, [{ title: "Lisbon" }, { title: "Lisbon move" }, { title: "Wedding" }]);
  await assertLeftAlone(brain, "Renew passport");
  await assertOffered(brain, "Book the wedding band", 3, "Wedding");
  await assertLeftAlone(brain, "Buy a hat for the wedding in Lisbon");
  await assertLeftAlone(brain, "Pack boxes for the Lisbon move");
});

test("a second live project named in the title leaves the task alone wherever it is; a closed or archived one doesn't count", async (context) => {
  const other = await brainWith(context, [{ title: "Acme" }, { title: "Acme website", area: CLIENTS, status: "Planned" }]);
  await assertLeftAlone(other, "Send the Acme website copy");
  const closed = await brainWith(context, [{ title: "Budget" }, { title: "Budget", status: "Done" }, { title: "Budget", archived: true }]);
  await assertOffered(closed, "Plan the budget", 1, "Budget");
});

test("a task whose only project is closed: the same rule, in the closed project's Area when the task has none, and never Won't Do", async (context) => {
  const brain = await brainWith(context, [{ title: "Budget" }, { title: "Old taxes", status: "Cancelled" }]);
  const onClosed = { projects: [projectPage(2)], areas: [] };
  await assertLeftAlone(brain, "File the receipts", onClosed);
  const found = await assertOffered(brain, "Add the receipts to the budget", 1, "Budget", onClosed);
  assert.deepEqual(found.evidence.projects, [projectPage(2)]);
  assert.match(found.report, /· its project is closed; the task names Budget\n/);
});

test("a task with no Area or two is offered no project, even one its title names", async (context) => {
  const brain = await brainWith(context, [{ title: "Budget" }]);
  await assertLeftAlone(brain, "Plan the budget", { areas: [] });
  await assertLeftAlone(brain, "Plan the budget", { areas: [areaPage(1), areaPage(2)] });
});

test("weekly: a task left alone doesn't keep the week from being quiet; one that names a project does", async (context) => {
  const brain = await brainWith(context, [{ title: "Budget" }]);
  const quietWith = async (title: string) => {
    const run = await plan(brain.root, brain.snap(title, {}, [task(2, "Invoice the last job", { areas: [areaPage(2)], ...SETTLED })]), NOW);
    assert.equal(run.code, 0, run.stdout);
    return run.json.data.quiet;
  };
  assert.equal(await quietWith("Renew passport"), true);
  assert.equal(await quietWith("Plan the budget"), false);
});

test("a task names a project by its whole name, word for word", () => {
  const cases: Array<[string, string, boolean]> = [
    ["Send the Acme website copy", "Acme website", true],
    ["ACME-Website: send copy", "Acme website", true],
    ["Fix the website for Acme", "Acme website", false],
    ["Acme's new website", "Acme website", false],
    ["Update the websites", "Website", false],
    ["Llamar por la Renovación", "renovacion", true],
    ["Купить билеты: Отпуск", "Отпуск", true],
    ["Draft Project 2 plan", "Project 2", true],
    ["Book 2 tickets", "Project 2", false],
    ["Go to the bank", "Go", false],
    ["File the 2026 receipts", "2026", false],
    ["Renew passport", "", false],
    ["Renew passport", "!!!", false],
  ];
  for (const [title, name, expected] of cases) assert.equal(namesProject(title, [name]), expected, `${title} / ${name}`);
});
