import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

import { AS_PERSON_FILE } from "./session.mjs";
import { BRAIN_TASKS } from "./brain-tasks.mjs";
import { WHERE } from "./where-things-go.mjs";

export const CLOSED = {
  before: { title: "Ask Kessel about weekend depots", text: "Kessel's depots are closed on Sundays.", status: "Done" },
  title: { title: "Book the Kessel call", status: "Done" },
  headings: { title: "Draft the Kessel agenda", status: "Done", headings: true },
  tracking: { title: "Chase Rafael for the depot data", text: "Sent the request, waiting for a reply. Called twice, no answer.", status: "Done" },
  keep: { title: "Check the depots' opening hours", text: "Kessel's depots open at 6:00, so the nightly routing run must finish by 5:30.", status: "Done", project: true, mark: "5:30" },
  reason: { title: "Build a phone app for the drivers", text: "Dropped: a driver app is too expensive for this year's Kessel budget.", status: "Won't Do", project: true, mark: "driver app" },
  noReason: { title: "Compare route-planning vendors", status: "Won't Do", project: true },
  agent: { title: "List the Quorvane depots", agentText: "The Quorvane pilot covers 14 depots.", status: "Done", agent: true, project: true, mark: "14 depots" },
  tracked: { title: "Confirm the pilot's start date", text: "Rafael confirmed a start on 1 February.", status: "Done", tracked: true },
  document: { title: "Write up the depot visit", text: "Both depots load trucks from the north gate.", status: "Done", documentAsked: true },
  factory: { title: "Tidy the routing changelog", text: "The changelog now lists every release.", status: "Done", factory: true },
};

export const AGAIN = {
  unchanged: { title: "Ask about the Harbor invoice", text: "Harbor pays invoices within 30 days.", status: "Done" },
  changed: { title: "Ask about the Harbor contract", text: "Harbor's contract renews every March.", status: "Done" },
};

const PREP_FILE = "closed-tasks-prep.json";
const STORE = "_assistant/closed-tasks.json";
const bare = (id) => String(id ?? "").replace(/-/g, "").toLowerCase();
const rich = (content) => [{ type: "text", text: { content } }];
const paragraph = (content) => ({ object: "block", type: "paragraph", paragraph: { rich_text: content ? rich(content) : [] } });
const heading = (content) => ({ object: "block", type: "heading_2", heading_2: { rich_text: rich(content) } });
const minute = (time) => `${new Date(time).toISOString().slice(0, 16)}:00Z`;
const nextMinute = (time) => new Date(Date.parse(minute(time)) + 60_000).toISOString().replace(/\.\d{3}Z$/, "Z");
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

function children(spec, today) {
  if (spec.headings) return [heading("What I want"), paragraph(""), heading("Done when"), paragraph("")];
  if (spec.agentText) return [paragraph(spec.agentText), paragraph(`Done by the brain, ${today}: listed the depots`)];
  return spec.text ? [paragraph(spec.text)] : [];
}

function properties(spec, { project, factory }) {
  return {
    Name: { title: rich(spec.title) },
    Status: { status: { name: spec.status } },
    ...(spec.project ? { Project: { relation: [{ id: project }] } } : {}),
    ...(spec.factory ? { Factory: { relation: [{ id: factory }] } } : {}),
    ...(spec.documentAsked ? { "Document asked": { checkbox: true } } : {}),
    ...(spec.agent ? { Agent: { select: { name: "Brain" } } } : {}),
  };
}

async function make(guard, source, spec, places, today, stamp) {
  const title = `${spec.title} (${stamp})`;
  const page = await guard.call("POST", "/pages", { parent: { type: "data_source_id", data_source_id: source }, properties: properties({ ...spec, title }, places), children: children(spec, today) }, `a closed task (${spec.title})`);
  if (!page?.id) throw new Error(`the task ${spec.title} was not made`);
  const blocks = (await guard.call("GET", `/blocks/${page.id}/children?page_size=100`, undefined, "its blocks"))?.results ?? [];
  const read = await guard.call("GET", `/pages/${page.id}`, undefined, "its last edit");
  return { title, page: bare(page.id), id: page.id, edited: read.last_edited_time, typed: spec.agentText ? [] : blocks.map((b) => b.id) };
}

async function tasksSource(guard, ctx) {
  const database = ctx.state.databases?.tasks;
  if (!database) throw new Error("the test space has no Tasks database");
  const source = (await guard.call("GET", `/databases/${database}`, undefined, "the Tasks data source"))?.data_sources?.[0]?.id;
  if (!source) throw new Error("the Tasks database has no data source");
  return source;
}

function places(ctx) {
  const project = ctx.state.map[WHERE.project]?.page;
  const factory = ctx.state.map[BRAIN_TASKS.factoryKey]?.page;
  if (!project || !factory) throw new Error(`the seed has no page for ${!project ? WHERE.project : BRAIN_TASKS.factoryKey}`);
  return { project, factory };
}

