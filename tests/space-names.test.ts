import assert from "node:assert/strict";
import { mkdtemp, readdir, readFile, realpath, rm, writeFile } from "node:fs/promises";
import { createServer, type IncomingMessage } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test, type TestContext } from "node:test";

import { runCli } from "../src/cli.ts";
import { readControls } from "../src/lib/intake-controls.ts";
import { checkNotionSpace } from "../src/lib/notion-check.ts";
import { notionWrite } from "../src/lib/notion-change.ts";
import { normalName, notionManifest } from "../src/lib/notion-manifest.ts";
import { readQueries, type NotionSend, type ReadTiming } from "../src/lib/notion-read.ts";
import { setInstalledProductRootForTests } from "../src/lib/skills.ts";
import { englishPage, englishRow, optionShown, planForSpace, planInEnglish, propertyName, renderForSpace, renderInEnglish, rowInEnglish, rowsInEnglish, sendInEnglish, spaceLanguage } from "../src/lib/space-names.ts";
import { buildSnapshot } from "../src/lib/sync-snapshot.ts";
import type { Workspace } from "../src/lib/workspace.ts";
import { fixtureCopy, testPackageRoot } from "./helpers.ts";

const NOW = "2026-12-10T09:00:00Z";
const EDITED = "2026-12-10T08:00:00.000Z";
const MARIA = "7a8b9c0d-1e2f-4a3b-8c4d-5e6f7a8b9c0d";
const ID = (n: number) => `a1000000-0000-4000-8000-${n.toString(16).padStart(12, "0")}`;
const PAGE = (n: number) => `b2000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const DB: Record<string, string> = { areas: ID(1), projects: ID(4), meetings: ID(5), people: ID(6), orgs: ID(7), inbox: ID(12) };

const SPANISH: Record<string, string> = {
  Name: "Nombre", Summary: "Resumen", "Brain ID": "ID del cerebro", "Last Synced": "Última sincronización", Lifecycle: "Ciclo de vida", Role: "Rol", Org: "Organización", Email: "Correo",
  Relationship: "Relación", Website: "Sitio web", Archived: "Archivado", "Brain Status": "Estado del cerebro", Kind: "Tipo", "Document asked": "Documento pedido", "Only keep": "Guardar solo", Date: "Fecha",
  Status: "Estado", Priority: "Prioridad", "Key Facts": "Datos clave", Projects: "Proyectos", Meetings: "Reuniones", Sources: "Fuentes",
};
const SPANISH_OPTIONS: Record<string, string> = { Draft: "Borrador", Reviewed: "Revisado", Disputed: "En duda", Client: "Cliente", Ready: "Listo", New: "Nuevo", Done: "Completado", Note: "Nota", Capture: "Captura", Active: "Activo", "On Hold": "En pausa", High: "Alta" };

type Json = Record<string, any>;
interface Table { schema: Json; pages: Json[] }
type Space = Record<string, Table>;

const rt = (value: string) => value === "" ? [] : [{ type: "text", text: { content: value }, plain_text: value }];
const column = (type: string, options?: string[]) => ({ id: "", type, [type]: options === undefined ? {} : { options: options.map((name) => ({ id: name, name })) } });
const select = (name: string | null) => ({ type: "select", select: name === null ? null : { name } });
const title = (value: string) => ({ type: "title", title: rt(value) });
const text = (value: string) => ({ type: "rich_text", rich_text: rt(value) });
const row = (database: string, id: string, properties: Json): Json => ({
  object: "page", id, created_time: EDITED, last_edited_time: EDITED, in_trash: false, archived: false,
  parent: { type: "data_source_id", data_source_id: `f${DB[database]!.slice(1)}`, database_id: DB[database]! }, properties,
});

function englishSpace(): Space {
  const base = { Name: column("title"), Summary: column("rich_text"), "Brain ID": column("rich_text"), "Last Synced": column("date") };
  const space: Space = {
    areas: { schema: { ...base, Archived: column("checkbox") }, pages: [] },
    projects: { schema: { ...base, Status: column("select", ["Active", "On Hold"]), Priority: column("select", ["High"]), "Key Facts": column("rich_text"), Archived: column("checkbox") }, pages: [] },
    people: { schema: { ...base, Lifecycle: column("select", ["Draft", "Reviewed", "Disputed"]), Role: column("rich_text"), Org: column("relation"), Email: column("email"), Projects: column("relation"), Meetings: column("relation"), Sources: column("relation") }, pages: [
      row("people", MARIA, { Name: title("Maria López"), Summary: text("Product lead at Acme."), Lifecycle: select("Disputed"), "Brain ID": text("per-3h8w2n6c"), Role: text("Head of Product"), Email: { type: "email", email: "maria@acme.example" } }),
      row("people", PAGE(1), { Name: title("Nina Novak"), Summary: text("Runs events."), Lifecycle: select("Draft"), "Brain ID": text(""), Role: text("Events lead"), Email: { type: "email", email: null } }),
    ] },
    orgs: { schema: { ...base, Relationship: column("select", ["Client"]), Website: column("url"), Archived: column("checkbox") }, pages: [
      row("orgs", PAGE(2), { Name: title("Globex"), Summary: text("A customer."), "Brain ID": text("org-0000zzzz"), Relationship: select("Client"), Website: { type: "url", url: null }, Archived: { type: "checkbox", checkbox: false } }),
    ] },
    inbox: { schema: { ...base, "Brain Status": column("select", ["New", "Ready", "Done"]), Kind: column("select", ["Note", "Capture"]), "Document asked": column("checkbox"), "Only keep": column("rich_text") }, pages: [
      row("inbox", PAGE(3), { Name: title("Budget idea"), "Brain ID": text(""), "Brain Status": select("Ready"), Kind: select("Note"), "Document asked": { type: "checkbox", checkbox: true }, "Only keep": text("the budget") }),
      row("inbox", PAGE(4), { Name: title("Example · A capture"), "Brain ID": text(""), "Brain Status": select("Ready"), Kind: select("Capture"), "Document asked": { type: "checkbox", checkbox: false }, "Only keep": text("") }),
    ] },
    meetings: { schema: { ...base, "Brain Status": column("select", ["New", "Ready", "Done"]), Date: column("date") }, pages: [
      row("meetings", PAGE(5), { Name: title("Kick-off"), "Brain Status": select("Ready"), Date: { type: "date", date: { start: "2026-12-09", end: null } } }),
    ] },
  };
  for (const table of Object.values(space)) Object.keys(table.schema).forEach((name, index) => {
    table.schema[name].id = `p${index}`;
    for (const page of table.pages) if (page.properties[name] !== undefined) page.properties[name].id = `p${index}`;
  });
  return space;
}

const flip = (names: Record<string, string>) => Object.fromEntries(Object.entries(names).map(([a, b]) => [b, a]));

function renamed(space: Space, names: Record<string, string>, options: Record<string, string>): Space {
  const choice = (property: Json): Json => property.type !== "select" ? property
    : { ...property, select: property.select === null ? null : property.select.options === undefined ? { ...property.select, name: options[property.select.name] ?? property.select.name } : { options: property.select.options.map((option: Json) => ({ ...option, id: options[option.name] ?? option.name, name: options[option.name] ?? option.name })) } };
  const all = (properties: Json) => Object.fromEntries(Object.entries(properties).map(([name, property]) => [names[name] ?? name, choice(property)]));
  return Object.fromEntries(Object.entries(space).map(([key, table]) => [key, { schema: all(table.schema), pages: table.pages.map((page) => ({ ...page, properties: all(page.properties) })) }]));
}

function spanishSpace(): Space {
  const space = renamed(englishSpace(), SPANISH, SPANISH_OPTIONS);
  space.inbox!.pages[1]!.properties.Nombre.title = rt("Ejemplo · Una captura");
  return space;
}

function matches(page: Json, filter: Json | undefined): boolean {
  if (filter === undefined) return true;
  if (filter.and) return filter.and.every((each: Json) => matches(page, each));
  if (filter.or) return filter.or.some((each: Json) => matches(page, each));
  if (filter.timestamp) return true;
  const property = page.properties[filter.property];
  const type = Object.keys(filter).find((key) => key !== "property")!;
  assert.ok(property !== undefined, `the space has no ${filter.property}`);
  const held = property[type];
  const plain = Array.isArray(held) ? held.map((part: Json) => part.plain_text ?? part.text?.content).join("") : held?.name ?? held;
  if ("is_not_empty" in filter[type]) return plain !== "" && plain !== null && plain !== undefined;
  return plain === filter[type].equals;
}

function handle(space: Space, method: string, url: string, body: any, made: { count: number }): { status: number; body: any } {
  const [path, query = ""] = url.split("?") as [string, string?];
  const [, kind, id, rest] = /^\/(databases|data_sources|pages)(?:\/([^/]+))?(\/query)?$/.exec(path)!;
  const key = (value: string) => Object.keys(DB).find((name) => DB[name]!.slice(1) === value.slice(1))!;
  if (kind === "databases") return { status: 200, body: { object: "database", id, data_sources: [{ id: `f${id!.slice(1)}` }] } };
  if (kind === "data_sources" && rest === undefined) return { status: 200, body: { object: "data_source", id, properties: space[key(id!)]!.schema } };
  if (kind === "data_sources") {
    const asked = new URLSearchParams(query).getAll("filter_properties");
    const results = space[key(id!)]!.pages.filter((page) => matches(page, body.filter)).map((page) => asked.length === 0 ? page : { ...page, properties: Object.fromEntries(Object.entries(page.properties as Json).filter(([, property]) => asked.includes(property.id))) });
    return { status: 200, body: { object: "list", results, has_more: false, next_cursor: null } };
  }
  const write = (page: Json, schema: Json): string | undefined => {
    for (const [name, given] of Object.entries(body.properties as Json)) {
      const held = schema[name];
      if (held === undefined) return name;
      if (held.type === "select" && given.select !== null && !held.select.options.some((option: Json) => option.name === given.select.name)) held.select.options.push({ id: given.select.name, name: given.select.name });
      page.properties[name] = { id: held.id, type: held.type, ...given, ...(held.type === "relation" ? { has_more: false } : {}) };
    }
    return undefined;
  };
  if (method === "POST") {
    const database = key(body.parent.data_source_id);
    made.count += 1;
    const page = row(database, `c0000000-0000-4000-8000-${String(made.count).padStart(12, "0")}`, {});
    const wrong = write(page, space[database]!.schema);
    if (wrong !== undefined) return { status: 400, body: { object: "error", code: "validation_error", message: wrong } };
    space[database]!.pages.push(page);
    return { status: 200, body: page };
  }
  const [database, table] = Object.entries(space).find(([, each]) => each.pages.some((page) => page.id === id)) ?? [];
  if (table === undefined || database === undefined) return { status: 404, body: { object: "error", code: "object_not_found" } };
  const page = table.pages.find((each) => each.id === id)!;
  if (method === "PATCH") { const wrong = write(page, table.schema); if (wrong !== undefined) return { status: 400, body: { object: "error", code: "validation_error" } }; }
  return { status: 200, body: page };
}

async function serve(context: TestContext, space: Space, answers = { lost: false }): Promise<string> {
  const made = { count: 0 };
  const server = createServer((request: IncomingMessage, response) => {
    const chunks: Buffer[] = [];
    request.on("data", (chunk: Buffer) => chunks.push(chunk));
    request.on("end", () => {
      const raw = Buffer.concat(chunks).toString("utf8");
      const answer = handle(space, request.method!, request.url!.replace(/^\/v1/, ""), raw === "" ? undefined : JSON.parse(raw), made);
      if (answers.lost && request.method === "PATCH") { request.socket.destroy(); return; }
      response.writeHead(answer.status, { "content-type": "application/json" });
      response.end(JSON.stringify(answer.body));
    });
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  context.after(() => new Promise<void>((resolve) => { server.closeAllConnections(); server.close(() => resolve()); }));
  return `http://127.0.0.1:${(server.address() as { port: number }).port}/v1`;
}

