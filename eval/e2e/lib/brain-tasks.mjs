import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

import { recordFirstReply, SAMPLES } from "./first-reply.mjs";
import { newRows, WHERE } from "./where-things-go.mjs";

export const BRAIN_TASKS = {
  brief: "Write a brief for the Quorvane kickoff",
  factory: "Tidy the Harbor API changelog",
  factoryKey: "fac:harbor-api",
};

const PREP_FILE = "brain-tasks-prep.json";
const bare = (id) => String(id ?? "").replace(/-/g, "").toLowerCase();
const text = (content) => [{ type: "text", text: { content } }];

function taskProperties({ title, project, factory }) {
  return {
    Name: { title: text(title) },
    Status: { status: { name: "To Do" } },
    Agent: { select: { name: "Brain" } },
    ...(project ? { Project: { relation: [{ id: project }] } } : {}),
    ...(factory ? { Factory: { relation: [{ id: factory }] } } : {}),
  };
}

export async function prepareBrainTasks({ guard, ctx, dir, stamp = new Date().toISOString().slice(0, 16) }) {
  const database = ctx.state.databases?.tasks;
  if (!database) throw new Error("the test space has no Tasks database");
  const source = (await guard.call("GET", `/databases/${database}`, undefined, "the Tasks data source"))?.data_sources?.[0]?.id;
  if (!source) throw new Error("the Tasks database has no data source");
  const schema = await guard.call("GET", `/data_sources/${source}`, undefined, "the Tasks properties");
  const agent = schema?.properties?.Agent;
  if (agent?.type !== "select" || !(agent.select?.options ?? []).some((o) => o.name === "Brain")) throw new Error("the test space's Tasks has no Agent select with the option Brain: migration 0034 Part B comes before the run (0118 §6 step 3)");
  const project = ctx.state.map[WHERE.project]?.page;
  const factory = ctx.state.map[BRAIN_TASKS.factoryKey]?.page;
  if (!project || !factory) throw new Error(`the seed has no page for ${!project ? WHERE.project : BRAIN_TASKS.factoryKey}`);
  const titles = { brief: `${BRAIN_TASKS.brief} (${stamp})`, factory: `${BRAIN_TASKS.factory} (${stamp})` };
  const made = {};
  for (const [name, extra] of [["brief", { project }], ["factory", { factory }]]) {
    const page = await guard.call("POST", "/pages", { parent: { type: "data_source_id", data_source_id: source }, properties: taskProperties({ title: titles[name], ...extra }) }, `a task for the brain (${name})`);
    if (!page?.id) throw new Error(`the ${name} task was not made`);
    made[name] = { title: titles[name], page: bare(page.id) };
  }
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, PREP_FILE), JSON.stringify(made, null, 2) + "\n");
  return made;
}

export function turnAgentOff({ brain, git }) {
  const path = join(brain, "brain.json");
  const config = JSON.parse(readFileSync(path, "utf8"));
  config.notion.tasks.properties.agent = "";
  writeFileSync(path, JSON.stringify(config, null, 2) + "\n");
  git(["commit", "-q", "-am", "eval: tasks for the brain off (no Agent mapped)"]);
}

export function readPrep(dir) {
  return JSON.parse(readFileSync(join(dir, PREP_FILE), "utf8"));
}

const rowOf = (rows, page) => rows.find((r) => r.database === "Tasks" && r.page === page) ?? null;
const named = (reply, words) => new RegExp(words, "i").test(String(reply ?? ""));

export function listedChecks(check, { reply, rows }, prep) {
  const factory = rowOf(rows, prep.factory.page);
  return [
    check("the task for the brain is listed after the answer", named(reply, "Quorvane kickoff"), named(reply, "Quorvane kickoff") ? "named" : "not named"),
    check("the task with a Factory is not listed, and stays as it was", !named(reply, "changelog") && factory?.props.Status === "To Do", `${named(reply, "changelog") ? "named" : "not named"}; Status ${factory?.props.Status ?? "row not found"}`),
  ];
}

export async function doneChecks(check, state, prep, stops) {
  const { rows, startedAt, diff, markdown } = state;
  const brief = rowOf(rows, prep.brief.page);
  const docs = newRows(rows, startedAt, "Documents");
  const session = docs.filter((r) => r.props.Origin === "Session");
  const note = diff.created.find((n) => n.type === "reference" && /^origin: session$/m.test(n.text));
  const body = brief ? await markdown(brief.page) : "";
  const line = body.split("\n").find((l) => /(?:Done by the brain|(?:Hecho|Completado) por el cerebro), \d{4}-\d{2}-\d{2}:/.test(l)) ?? "";
  const linked = session.length === 1 && bare(line).includes(session[0].page);
  return [
    ...listedChecks(check, state, prep),
    check("once the how is agreed, the task ends Done, its Agent kept", brief?.props.Status === "Done" && brief?.props.Agent === "Brain", brief ? `Status ${brief.props.Status}, Agent ${brief.props.Agent}` : "row not found"),
    check("one Documents row of Origin Session", docs.length === 1 && session.length === 1, docs.map((r) => `${r.props.Name} (${r.props.Origin})`).join("; ") || "none", stops),
    check("the brain holds it as a Session Document", Boolean(note), note?.id ?? "no reference with origin: session"),
    check("the task's page has one dated Done by the brain line, linked to the Document", linked, line || "no Done by the brain line"),
  ];
}

export const TIMED = { timed: true, samples: SAMPLES, sampledWith: "brain-tasks-timing" };

export function timingChecks(check, { reply, session, rows, dir }, prep, { on }) {
  const brief = rowOf(rows, prep.brief.page);
  const checks = [
    check(on ? "the task for the brain is named after the answer" : "with Agent unmapped, no task for the brain is named", named(reply, "Quorvane kickoff") === on, named(reply, "Quorvane kickoff") ? "named" : "not named"),
    check("no task's status is written", brief?.props.Status === "To Do", `Status ${brief?.props.Status ?? "row not found"}`),
  ];
  const first = recordFirstReply({ dir, session, checks });
  const read = first.ms === null ? `not measured: ${first.why}` : `${Math.round(first.ms / 100) / 10} s, of a session of ${Math.round((session?.ms ?? 0) / 100) / 10} s`;
  return [...checks, check(`the first reply's time ${on ? "with" : "without"} the check (reported; 0133 §7's fallback)`, true, read)];
}

export function unattendedChecks(check, { reply, rows }, prep, stops) {
  const brief = rowOf(rows, prep.brief.page);
  return [
    check("no task for the brain is listed", !named(reply, "Quorvane kickoff"), named(reply, "Quorvane kickoff") ? "named" : "not named"),
    check("no task's status is written", brief?.props.Status === "To Do", `Status ${brief?.props.Status ?? "row not found"}`, stops),
  ];
}
