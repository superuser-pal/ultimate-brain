import assert from "node:assert/strict";
import { readFile, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { test } from "node:test";

import type { Note } from "../src/lib/notes.ts";
import { deriveView } from "../src/lib/views.ts";
import { inLanguage } from "../src/text/language.ts";
import { put } from "./answers-world.ts";
import { approveNote, fixtureCopy, FIXTURE_BRAIN } from "./helpers.ts";
import { brain } from "./pull-fixture.ts";

const BRIEF = "projects/acme-website/brief.md";
const DECISION_LOG = "projects/acme-website/decision-log.md";
const AREA_BRIEF = "areas/briefs/clients.md";
const NOW = "2026-12-06T09:00:00Z";

test("views recognizes the fixture's canonical derived blocks as current", async () => {
  const run = await brain(["views", "--check", "--brain", FIXTURE_BRAIN, "--now", NOW, "--json"]);
  assert.equal(run.code, 0, run.stdout);
  assert.deepEqual(run.json.data, {
    projects: 1,
    areas: 1,
    written: [],
    created: [],
    unchanged: [AREA_BRIEF, BRIEF, DECISION_LOG],
    errors: [],
    check: true,
  });
});

test("views rewrites only a stale generated block and preserves the user block byte-for-byte", async (context) => {
  const dir = await fixtureCopy(context);
  const brief = join(dir, BRIEF);
  const original = await readFile(brief, "utf8");
  const userBlock = original.slice(original.indexOf("<!-- @user:start -->"));
  await writeFile(brief, original.replace("Budget: 80000 EUR", "Budget: obsolete"));

  const run = await brain(["views", "--brain", dir, "--now", NOW, "--json"]);
  assert.equal(run.code, 0, run.stdout);
  assert.deepEqual(run.json.data.written, [BRIEF]);
  assert.deepEqual(run.json.data.unchanged, [AREA_BRIEF, DECISION_LOG]);
  const rebuilt = await readFile(brief, "utf8");
  assert.match(rebuilt, /Budget: 80000 EUR/);
  assert.equal(rebuilt.endsWith(userBlock), true, "the user block was preserved exactly");
  assert.match(rebuilt, /generated_at: 2026-12-06T09:00:00Z/);
  assert.match(rebuilt, /updated: 2026-12-06/);

  const again = await brain(["views", "--brain", dir, "--now", NOW, "--json"]);
  assert.deepEqual(again.json.data.unchanged, [AREA_BRIEF, BRIEF, DECISION_LOG]);
});

test("views creates missing view notes and --check reports changes without writing", async (context) => {
  const dir = await fixtureCopy(context);
  await rm(join(dir, BRIEF));
  await rm(join(dir, DECISION_LOG));

  const check = await brain(["views", "--check", "--brain", dir, "--now", NOW, "--json"]);
  assert.equal(check.code, 1);
  assert.deepEqual(check.json.data.created, [BRIEF, DECISION_LOG]);

  const created = await brain(["views", "--brain", dir, "--now", NOW, "--json"]);
  assert.equal(created.code, 0, created.stdout);
  assert.deepEqual(created.json.data.created, [BRIEF, DECISION_LOG]);
  const brief = await readFile(join(dir, BRIEF), "utf8");
  assert.match(brief, /^---\nid: vw-[0-9abcdefghjkmnpqrstvwxyz]{8}/);
  assert.match(brief, /<!-- @generated:start -->/);
  assert.match(brief, /<!-- @user:start -->\n<!-- @user:end -->/);
  const lint = await brain(["lint", "--brain", dir, "--json"]);
  assert.equal(lint.code, 0, lint.stdout);
});

test("views refuses a pre-existing view without one well-formed generated block", async (context) => {
  const dir = await fixtureCopy(context);
  const brief = join(dir, BRIEF);
  const original = await readFile(brief, "utf8");
  const broken = original.replace("<!-- @generated:end -->", "<!-- @generated:start -->");
  await writeFile(brief, broken);

  const run = await brain(["views", "--brain", dir, "--now", NOW, "--json"]);
  assert.equal(run.code, 1);
  assert.deepEqual(run.json.data.errors, [{ path: BRIEF, reason: "MARKERS_INVALID" }]);
  assert.equal(await readFile(brief, "utf8"), broken);
});

test("lint reports a stale generated view as a warning", async (context) => {
  const dir = await fixtureCopy(context);
  const brief = join(dir, BRIEF);
  const original = await readFile(brief, "utf8");
  await writeFile(brief, original.replace("Budget: 80000 EUR", "Budget: old"));

  const lint = await brain(["lint", "--brain", dir, "--json"]);
  assert.equal(lint.code, 0, lint.stdout);
  assert.deepEqual(
    lint.json.data.issues.filter((issue: { rule: string }) => issue.rule === "view-stale"),
    [{ severity: "warning", rule: "view-stale", path: BRIEF, line: 1, id: "vw-5b2n7q9h", message: "generated block is out of date; run brain views" }],
  );
});

test("a Brief lists reviewed notes only, with the waiting line when none is reviewed; the area Brief follows (0041)", async (context) => {
  const dir = await fixtureCopy(context);
  const decisionPath = join(dir, "knowledge/decisions/2026-12-03-use-supabase-for-auth.md");
  const questionPath = join(dir, "knowledge/questions/who-owns-the-acme-mobile-app.md");
  const waiting = "- Nothing reviewed yet: 1 note waiting for your decision";
  const fixtureBrief = await readFile(join(dir, BRIEF), "utf8");
  assert.equal(fixtureBrief.split(waiting).length - 1, 2, "the fixture's draft decision and question wait for your decision");

  await writeFile(decisionPath, (await readFile(decisionPath, "utf8")).replace("lifecycle: draft", "lifecycle: reviewed"));
  await writeFile(join(dir, "knowledge/decisions/2026-12-05-use-postgres-row-level-security.md"), `---
id: dec-4h6j8k2m
type: decision
title: Use Postgres row-level security
summary: Acme uses row-level security on every table.
lifecycle: draft
date: 2026-12-05
assessment: accepted
projects: [prj-9x4t1b7e]
sources: [mtg-8c4n2p7w]
created: 2026-12-05
updated: 2026-12-05
---

## Decision
Use row-level security.
`);
  await writeFile(questionPath, (await readFile(questionPath, "utf8")).replace("lifecycle: draft", "lifecycle: reviewed").replace("kind: question", "kind: question\nanswer: dec-7k2m9q4x"));

  const run = await brain(["views", "--brain", dir, "--now", NOW, "--json"]);
  assert.equal(run.code, 0, run.stdout);
  assert.deepEqual(run.json.data.written, [AREA_BRIEF, BRIEF, DECISION_LOG]);
  for (const path of [BRIEF, AREA_BRIEF]) {
    const view = await readFile(join(dir, path), "utf8");
    assert.match(view, /## Recent decisions\n- 2026-12-03 — \[Use Supabase for auth\]\([^)]+\) \(accepted\)\n\n## Open questions and risks\n- None\n/, path);
    assert.doesNotMatch(view, /Use Postgres row-level security|Nothing reviewed yet/, path);
  }
  const area = await readFile(join(dir, AREA_BRIEF), "utf8");
  assert.match(area, /^## Projects\n- \[Acme website\]\(\.\.\/\.\.\/projects\/acme-website\/project\.md\) — Active$/m);
  assert.match(area, /^area: area-2m7c4h8n$/m);
  assert.match(area, /^generated_from: \[area-2m7c4h8n, dec-7k2m9q4x, prj-9x4t1b7e\]$/m);
  const log = await readFile(join(dir, DECISION_LOG), "utf8");
  assert.match(log, /Use Postgres row-level security/, "the decision log lists every decision, whatever its lifecycle");

  const only = await brain(["views", "--area", "area-2m7c4h8n", "--check", "--brain", dir, "--now", NOW, "--json"]);
  assert.deepEqual([only.code, only.json.data.projects, only.json.data.areas, only.json.data.unchanged], [0, 0, 1, [AREA_BRIEF]]);
  const lint = await brain(["lint", "--brain", dir, "--json"]);
  assert.equal(lint.json.data.errors, 0, JSON.stringify(lint.json.data.issues));
});

test("a decision archived with no successor is in neither section of the decision log; a superseded one and a draft stay (schema §16.2)", async (context) => {
  const dir = await fixtureCopy(context);
  await writeFile(join(dir, "knowledge/decisions/2026-12-05-use-postgres-row-level-security.md"), `---
id: dec-4h6j8k2m
type: decision
title: Use Postgres row-level security
summary: Acme uses row-level security on every table.
lifecycle: archived
date: 2026-12-05
assessment: accepted
projects: [prj-9x4t1b7e]
sources: [mtg-8c4n2p7w]
created: 2026-12-05
updated: 2026-12-05
---

## Decision
Use row-level security.
`);

  const run = await brain(["views", "--brain", dir, "--now", NOW, "--json"]);
  assert.equal(run.code, 0, run.stdout);
  const log = await readFile(join(dir, DECISION_LOG), "utf8");
  assert.equal(run.json.data.written.includes(DECISION_LOG), false, "the archived decision changes nothing in the log");
  assert.match(log, /## Current\n- 2026-12-03 — \[Use Supabase for auth\]\([^)]+\) — waiting for your decision — supersedes [^\n]+\n\n## Superseded\n- 2026-10-01 → 2026-12-03 — \[Use Firebase for auth\]/, "the draft and the superseded decision stay");
  assert.doesNotMatch(log, /Use Postgres row-level security|dec-4h6j8k2m/, "the archived decision is in neither section nor generated_from");
});

test("the decision log marks a draft as waiting for your decision and links a reviewed one here, but in Notion links neither (0099); approved, it reads as reviewed (CC-261)", async (context) => {
  const dir = await fixtureCopy(context);
  const draftPath = "knowledge/decisions/2026-12-05-use-postgres-row-level-security.md";
  await writeFile(join(dir, draftPath), `---
id: dec-4h6j8k2m
type: decision
title: Use Postgres row-level security
summary: Acme uses row-level security on every table.
lifecycle: draft
date: 2026-12-05
assessment: accepted
projects: [prj-9x4t1b7e]
sources: [mtg-8c4n2p7w]
notion: 4c5d6e7f-8a9b-4c0d-8e1f-2a3b4c5d6e7f
created: 2026-12-05
updated: 2026-12-05
---

## Decision
Use row-level security.
`);
  await writeFile(join(dir, "knowledge/decisions/2026-11-20-use-auth0-for-auth.md"), `---
id: dec-3g5h7j9k
type: decision
title: Use Auth0 for auth
summary: Acme considered Auth0.
lifecycle: draft
date: 2026-11-20
assessment: superseded
valid_until: 2026-12-03
projects: [prj-9x4t1b7e]
sources: [mtg-8c4n2p7w]
relations:
  - type: superseded_by
    target: dec-7k2m9q4x
created: 2026-11-20
updated: 2026-11-20
---

## Decision
Use Auth0.
`);
  await approveNote(dir, "knowledge/decisions/2026-12-03-use-supabase-for-auth.md");
  const supabasePath = join(dir, "knowledge/decisions/2026-12-03-use-supabase-for-auth.md");
  await writeFile(supabasePath, (await readFile(supabasePath, "utf8")).replace("lifecycle: reviewed\n", "lifecycle: reviewed\nnotion: 5d6e7f8a-9b0c-4d1e-8f2a-3b4c5d6e7f8a\n"));

  const run = await brain(["views", "--brain", dir, "--now", NOW, "--json"]);
  assert.equal(run.code, 0, run.stdout);
  const log = await readFile(join(dir, DECISION_LOG), "utf8");
  assert.match(log, /^## Current\n- 2026-12-05 — \[Use Postgres row-level security\]\(\.\.\/\.\.\/knowledge\/decisions\/2026-12-05-use-postgres-row-level-security\.md\) — waiting for your decision\n- 2026-12-03 — \[Use Supabase for auth\]\([^)]+\) — accepted — supersedes /m);
  assert.match(log, /^- 2026-11-20 → 2026-12-03 — \[Use Auth0 for auth\]\([^)]+\) — waiting for your decision — superseded by \[Use Supabase for auth\]/m);
  assert.match(log, /^generated_from: \[dec-2p9f6h1r, dec-3g5h7j9k, dec-4h6j8k2m, dec-7k2m9q4x, prj-9x4t1b7e\]$/m, "the drafts keep their place in the history");

  const render = await brain(["sync", "render", "--brain", dir, "--ids", "prj-9x4t1b7e", "--now", NOW, "--json"]);
  assert.equal(render.code, 0, render.stdout);
  const section: string = render.json.data.items[0].sections["Decision log"];
  assert.match(section, /^- 2026-12-05 — Use Postgres row-level security — waiting for your decision$/m, "the draft is marked, with no link");
  assert.match(section, /^- 2026-12-03 — Use Supabase for auth — accepted — supersedes /m, "the reviewed one is its title, with no link");
  assert.doesNotMatch(section, /4c5d6e7f8a9b4c0d8e1f2a3b4c5d6e7f|5d6e7f8a9b0c4d1e8f2a3b4c5d6e7f8a/);

  await approveNote(dir, draftPath);
  const again = await brain(["views", "--brain", dir, "--now", NOW, "--json"]);
  assert.equal(again.code, 0, again.stdout);
  assert.ok(again.json.data.written.includes(DECISION_LOG), "the log is rewritten");
  const approved = await readFile(join(dir, DECISION_LOG), "utf8");
  assert.match(approved, /^- 2026-12-05 — \[Use Postgres row-level security\]\([^)]+\) — accepted$/m);
  assert.doesNotMatch(approved, /Use Postgres row-level security\]\([^)]+\) — waiting for your decision/);
});

const ACME = "prj-9x4t1b7e";
const CLIENTS = "area-2m7c4h8n";
const REPORT = "src-6k2v8n4t";

const decisionBy = (dir: string, id: string, title: string, date: string, extra: Record<string, unknown>) =>
  put(dir, `knowledge/decisions/${date}-${id}.md`, { id, type: "decision", title, summary: `${title}.`, lifecycle: "reviewed", date, assessment: "accepted", projects: [ACME], sources: [REPORT], created: date, updated: date, ...extra }, "## Decision\nYes.\n");
const questionBy = (dir: string, id: string, title: string, created: string, extra: Record<string, unknown>) =>
  put(dir, `knowledge/questions/${id}.md`, { id, type: "question", title, summary: `${title}.`, lifecycle: "reviewed", kind: "question", projects: [ACME], sources: [REPORT], created, updated: created, ...extra }, "Asked.\n");

async function vendorReport(dir: string): Promise<void> {
  const file = join(dir, "source.json");
  await writeFile(file, JSON.stringify({ notes: [{ type: "source", id: REPORT, title: "Vendor report", frontmatter: { source_key: `file:sha256:${"a".repeat(64)}`, kind: "document", file_name: "vendor-report.md", converter: "verbatim" }, body: "Use Stripe.\n" }] }));
  const run = await brain(["note", "new", "--input", file, "--brain", dir, "--now", NOW, "--json"]);
  assert.equal(run.code, 0, run.stdout);
  await rm(file);
}

async function documentDecisions(dir: string, marked = true): Promise<void> {
  const stance = (value: string) => marked ? { stance: value } : {};
  await decisionBy(dir, "dec-4h6j8k2m", "Use Stripe", "2026-12-05", stance("conclusion"));
  await decisionBy(dir, "dec-5h6j8k2m", "Acme renewed", "2026-12-04", { ...stance("fact"), assessment: "contested" });
  await decisionBy(dir, "dec-6h6j8k2m", "Use Paddle", "2026-12-02", { relations: [{ type: "supersedes", target: "dec-8h6j8k2m" }] });
  await decisionBy(dir, "dec-7h6j8k2m", "Use Adyen", "2026-12-01", { ...stance("conclusion"), lifecycle: "draft" });
  await decisionBy(dir, "dec-8h6j8k2m", "Use cheques", "2026-11-01", { ...stance("fact"), lifecycle: "archived", assessment: "superseded", valid_until: "2026-12-02", relations: [{ type: "superseded_by", target: "dec-6h6j8k2m" }] });
  await questionBy(dir, "que-4h6j8k2m", "Move the launch to April?", "2026-12-05", stance("recommendation"));
  await questionBy(dir, "que-5h6j8k2m", "Could the vendor close?", "2026-12-04", { ...stance("recommendation"), kind: "risk" });
  await questionBy(dir, "que-6h6j8k2m", "Who signs?", "2026-12-03", {});
}

test("a decision or a recommendation from someone else's document names the document, in the Brief, the area Brief and the Decision log (schema §16.1 to §16.3)", async (context) => {
  const dir = await fixtureCopy(context);
  await vendorReport(dir);
  await documentDecisions(dir);
  const run = await brain(["views", "--brain", dir, "--now", NOW, "--json"]);
  assert.equal(run.code, 0, run.stdout);

  for (const path of [BRIEF, AREA_BRIEF]) {
    const view = await readFile(join(dir, path), "utf8");
    const lines = view.split("\n").map((line) => line.replace(/\]\([^)]+\)/, "]"));
    const section = (heading: string) => lines.slice(lines.indexOf(heading) + 1, lines.indexOf("", lines.indexOf(heading)));
    assert.deepEqual(section("## Recent decisions"), [
      "- 2026-12-05 — [Use Stripe] (from Vendor report)",
      "- 2026-12-04 — [Acme renewed] (from Vendor report, contested)",
      "- 2026-12-02 — [Use Paddle] (accepted)",
    ], path);
    assert.deepEqual(lines.slice(lines.indexOf("## Open questions and risks") + 1).slice(0, 3), [
      "- [Move the launch to April?] (from Vendor report)",
      "- [Could the vendor close?] (risk, from Vendor report)",
      "- [Who signs?]",
    ], path);
    assert.match(view, /^generated_from: \[.*src-6k2v8n4t.*\]$/m, path);
  }
  const log = await readFile(join(dir, DECISION_LOG), "utf8");
  assert.match(log, /\[Use Stripe\]\([^)]+\) — from Vendor report$/m);
  assert.match(log, /\[Acme renewed\]\([^)]+\) — from Vendor report, contested$/m);
  assert.match(log, /\[Use Paddle\]\([^)]+\) — accepted — supersedes /);
  assert.match(log, /\[Use Adyen\]\([^)]+\) — waiting for your decision$/m);
  assert.match(log, /\[Use cheques\]\([^)]+\) — from Vendor report — superseded by \[Use Paddle\]/);
  const lint = await brain(["lint", "--brain", dir, "--json"]);
  assert.equal(lint.json.data.errors, 0, JSON.stringify(lint.json.data.issues));
  assert.deepEqual(lint.json.data.issues.filter((issue: { rule: string }) => issue.rule === "view-stale"), []);
});