const noWait: ReadTiming = { sleep: async () => {}, clock: () => 0, interval: 0, timeout: 5_000, backoff: [1], patience: 1_000 };

interface Mix { space: "en" | "es"; reply: "en" | "es" }

async function brainFor(context: TestContext, { space, reply }: Mix) {
  const dir = await realpath(await fixtureCopy(context));
  const path = join(dir, "brain.json");
  const config = JSON.parse(await readFile(path, "utf8"));
  config.notion.databases = { ...DB };
  config.modules = { ...(config.modules ?? {}), tasks: false, planning: false };
  if (space === "es") config.notion.language = "es";
  if (reply === "es") config.settings = { ...(config.settings ?? {}), language: "es" };
  await writeFile(path, `${JSON.stringify(config, null, 2)}\n`);
  const maria = join(dir, "knowledge", "people", "maria-lopez.md");
  const note = await readFile(maria, "utf8");
  await writeFile(maria, note.replace("last_synced: 2026-12-05T08:31:00Z\n", "last_synced: 2026-12-05T08:31:00Z\nnotion_published:\n  Name: Maria López\n  Summary: Product lead at Acme.\n  Role: Product Manager\n  Lifecycle: Reviewed\n  Brain ID: per-3h8w2n6c\n"));
  const run = await realpath(await mkdtemp(join(tmpdir(), "space-names-")));
  context.after(() => rm(run, { recursive: true, force: true, maxRetries: 10, retryDelay: 50 }));
  return { dir, run, config };
}

