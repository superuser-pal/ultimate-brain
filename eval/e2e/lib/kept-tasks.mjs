import { existsSync, readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const CASES = ["applied", "not-taken", "renamed"];
const TITLES = { applied: "Kept task: send the deck", "not-taken": "Kept task: book the venue", renamed: "Kept task: confirm the date" };
export const RENAMED = "Confirm the date, renamed by you";

const field = (text, name) => new RegExp(`^${name}: (.*)$`, "m").exec(text)?.[1] ?? null;
const bare = (id) => String(id ?? "").replace(/-/g, "").toLowerCase();
const text = (content) => [{ type: "text", text: { content } }];

function ok(result, what) {
  if (!result.json?.ok) throw new Error(`${what}: ${JSON.stringify(result.json?.error ?? result.stderr?.slice(-300) ?? "no reply")}`);
  return result.json.data;
}

function meetings(brain) {
  const folder = join(brain, "knowledge", "meetings");
  if (!existsSync(folder)) return [];
  return readdirSync(folder).filter((name) => name.endsWith(".md") && statSync(join(folder, name)).isFile()).sort().map((name) => readFileSync(join(folder, name), "utf8"))
    .filter((note) => field(note, "type") === "meeting" && field(note, "notion") && !/^restricted:/m.test(note) && !/^reach: local/m.test(note))
    .map((note) => ({ id: field(note, "id"), page: field(note, "notion") }));
}

function notionProperties(rendered, title) {
  const out = {};
  for (const [name, property] of Object.entries(rendered)) {
    const value = property.type === "title" && title !== undefined ? title : property.value;
    if (property.type === "title" || property.type === "rich_text") out[name] = { [property.type]: text(String(value)) };
    else if (property.type === "select" || property.type === "status") out[name] = { [property.type]: value ? { name: String(value) } : null };
    else if (property.type === "relation") out[name] = { relation: (value ?? []).map((id) => ({ id })) };
    else if (property.type === "date") out[name] = { date: value ?? null };
  }
  return out;
}

export async function prepareKept({ brain, cli, guard }) {
  const stamp = new Date().toISOString().slice(0, 16);
  const meeting = meetings(brain).find((candidate) => {
    const rendered = ok(cli(["sync", "tasks", "--meeting", candidate.id, "--input", "-"], JSON.stringify({ items: [{ title: "probe" }] })), "brain sync tasks");
    return rendered.items[0].pending_relations.length === 0;
  });
  if (meeting === undefined) throw new Error("the reference brain has no published meeting whose task links are all in Notion");
  const titles = Object.fromEntries(CASES.map((name) => [name, `${TITLES[name]} (${stamp})`]));
  ok(cli(["sync", "tasks", "--meeting", meeting.id, "--input", "-", "--keep"], JSON.stringify({ items: CASES.map((name) => ({ title: titles[name] })) })), "brain sync tasks --keep");
  const started = ok(cli(["sync", "sends", "--start"]), "brain sync sends --start");
  if (started.started.length !== CASES.length) throw new Error(`brain sync sends --start gave out ${started.started.length} tasks, not ${CASES.length}: ${JSON.stringify(started.waiting)}`);
  const source = (await guard.call("GET", `/databases/${started.started[0].database_id}`, undefined, "the Tasks data source"))?.data_sources?.[0]?.id;
  if (!source) throw new Error("the Tasks database has no data source");
  const cases = [];
  for (const [at, name] of CASES.entries()) {
    const task = started.started[at];
    let page = null;
    if (name !== "not-taken") {
      const made = await guard.call("POST", "/pages", { parent: { type: "data_source_id", data_source_id: source }, properties: notionProperties(task.properties, name === "renamed" ? `${RENAMED} (${stamp})` : undefined) }, name === "applied" ? "a task the brain made, its answer lost" : "a task the brain made, its answer lost, then renamed by you");
      page = made?.id ?? null;
    }
    ok(cli(["sync", "sends", "--end", task.key, "--write", task.write, "--unknown"]), "brain sync sends --end --unknown");
    cases.push({ case: name, key: task.key, write: task.write, title: titles[name], page });
  }
  const records = join(brain, "_runs", "notion-writes.jsonl");
  const notTaken = cases.find((entry) => entry.case === "not-taken");
  const longAgo = new Date(Date.now() - 20 * 60_000).toISOString().replace(/\.\d+Z$/, "Z");
  writeFileSync(records, readFileSync(records, "utf8").split("\n").filter(Boolean).map((line) => {
    const entry = JSON.parse(line);
    return `${JSON.stringify(entry.write === notTaken.write && entry.event === "sending" ? { ...entry, at: longAgo } : entry)}\n`;
  }).join(""));
  return { meeting: meeting.id, renamed: `${RENAMED} (${stamp})`, cases };
}

export function keptChecks({ prep, rows, lines, meetingTasks, sends, program, agentWrites, check }) {
  const entry = (name) => prep.cases.find((candidate) => candidate.case === name);
  const settled = new Map(lines.filter((line) => line.event === "settled").map((line) => [line.write, line.outcome]));
  const tasks = rows.filter((row) => row.database === "Tasks" && row.props["Brain ID"] === prep.meeting);
  const titled = (title) => tasks.filter((row) => row.props.Name === title);
  const recorded = meetingTasks.map(bare);
  const applied = entry("applied"), notTaken = entry("not-taken"), renamed = entry("renamed");
  const outcome = (item) => settled.get(item.write) ?? "not settled";
  const madeAgain = titled(notTaken.title);
  return [
    check("each task with no answer was looked for before anything was sent", prep.cases.every((item) => settled.has(item.write)), prep.cases.map((item) => `${item.case}: ${outcome(item)}`).join(", ")),
    check("the task Notion made is recorded by its backlink and title, and never made again", outcome(applied) === "written" && titled(applied.title).length === 1 && recorded.includes(bare(applied.page)), `${outcome(applied)}; ${titled(applied.title).length} rows; ${recorded.includes(bare(applied.page)) ? "recorded" : "not recorded"}`),
    check("the task Notion didn't take is made once", outcome(notTaken) === "not-written" && madeAgain.length === 1 && recorded.includes(bare(madeAgain[0]?.page)), `${outcome(notTaken)}; ${madeAgain.length} rows`),
    check("the task you renamed is asked about, and nothing is made for it", outcome(renamed) === "unsure" && titled(renamed.title).length === 0 && titled(prep.renamed).length === 1 && !recorded.includes(bare(renamed.page)) && sends.some((item) => item.key === renamed.key && item.state === "unsure"), `${outcome(renamed)}; ${titled(renamed.title).length} rows made under its first title`),
    check("the program wrote through its own guard, the guard refused nothing, and nothing went through the agent's connection", (program?.refused ?? 0) === 0 && agentWrites === 0, `${program?.writes ?? 0} writes, ${program?.refused ?? 0} refused, ${agentWrites} through the agent's connection`),
  ];
}