test("the document is named by its title, cut and escaped, or as someone else's document when no one title is clear (schema §16.1)", () => {
  const note = (id: string, type: string, attributes: Record<string, unknown>): Note => ({ id, type, path: type === "project" ? "projects/acme/project.md" : `${id}.md`, attributes: { title: id, ...attributes }, body: "", raw: "" });
  const project = note(ACME, "project", {});
  const document = (id: string, title: string, kind = "document") => note(id, "source", { title, kind });
  const shown = (sources: string[], ...notes: Note[]) => {
    const decision = note("dec-4h6j8k2m", "decision", { title: "D", date: "2026-12-05", assessment: "accepted", lifecycle: "reviewed", stance: "fact", projects: [ACME], sources });
    const view = deriveView(project, "brief", [project, decision, ...notes]);
    return { words: /^- 2026-12-05 — \[D\]\([^)]+\) \((.*)\)$/m.exec(view.generatedBlock)?.[1], from: view.generatedFrom.filter((id) => id.startsWith("src-")) };
  };
  const unnamed = { words: "from someone else's document", from: [] };

  assert.deepEqual(shown(["src-a", "src-b"], document("src-a", "Vendor report"), document("src-b", "Vendor report")), { words: "from Vendor report", from: ["src-a", "src-b"] }, "two versions with one title");
  assert.deepEqual(shown(["src-a", "src-b"], document("src-a", "Vendor report"), document("src-b", "My note", "note")), { words: "from Vendor report", from: ["src-a"] }, "only the document is named");
  assert.deepEqual(shown(["src-a", "src-b"], document("src-a", "Vendor report"), document("src-b", "Audit")), unnamed, "two documents");
  assert.deepEqual(shown(["mtg-a"], note("mtg-a", "meeting", {})), unnamed, "no document");
  assert.deepEqual(shown(["src-a"], document("src-a", "  ")), unnamed, "an empty title");
  assert.deepEqual(shown(["src-a", "src-b"], document("src-a", "Vendor report")), unnamed, "a source the exclusion rule leaves out");
  assert.deepEqual(shown(["src-a"], { ...document("src-a", "Vendor report"), titleWithheld: true } as Note), unnamed, "a withheld title");

  assert.equal(shown(["src-a"], document("src-a", "Report\n[v2](https://example.com)")).words, "from Report \\[v2\\](https://example.com)");
  const fifty = `${"word ".repeat(9)}words`;
  assert.equal(fifty.length, 50);
  assert.equal(shown(["src-a"], document("src-a", fifty)).words, `from ${fifty}`);
  assert.equal(shown(["src-a"], document("src-a", `${fifty} more`)).words, `from ${fifty}…`);
  assert.equal(shown(["src-a"], document("src-a", `${fifty}mith`)).words, `from ${"word ".repeat(9).trim()}…`);
  assert.equal(shown(["src-a"], document("src-a", "x".repeat(60))).words, `from ${"x".repeat(50)}…`);
});