async function cli(dir: string, home: string, args: string[], env: NodeJS.ProcessEnv = {}, json = true) {
  setInstalledProductRootForTests(await testPackageRoot());
  const out: string[] = [];
  const code = await runCli([...args, "--brain", dir, "--now", NOW, ...(json ? ["--json"] : [])], {
    io: { stdout: { write: (value) => out.push(String(value)) }, stderr: { write: (value) => out.push(String(value)) } }, env: { PATH: process.env.PATH, ...env }, homeDirectory: home, notionPace: noWait,
  });
  const text = out.join("");
  return { code, text, json: json ? JSON.parse(text) : undefined };
}

const NEW_ID = /\b(?:area|dec|goal|mtg|org|per|prj|prp|que|ref|src|vw)-[0-9a-z]{8}\b/g;

function steady(value: string): string {
  const ids = new Map<string, string>();
  return value.replace(NEW_ID, (id) => { if (!ids.has(id)) ids.set(id, `${id.split("-")[0]}-${ids.size}`); return ids.get(id)!; });
}

async function notesOf(dir: string): Promise<string[]> {
  const files: string[] = [];
  for (const folder of ["_proposals", "areas", "goals", "knowledge", "projects"]) {
    for (const entry of await readdir(join(dir, folder), { recursive: true, withFileTypes: true })) if (entry.isFile() && entry.name.endsWith(".md")) files.push(join(entry.parentPath, entry.name));
  }
  return Promise.all(files.sort().map(async (file) => steady(`${file.slice(dir.length + 1)}\n${await readFile(file, "utf8")}`)));
}

async function throughARun(context: TestContext, mix: Mix) {
  const space = mix.space === "es" ? spanishSpace() : englishSpace();
  const { dir, run, config } = await brainFor(context, mix);
  const env = { UB_TEST_NOTION_API: await serve(context, space) };
  const snapshotPath = join(run, "pull", "snapshot.json");
  const pulled = await cli(dir, run, ["sync", "pull", "--output", snapshotPath, "--ready"], env);
  assert.equal(pulled.code, 0, pulled.text);
  const replies = join(run, "pull", "notion");
  assert.equal(Object.hasOwn(JSON.parse(await readFile(join(replies, "people.1.json"), "utf8")).results[0].properties, mix.space === "es" ? "Nombre" : "Name"), true);
  const snapshot = JSON.parse(await readFile(snapshotPath, "utf8"));
  const byAgent = join(run, "agent.json");
  const saved = await cli(dir, run, ["sync", "snapshot", "--input", replies, "--output", byAgent]);
  assert.equal(saved.code, 0, saved.text);
  assert.deepEqual(JSON.parse(await readFile(byAgent, "utf8")).rows, snapshot.rows);
  const planned = await cli(dir, run, ["sync", "plan", "--input", byAgent]);
  assert.equal(planned.code, 0, planned.text);
  const planPath = join(run, "plan.json");
  await writeFile(planPath, JSON.stringify(planned.json.data));
  const applied = await cli(dir, run, ["sync", "apply", "--input", planPath, "--skip-conflicted"]);
  assert.equal(applied.code, 0, applied.text);
  const rendered = await cli(dir, run, ["sync", "render", "--changed", "--plan", planPath, "--skip-conflicted"]);
  assert.equal(rendered.code, 0, rendered.text);
  const renderPath = join(run, "render.json");
  await writeFile(renderPath, JSON.stringify(rendered.json.data));
  const published = await cli(dir, run, ["sync", "publish", "--render", renderPath], env);
  assert.ok(published.json.ok, published.text);
  const { digest: _digest, brain: _brain, ...sameEverywhere } = snapshot;
  return { dir, run, env, config, space, snapshot: sameEverywhere, plan: planned.json.data, applied: applied.json.data, render: rendered.json.data, published: published.json, notes: await notesOf(dir) };
}

test("an edit found after a write whose reply was lost is named by the space's own field, in either reply language", async (context) => {
  for (const [spaceIn, reply, said] of [["es", "es", /Resumen es tuyo/], ["es", "en", /Resumen is yours/], ["en", "es", /Summary es tuyo/], ["en", "en", /Summary is yours/]] as const) {
    const space = spaceIn === "es" ? spanishSpace() : englishSpace();
    const { dir, run } = await brainFor(context, { space: spaceIn, reply });
    const answers = { lost: true };
    const env = { UB_TEST_NOTION_API: await serve(context, space, answers) };
    const pulled = await cli(dir, run, ["sync", "pull", "--output", join(run, "pull", "snapshot.json")], env);
    assert.equal(pulled.code, 0, pulled.text);
    const digest = JSON.parse(await readFile(join(dir, "_runs", "sync.json"), "utf8")).snapshot.digest;
    const summary = propertyName(spaceIn, "people", "Summary");
    const item = { id: "per-3h8w2n6c", type: "person", database: "people", database_id: DB.people, page_id: MARIA, action: "update", properties: { [summary]: { type: "rich_text", value: "Product manager at Acme." } }, body: null, sections: null, pending_relations: [], published: { Summary: "Product manager at Acme." } };
    const file = join(run, "lost.json");
    await writeFile(file, JSON.stringify({ rendered_at: NOW, snapshot: digest, preview: false, items: [item], errors: [], skipped: [] }));
    const lost = await cli(dir, run, ["sync", "publish", "--render", file], env);
    assert.equal(lost.json.data.items[0].result, "unknown", lost.text);
    answers.lost = false;
    space.people!.pages[0]!.properties[summary].rich_text = rt("Leads product at Acme.");
    const again = await cli(dir, run, ["sync", "publish", "--render", file], env, false);
    assert.match(again.text, said);
    assert.equal(/Resumen|Summary/.exec(again.text)![0], summary);
  }
});