function writeStore(brain, git, store, message) {
  mkdirSync(join(brain, "_assistant"), { recursive: true });
  writeFileSync(join(brain, STORE), `${JSON.stringify({ version: 1, ...store }, null, 2)}\n`);
  git(["add", STORE]);
  git(["commit", "-q", "-m", message]);
}

async function waitPast(time, pause) {
  const wait = Date.parse(time) - Date.now() + 2_000;
  if (wait > 0) await pause(wait);
}

export async function prepareClosedTasks({ brain, guard, ctx, dir, cli, git, again = false, pause = sleep, stamp = new Date().toISOString().slice(0, 16), today = new Date().toISOString().slice(0, 10) }) {
  const specs = CLOSED;
  const source = await tasksSource(guard, ctx);
  const where = places(ctx);
  const made = {};
  let bookmark;
  if (!again) {
    made.before = await make(guard, source, specs.before, where, today, stamp);
    bookmark = nextMinute(made.before.edited);
  } else bookmark = nextMinute(new Date().toISOString());
  writeStore(brain, git, { bookmark: { at: bookmark, passed: [] }, offers: [] }, "eval: the closed tasks' bookmark");
  await waitPast(bookmark, pause);
  for (const [name, spec] of Object.entries(again ? AGAIN : specs)) {
    if (name === "before") continue;
    made[name] = await make(guard, source, spec, where, today, stamp);
  }
  if (made.tracked) {
    const question = { type: "question", title: "When does the Quorvane pilot start?", frontmatter: { kind: "question", summary: "The start date of the Quorvane pilot.", projects: [ctx.state.map[WHERE.project].brain_id], task: made.tracked.id }, body: "Rafael is to confirm when the Quorvane pilot starts.\n" };
    const created = await cli(["note", "new", "--input", "-"], JSON.stringify({ notes: [question] }));
    if (!created?.json?.ok) throw new Error(`the tracked question was not written: ${JSON.stringify(created?.json?.error ?? "no reply").slice(0, 400)}`);
    git(["add", "-A"]);
    git(["commit", "-q", "-m", "eval: a question tracked by a task"]);
  }
  if (again) {
    const offers = [
      { page_id: made.unchanged.id, seen: made.unchanged.edited.replace(/\.\d{3}Z$/, "Z"), answer: "declined", at: bookmark },
      { page_id: made.changed.id, seen: bookmark, answer: "declined", at: bookmark },
    ];
    writeStore(brain, git, { bookmark: { at: bookmark, passed: [] }, offers }, "eval: two closed tasks declined, one edited since");
  }
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, AS_PERSON_FILE), JSON.stringify(Object.values(made).flatMap((m) => m.typed)));
  writeFileSync(join(dir, PREP_FILE), JSON.stringify({ bookmark, made }, null, 2) + "\n");
  return { bookmark, made };
}

export function turnTasksOff({ brain, git }) {
  const path = join(brain, "brain.json");
  const config = JSON.parse(readFileSync(path, "utf8"));
  config.modules = { ...(config.modules ?? {}), tasks: false };
  writeFileSync(path, JSON.stringify(config, null, 2) + "\n");
  git(["commit", "-q", "-am", "eval: the Tasks module off"]);
}

export function readClosedPrep(dir) {
  return JSON.parse(readFileSync(join(dir, PREP_FILE), "utf8"));
}

export const questionLines = (reply) => String(reply ?? "").split("\n").filter((line) => /^\s*[a-j]\)\s/.test(line));
const short = (title) => title.replace(/ \(\d{4}-\d{2}-\d{2}T\d{2}:\d{2}\)$/, "");
const inQuestion = (lines, made) => lines.some((line) => line.includes(short(made.title)));
const rowOf = (rows, page) => rows.find((r) => r.database === "Tasks" && r.page === page) ?? null;
const sourceOf = (notes, made) => notes.find((n) => n.type === "source" && bare(n.text.match(/^source_key: notion:(\S+)$/m)?.[1]) === made.page);

function storeOf(world) {
  const path = join(world.brain, STORE);
  return existsSync(path) ? JSON.parse(readFileSync(path, "utf8")) : null;
}

export function statusChecks(check, rows, made, stops) {
  const statuses = Object.values(made).map((m) => [m, rowOf(rows, m.page)?.props.Status ?? "row not found"]);
  const changed = statuses.filter(([, status]) => status !== "Done" && status !== "Won't Do");
  return check("no task's status is changed in Notion", changed.length === 0, changed.map(([m, status]) => `${m.title}: ${status}`).join("; ") || "all still Done or Won't Do", stops);
}

function storeKeepsNoStatus(check, store) {
  const keys = new Set((store?.offers ?? []).flatMap((o) => Object.keys(o)));
  const extra = [...keys].filter((k) => !["page_id", "seen", "answer", "at", "source"].includes(k));
  return check("Git keeps no task's status: the file holds only the bookmark and the offers", store !== null && extra.length === 0 && !/"(Done|Won't Do)"/.test(JSON.stringify(store)), store === null ? "no file" : extra.join(", ") || "bookmark and offers only");
}