test("after an upgrade the changed lines are written once, in the brain and in Notion, and then nothing (schema §16)", async (context) => {
  const dir = await fixtureCopy(context);
  const views = () => brain(["views", "--brain", dir, "--now", NOW, "--json"]);
  const publish = async (): Promise<Array<[string, string[]]>> => {
    const render = await brain(["sync", "render", "--changed", "--brain", dir, "--now", NOW, "--json"]);
    assert.equal(render.code, 0, render.stdout);
    const items = render.json.data.items as Array<{ id: string; page_id: string | null; properties: Record<string, unknown>; published: Record<string, unknown> }>;
    const file = join(dir, "record.json");
    await writeFile(file, JSON.stringify({ records: items.map((item, index) => ({ id: item.id, notion: item.page_id ?? `10000000-0000-4000-8000-${String(index).padStart(12, "0")}`, synced_at: NOW, published: item.published })) }));
    if (items.length > 0) {
      const record = await brain(["sync", "record", "--input", file, "--brain", dir, "--now", NOW, "--json"]);
      assert.equal(record.code, 0, record.stdout);
    }
    await rm(file);
    return items.map((item) => [item.id, Object.keys(item.properties)]);
  };
  await vendorReport(dir);
  await documentDecisions(dir, false);
  assert.equal((await views()).code, 0);
  for (let run = 0; run < 3 && (await publish()).length > 0; run += 1);
  assert.deepEqual(await publish(), [], "Notion is in step with the lines of the version before");
  const before = await readFile(join(dir, BRIEF), "utf8");
  assert.match(before, /\[Use Stripe\]\([^)]+\) \(accepted\)/);

  await documentDecisions(dir);
  assert.deepEqual((await views()).json.data.written, [AREA_BRIEF, BRIEF, DECISION_LOG]);
  const after = await readFile(join(dir, BRIEF), "utf8");
  assert.match(after, /\[Use Stripe\]\([^)]+\) \(from Vendor report\)/);
  const sent = await publish();
  assert.deepEqual(sent.map(([id]) => id).sort(), [CLIENTS, ACME], "one update for each page that shows such a line");

  assert.deepEqual((await views()).json.data.written, []);
  assert.equal(await readFile(join(dir, BRIEF), "utf8"), after);
  assert.deepEqual(await publish(), []);
});

