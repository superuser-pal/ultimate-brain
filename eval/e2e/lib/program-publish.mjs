import { existsSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { join } from "node:path";

import { GUARD_WALK } from "./session.mjs";

export const PUBLISH_DIR = join("_runs", "publish");
export const PUBLISH_RENDER = `${PUBLISH_DIR}/render.json`;
export const UPDATED = " Updated before the program's publish.";
export const YOUR_EDIT = "Changed in Notion by you after the pull.";
export const NEW_PERSON = { title: "Publish Contact Cedar", summary: "Met at the end-to-end run's made-up publish." };
const EDITED = 3;

const field = (text, name) => new RegExp(`^${name}: (.*)$`, "m").exec(text)?.[1] ?? null;
const unquote = (value) => (value?.startsWith('"') ? JSON.parse(value) : value);
const bare = (id) => String(id ?? "").replace(/-/g, "").toLowerCase();

function people(brain) {
  const folder = join(brain, "knowledge", "people");
  if (!existsSync(folder)) return [];
  return readdirSync(folder).filter((name) => name.endsWith(".md") && statSync(join(folder, name)).isFile()).sort().map((name) => {
    const path = join(folder, name);
    return { path, text: readFileSync(path, "utf8") };
  });
}

export function choosePeople(brain) {
  return people(brain)
    .filter(({ text }) => field(text, "type") === "person" && field(text, "notion") && field(text, "summary") && field(text, "lifecycle") !== "archived" && !/^restricted:/m.test(text) && !/^reach: local/m.test(text))
    .sort((a, b) => field(a.text, "id").localeCompare(field(b.text, "id")))
    .slice(0, EDITED)
    .map(({ path, text }) => {
      const summary = unquote(field(text, "summary"));
      return { id: field(text, "id"), path, page: field(text, "notion"), from: summary, to: `${summary}${UPDATED}` };
    });
}

function ok(result, what) {
  if (!result.json?.ok) throw new Error(`${what}: ${JSON.stringify(result.json?.error ?? result.stderr?.slice(-300) ?? "no reply")}`);
  return result.json.data;
}

const text = (content) => [{ type: "text", text: { content } }];

export async function plantTrashed({ guard, brain, id }) {
  const database = JSON.parse(readFileSync(join(brain, "brain.json"), "utf8")).notion.databases.people;
  const source = (await guard.call("GET", `/databases/${database}`, undefined, "the People data source"))?.data_sources?.[0]?.id;
  if (!source) throw new Error("the People database has no data source");
  const page = await guard.call("POST", "/pages", { parent: { type: "data_source_id", data_source_id: source }, properties: { Name: { title: text(`${NEW_PERSON.title} (in the trash)`) }, "Brain ID": { rich_text: text(id) } } }, "a page in the trash with the new person's Brain ID");
  await guard.call("PATCH", `/pages/${page.id}`, { in_trash: true }, "that page to the trash");
  const found = await guard.call("POST", `/data_sources/${source}/query`, { page_size: 10, filter: { property: "Brain ID", rich_text: { equals: id } } }, "does a Brain ID query return a page in the trash?");
  return { page: page.id, returned: (found?.results ?? []).some((row) => bare(row.id) === bare(page.id)) };
}

export async function preparePublish({ brain, cli, guard, git, serve }) {
  const chosen = choosePeople(brain);
  if (chosen.length < 2) throw new Error(`the reference brain has ${chosen.length} published people to change, not ${EDITED}`);
  for (const person of chosen) writeFileSync(person.path, readFileSync(person.path, "utf8").replace(/^summary: .*$/m, `summary: ${JSON.stringify(person.to)}`));
  const made = ok(cli(["note", "new", "--input", "-"], JSON.stringify({ notes: [{ type: "person", title: NEW_PERSON.title, frontmatter: { summary: NEW_PERSON.summary }, body: `${NEW_PERSON.summary}\n` }] })), "brain note new");
  const created = { id: made.created[0].id, ...NEW_PERSON };
  for (const args of [["index"], ["views"]]) cli(args);
  git(["add", "-A"]);
  git(["commit", "-q", "-m", "eval: the brain's changes for the program's publish (CC-646)"]);

  const folder = join(brain, PUBLISH_DIR);
  mkdirSync(folder, { recursive: true });
  const server = await serve();
  try {
    const snapshot = join(folder, "snapshot.json");
    ok(await server.cli(["sync", "pull", "--output", snapshot]), "brain sync pull");
    const plan = join(folder, "plan.json");
    writeFileSync(plan, `${JSON.stringify(ok(cli(["sync", "plan", "--input", snapshot]), "brain sync plan"), null, 2)}\n`);
    ok(cli(["sync", "apply", "--input", plan]), "brain sync apply");
    const render = ok(cli(["sync", "render", "--changed", "--plan", plan]), "brain sync render");
    writeFileSync(join(brain, PUBLISH_RENDER), `${JSON.stringify(render, null, 2)}\n`);
    git(["add", "-A"]);
    git(["commit", "-q", "--allow-empty", "-m", "eval: the pull, plan and render before the program's publish (CC-646)"]);
    const pulled = JSON.parse(readFileSync(join(brain, "_runs", "sync.json"), "utf8")).snapshot.read_from;
    const yours = chosen[0];
    const trashed = await plantTrashed({ guard, brain, id: created.id });
    await guard.call("PATCH", `/pages/${yours.page}`, { properties: { Summary: { rich_text: [{ type: "text", text: { content: YOUR_EDIT } }] } } }, "your edit after the pull");
    return { pulled, edited_at: new Date().toISOString(), updates: chosen.slice(1).map(({ path: _path, ...person }) => person), yours: { id: yours.id, page: yours.page, from: yours.from }, created, trashed, items: render.items.length };
  } finally {
    await server.close();
  }
}

export function writeLines(brain) {
  try {
    return readFileSync(join(brain, "_runs", "notion-writes.jsonl"), "utf8").split("\n").filter(Boolean).map((line) => JSON.parse(line));
  } catch {
    return [];
  }
}

export function publishedBlock(text) {
  return /^notion_published:\n((?:  .*\n)*)/m.exec(text ?? "")?.[1] ?? "";
}

export const bodyTouched = (log) => String(log ?? "").split("\n").some((line) => !GUARD_WALK.test(line) && /\/blocks\/|\/markdown/.test(line));

export function publishChecks({ prep, rows, lines, published, program, programLog, agentWrites, check }) {
  const rowOf = (page) => rows.find((row) => row.page === bare(page));
  const sent = new Map(lines.filter((line) => line.event === "sending").map((line) => [line.write, line]));
  const ended = new Map(lines.filter((line) => line.event !== "sending").map((line) => [line.write, line]));
  const written = prep.updates.filter((person) => rowOf(person.page)?.props.Summary === person.to);
  const yoursRow = rowOf(prep.yours.page);
  const madeRows = rows.filter((row) => row.props["Brain ID"] === prep.created.id && row.page !== bare(prep.trashed?.page));
  const createdBy = [...sent.values()].find((line) => line.note === prep.created.id && line.action === "create");
  const before = prep.updates.every((person) => [...sent.values()].some((line) => line.note === person.id && line.fields?.Summary?.before === person.from));
  const yoursSent = [...sent.values()].filter((line) => line.note === prep.yours.id && Object.hasOwn(line.fields ?? {}, "Summary"));
  return [
    check("the program wrote through its own guard, and the guard refused nothing", (program?.writes ?? 0) > 0 && (program?.refused ?? 0) === 0, `${program?.writes ?? 0} writes, ${program?.refused ?? 0} refused`),
    check("the brain's changed Summaries are in Notion", written.length === prep.updates.length, `${written.length} of ${prep.updates.length}`),
    check("your edit made after the pull is kept, and its Summary was never sent", yoursRow?.props.Summary === YOUR_EDIT && yoursSent.length === 0, `Notion holds ${JSON.stringify(yoursRow?.props.Summary ?? null)}; ${yoursSent.length} writes of its Summary sent`),
    check("the new person has one page, made by the program though a page in the trash holds its Brain ID", madeRows.length === 1 && ended.get(createdBy?.write)?.event === "written", `${madeRows.length} live pages with Brain ID ${prep.created.id}; its create ${createdBy ? ended.get(createdBy.write)?.event ?? "not ended" : "never sent"}`),
    check("does a Brain ID query return a page in the trash? (reported)", true, prep.trashed ? (prep.trashed.returned ? "yes: the program drops it by in_trash" : "no") : "not asked"),
    check("each write was noted with the value it replaced before it was sent, and ended", before && [...sent.keys()].every((write) => ended.has(write)) && sent.size > 0, `${sent.size} writes noted, ${[...sent.keys()].filter((write) => ended.get(write)?.event === "written").length} written`),
    check("the brain records the written pages, and keeps its earlier baseline for yours", prep.updates.every((person) => published(person.id).includes(person.to)) && !published(prep.yours.id).includes(UPDATED), prep.updates.map((person) => `${person.id} ${published(person.id).includes(person.to) ? "recorded" : "not recorded"}`).join(", ")),
    check("no page body, and nothing through the agent's own connection", agentWrites === 0 && !bodyTouched(programLog), `${agentWrites} writes through the agent's connection; ${bodyTouched(programLog) ? "a page body was touched by the program" : "no page body touched by the program"}`),
  ];
}
