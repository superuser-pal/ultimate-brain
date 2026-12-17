import { mkdirSync, readdirSync, readFileSync, utimesSync, writeFileSync } from "node:fs";
import { join } from "node:path";

import { pulledRows } from "../../e2e/lib/pull.mjs";
import { expectedReads, readMeasure } from "./measure.mjs";
import { Interrupted, journalAt, publish, readSpace, records, resume, timedCall } from "./program.mjs";

const bare = (id) => String(id ?? "").replace(/-/g, "").toLowerCase();
const plainOf = (p) => (p?.[p?.type] ?? []).map?.((t) => t.plain_text).join("") || p?.select?.name || null;

export const STOP_AFTER = 10;

function databasesOf(brainJson) {
  return { ...brainJson.notion.databases, ...(brainJson.notion.tasks?.database ? { tasks: brainJson.notion.tasks.database } : {}) };
}

function filtersOf(brainJson) {
    return { inbox: { property: "Brain ID", rich_text: { is_not_empty: true } } };
}

export async function programPull({ call, cli, brainJson, folder, seed = null, readAt = null, clock = () => performance.now() }) {
  const started = clock();
  const timed = timedCall(call, clock);
  const properties = cli(["sync", "properties"]).json?.data?.databases;
  if (!properties) throw new Error("brain sync properties gave no databases");
  const replies = join(folder, "notion");
  const read = await readSpace({ call: timed.call, databases: databasesOf(brainJson), properties, folder: replies, filters: filtersOf(brainJson), extra: { documents: ["Origin"] }, clock });
  const documents = [];
  for (const name of readdirSync(replies).filter((n) => n.startsWith("documents."))) {
    const reply = JSON.parse(readFileSync(join(replies, name), "utf8"));
    for (const r of reply.results) documents.push({ database: "Documents", page: bare(r.id), props: { "Brain ID": plainOf(r.properties["Brain ID"]), Origin: plainOf(r.properties.Origin) } });
  }
  const bodiesAt = clock();
  const rowsFile = await pulledRows({ cli, guard: { call: timed.call }, brainJson, databases: databasesOf(brainJson), rows: documents });
  const bodiesMs = Math.round(clock() - bodiesAt);
  writeFileSync(join(replies, "rows.json"), JSON.stringify(rowsFile));
  if (readAt) for (const name of readdirSync(replies)) utimesSync(join(replies, name), readAt, readAt);
  const snapshotFile = join(folder, "snapshot.json");
  const snap = cli(["sync", "snapshot", "--input", replies, "--output", snapshotFile]);
  if (!snap.json?.ok) throw new Error(`brain sync snapshot: ${snap.json?.error?.code ?? "no JSON"}: ${snap.json?.error?.message ?? ""}`);
  const planned = cli(["sync", "plan", "--input", snapshotFile]);
  if (!planned.json?.ok) throw new Error(`brain sync plan: ${planned.json?.error?.code ?? "no JSON"}`);
  const planFile = join(folder, "plan.json");
  writeFileSync(planFile, JSON.stringify(planned.json.data));
  const tracked = cli(["sync", "tracked"]).json?.data?.tracked ?? [];
  const measure = seed ? readMeasure({ want: expectedReads({ records: seed.records, map: seed.map, keys: Object.keys(properties), tracked, documentAsked: brainJson.notion.tasks?.properties?.document_asked || null }), got: new Set([...Object.keys(read.edited), ...rowsFile.rows.filter((r) => r.database === "tasks" && !r.unreadable).map((r) => bare(r.page_id))]) }) : null;
  return {
    ms: Math.round(clock() - started), bodies_ms: bodiesMs, read, rows_file: rowsFile.rows.length, plan: planned.json.data, planFile,
    spent: timed.spent, measure, duplicates: read.duplicates,
  };
}

export async function programPublish({ call, cli, brainJson, folder, now, seed = null, readAt = null, stopAfter = STOP_AFTER, yourEdit = null, clock = () => performance.now() }) {
  mkdirSync(folder, { recursive: true });
  const pull = await programPull({ call, cli, brainJson, folder: join(folder, "pull"), seed, readAt, clock });
  const render = cli(["sync", "render", "--changed", "--plan", pull.planFile]);
  if (!render.json?.data) throw new Error(`brain sync render: ${render.json?.error?.code ?? "no JSON"}: ${render.json?.error?.message ?? ""}`);
  const items = render.json.data.items;
  writeFileSync(join(folder, "render.json"), JSON.stringify(render.json.data));
  if (yourEdit) await yourEdit();
  const started = clock();
  const timed = timedCall(call, clock);
  const journal = journalAt(join(folder, "journal.jsonl"));
  let interrupted = null, first;
  try { first = await publish({ call: timed.call, items, edited: pull.read.edited, journal, stopAfter }); }
  catch (e) { if (!(e instanceof Interrupted)) throw e; interrupted = { after: e.after }; first = e.partial; }
  const resumed = interrupted ? await resume({ call: timed.call, journal, items }) : null;
  const rest = interrupted ? await publish({ call: timed.call, items, edited: pull.read.edited, journal }) : null;
  const recs = records({ journal, items, now });
  const recorded = recs.length ? cli(["sync", "record", "--input", "-"], JSON.stringify({ records: recs })) : null;
  const sum = (k) => (first?.[k]?.length ?? 0) + (rest?.[k]?.length ?? 0);
  return {
    pull, items: items.length, ms: Math.round(clock() - started), spent: timed.spent, interrupted, resumed,
    written: sum("written") + (resumed?.settled.length ?? 0) + (resumed?.resent.length ?? 0), created: sum("created") + (resumed?.created.length ?? 0), found: sum("found") + (resumed?.found.length ?? 0),
    conflicts: [...(first?.conflicts ?? []), ...(rest?.conflicts ?? []), ...(resumed?.conflicts ?? [])], mismatched: [...(first?.mismatched ?? []), ...(rest?.mismatched ?? [])],
    left: [...(first?.left ?? []), ...(rest?.left ?? [])], waiting: [...(first?.waiting ?? []), ...(rest?.waiting ?? [])], failed: [...(first?.failed ?? []), ...(rest?.failed ?? [])],
    sent: (first?.sent ?? 0) + (rest?.sent ?? 0) + (resumed?.resent.length ?? 0) + (resumed?.created.length ?? 0),
    records: recs.length, recorded: recorded ? recorded.json?.ok === true : null, journal,
  };
}