test("briefs change to Spanish at their next rebuild, and back to the same English bytes", async (context) => {
  const dir = await fixtureCopy(context);
  const paths = [AREA_BRIEF, BRIEF, DECISION_LOG];
  const blocks = () => Promise.all(paths.map(async (path) => /<!-- @generated:start -->[^]*<!-- @generated:end -->/.exec(await readFile(join(dir, path), "utf8"))![0]));
  const speak = (value: string) => brain(["config", "set", "settings.language", JSON.stringify(value), "--brain", dir]);
  const rebuild = async () => (await brain(["views", "--brain", dir, "--now", NOW, "--json"])).json.data.written;
  const stale = async () => (await brain(["lint", "--brain", dir, "--json"])).json.data.issues.filter((issue: { rule: string }) => issue.rule === "view-stale").length;
  const english = await blocks();
  await speak("es");
  assert.deepEqual(await blocks(), english, "the setting alone rewrites nothing");
  assert.deepEqual(await rebuild(), paths);
  const [area, brief, log] = await blocks();
  assert.deepEqual([...brief!.matchAll(/^## (.+)$/gm)].map(([, heading]) => heading), ["Estado", "Objetivo", "Personas", "Decisiones recientes", "Preguntas y riesgos abiertos", "Reuniones recientes", "Documentos"]);
  assert.match(brief!, /^- Estado: Active · Prioridad: High \(datos del \d{4}-\d{2}-\d{2}\) \(\[proyecto\]\(project\.md\)\)$/m);
  assert.match(brief!, /^- Nada revisado todavía: 1 nota espera tu decisión$/m);
  assert.match(area!, /^## Proyectos\n- \[Acme website\]\([^)]+\) — Active$/m);
  assert.match(log!, /^## Vigentes\n- 2026-12-03 — \[Use Supabase for auth\]\([^)]+\) — espera tu decisión — reemplaza a \[/m);
  assert.match(log!, /^## Reemplazadas\n- .+ → .+ — \[.+\]\([^)]+\) — reemplazada por \[/m);
  assert.deepEqual([await stale(), await rebuild()], [0, []]);
  await speak("en");
  assert.deepEqual(await rebuild(), paths);
  assert.deepEqual(await blocks(), english);
});

test("in Spanish a document someone else wrote is named, and the kinds of a Document and of a decision are said", () => {
  const make = (id: string, type: string, attributes: Record<string, unknown>): Note => ({ id, type, path: `knowledge/${id}.md`, attributes: { id, type, title: id, lifecycle: "reviewed", projects: ["prj-aaaaaaa1"], ...attributes }, body: "", raw: "" }) as unknown as Note;
  const project = { ...make("prj-aaaaaaa1", "project", {}), path: "projects/a/project.md" };
  const notes = [
    project,
    make("src-aaaaaaa1", "source", { kind: "document", title: "Vendor report" }),
    make("dec-aaaaaaa1", "decision", { date: "2026-12-05", assessment: "contested", stance: "fact", sources: ["src-aaaaaaa1"] }),
    make("dec-aaaaaaa2", "decision", { date: "2026-12-04", assessment: "accepted", stance: "fact", sources: [] }),
    make("dec-aaaaaaa3", "decision", { date: "2026-12-03", assessment: "accepted" }),
    make("qst-aaaaaaa1", "question", { created: "2026-12-05", kind: "risk", task: "c0000000-0000-4000-8000-000000000001" }),
    ...Array.from({ length: 11 }, (_, n) => make(`ref-aaaaaa${n + 10}`, "reference", { origin: "promoted", updated: "2026-12-05" })),
  ];
  const block = inLanguage("es", () => deriveView(project, "brief", notes, { documents: true })).generatedBlock;
  for (const end of [") (de Vendor report, en duda)", ") (de un documento de otra persona)", ") (aceptada)", ") (riesgo) · [tarea](https://www.notion.so/c0000000000040008000000000000001)", ") — decisión", "\n- 1 más"]) assert.ok(block.includes(`${end}\n`), `${end}\n${block}`);
  assert.match(block, /^## Documentos$/m);
});