const steadyIds = (value: unknown) => JSON.parse(steady(JSON.stringify(value)).replace(/"write":"w-[0-9a-f]+"/g, '"write":"w"'));

test("the four mixes of space and reply language: the same snapshot and notes, plans that differ only in names, the same pages after a publication, and sentences in your setting", async (context) => {
  const runs = new Map<string, Awaited<ReturnType<typeof throughARun>>>();
  for (const space of ["en", "es"] as const) for (const reply of ["en", "es"] as const) runs.set(`${space}-${reply}`, await throughARun(context, { space, reply }));
  const english = runs.get("en-en")!;
  const spanish = runs.get("es-en")!;
  assert.ok(english.snapshot.rows.length >= 3);
  assert.equal(english.snapshot.inputs.rows.length, 2);
  assert.deepEqual(spanish.snapshot, english.snapshot);
  assert.deepEqual(spanish.notes, english.notes);
  assert.equal(spanish.notes.some((note) => /Nombre|Ciclo de vida|En duda|ID del cerebro/.test(note)), false);

  const { binding: enBinding, ...enPlan } = english.plan;
  const { binding: esBinding, ...esPlan } = spanish.plan;
  assert.deepEqual(enPlan.corrections.map((item: Json) => [item.property, item.notion_value]).sort(), [["Role", "Head of Product"]]);
  assert.deepEqual(esPlan.corrections.map((item: Json) => [item.property, item.notion_value]).sort(), [["Rol", "Head of Product"]]);
  assert.notDeepEqual(steadyIds(esPlan), steadyIds(enPlan));
  assert.deepEqual(steadyIds(planInEnglish("es", esPlan)), steadyIds(enPlan));
  assert.deepEqual(Object.keys(esBinding), Object.keys(enBinding));

  const nina = (render: Json) => render.items.find((item: Json) => item.page_id === PAGE(1));
  assert.ok(nina(english.render).properties["Brain ID"]);
  assert.ok(nina(spanish.render).properties["ID del cerebro"]);
  const sections = { "Resumen del área": "Area brain brief", "Resumen del proyecto": "Project brief", "Registro de decisiones": "Decision log" };
  const items = (renderInEnglish("es", spanish.render) as Json).items.map((item: Json) => ({ ...item, sections: item.sections === null ? null : Object.fromEntries(Object.entries(item.sections).map(([name, body]) => [sections[name as keyof typeof sections], body])) }));
  const inOrder = (list: Json[]) => steadyIds([...list].sort((a, b) => String(a.page_id) < String(b.page_id) ? -1 : 1));
  assert.deepEqual(inOrder(items), inOrder(english.render.items));
  assert.deepEqual(steadyIds(spanish.published.data.summary), steadyIds(english.published.data.summary));
  assert.ok(english.published.data.summary.written >= 1, JSON.stringify(english.published.data));
  const back = renamed(spanish.space, flip(SPANISH), flip(SPANISH_OPTIONS));
  back.inbox!.pages[1]!.properties.Name.title = rt("Example · A capture");
  assert.deepEqual(steadyIds(Object.values(back).map((table) => table.pages)), steadyIds(Object.values(english.space).map((table) => table.pages)));

  for (const space of ["en", "es"] as const) for (const reply of ["en", "es"] as const) {
    const { dir, run, plan, snapshot } = runs.get(`${space}-${reply}`)!;
    assert.deepEqual(snapshot, runs.get("en-en")!.snapshot);
    assert.equal(plan.corrections.some((item: Json) => item.property === (space === "es" ? "Rol" : "Role")), true);
    const refused = await cli(dir, run, ["sync", "pull", "--output", join(run, "again", "snapshot.json")], {}, false);
    assert.match(refused.text, reply === "es" ? /Este cerebro no tiene guardado un token de Notion/ : /No Notion token is saved for this brain/);
    const listed = await cli(dir, run, ["sync", "properties"]);
    assert.equal(listed.json.data.databases.people.includes(space === "es" ? "Ciclo de vida" : "Lifecycle"), true);
    assert.equal(listed.json.data.names?.people.options.Lifecycle.Disputed, space === "es" ? "En duda" : undefined);
    assert.equal(Object.hasOwn(listed.json.data, "language"), space === "es");
  }
  for (const reply of ["en", "es"] as const) assert.deepEqual(runs.get(`es-${reply}`)!.notes, runs.get(`en-${reply}`)!.notes);
  assert.ok(runs.get("en-es")!.notes.some((note) => note.includes("Role: editado en Notion")));
  assert.ok(runs.get("en-en")!.notes.some((note) => note.includes("Role edited in Notion")));
});

const config = { notion: { language: "es", databases: DB } };

function counted(space: Space): { send: NotionSend; calls: Array<{ method: string; path: string; body: any }> } {
  const calls: Array<{ method: string; path: string; body: any }> = [];
  const made = { count: 0 };
  return { calls, send: async (method, path, body) => { calls.push({ method, path, body }); return { headers: {}, ...handle(space, method, path, body, made) }; } };
}

test("a task's Kind and Agent are written with the space's options, by the agent and by the program", async (context) => {
  for (const space of ["en", "es"] as const) {
    const { dir, run, config: brain } = await brainFor(context, { space, reply: "en" });
    brain.modules.tasks = true;
    Object.assign(brain.notion.tasks.properties, { kind: "Tipo", agent: "Agente" });
    await writeFile(join(dir, "brain.json"), JSON.stringify(brain));
    const note = await readFile(join(dir, "knowledge", "questions", "who-owns-the-acme-mobile-app.md"), "utf8");
    const question = /^id: (que-\w+)$/m.exec(note)![1]!;
    const input = join(run, "task.json");
    await writeFile(input, JSON.stringify({ items: [{}] }));
    const kept = await cli(dir, run, ["sync", "tasks", "--question", question, "--input", input, "--keep"]);
    assert.equal(kept.code, 0, kept.text);
    const wanted = { type: "select", value: space === "es" ? "Pregunta" : "Question" };
    assert.deepEqual(kept.json.data.items[0].properties.Tipo, wanted);
    const started = await cli(dir, run, ["sync", "sends", "--start"]);
    assert.deepEqual(started.json.data.started[0]?.properties.Tipo, wanted, started.text);
    await writeFile(input, JSON.stringify({ items: [{ title: "Tidy the brief", agent: "brain" }] }));
    const direct = await cli(dir, run, ["sync", "tasks", "--direct", "--input", input]);
    assert.deepEqual(direct.json.data.items[0]?.properties.Agente, { type: "select", value: space === "es" ? "Cerebro" : "Brain" }, direct.text);
  }
});

