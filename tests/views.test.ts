import assert from "node:assert/strict";
import { readFile, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { test } from "node:test";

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

  // A reviewed decision is listed; a second, draft one is left out with no waiting line.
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
  // An answered question leaves Open questions even when reviewed.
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
  // A synthetic draft that once had a Draft row (a page from before 0.9.1): its line still links nowhere in Notion (0071).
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
  // A draft under Superseded (not one the CLI writes itself) is marked after its link.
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
  // The fixture's Supabase decision is reviewed here.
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
  // Since 0.16.0 a decision has no page (0099): the reviewed one is its title alone too, and no old page id is sent.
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
