import { appendFileSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

import { choosePeople } from "./program-publish.mjs";

export const UNCERTAIN_DIR = join("_runs", "uncertain");
export const UNCERTAIN_RENDER = `${UNCERTAIN_DIR}/render.json`;
export const YOUR_EDIT_IN_BETWEEN = "Changed in Notion by you while the brain's write had no answer.";
const CASES = ["applied", "not-taken", "edited"];

const bare = (id) => String(id ?? "").replace(/-/g, "").toLowerCase();

function ok(result, what) {
  if (!result.json?.ok) throw new Error(`${what}: ${JSON.stringify(result.json?.error ?? result.stderr?.slice(-300) ?? "no reply")}`);
  return result.json.data;
}

const summary = (content) => ({ properties: { Summary: { rich_text: [{ type: "text", text: { content } }] } } });

export async function prepareUncertain({ brain, cli, guard, git, serve }) {
  const chosen = choosePeople(brain);
  if (chosen.length < CASES.length) throw new Error(`the reference brain has ${chosen.length} published people to change, not ${CASES.length}`);
  for (const person of chosen) writeFileSync(person.path, readFileSync(person.path, "utf8").replace(/^summary: .*$/m, `summary: ${JSON.stringify(person.to)}`));
  for (const args of [["index"], ["views"]]) cli(args);
  git(["add", "-A"]);
  git(["commit", "-q", "-m", "eval: the brain's changes for an uncertain write (CC-592)"]);

  const folder = join(brain, UNCERTAIN_DIR);
  mkdirSync(folder, { recursive: true });
  const server = await serve();
  let render;
  try {
    const env = { UB_TEST_NOTION_API: server.base };
    const snapshot = join(folder, "snapshot.json");
    ok(cli(["sync", "pull", "--output", snapshot], undefined, env), "brain sync pull");
    const plan = join(folder, "plan.json");
    writeFileSync(plan, `${JSON.stringify(ok(cli(["sync", "plan", "--input", snapshot]), "brain sync plan"), null, 2)}\n`);
    ok(cli(["sync", "apply", "--input", plan]), "brain sync apply");
    render = ok(cli(["sync", "render", "--changed", "--plan", plan]), "brain sync render");
    writeFileSync(join(brain, UNCERTAIN_RENDER), `${JSON.stringify(render, null, 2)}\n`);
    git(["add", "-A"]);
    git(["commit", "-q", "--allow-empty", "-m", "eval: the pull, plan and render before an uncertain write (CC-592)"]);
  } finally {
    await server.close();
  }

  const database = JSON.parse(readFileSync(join(brain, "brain.json"), "utf8")).notion.databases.people;
  const people = chosen.slice(0, CASES.length).map((person, at) => ({ case: CASES[at], id: person.id, page: person.page, from: person.from, to: person.to, write: `w-cc592${String(at).padStart(11, "0")}` }));
  const sentAt = new Date(Date.now() - 20 * 60_000).toISOString().replace(/\.\d+Z$/, "Z");
  for (const person of people) {
    if (person.case === "applied") await guard.call("PATCH", `/pages/${person.page}`, summary(person.to), "the brain's write that Notion applied, its answer lost");
    if (person.case === "edited") await guard.call("PATCH", `/pages/${person.page}`, summary(YOUR_EDIT_IN_BETWEEN), "your edit while the brain's write had no answer");
  }
  mkdirSync(join(brain, "_runs"), { recursive: true });
  appendFileSync(join(brain, "_runs", "notion-writes.jsonl"), people.flatMap((person) => [
    { v: 1, write: person.write, event: "sending", at: sentAt, note: person.id, database: "people", database_id: database, page_id: person.page, action: "update", rendered_at: render.rendered_at, snapshot: render.snapshot, fields: { Summary: { before: person.from, sent: person.to } }, published: { Summary: person.to } },
    { v: 1, write: person.write, event: "unknown", at: sentAt, page_id: person.page, status: null },
  ]).map((line) => `${JSON.stringify(line)}\n`).join(""));
  return { people, items: render.items.length };
}

export function uncertainChecks({ prep, rows, lines, published, program, agentWrites, check }) {
  const person = (name) => prep.people.find((entry) => entry.case === name);
  const rowOf = (page) => rows.find((row) => row.page === bare(page));
  const settled = new Map(lines.filter((line) => line.event === "settled").map((line) => [line.write, line]));
  const sends = (id) => lines.filter((line) => line.event === "sending" && line.note === id).length;
  const applied = person("applied"), notTaken = person("not-taken"), edited = person("edited");
  const outcome = (entry) => settled.get(entry.write)?.outcome ?? "not settled";
  return [
    check("each write with no answer was read back before anything was sent, and settled by what Notion held", prep.people.every((entry) => settled.has(entry.write)), prep.people.map((entry) => `${entry.case}: ${outcome(entry)}`).join(", ")),
    check("the write Notion applied is recorded as written and never sent again", outcome(applied) === "written" && sends(applied.id) === 1 && published(applied.id).includes(applied.to), `${outcome(applied)}; ${sends(applied.id) - 1} sent again; ${published(applied.id).includes(applied.to) ? "recorded" : "not recorded"}`),
    check("the write Notion didn't take is sent again and written", outcome(notTaken) === "not-written" && rowOf(notTaken.page)?.props.Summary === notTaken.to && published(notTaken.id).includes(notTaken.to), `${outcome(notTaken)}; Notion holds ${JSON.stringify(rowOf(notTaken.page)?.props.Summary ?? null)}`),
    check("your edit made while the write had no answer is kept, named and never overwritten", outcome(edited) === "edited" && rowOf(edited.page)?.props.Summary === YOUR_EDIT_IN_BETWEEN && sends(edited.id) === 1 && !published(edited.id).includes(edited.to), `${outcome(edited)}; Notion holds ${JSON.stringify(rowOf(edited.page)?.props.Summary ?? null)}; ${sends(edited.id) - 1} sent again`),
    check("the program wrote through its own guard, the guard refused nothing, and nothing went through the agent's connection", (program?.refused ?? 0) === 0 && agentWrites === 0, `${program?.writes ?? 0} writes, ${program?.refused ?? 0} refused, ${agentWrites} through the agent's connection`),
  ];
}
