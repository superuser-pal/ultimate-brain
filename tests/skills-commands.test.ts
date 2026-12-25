import assert from "node:assert/strict";
import { readFile, readdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { test } from "node:test";

import { ORG_REPORT_SECTIONS, PERSON_REPORT_SECTIONS, REPORT_SECTIONS } from "../src/lib/report-body.ts";
import { brain, fixtureCopy } from "./helpers.ts";

const SKILLS = join(import.meta.dirname, "..", "brain");
const skill = (path: string) => readFile(join(SKILLS, path), "utf8");
const NOW = "2026-12-14T09:00:00Z";
const SESSION = "agent:brain-apply/20261214T090000Z";
const MEMORY = "mem-3k7p1x8r";
const NEW_DRAFT = "ref-6w2m8k4q";
const MAIL = "app:gmail/18f0e2ab9c7d3e01";

const NAMED: [file: string, commands: string[]][] = [
  ["brain-query/references/memory.md", ["brain memory review --json", "brain memory retire <id> --hash <version>", "brain memory keep <id> --hash <version>", "brain memory review-on <id> --date <YYYY-MM-DD> --hash <version>", "`--clear`", "`--hash unknown`"]],
  ["brain-reflect/references/audit.md", ["brain audit questions read", "brain audit repos", "brain audit questions write --input <file>", "brain repo health"]],
  ["brain-reflect/references/upkeep.md", ["\"kind\": \"split_note\"", "brain id new <type>", "brain proposal backlog"]],
  ["brain-apply/SKILL.md", ["`split_note`"]],
  ["brain-apply/references/checked-drafts.md", ["brain weekly checked"]],
  ["brain-apply/references/forget.md", ["brain source forget <src id> --dry-run", "brain source forget --from <app> --dry-run", "brain source cleanup-propose --input \"<input>\"", "brain switch off <app>", "brain pull rule <app> --remove"]],
  ["brain-weekly-review/references/additions.md", ["brain weekly mark-checked --input <that file>"]],
];

test("each skill names the commands 0.23.0 added where it needs them (CC-677)", async () => {
  for (const [file, commands] of NAMED) {
    const text = await skill(file);
    for (const command of commands) assert.ok(text.includes(command), `${file} names ${command}`);
  }
});

test("the ingest skill's Google Sheet step gives a list and a mapping the CLI takes (CC-679)", async (context) => {
  const text = await readFile(join(SKILLS, "brain-ingest/references/pull.md"), "utf8");
  const step = text.slice(text.indexOf("## Marked rows of a connected Google Sheet"));
  const [map, row] = [/`(\{ "map": .*\})`/.exec(step)![1]!, /^\s*`(\{ "row": .*\})`$/m.exec(step)![1]!].map((json) => JSON.parse(json));
  const dir = await fixtureCopy(context);
  const run = async (args: string[], input?: unknown) => {
    const file = join(dir, "..", "sheet-input.json");
    if (input !== undefined) await writeFile(file, JSON.stringify(input));
    const result = await brain([...args, ...(input === undefined ? [] : ["--input", file]), "--brain", dir, "--json"]);
    assert.equal(result.json.ok, true, result.stdout);
    return result.json.data;
  };
  await run(["database", "add", "clients", "--title", "Clients", "--app", "sheets", "--id", "1AbCdEfGhIjKlMnOpQrStUvWxYz012345", "--sheet", "Clients", "--area", "area-2m7c4h8n", "--purpose", "Our clients", "--write", "no"]);
  await run(["database", "connect", "clients", "--mode", "source"], map);
  await run(["switch", "on", "database:clients"]);
  assert.deepEqual((await run(["database", "show", "clients"])).read, { columns: ["Name", "Stage", "For the brain"], sheet: "Clients" });
  const plan = await run(["pull", "plan", "database:clients"], { items: [row, { ...row, row: 9 }] });
  const [item] = plan.batches[0].items;
  assert.equal(item.body, "Title: Acme\nStatus: Proposal\n");
  assert.deepEqual(plan.repeated, [{ row: 9, title: "Acme", first: 4 }]);
  await run(["note", "new"], { notes: [{ type: "source", title: "Acme (Clients row)", frontmatter: { source_key: item.key, kind: "row", pulled_by: "database:clients", area: "area-2m7c4h8n", summary: "Acme is at proposal." }, body: item.body }] });
  await run(["pull", "record", "database:clients"], { plan, taken: [item.key], never: [], same: [], failed: [] });
});

test("every reference that carries them is linked from its skill, and each says a run without the user does none of it", async () => {
  for (const [name, reference, alone] of [
    ["brain-query", "memory.md", /A scheduled run never does it/],
    ["brain-reflect", "audit.md", /The audit runs only when you ask in a chat/],
    ["brain-apply", "forget.md", /A scheduled run never does it/],
    ["brain-apply", "expectation.md", /a scheduled run never asks/],
    ["brain-ingest", "track.md", /\*\*Without the user,\*\* make nothing/],
    ["brain-weekly-review", "additions.md", /An unattended run may mark, never more/],
  ] as const) {
    assert.ok((await skill(`${name}/SKILL.md`)).includes(`references/${reference}`), `${name} links ${reference}`);
    assert.match(await skill(`${name}/references/${reference}`), alone, `${name}/${reference}`);
  }
});

test("forgetting leads to the guide's withdrawal steps before its own, and asks about the app's switch in its one question", async () => {
  const text = await skill("brain-apply/references/forget.md");
  const heading = "Taking something out of your brain";
  assert.ok((await skill("brain-howto/references/guide.md")).includes(`\n## ${heading}\n`));
  const lead = text.slice(0, text.indexOf("## Steps"));
  assert.match(lead, /names the guide or the app[^\n]*Before step 1, read/);
  assert.ok(lead.includes(`"${heading}" in brain-howto references/guide.md`));
  const ask = text.slice(text.indexOf("3. **Ask once,**"), text.indexOf("4. **After the yes:**"));
  assert.match(ask, /the same question also asks whether to stop new ones/);
  assert.match(ask, /Any other request, or an app already off: leave that line out\. Ask nothing the request already answers/);
  assert.match(ask, /```[\s\S]*for good\?[\s\S]*Stop reading Gmail too\?[\s\S]*```/);
});

test("a Spanish reply about the app has its question, and the section it leads to is in the Spanish guide (CC-702)", async () => {
  const text = await skill("brain-apply/references/forget.md");
  assert.ok(text.includes("«¿Dejo también de leer Gmail? Con “sí” hago las dos cosas; con “solo el correo”, Gmail sigue activado.»"));
  const heading = /in Spanish, «([^»]+)» in references\/es\/guide\.md/.exec(text)![1]!;
  assert.match(await skill("brain-howto/references/es/guide.md"), new RegExp(`^## ${heading}$`, "m"));
});

type Labelled = { labels: { en: string } };
type ManifestDatabase = Labelled & { properties: (Labelled & { options?: Labelled[] })[] };

const RULE = /`names` in `brain sync properties`|every name below is the space's Spanish one/;
const TRANSLATED_COPY = /^brain-howto\/|\/es(?:\.md|\/)|words-es\.md$/;

const NAMED_WITH_NO_RULE: Record<string, [why: string, ...names: string[]]> = {
  "brain-apply/SKILL.md": ["the task's status goes out as a notion_change, which the CLI names", "Done"],
  "brain-catch-up/SKILL.md": ["each write is made from publish.md, accepted-wording.md or brain-ingest's notion.md, which have the rule", "Accepted", "Accepted at", "Brain Status", "Document asked", "Done", "Ready"],
  "brain-catch-up/references/closed-tasks.md": ["the CLI gives the query", "Tasks"],
  "brain-catch-up/references/read-only-pass.md": ["it reads by brain-sync's by-hand.md and writes by publish.md, which have the rule", "Brain ID", "Done", "Ready"],
  "brain-connect-notion/SKILL.md": ["a Spanish space follows spanish-space.md, and a Tasks database its mapping", "Brain", "Question", "Status", "Tasks"],
  "brain-connect-notion/references/modules.md": ["a Spanish space follows spanish-space.md, which covers a module's steps", "Document asked", "Domains"],
  "brain-connect-notion/references/spanish-space.md": ["it is the rule for connecting a Spanish space", "Areas"],
  "brain-ingest/SKILL.md": ["each write is made from sources.md or notion.md, which have the rule", "Done", "Only keep", "Ready"],
  "brain-ingest/references/cli-inputs.md": ["it describes what a command takes", "Area", "Areas", "Inbox"],
  "brain-ingest/references/extraction.md": ["the CLI writes the task's status, and the user sets Ready", "Done", "Ready"],
  "brain-ingest/references/report.md": ["the user sets it", "Ready"],
  "brain-ingest/references/selection.md": ["the user sets Ready, and the CLI makes the task", "Ready", "Task"],
  "brain-ingest/references/task-document.md": ["a task's properties are the mapped ones", "Document asked", "Name"],
  "brain-ingest/references/todo-tidy.md": ["it says never to set it", "Lifecycle"],
  "brain-ingest/references/track.md": ["the task's status goes out as a notion_change, which the CLI names", "Done"],
  "brain-query/SKILL.md": ["a task's properties are the mapped ones", "Tasks"],
  "brain-repos/SKILL.md": ["it gives the toggle's name in both languages", "Project"],
  "brain-setup/references/first-value.md": ["the user sets it", "Ready"],
  "brain-setup/references/report.md": ["the user sets it", "Ready"],
  "brain-setup/references/settings.md": ["it explains the settings and calls nothing", "Brain", "Documents", "Ready"],
  "brain-sync/SKILL.md": ["the write is made from accepted-wording.md, which has the rule", "Accepted"],
  "brain-sync/references/formats.md": ["a file's rows are read in either language, and a task's properties are the mapped ones", "Documents", "Tasks"],
  "brain-weekly-review/SKILL.md": ["the user sets them, and the row is read by additions.md, which has the rule", "Brain Status", "Done", "Ready"],
  "brain-weekly-review/references/proposals.md": ["the status goes out as a notion_change, which the CLI names", "On Hold"],
  "brain-workflow/SKILL.md": ["it sends to notion.md and setup.md, which have the rule", "Done", "Log artifacts", "Tasks + final outputs", "Workflow"],
  "ultimate-assistant/references/answers.md": ["the status goes out as a notion_change, which the CLI names", "On Hold"],
  "ultimate-assistant/references/brain-assistant-skills.md": ["the space's own copy of each skill has its names", "Status", "Tasks"],
  "ultimate-assistant/references/skips.md": ["the status goes out as a notion_change, which the CLI names", "Waiting On"],
  "ultimate-assistant/references/tasks-for-the-brain.md": ["a task's properties are the mapped ones, and it gives both statuses in Spanish", "Done", "Factory", "Status", "Tasks"],
  "ultimate-assistant/references/where-things-go.md": ["the CLI's render gives the page's properties", "Origin"],
};

async function namesInACall(file: string, names: string[]): Promise<string[]> {
  const labels = names.map((name) => name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("|");
  const call = new RegExp(`(?:through the (?:Notion )?(?:MCP|tools)|(?<!brain[ -])\\b(?:[Qq]uery(?! skill)|[Qq]ueries|[Uu]ntick|[Cc]lear|[Ss]et|[Ll]ook|[Cc]reate|[Rr]etrieve|filtered)\\b)[^.\\n"|]{0,120}?(?<![\\w-])(${labels})(?![\\w-])`, "g");
  return [...new Set([...(await skill(file)).matchAll(call)].map((match) => match[1]!))].sort();
}

test("each skill file whose own call names a property, an option or a database says where a Spanish space's names are, or has its reason here (CC-702)", async () => {
  const { databases } = JSON.parse(await readFile(join(SKILLS, "..", "notion", "manifest.json"), "utf8")) as { databases: ManifestDatabase[] };
  const english = databases.flatMap((database) => [database, ...database.properties.flatMap((property) => [property, ...(property.options ?? [])])]).map(({ labels }) => labels.en);
  const names = [...new Set(english)].sort((a, b) => b.length - a.length);
  const files = (await readdir(SKILLS, { recursive: true })).map((file) => file.replaceAll("\\", "/")).filter((file) => file.endsWith(".md") && !TRANSLATED_COPY.test(file));
  const found: Record<string, string[]> = {};
  for (const file of files) {
    const named = await namesInACall(file, names);
    if (named.length > 0 && !RULE.test(await skill(file))) found[file] = named;
  }
  assert.deepEqual(found, Object.fromEntries(Object.entries(NAMED_WITH_NO_RULE).map(([file, [, ...allowed]]) => [file, allowed.sort()])));
  for (const file of ["brain-sync/references/by-hand.md", "brain-ingest/references/notion.md"]) assert.notDeepEqual(await namesInACall(file, names), [], file);
});

test("the report instructions give the sections the CLI checks, by subject", async () => {
  const text = await skill("brain-query/references/report.md");
  const [general, about] = text.slice(text.indexOf("**Write the body:**"), text.indexOf("A section with nothing says")).split("**One person or one organisation**");
  const headings = (part: string) => [...part.matchAll(/^ {3}\d\. `## (.+?)`/gm)].map((match) => match[1]);
  assert.deepEqual(headings(general!), REPORT_SECTIONS);
  assert.deepEqual(headings(about!), ORG_REPORT_SECTIONS);
  assert.deepEqual(headings(about!).filter((name) => name !== "People involved"), PERSON_REPORT_SECTIONS);
  assert.match(about!, /`## People involved`: an organisation's report only/);
});

test("the weekly snapshot instructions name every optional field the plan reads for the row's extra lines", async () => {
  const [schema, text] = await Promise.all([readFile(join(import.meta.dirname, "..", "spec", "schemas", "assistant.schema.json"), "utf8"), skill("brain-weekly-review/references/additions.md")]);
  const example = JSON.parse(/```json\n([\s\S]+?)\n```/.exec(text)![1]!) as Record<string, Record<string, unknown>[]>;
  for (const [field, keys] of Object.entries({ inbox_captures: ["page_id", "brain_status", "created"], goals: ["page_id", "brain_id", "last_edited"], databases: ["id", "title", "parent"] })) {
    assert.ok(schema.includes(`"${field}"`), field);
    assert.deepEqual(Object.keys(example[field]![0]!), keys, field);
  }
  for (const key of ["kind", "check"]) { assert.ok(schema.includes(`"${key}"`), key); assert.ok(key in example.tasks![0]!, key); }
  assert.match(text, /\*\*Leave out a field you couldn't read whole/);
});

test("each flow the skills describe runs on a brain, in the form they give (CC-677)", async (context) => {
  const dir = await fixtureCopy(context);
  let n = 0;
  const run = async (args: string[], input?: unknown) => {
    const extra: string[] = [];
    if (input !== undefined) { const file = join(dir, "..", `commands-${n++}.json`); await writeFile(file, JSON.stringify(input)); extra.push("--input", file); }
    return (await brain([...args, ...extra, "--brain", dir, "--now", NOW, "--json"])).json;
  };
  const ok = async (args: string[], input?: unknown) => { const json = await run(args, input); assert.equal(json?.ok, true, `brain ${args.join(" ")}: ${JSON.stringify(json?.error ?? json)}`); return json.data; };
  const decide = (proposal: string, more: Record<string, unknown> = {}) => ok(["apply"], { decisions: [{ proposal, action: "approve", note: "yes", decided_at: NOW, decided_by: "chat", ...more }] });

  await context.test("review my memories", async () => {
    const list = await ok(["memory", "review"]);
    assert.equal(list.count, 0);
    const file = join(dir, "memories/2026/12/2026-12-04-acme-api-shares-the-production-database.md");
    await writeFile(file, (await readFile(file, "utf8")).replace("lifecycle: draft", "lifecycle: reviewed").replace("scope: project\nprojects: [prj-9x4t1b7e]", "scope: general"));
    const unknown = await run(["memory", "review-on", MEMORY, "--date", "2026-12-01", "--hash", "unknown"]);
    assert.equal(unknown.error.code, "MEMORY_CHANGED");
    assert.equal((await ok(["memory", "review-on", MEMORY, "--date", "2026-12-01", "--hash", unknown.error.details.version])).result, "set");
    const [candidate] = (await ok(["memory", "review"])).candidates;
    assert.deepEqual([candidate.id, candidate.reasons], [MEMORY, ["review_date"]]);
    assert.equal((await ok(["memory", "keep", MEMORY, "--hash", candidate.version])).result, "kept");
    assert.equal((await ok(["memory", "review"])).count, 0);
    const stale = await run(["memory", "retire", MEMORY, "--hash", candidate.version]);
    assert.equal(stale.error.code, "MEMORY_CHANGED");
    assert.equal((await ok(["memory", "retire", MEMORY, "--hash", stale.error.details.version])).result, "retired");
    assert.equal((await ok(["query", "--read", MEMORY])).notes[0].status, "withheld");
    assert.equal(typeof (await ok(["query", "--read", MEMORY, "--historical"])).notes[0].retired_on, "string");
  });

  await context.test("a split, its drafts to review, and checked drafts", async () => {
    const created = await ok(["proposal", "new"], { proposals: [{ kind: "split_note", title: "Split Carlos Ruiz", target: "per-9t2c6m4a", hub_body: "Developer at Acme on the website rebuild.",
      split_into: [{ id: NEW_DRAFT, type: "reference", title: "Auth migration plan", frontmatter: { origin: "learned", summary: "The plan.", sources: ["mtg-8c4n2p7w"], projects: ["prj-9x4t1b7e"] }, body: "Carlos owns the auth migration plan, due 2026-12-10 ([Carlos Ruiz](../people/carlos-ruiz.md))." }],
      why: "two subjects in one note", source: SESSION, passages: ["mtg-8c4n2p7w"] }] });
    assert.equal((await decide(created.created[0].id)).summary.applied, 1);
    await ok(["proposal", "backlog"]);
    assert.deepEqual((await ok(["weekly", "mark-checked"], { drafts: [NEW_DRAFT] })).marked, [NEW_DRAFT]);
    assert.deepEqual((await ok(["weekly", "checked"])).checked.map((entry: { id: string }) => entry.id), [NEW_DRAFT]);
    const holder = (await ok(["proposal", "list", "--waiting"])).waiting.find((entry: { notes?: string[] }) => JSON.stringify(entry).includes(NEW_DRAFT));
    const full = (await ok(["proposal", "list", "--target", NEW_DRAFT])).proposals.find((entry: { id: string }) => entry.id === holder.id);
    const others = full.notes.filter((id: string) => id !== NEW_DRAFT);
    const applied = await decide(holder.id, { note: "accept the checked ones", ...(others.length === 0 ? {} : { exclude: others.map((note: string) => ({ note })) }) });
    assert.equal(applied.decisions[0].notes.find((entry: { id: string }) => entry.id === NEW_DRAFT).result, "reviewed", JSON.stringify(applied.decisions[0].notes));
    assert.deepEqual((await ok(["weekly", "checked"])).lost, [{ id: NEW_DRAFT, reason: "NOT_A_DRAFT" }]);
  });

  await context.test("the audit's helpers", async () => {
    assert.ok(Array.isArray((await ok(["audit", "repos"])).unmapped));
    assert.equal((await ok(["audit", "questions", "read"])).file, false);
    await ok(["audit", "questions", "write"], { job: "relaunch the Acme website", questions: [{ question: "What handles sign-in?", answer: "Supabase, decided on 3 Dec 2026.", note: "dec-7k2m9q4x" }] });
    assert.equal((await ok(["audit", "questions", "read"])).questions[0].note_state, "ok");
  });

  await context.test("an email taken out", async () => {
    await ok(["switch", "on", "gmail"]);
    const src = (await ok(["note", "new"], { notes: [{ type: "source", title: "Quote approval (email)", frontmatter: { source_key: MAIL, kind: "email", pulled_by: "gmail", area: "area-2m7c4h8n", captured: NOW }, body: "Zibble quote approved at 48,000.\n" }] })).created[0].id;
    await ok(["note", "new"], { notes: [{ type: "decision", title: "Zibble quote approved", frontmatter: { date: "2026-12-10", assessment: "accepted", summary: "Quote approved.", sources: [src], projects: ["prj-9x4t1b7e"] }, body: "## Decision\n\nThe quote is approved.\n\n## Context\n\nBy email.\n" }] });
    assert.equal((await ok(["query", "--candidates", "Zibble quote", "--types", "source"])).candidates[0].id, src);
    await ok(["switch", "off", "gmail"]);
    assert.deepEqual((await ok(["source", "forget", "--from", "gmail", "--dry-run"])).forgotten.map((entry: { input: string }) => entry.input), [MAIL]);
    assert.equal((await ok(["source", "forget", src])).forgotten[0].input, MAIL);
    const cleanup = await ok(["source", "cleanup-propose", "--input", MAIL]);
    assert.deepEqual([cleanup.result, cleanup.items], ["WRITTEN", 1]);
  });

  await context.test("an expectation tracked, then answered", async () => {
    await ok(["sync", "tasks", "--question", "que-8n3v5x1d", "--keep"], { items: [{ status: "waiting_on", owner: "Carlos", due: "2026-12-18" }] });
    const created = await ok(["proposal", "new"], { proposals: [{ kind: "answer", title: "Carlos keeps the mobile app", target: "que-8n3v5x1d", answer: "Carlos still owns the mobile app.", why: "yes, he keeps it", source: SESSION, passages: [SESSION] }] });
    assert.equal((await decide(created.created[0].id)).summary.applied, 1);
  });
});