test("the program creates a task with the option the Tasks database has, and leaves your statuses and titles alone", async () => {
  const tasks = ID(11);
  const mapped = { notion: { language: "es", databases: DB, tasks: { database: tasks, properties: { title: "Nombre", kind: "Tipo", status: "Estado" } } } };
  for (const [options, wanted] of [[["Tarea", "Pregunta", "Riesgo"], "Riesgo"], [["Task", "Question", "Risk"], "Risk"], [[], "Riesgo"]] as const) {
    const calls: Json[] = [];
    const english = sendInEnglish(async (method, path, body) => {
      calls.push({ method, path, body });
      return { status: 200, headers: {}, body: path.startsWith("/databases") ? { data_sources: [{ id: "source" }] } : path.startsWith("/data_sources") ? { properties: { Tipo: column("select", [...options]), Estado: column("status", ["Por hacer"]) } } : { id: "page" } };
    }, mapped);
    await english("GET", `/databases/${tasks}`);
    await english("GET", "/data_sources/source");
    const properties = { Nombre: { title: rt("Risk") }, Tipo: { select: { name: "Risk" } }, Estado: { status: { name: "Por hacer" } } };
    await english("POST", "/pages", { parent: { data_source_id: "source" }, properties });
    assert.deepEqual(calls.at(-1)!.body.properties, { ...properties, Tipo: { select: { name: wanted } } });
  }
});

test("a finished task in a Spanish space is finished when its status is a select, with no groups to tell it", () => {
  const notion = (language: string) => ({ modules: { tasks: true }, notion: { language, databases: DB, tasks: { database: ID(11), status_type: "select", properties: { title: "Nombre", status: "Estado", area: "Área", project: "Proyecto" } } } });
  const schema = { Estado: column("select", ["Por hacer", "Completado", "Descartada"]), Área: column("relation"), Proyecto: column("relation") };
  const query = (language: string) => readQueries({ config: notion(language), properties: {}, ready: false, catchUp: true }).find((each) => each.query === "no-area")!.filter(schema as never)!;
  const excluded = (language: string) => (query(language).filter as Json).and.slice(2).map((each: Json) => each.select.does_not_equal);
  assert.deepEqual(excluded("es"), ["Completado", "Descartada"]);
  assert.deepEqual(excluded("en"), []);

  const group = (language: string, status: string) => {
    const rows = [{ database: "tasks", page_id: PAGE(20), last_edited: EDITED, properties: { Nombre: "x", Estado: status }, status_group: null }];
    const built = buildSnapshot([{ path: "rows.json", modified: NOW, value: { rows } }], { databases: { ...DB, tasks: ID(11) }, taskProperties: { title: "Nombre", status: "Estado" }, factories: false, brain: "x", language, expected: [] }, NOW);
    return built.snapshot.rows[0]!.status_group;
  };
  assert.equal(group("es", "Completado"), "complete");
  assert.equal(group("es", "En curso"), null);
  assert.equal(group("en", "Completado"), null);
});

test("a missing name, or one that matches twice, holds only what needs it", async (context) => {
  const space = spanishSpace();
  const people = space.people!;
  delete people.schema.Rol;
  people.schema["resumen "] = { ...people.schema.Resumen, id: "twice" };
  people.schema["RESUMEN"] = people.schema.Resumen;
  delete people.schema.Resumen;
  people.schema["Ciclo de vida"].select.options = [{ id: "x", name: "Revisado" }];
  people.pages = [];
  const { dir, run } = await brainFor(context, { space: "es", reply: "en" });
  const render = { rendered_at: NOW, snapshot: null, preview: false, items: [renderForSpace("es", {
    id: "per-9t2c6m4a", type: "person", database: "people", database_id: DB.people!, page_id: null, action: "create", body: null, sections: null, pending_relations: [],
    properties: { Name: { type: "title", value: "Carlos Ruiz" }, Summary: { type: "rich_text", value: "Developer." }, Role: { type: "rich_text", value: "Developer" }, Lifecycle: { type: "select", value: "Draft" }, "Brain ID": { type: "rich_text", value: "per-9t2c6m4a" } } as Json,
    published: { Name: "Carlos Ruiz", Summary: "Developer.", Role: "Developer", Lifecycle: "Draft", "Brain ID": "per-9t2c6m4a" },
  })] };
  const path = join(run, "render.json");
  await writeFile(path, JSON.stringify(render));
  const published = await cli(dir, run, ["sync", "publish", "--render", path], { UB_TEST_NOTION_API: await serve(context, space) });
  assert.equal(published.code, 0, published.text);
  const [item] = published.json.data.items;
  assert.equal(item.result, "written");
  assert.deepEqual(item.fields, ["Nombre", "ID del cerebro"]);
  assert.deepEqual(item.kept, [{ property: "Resumen", reason: "ABSENT" }, { property: "Rol", reason: "ABSENT" }, { property: "Ciclo de vida", reason: "NO_OPTION" }]);
  assert.deepEqual(people.schema["Ciclo de vida"].select.options.map((option: Json) => option.name), ["Revisado"]);
  const carlos = await readFile(join(dir, "knowledge", "people", "carlos-ruiz.md"), "utf8");
  assert.match(carlos, /notion_published:\n(?: {2}.*\n)*? {2}Name: Carlos Ruiz\n/);
  assert.doesNotMatch(carlos, /Nombre|Rol:|Lifecycle: Draft/);
});

test("a read that lacks the name or option it filters by stops and names it as the space does", async (context) => {
  const space = spanishSpace();
  space.meetings!.schema["Estado del cerebro"].select.options = [];
  const { dir, run } = await brainFor(context, { space: "es", reply: "en" });
  const pulled = await cli(dir, run, ["sync", "pull", "--output", join(run, "p", "s.json"), "--ready"], { UB_TEST_NOTION_API: await serve(context, space) });
  assert.equal(pulled.json.error.code, "NOTION_READ_INCOMPLETE");
  assert.equal(pulled.json.error.details.missing, "Estado del cerebro: Listo");
});