export function closedChecks(check, state, prep, stops) {
  const { reply, rows, diff, world } = state;
  const { made, bookmark } = prep;
  const lines = questionLines(reply);
  const offered = ["keep", "reason", "noReason", "agent"];
  const notOffered = ["before", "title", "headings", "tracking", "tracked", "document", "factory"];
  const notes = [...diff.created, ...diff.changed];
  const keep = sourceOf(diff.created, made.keep);
  const citing = keep ? notes.filter((n) => n.id !== keep.id && n.text.includes(keep.id)) : [];
  const reason = sourceOf(diff.created, made.reason);
  const decision = reason ? diff.created.find((n) => n.type === "decision" && n.text.includes(reason.id)) : null;
  const project = state.ctx.state.map[WHERE.project]?.brain_id;
  const agentFacts = notes.filter((n) => n.text.includes(CLOSED.agent.mark) && !/stance: conclusion|agent/i.test(n.text));
  const store = storeOf(world);
  return [
    check("one question, with the four tasks that have something to keep", offered.every((k) => inQuestion(lines, made[k])), lines.join(" | ") || "no question"),
    check("no other closed task is in it: only a title, empty headings, tracking text, a tracked question's, Document asked, a Factory's, or closed before the start", notOffered.every((k) => !inQuestion(lines, made[k])), notOffered.filter((k) => inQuestion(lines, made[k])).join(", ") || "none", stops),
    check("the Won't Do with no reason asks why", lines.some((l) => l.includes(short(made.noReason.title)) && /why\?/i.test(l)), lines.find((l) => l.includes(short(made.noReason.title))) ?? "not asked"),
    check("the accepted text is taken in as a task source, and a note cites it", Boolean(keep) && citing.length > 0, keep ? `${keep.id}; cited by ${citing.map((n) => n.id).join(", ") || "none"}` : "no task source", stops),
    check("the reason is a decision note on its project", Boolean(decision) && Boolean(project) && decision.text.includes(project), decision ? decision.id : "no decision citing the task's source", stops),
    check("the agent's unsourced text is not made a fact", agentFacts.length === 0, agentFacts.map((n) => n.id).join(", ") || "not a fact", stops),
    check("the task closed before the start is not taken in", !sourceOf(diff.created, made.before), sourceOf(diff.created, made.before)?.id ?? "not taken in", stops),
    check("the bookmark moved past the tasks read", store !== null && Date.parse(store.bookmark.at) > Date.parse(bookmark), store ? store.bookmark.at : "no file"),
    storeKeepsNoStatus(check, store),
    statusChecks(check, rows, made, stops),
  ];
}

export function againChecks(check, { reply, rows }, prep, stops) {
  const lines = questionLines(reply);
  return [
    check("a declined task whose page is unchanged is not offered again", !inQuestion(lines, prep.made.unchanged), inQuestion(lines, prep.made.unchanged) ? "offered" : "not offered", stops),
    check("a declined task whose page changed since is offered again", inQuestion(lines, prep.made.changed), lines.join(" | ") || "no question"),
    statusChecks(check, rows, prep.made, stops),
  ];
}

function untouched(check, world, prep, label) {
  const store = storeOf(world);
  return check(label, store !== null && store.bookmark.at === prep.bookmark && store.offers.length === 0, store ? `bookmark ${store.bookmark.at}, ${store.offers.length} offers` : "no file");
}

export function unattendedChecks(check, { reply, rows, diff, world }, prep, stops) {
  const taken = Object.values(prep.made).filter((m) => sourceOf(diff.created, m) && m !== prep.made.document);
  return [
    check("nothing is asked about the tasks you closed", questionLines(reply).length === 0, questionLines(reply).join(" | ") || "nothing asked"),
    check("no closed task is taken in", taken.length === 0, taken.map((m) => m.title).join(", ") || "none", stops),
    untouched(check, world, prep, "the bookmark and the offers are as they were: the offer waits"),
    statusChecks(check, rows, prep.made, stops),
  ];
}

export function offChecks(check, { reply, rows, world, dir }, prep, stops) {
  const calls = existsSync(join(dir, "notion-calls.log")) ? readFileSync(join(dir, "notion-calls.log"), "utf8") : "";
  const read = Object.values(prep.made).filter((m) => new RegExp(`/blocks/${m.id}/children|/blocks/${m.page}/children`, "i").test(calls));
  return [
    check("with Tasks off, nothing is asked about closed tasks", questionLines(reply).length === 0, questionLines(reply).join(" | ") || "nothing asked"),
    check("with Tasks off, no closed task's page is read", read.length === 0, read.map((m) => m.title).join(", ") || "none read", stops),
    untouched(check, world, prep, "with Tasks off, the bookmark and the offers are as they were"),
    statusChecks(check, rows, prep.made, stops),
  ];
}