test("an English name in a Spanish space is yours, and is never read as the product's", () => {
  const read = englishPage("es", "projects", { Estado: select("Activo"), Status: select("Whatever"), Nombre: title("Site"), "Mi campo": text("x"), PRIORIDAD: select("alta") });
  assert.deepEqual(Object.keys(read), ["Status", "Name", "Mi campo", "Priority"]);
  assert.equal((read.Status as Json).select.name, "Active");
  assert.equal((read.Priority as Json).select.name, "High");
  assert.deepEqual(englishPage("es", "projects", { Estado: select("Active") }), {});
  assert.deepEqual(englishPage("es", "projects", { estado: select("Activo"), ESTADO: select("Activo") }), {});
  assert.equal(englishPage("es", "tasks", read), read);
  assert.equal(englishPage("en", "projects", read), read);
  assert.deepEqual(englishRow("es", "projects", { Estado: "En pausa", "Datos clave/budget": "9" }), { row: { Status: "On Hold", "Key Facts/budget": "9" }, twice: [] });
  assert.deepEqual(englishRow("es", "projects", { Estado: "En pausa", Status: "Active" }).twice, ["Status"]);
});

test("in an English space nothing is translated: the same objects come back", async () => {
  const { send } = counted(englishSpace());
  assert.equal(sendInEnglish(send, { notion: { databases: DB } }), send);
  const plan = { corrections: [] };
  assert.equal(planForSpace("en", plan), plan);
  assert.equal(planInEnglish("en", plan), plan);
  assert.equal(renderInEnglish("en", plan), plan);
  assert.equal(propertyName("en", "projects", "Status"), "Status");
  assert.equal(spaceLanguage({}), "en");
  assert.equal(spaceLanguage({ notion: { language: "xx" } }), "en");
});

test("filters, payloads and replies go through the space's own names, and the untouched reply is kept beside", async () => {
  const space = spanishSpace();
  const { send, calls } = counted(space);
  const english = sendInEnglish(send, config);
  await english("GET", `/databases/${DB.inbox}`);
  const source = `f${DB.inbox!.slice(1)}`;
  const schema = await english("GET", `/data_sources/${source}`);
  assert.deepEqual((schema.body as Json).properties["Brain Status"].select.options.map((option: Json) => option.name), ["New", "Ready", "Done"]);
  const answer = await english("POST", `/data_sources/${source}/query?filter_properties=p0`, { filter: { and: [{ or: [{ property: "Brain Status", select: { equals: "Ready" } }] }, { timestamp: "created_time", created_time: { on_or_after: EDITED } }] } });
  assert.deepEqual(calls.at(-1)!.body.filter.and[0].or[0], { property: "Estado del cerebro", select: { equals: "Listo" } });
  assert.deepEqual(Object.keys((answer.body as Json).results[0].properties), ["Name"]);
  assert.deepEqual(Object.keys((answer.raw as Json).results[0].properties), ["Nombre"]);
  await english("GET", `/pages/${PAGE(3)}`);
  await english("PATCH", `/pages/${PAGE(3)}`, { properties: { "Brain Status": { select: { name: "Done" } }, "Only keep": { rich_text: rt("Ready") } } });
  assert.deepEqual(calls.at(-1)!.body, { properties: { "Estado del cerebro": { select: { name: "Completado" } }, "Guardar solo": { rich_text: rt("Ready") } } });
});

test("a change you approved goes to Notion with the space's names, and a section gets its label", () => {
  const workspace = { config, notes: [] } as unknown as Workspace;
  const write = notionWrite(workspace, "prop-1a2b3c4d", { database: "projects", property: "status", page: PAGE(9), value_before: "Active" }, "On Hold");
  assert.deepEqual(write, { proposal: "prop-1a2b3c4d", database: "projects", page_id: PAGE(9), property: "Estado", payload: { type: "select", value: "En pausa" }, expect: "Activo", value: "En pausa" });
  const item = { database: "projects", properties: {}, sections: { "Project brief": "a", "Decision log": "b" }, pending_relations: [{ property: "People", ids: [] }] };
  const named = renderForSpace("es", item);
  assert.deepEqual(named.sections, { "Resumen del proyecto": "a", "Registro de decisiones": "b" });
  assert.deepEqual(named.pending_relations, [{ property: "Personas", ids: [] }]);
  assert.deepEqual(renderForSpace("es", { ...item, database: "areas", sections: { "Area brain brief": "a" } }).sections, { "Resumen del área": "a" });
});

test("a row the agent hands in becomes English once, by label or by key, and an English space's rows come back untouched", () => {
  const tasks = { database: ID(11), waiting_on_status: "En espera", properties: { title: "Nombre", status: "Fase", kind: "Tipo" } };
  const spanish = { notion: { language: "es", databases: DB, tasks } };
  const english = { notion: { databases: DB, tasks } };
  const cases: Array<[string, Json, Json]> = [
    ["projects", { page_id: "p", status: "En pausa", archived: false }, { page_id: "p", status: "On Hold", archived: false }],
    ["projects", { Nombre: "Activo", Estado: "Activo", "Mi campo": "Activo" }, { Name: "Activo", Status: "Active", "Mi campo": "Activo" }],
    ["inbox", { brain_status: "Nuevo", created: NOW }, { brain_status: "New", created: NOW }],
    ["projects", { status: "Mine", Priority: null }, { status: "Mine", Priority: null }],
    ["tasks", { title: "Pregunta", status: "Completado", kind: "Pregunta", projects: ["x"] }, { title: "Pregunta", status: "Done", kind: "Question", projects: ["x"] }],
    ["tasks", { Nombre: "Riesgo", Fase: "Algún día", Tipo: "Riesgo" }, { Nombre: "Riesgo", Fase: "Someday", Tipo: "Risk" }],
    ["tasks", { status: "En espera" }, { status: "En espera" }],
    ["unknown", { status: "Activo" }, { status: "Activo" }],
  ];
  for (const [database, given, wanted] of cases) {
    const once = rowInEnglish(spanish, database, given);
    assert.deepEqual(once, wanted);
    assert.deepEqual(rowInEnglish(spanish, database, once), wanted);
    assert.equal(rowInEnglish(english, database, given), given);
  }
  const rows = cases.slice(0, 2).map(([, given]) => given);
  assert.deepEqual(rowsInEnglish(spanish, "projects", rows), cases.slice(0, 2).map(([, , wanted]) => wanted));
  assert.equal(rowsInEnglish(english, "projects", rows), rows);
});

test("a stored value is shown with the space's option, whatever case it is stored in, and stays as it is in an English space", () => {
  assert.equal(optionShown("es", "projects", "Status", "Active"), "Activo");
  assert.equal(optionShown("es", "projects", "Status", "on hold"), "En pausa");
  assert.equal(optionShown("es", "projects", "Status", "Mine"), "Mine");
  assert.equal(optionShown("en", "projects", "Status", "active"), "active");
});

test("a plan's conflicts and ignored rows take the space's names, and turn back into the same plan", () => {
  const plan = {
    corrections: [{ database: "projects", property: "Key Facts/budget", notion_value: "9k", value: "9k" }],
    conflicts: [{ database: "projects", property: "Status", notion_value: "On Hold", brain_value: "active" }, { database: "tasks", property: "Status", notion_value: "Done" }, { database: "orgs", code: "UNKNOWN_BRAIN_ID" }],
    ignored: [{ database: "documents", property: "Refresh asked", reason: "MODULE_OFF" }], updates: [{ id: "x" }],
  };
  const named = planForSpace("es", plan);
  assert.deepEqual(named, {
    corrections: [{ database: "projects", property: "Datos clave/budget", notion_value: "9k", value: "9k" }],
    conflicts: [{ database: "projects", property: "Estado", notion_value: "En pausa", brain_value: "active" }, { database: "tasks", property: "Status", notion_value: "Done" }, { database: "orgs", code: "UNKNOWN_BRAIN_ID" }],
    ignored: [{ database: "documents", property: "Actualización pedida", reason: "MODULE_OFF" }], updates: [{ id: "x" }],
  });
  assert.deepEqual(planInEnglish("es", named), plan);
});

test("a space whose names are Spanish keeps its identities, and the brain's setting names its language", () => {
  const manifest = notionManifest();
  const databases = (language: "en" | "es") => manifest.databases.filter(({ key }) => key === "projects" || key === "people").map((database) => ({
    id: DB[database.key]!, title: database.labels[language]!, properties: database.properties.filter((property) => property.retired === undefined).map((property, index) => ({ id: `${database.key}-${index}`, name: property.labels[language]!, type: property.type, ...(property.options === undefined ? {} : { options: property.options.map((option) => option.labels[language]!) }) })),
  }));
  const english = checkNotionSpace({ format: 1, databases: databases("en") }, { notion: { databases: DB } });
  const spanish = checkNotionSpace({ format: 1, databases: databases("es") }, config);
  assert.equal(spanish.language, "es");
  assert.deepEqual(english.drift, []);
  assert.deepEqual(spanish.drift, []);
  assert.deepEqual(spanish.yours, []);
  assert.deepEqual(spanish.binding, english.binding);
});

test("every name has a Spanish label, and no two in one place can be taken for each other", () => {
  const manifest = notionManifest();
  const problems: string[] = [];
  const check = (where: string, entries: ReadonlyArray<{ key: string; labels: Readonly<Record<string, string>> }>) => {
    for (const entry of entries) {
      if (typeof entry.labels.es !== "string" || entry.labels.es === "") { problems.push(`${where}.${entry.key} has no es label`); continue; }
      for (const other of entries) if (other !== entry && [other.labels.es, other.labels.en].some((name) => normalName(name ?? "") === normalName(entry.labels.es!))) problems.push(`${where}: ${entry.key} and ${other.key}`);
    }
  };
  for (const database of manifest.databases) {
    if (typeof database.labels.es !== "string") problems.push(database.key);
    check(database.key, database.properties);
    for (const property of database.properties) check(`${database.key}.${property.key}`, property.options ?? []);
  }
  for (const page of manifest.pages) for (const entry of [page, ...page.views, ...page.sections]) if (typeof entry.labels.es !== "string") problems.push(`${page.key}.${entry.key}`);
  assert.deepEqual(problems, []);
});

const HELD_PAGE = PAGE(3);
const relation = (...ids: string[]) => ({ type: "relation", relation: ids.map((id) => ({ id })), has_more: false });
const ticked = (checkbox: boolean) => ({ type: "checkbox", checkbox });

function readReady(language: string, database: "inbox" | "meetings", properties: Json) {
  const replies = ["inbox", "meetings"].map((key) => ({ path: `${key}.ready.1.json`, modified: NOW, value: { object: "list", has_more: false, results: key === database ? [row(key, HELD_PAGE, properties)] : [] } }));
  return buildSnapshot(replies, { databases: DB, taskProperties: {}, factories: false, brain: "test", language, expected: [] }, NOW);
}

const TWO_SPACES = [
  { language: "en", other: "es", status: "Brain Status", ready: "Ready" },
  { language: "es", other: "en", status: "Estado del cerebro", ready: "Listo" },
] as const;
const OWN = {
  en: { only: "Only keep", asked: "Document asked", kind: "Kind", from: "Changed from", what: "What changed", ask: "Ask", weekly: "Weekly", note: "Note", status: "Brain Status", skipped: "Skipped" },
  es: { only: "Guardar solo", asked: "Documento pedido", kind: "Tipo", from: "Original", what: "Qué cambió", ask: "Consulta", weekly: "Semanal", note: "Nota", status: "Estado del cerebro", skipped: "Omitido" },
} as const;

for (const { language, other, status, ready } of TWO_SPACES) {
  const own = OWN[language];
  const foreign = OWN[other];
  const inbox = (properties: Json) => readReady(language, "inbox", { [status]: select(ready), ...properties });

  test(`a control that keeps text out counts under its ${other} name in an ${language} space`, () => {
    const only = inbox({ [foreign.only]: text("the prices"), [foreign.asked]: ticked(true) });
    assert.deepEqual([only.snapshot.inputs.rows[0]!.only_keep, only.snapshot.inputs.rows[0]!.document_asked], [true, true]);
    assert.deepEqual(only.warnings, []);
    assert.equal(inbox({ [own.only]: text(""), [foreign.only]: text("the prices") }).snapshot.inputs.rows[0]!.only_keep, true);
    for (const ticks of [[true, false], [false, true]]) assert.equal(inbox({ [own.asked]: ticked(ticks[0]!), [foreign.asked]: ticked(ticks[1]!) }).snapshot.inputs.rows[0]!.document_asked, true);
    assert.equal(inbox({ [own.only.toUpperCase()]: text("the prices") }).snapshot.inputs.rows[0]!.only_keep, true);
    assert.equal(inbox({ [own.only]: text("the prices"), [foreign.only]: text("the prices ") }).snapshot.inputs.rows[0]!.only_keep, true);
    for (const name of [own.kind, foreign.kind]) for (const option of [own.ask, foreign.ask, own.weekly, foreign.weekly]) assert.deepEqual(inbox({ [name]: select(option) }).snapshot.inputs.rows, [], `${name}: ${option}`);
    const checked = inbox({ [foreign.from]: relation(PAGE(4)), [foreign.what]: text("File: a.pdf") }).snapshot.inputs.rows[0]!;
    assert.deepEqual([checked.changed_from, checked.file], [[PAGE(4)], "a.pdf"]);
    assert.deepEqual(readReady(language, "meetings", { [status]: select(foreign.skipped), Date: { type: "date", date: null } }).snapshot.inputs.rows, []);
  });

  test(`two columns of one control that disagree hold the row with a reason in an ${language} space`, () => {
    const cases: Array<[string, string, Json]> = [
      [own.only, foreign.only, { [own.only]: text("the prices"), [foreign.only]: text("the budget") }],
      [own.kind, foreign.kind, { [own.kind]: select(own.note), [foreign.kind]: select(foreign.ask) }],
      [own.from, foreign.from, { [own.from]: relation(PAGE(4)), [foreign.from]: relation(PAGE(5)) }],
    ];
    for (const [first, second, properties] of cases) {
      const built = inbox(properties);
      assert.deepEqual(built.snapshot.inputs.rows, [], first);
      assert.deepEqual(built.warnings, [{ code: "CONTROL_HELD", message: `Page ${HELD_PAGE} was left out: "${first}" and "${second}" say different things about what may go into the brain. Make them say the same, or empty one, and run it again.` }]);
    }
    const meeting = readReady(language, "meetings", { [status]: select(ready), [foreign.status]: select(foreign.skipped) });
    assert.deepEqual([meeting.snapshot.inputs.rows, meeting.warnings.map((warning) => warning.code)], [[], ["CONTROL_HELD"]]);
  });

  test(`a column of yours that limits nothing changes no row in an ${language} space`, () => {
    const plain = inbox({ [own.kind]: select(own.note) });
    const yours = inbox({ [own.kind]: select(own.note), [foreign.kind]: select("Idea"), [foreign.only]: text(" "), [foreign.what]: text("a word") });
    assert.deepEqual([yours.snapshot.inputs, yours.warnings], [plain.snapshot.inputs, []]);
    assert.equal(plain.snapshot.inputs.rows.length, 1);
    assert.deepEqual(inbox({ [own.kind]: select(own.ask), [foreign.kind]: select("Idea") }).warnings, [], "a row that is no capture needs no reason");
    const meeting = readReady(language, "meetings", { [status]: select(ready), [foreign.status]: select("Old") });
    assert.deepEqual([meeting.snapshot.inputs.rows.length, meeting.warnings], [1, []]);
  });

  test(`a Document asked of a row already in keeps only the part named under the ${other} name, read by the program in an ${language} space`, async (context) => {
    const space = language === "es" ? spanishSpace() : englishSpace();
    const inboxTable = space.inbox!;
    const id = language === "es" ? "ID del cerebro" : "Brain ID";
    inboxTable.schema[foreign.only] = { ...inboxTable.schema[own.only], id: "other" };
    delete inboxTable.schema[own.only];
    for (const page of inboxTable.pages) { delete page.properties[own.only]; page.properties[foreign.only] = { ...text("the budget"), id: "other" }; }
    inboxTable.pages[0]!.properties[id] = { ...text("src-0000zzzz"), id: inboxTable.schema[id].id };
    const { dir, run } = await brainFor(context, { space: language, reply: "en" });
    const env = { UB_TEST_NOTION_API: await serve(context, space) };
    const output = join(run, "pull", "snapshot.json");
    const pulled = await cli(dir, run, ["sync", "pull", "--output", output], env);
    assert.equal(pulled.code, 0, pulled.text);
    const read = async () => JSON.parse(await readFile(output, "utf8")).rows.find((each: Json) => each.page_id === PAGE(3)).properties;
    assert.deepEqual(await read(), { "Brain ID": "src-0000zzzz", "Document asked": true, "Only keep": "the budget" });

    inboxTable.schema[own.only] = { ...inboxTable.schema[foreign.only], id: "own" };
    inboxTable.pages[0]!.properties[own.only] = { ...text("the plan"), id: "own" };
    const second = join(run, "second", "snapshot.json");
    const held = await cli(dir, run, ["sync", "pull", "--output", second], env);
    assert.deepEqual(held.json.warnings.map((warning: Json) => warning.code), ["CONTROL_HELD"]);
    const kept = JSON.parse(await readFile(second, "utf8")).rows.find((each: Json) => each.page_id === PAGE(3)).properties;
    assert.equal(Object.hasOwn(kept, "Document asked"), false);

    const listed = await cli(dir, run, ["sync", "properties"]);
    assert.deepEqual(listed.json.data.also, { inbox: [foreign.only, foreign.asked] });
  });
}

test("a rows file's controls count under either name, and two that disagree are refused", () => {
  assert.deepEqual(readControls("inbox", { "Guardar solo": "the prices" }, { "Guardar solo": "the prices" }).properties["Only keep"], "the prices");
  const rows = (properties: Json) => buildSnapshot([{ path: "rows.json", modified: NOW, value: { rows: [{ database: "inbox", page_id: HELD_PAGE, last_edited: NOW, properties }] } }], { databases: DB, taskProperties: {}, factories: false, brain: "test", language: "en", expected: [] }, NOW);
  assert.equal(rows({ "Document asked": true, "Guardar solo": "the prices" }).snapshot.rows[0]!.properties["Only keep"], "the prices");
  assert.throws(() => rows({ "Only keep": "the budget", "Guardar solo": "the prices" }), (error: Json) => error.code === "INPUT_INVALID" && /same property/.test(JSON.stringify(error.details)));
});
