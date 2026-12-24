import assert from "node:assert/strict";
import { readdir, readFile } from "node:fs/promises";
import { join } from "node:path";
import { test } from "node:test";

import { notionMigrations, notionMigrationsLine } from "../src/lib/notion-migrations.ts";
import { buildSnapshot } from "../src/lib/sync-snapshot.ts";

const root = join(import.meta.dirname, "..");
const read = (path: string) => readFile(join(root, path), "utf8");
const FILE = "0033-sort-home-on-the-top-page-the-areas-buttons-and-no-example-rows.md";
const MIGRATION = `notion/migrations/${FILE}`;
const DECISION = "decisions/0136-sort-home-on-the-top-page-the-areas-buttons-and-a-template-without-example-rows.md";

function between(text: string, from: string, to: string): string {
  const start = text.indexOf(from);
  assert.ok(start >= 0, `has ${from}`);
  const end = text.indexOf(to, start + from.length);
  return text.slice(start, end < 0 ? undefined : end);
}

function rows(section: string): string[][] {
  return section.split("\n").filter((l) => l.trimStart().startsWith("|")).map((l) => l.trim().split("|").slice(1, -1).map((c) => c.trim())).slice(2);
}

const SORT_TABS = ["Meetings", "Inbox", "Documents", "Projects", "Goals", "Tasks"];
const SORT_VIEWS = ["8b", "8c", "8d", "8e", "8f", "8a"];
const AREA_BUTTONS = ["New project", "New task", "New meeting", "New goal", "Quick capture"];
const AREA_BUTTON_DATABASES = ["Projects", "Tasks", "Meetings", "Goals", "Inbox"];
const PROJECTS_TABS = ["Active", "Deadlines", "By area", "Gone quiet", "Done"];
const MEETINGS_TABS = ["Calendar", "Review", "Upcoming", "Ready", "Ingested"];
const ARCHIVE_TABS = ["Projects", "Documents", "Goals", "Areas", "People", "Orgs"];
const STEPS = ["### A1 · ", "### A2 · ", "### A3 · ", "### A4 · ", "### A5 · ", "### A6 · ", "### A7 · ", "### A8 · ", "### B1 · ", "### C1 · ", "### C2 · ", "### L1 · "];

test("migration 0033 is 0.20.0's one migration, the newest, in parts A, B and C, with the version last", async () => {
  const files = (await readdir(join(root, "notion/migrations"))).filter((f) => /^\d{4}-/.test(f)).sort();
  assert.ok(files.includes(FILE));
  const migration = await read(MIGRATION);
  const order = ["## Part A · ", ...STEPS.slice(0, 8), "## Part B · ", "### B1 · ", "## Part C · ", "### C1 · ", "### C2 · ", "## The last steps", "### L1 · ", "## What this migration doesn't do", "## Verify"];
  const at = order.map((h) => migration.indexOf(h));
  at.forEach((i, n) => assert.ok(i >= 0, `${order[n]} is there`));
  assert.deepEqual([...at].sort((a, b) => a - b), at, "in order");
  assert.match(migration, /Needs migration 0032\./);
  assert.match(migration, /change it to `Template version: 0033`/);
  assert.match(migration, /- \[ \] \*\(API\)\* The top page's text holds `Template version: 0033`, read through its callouts and columns\./);
  assert.match(migration, /Part C · Home on the top page \(optional\)/);
  assert.match(migration, /\*\*Nothing depends on it:\*\* the brain never reads or writes Home/);
  const readme = await read("notion/migrations/README.md");
  assert.match(readme, new RegExp(`\\[0033\\]\\(${FILE.replace(/\./g, "\\.")}\\)[^\\n]*0\\.20\\.0's one migration[^\\n]*decision 0136; CC-493 \\(release 0\\.20\\.0\\) \\|$`, "m"));
});

test("every step says who does it, how to tell it is done, and how it is read back", async () => {
  const migration = await read(MIGRATION);
  for (const step of STEPS) {
    const heading = migration.slice(migration.indexOf(step)).split("\n")[0]!;
    assert.match(heading, /agent|by hand/, `${heading}: says who`);
    const body = between(migration, step, "\n###");
    assert.match(body, /\*\*Already done\?\*\*/, `${heading}: has its check`);
    assert.match(body, /\*\*Read back|What you should see/, `${heading}: says how it is checked`);
  }
  for (const step of ["### A8 · ", "### C1 · ", "### C2 · "]) assert.match(migration.slice(migration.indexOf(step)).split("\n")[0]!, /optional/);
  assert.match(migration, /\*\*Nothing of yours is deleted\.\*\*/);
  assert.match(migration, /\*\*It adds no database, property, option, relation, formula, automation or paid-plan feature\.\*\*/);
  assert.match(migration, /\*\*The brain and the CLI change in nothing\*\*/);
  assert.doesNotMatch(migration, /erase_content/);
});

test("Sort: the design, the views guide, Prompt 7i and 0033's A1 hold the same tabs, in the author's order, with 0120's views", async () => {
  const design = await read("docs/notion-space-design.md");
  const sortRow = design.split("\n").find((l) => l.startsWith("| **Sort** ("))!;
  assert.ok(sortRow, "the design's Sort row");
  assert.ok(sortRow.includes(SORT_TABS.map((t) => `**${t}**`).join(" · ")), "the design's order");
  assert.ok(sortRow.includes("the views 8b, 8c, 8d, 8e, 8f and 8a"));
  const guide = await read("notion/views-guide.md");
  const section = between(guide, "## 7a. Sort", "## 8. Archive");
  const views = rows(between(section, "| # | Tab | View name |", "\n\n"));
  assert.deepEqual(views.map(([id]) => id), SORT_VIEWS);
  assert.deepEqual(views.map(([, tab]) => tab!.replace(/\s*\*\([^)]*\)\*/g, "")), SORT_TABS);
  const prompt = await read("notion/prompts/07i-sort.md");
  const promptTabs = [...prompt.matchAll(/^(?:\[[A-Za-z]+\] )?\d\. Tab "([^"]+)", named "([^"]+)"/gm)].map((m) => [m[1], m[2]]);
  assert.deepEqual(promptTabs, views.map(([, tab, name]) => [tab!.replace(/\s*\*\([^)]*\)\*/g, ""), name]), "Prompt 7i's tabs and names are the guide's");
  assert.match(prompt, /one tabs block, with no heading above it/);
  const a1 = between(await read(MIGRATION), "### A1 · ", "\n### A2");
  assert.ok(a1.includes(SORT_TABS.map((t) => `**${t}**`).join(", ")), "A1's order");
  assert.match(a1, /\*\*Move to\*\* → \*\*Sort\*\*/);
  const home = between(guide, "## 1. Home", "## 2. Tasks");
  assert.doesNotMatch(between(home, "| # | Tab | View name |", "\n\n"), /with no place|\| 2 \| — \| To review/);
  const homePrompt = await read("notion/prompts/07a-home.md");
  assert.doesNotMatch(between(homePrompt, "```text", "\n```\n"), /Needs a place|Needs you|"To review"/);
  for (const path of ["notion/prompts/08-navigation.md", "notion/views-guide.md"]) assert.match(await read(path), /Knowledge · Sort · Archive/, path);
  const pages = between(await read("notion/prompts/01-pages.md"), "```text", "\n```\n");
  assert.ok(pages.indexOf('"Sort"') > pages.indexOf('"Knowledge"'));
  assert.doesNotMatch(pages, /^"Home"$/m);
});

test("the Areas buttons: the design, the views guide, Prompt 6 and 0033's A5 name the same five, each setting Area to the page", async () => {
  const design = between(await read("docs/notion-space-design.md"), "**The Areas page template's buttons", "**Alert is pinned");
  const fromDesign = rows(between(design, "| Button | Database |", "\n\n"));
  assert.deepEqual(fromDesign.map(([b, db]) => [b, db]), AREA_BUTTONS.map((b, i) => [b, AREA_BUTTON_DATABASES[i]]));
  assert.match(design, /\*\*Area = This page\*\*/);
  assert.match(design, /`notion\.tasks\.new_task_status`/);
  const guide = between(await read("notion/views-guide.md"), "### The Areas page template", "### The Projects page template");
  const fromGuide = rows(between(guide, "| Button | Action | Module |", "\n\n"));
  assert.deepEqual(fromGuide.map(([b]) => b), AREA_BUTTONS);
  for (const [button, action] of fromGuide) assert.match(action!, /Area = This page/, button);
  const prompt = between(await read("notion/prompts/06-templates.md"), "- Areas (", "[Planning] - Goals:");
  assert.deepEqual([...prompt.matchAll(/button "([^"]+)": Add page to "([^"]+)", set Area = this page/g)].map((m) => [m[1], m[2]]), AREA_BUTTONS.map((b, i) => [b, AREA_BUTTON_DATABASES[i]]));
  assert.ok(prompt.indexOf('button "Quick capture"') < prompt.indexOf("Then a tabs block"), "the buttons come before the tabs");
  const a5 = between(await read(MIGRATION), "### A5 · ", "\n### A6");
  assert.deepEqual(rows(between(a5, "| Button | Add page to |", "\n\n")).map(([b, db]) => [b, db]), AREA_BUTTONS.map((b, i) => [b, AREA_BUTTON_DATABASES[i]]));
  assert.match(a5, /\*\*before any catch-up\*\*/);
  for (const text of [design, a5]) {
    assert.match(text, /Quick capture \| [^\n]*Brain Status:? Ready/);
    assert.match(text, /New meeting \| [^\n]*Brain Status stays New|New meeting \| [^\n]*Leave Brain Status: New/);
  }
});

test("the Spaces' tabs: no Questions or Risks in Tasks, Done and no Factories in Projects, no Inbox in Knowledge", async () => {
  const tasks = await read("notion/prompts/07g-tasks.md");
  assert.doesNotMatch(between(tasks, "```text", "\n```\n"), /Tab "Questions"|Tab "Risks"/);
  assert.match(tasks, /add seven tabs/, "six until 0.23.0, when migration 0034 added For the brain");
  const projects = await read("notion/prompts/07c-projects.md");
  assert.match(projects, /5\. Tab "Done": List, named "What's finished\?": filter Status is Done;/);
  assert.doesNotMatch(projects, /Tab "Factories"/);
  assert.doesNotMatch(between(await read("notion/prompts/07f-knowledge.md"), "```text", "\n```\n"), /Tab "Inbox"/);
  const guide = await read("notion/views-guide.md");
  const tasksTabs = rows(between(between(guide, "## 2. Tasks", "## 3. Meetings"), "| # | Tab |", "\n\n")).map((r) => r[1]);
  assert.deepEqual(tasksTabs, ["Today", "Upcoming", "No date", "Waiting On", "Someday", "Done", "For the brain"]);
  const projectTabs = rows(between(between(guide, "## 4. Projects", "## 5. Plan"), "| # | Tab |", "\n\n")).map((r) => r[1]);
  assert.deepEqual(projectTabs, PROJECTS_TABS);
  const knowledgeTabs = rows(between(between(guide, "## 7. Knowledge", "## 7a. Sort"), "| Tab |", "\n\n")).map((r) => r[0]!.replace(/\s*\*\([^)]*\)\*/g, ""));
  assert.ok(!knowledgeTabs.includes("Inbox"));
  assert.match(await read("spec/schema.md"), /- `kind` \(0099 §4, from 0\.16\.0\): a select property with the options Task, Question and Risk/);
});

test("B1 rewrites only the old gray line, in place, from the texts migrations 0003 and 0015 wrote, to the design's line", async () => {
  const b1 = between(await read(MIGRATION), "### B1 · ", "\n## Part C");
  const m0003 = await read("notion/migrations/0003-look-pass.md");
  const m0015 = await read("notion/migrations/0015-workflow-settings-on-projects-and-areas.md");
  const olds = [...b1.matchAll(/^- \([abc]\) `([^`]+)`/gm)].map((m) => m[1]!);
  assert.equal(olds.length, 3);
  assert.ok(m0003.includes(olds[0]!), "(a) is 0003's API line");
  assert.ok(olds[1] === olds[0]!.replace(" above", ""), "(b) is 0003's by-hand line");
  assert.ok(m0015.includes(olds[2]!), "(c) is 0015's line");
  const current = "The brain writes only inside its toggles: Project brief and Decision log, and Workflow or Repo tasks when you connect work or link a repo.";
  assert.ok(b1.includes(`\`${current}\``));
  assert.ok((await read("docs/notion-space-design.md")).includes(current));
  for (const old of olds) assert.ok(old.startsWith("Brief and Decision log") || old.startsWith("The brain writes only inside its toggles: Brief and Decision log"));
  assert.ok(!current.startsWith("The brain writes only inside its toggles: Brief and Decision log"), "the current line is never matched");
  assert.match(b1, /`PATCH \/v1\/blocks\/\{id\}`/);
  assert.match(b1, /Never through the MCP's update-a-block tool/);
  assert.match(b1, /a page with two such paragraphs; a paragraph that starts with those first words but goes on in words of yours/);
  assert.match(b1, /its id, its colour and its text's style kept/);
  assert.ok(b1.includes('"text": { "content": "<the current line>" }, "annotations": <the annotations it read> } ], "color": "<the colour it read>"'), "the text's style is sent back");
  assert.match(b1, /a paragraph whose `rich_text` items don't all have the same annotations/);
  assert.match(b1.slice(b1.indexOf("**Read back**")), /the text's `annotations` \(italic, bold, colour and the rest\) are the ones read before the change/);
  assert.match(b1, /\*\*Your space ran B1 before this correction/);
  assert.match(between(await read(MIGRATION), "\nPart B:", "\nPart C"), /kept its id, its colour and its text's annotations/);
  assert.match(b1, /the agent shows the count of pages it will change/);
});

test("the agent notes are in the README, and 0033 points at them", async () => {
  const readme = await read("notion/migrations/README.md");
  const notes = between(readme, "## Notes for the agent (every migration)", "## Migrations");
  assert.match(notes, /API-update-a-block can't rename a heading: it nests the body under a "type" field, and Notion answers 400 \("body\.heading_2 should be defined"\)/);
  assert.ok(notes.includes('"annotations": <the annotations it read>'), "a rewritten text keeps its style");
  assert.match(notes, /direct `PATCH \/v1\/blocks\/\{id\}`/);
  assert.match(notes, /"archived" defaults to true, so a call through it that leaves out `archived: false` moves the block to the trash/);
  assert.match(notes, /pick the one under the top page that holds Brain Data, as \[\.\.\/brain-assistant\.md\]\(\.\.\/brain-assistant\.md\)'s Setup step 2 does/);
  assert.match(notes, /0032-alert-archive-cancelled-people-countdown-and-needs-a-place\.md\)'s A12/);
  const migration = await read(MIGRATION);
  assert.ok(migration.includes("[the agent notes](README.md#notes-for-the-agent-every-migration)"));
  assert.match(migration, /The last note holds for \[migration 0032\]\(0032-[^)]*\)'s A12 too/);
  assert.doesNotMatch(await read("notion/migrations/0032-alert-archive-cancelled-people-countdown-and-needs-a-place.md"), /Notes for the agent/, "0032 is not edited");
});

test("the template has no Example rows; setup's search and the guard stay, for duplicates of older templates", async () => {
  const template = await read("notion/TEMPLATE.md");
  assert.match(template, /\*\*Its databases are empty:\*\* from 0\.20\.0 it carries no Example rows/);
  assert.match(template, /7\. \*\*No Example rows\*\* \(0\.20\.0,/);
  assert.doesNotMatch(template, /These are examples\./);
  const examples = await read("notion/template-examples.md");
  assert.match(examples, /^> \*\*Historical, from 0\.20\.0\*\*/m);
  const setup = between(await read("spec/setup.md"), "### 6.5 The Example rows", "## 7. ");
  assert.match(setup, /\*\*From 0\.20\.0 the published template carries no Example rows\*\*[^\n]*step 4 below finds none and goes on/);
  assert.match(setup, /2\. \*\*None found:\*\* log `step=connect result=done examples=0` and go on\./);
  assert.match(setup, /\*\*The guard,\*\*/);
  const areas = "a1000000-0000-4000-8000-000000000001";
  const at = "2026-12-10T08:00:00Z";
  const titles = ["Example · An area", "Ejemplo · Un área", "Example area", "Ejemplo de área", "Work · Example · one"];
  for (const [language, name] of [["en", "Name"], ["es", "Nombre"]] as const) {
    const results = titles.map((title, index) => ({ object: "page", id: `b2000000-0000-4000-8000-00000000000${index}`, last_edited_time: at, parent: { database_id: areas }, properties: { [name]: { type: "title", title: [{ plain_text: title }] } } }));
    const built = buildSnapshot([{ path: "areas.1.json", modified: at, value: { object: "list", results, has_more: false } }], { databases: { areas }, taskProperties: {}, factories: false, brain: "x", language, expected: ["areas"] }, at);
    assert.equal(built.examples_left_out, 2, language);
    assert.deepEqual(built.snapshot.rows.map((row) => row.properties.Name), titles.slice(2), language);
  }
  const design = between(await read("docs/notion-space-design.md"), "## 10. The published Notion template", "### 10.1");
  assert.match(design, /\*\*From 0\.20\.0 it carries no Example rows\*\*/);
});

test("Home is the top page: the System callout, the version line looked for inside callouts and columns, and the three questions", async () => {
  const design = await read("docs/notion-space-design.md");
  const homeRow = design.split("\n").find((l) => l.startsWith("| **Home** |"))!;
  assert.match(homeRow, /then the \*\*System\*\* callout \(§10: First things first, How it works, Skills, Brain Data, Archive, the line "\*\*Everyday guide\*\* · Daily actions, buttons and Notion AI prompts\."/);
  assert.match(homeRow, /\*\*Gone from Home in 0\.20\.0\*\*/);
  assert.match(homeRow, /\*\*Right column,\*\* top to bottom: the \*\*Start here\*\* callout \(§10; before 0\.20\.0 the top page's first block\); then a callout holding the buttons/);
  assert.match(design, /\| \*\*Start here\*\* callout \| [^|]*the callout sits at the top of its \*\*right column\*\*, above the buttons' callout/);
  assert.match(design, /From 0\.20\.0 \(0136 §2\) the four sentences after the bold "Start here:" are gray\./);
  assert.match(await read("notion/prompts/01-pages.md"), /add a callout with Notion's info icon\. Its text is "Start here:" in bold, then these sentences, in gray:/);
  assert.match(await read("notion/prompts/07a-home.md"), /In the right column, top to bottom:\nFirst the "Start here" callout, moved here from the top of the page, unchanged\./);
  assert.match(await read("notion/TEMPLATE.md"), /at the top of Home's right column, above the buttons' callout/);
  assert.match(await read(MIGRATION), /\*\*The right column, top to bottom:\*\* the \*\*Start here\*\* callout, the buttons' callout,/);
  for (const path of ["docs/notion-space-design.md", "notion/views-guide.md", "notion/TEMPLATE.md", MIGRATION, DECISION]) assert.doesNotMatch(await read(path), /not settled|CC-493's open question|is proposed|placeholder:/, path);
  assert.match(await read("spec/setup.md"), /including the blocks inside its callouts and its columns/);
  const labels = between(design, "**Labels on Home, the Domain home", "| Database | Template body |");
  assert.match(labels, /\*\*Three names on Home are questions\*\*[^\n]*"What's in my inbox\?", the Projects tab's view "What's active\?" and the toggle heading "What did the brain take in\?"/);
  assert.match(await read("notion/migrations/0033-sort-home-on-the-top-page-the-areas-buttons-and-no-example-rows.md"), /rename the view \*\*Inbox\*\*, in the buttons' callout, to `What's in my inbox\?`; the view \*\*Active\*\*, in the Projects tab, to `What's active\?`; and the toggle heading \*\*Taken in\*\* to `What did the brain take in\?`/);
});

test("decision 0136 is recorded, and the decisions it amends point at it", async () => {
  const decision = await read(DECISION);
  assert.match(decision, /^\*\*Status:\*\* Accepted$/m);
  assert.match(decision, /^\*\*Release:\*\* 0\.20\.0$/m);
  assert.match(decision, /- \*\*Reason:\*\* a user would have to delete them\. The author would rather show an example another way than make each user delete rows\./);
  assert.match(decision, /The Done tab's view, "What's finished\?", lists the projects whose Status is Done/);
  for (const prefix of ["0084", "0087", "0099", "0119", "0120", "0122"]) {
    const file = (await readdir(join(root, "decisions"))).find((f) => f.startsWith(`${prefix}-`))!;
    assert.match(await read(`decisions/${file}`), /\*\*(?:§[0-9 and§]+ )?[Aa]mended by:\*\* \[0136\]\(0136-[^)]+\) \(2026-12-07; 0\.20\.0\)/, `${prefix} points at 0136`);
  }
});

test("brain upgrade names 0033 to a space at 0032", async () => {
  const at0032 = await notionMigrations(root, { notion: { template_version: "0032" } });
  assert.equal(at0032.newer?.[0], FILE);
});

test("a Home button starts the left column of every Space and Archive, above the navigation, opening the top page", async () => {
  const decision = await read(DECISION);
  assert.match(decision, /every Space page \(Tasks, Meetings, Projects, Plan, Knowledge, Sort\) and Archive starts its narrow left column with a button \*\*Home\*\*, with Notion's home icon, whose one action is \*Open page\* → the top page \(Home\), above the synced Spaces navigation callout/);
  assert.match(decision, /the Home button on each Space and Archive\./);
  assert.match(await read("docs/notion-space-design.md"), /Each Space: a narrow left column holding, top to bottom, a button \*\*Home\*\*, with Notion's home icon, whose one action is \*Open page\* → the top page \(Home\)[^\n]*then the synced Spaces navigation callout;[^\n]*Archive \(on System\) has the same left column, the Home button included\./);
  const guide = await read("notion/views-guide.md");
  assert.match(between(guide, "## How a Space is arranged", "## 1. Home"), /- \*\*Left column \(narrow\),\*\* top to bottom: a button \*\*Home\*\*, with Notion's home icon[^\n]*then the synced Spaces navigation \(§10\)\. Every Space has it, Sort included, and so has Archive \(§8\)\./);
  assert.match(between(guide, "## 7a. Sort", "## 8. Archive"), /the narrow left column holds the Home button, then the synced navigation/);
  assert.match(between(guide, "## 8. Archive", "## 9. "), /Its narrow left column is a Space's: the Home button, then the navigation/);
  assert.match(between(guide, "## 10. Navigation", "## 11. "), /\*\*On each Space page,\*\* Sort included, \*\*and on Archive,\*\* add a narrow left column containing: first a button \*\*Home\*\*[^\n]*\*\*Open page\*\* → the top page[^\n]*then Tier 1 nav/);
  for (const path of [MIGRATION, "docs/notion-space-design.md", "notion/views-guide.md", "notion/prompts/07i-sort.md", DECISION]) assert.doesNotMatch(await read(path), /No button goes in that column|left column, with no button there|with no button there|with no button in it/, path);
  assert.match(await read("notion/prompts/07-spaces-views.md"), /Each Space, and Archive, has a narrow left column holding a \*\*Home\*\* button \(Notion's home icon, opening the top page\) above the navigation/);
  assert.match(await read("notion/prompts/07i-sort.md"), /Leave the left column as it is: the Home button and the navigation go there/);
  const nav = between(await read("notion/prompts/08-navigation.md"), "```text", "\n```\n");
  assert.match(nav, /and on "Archive", place in a narrow left column: first a button "Home" with Notion's home icon, whose one action is Open page → the top page "Ultimate Brain"; then the "Tier 1 nav" synced block/);
  assert.match(await read("notion/TEMPLATE.md"), /each Space and Archive start their left column with a \*\*Home\*\* button \(Notion's home icon, \*Open page\* → the top page\), above the navigation/);
  const migration = await read(MIGRATION);
  const a7 = between(migration, "### A7 · ", "\n### A8");
  assert.match(a7, /^### A7 · The Home button on each Space and Archive \(by hand\)/);
  assert.match(a7, /Notion's API can't make a button\. Do it on Tasks, Meetings, Projects, Plan, Knowledge, Sort \(those of your modules\) and Archive\./);
  assert.match(a7, /\*\*Already done\?\*\* The page's left column starts with a button that opens your top page \(Home\), above the navigation, whatever its label or icon\. Then change nothing on that page\./);
  assert.match(a7, /`\/button` → name it `Home` and pick Notion's \*\*home\*\* icon → \*\*Add action\*\* → \*\*Open page\*\* → your top page/);
  assert.match(a7, /\*\*Read back\*\* \(you\): on each of those pages, the left column starts with the Home button, and clicking it opens Home\./);
  assert.match(migration, /in this order: A1 to A8 \(A8 if you want it\), then B1,/);
  assert.match(between(migration, "## Verify", "Part B:"), /- \[ \] \*\(you\)\* Tasks, Meetings, Projects, Plan, Knowledge, Sort \(those of your modules\) and Archive each start their left column with the Home button, above the navigation; clicking it opens Home\./);
});

test("the tabs' order of Projects, Meetings and Archive is the author's, in the decision, the design, the views guide, the prompts and 0033's optional A8", async () => {
  const guide = await read("notion/views-guide.md");
  const strip = (tab: string) => tab.replace(/\s*\*\([^)]*\)\*/g, "");
  const meetings = rows(between(between(guide, "## 3. Meetings", "## 4. Projects"), "| # | Tab |", "\n\n"));
  assert.deepEqual(meetings.map((r) => r[1]), MEETINGS_TABS);
  assert.equal(meetings.find((r) => r[1] === "Review")![2], "Which minutes need review?");
  const projects = rows(between(between(guide, "## 4. Projects", "## 5. Plan"), "| # | Tab |", "\n\n"));
  assert.equal(projects.find((r) => r[1] === "Done")![2], "What's finished?");
  assert.equal(projects.find((r) => r[1] === "Done")![4], "Status is Done");
  const archive = rows(between(between(guide, "## 8. Archive", "## 9. "), "| Tab |", "\n\n"));
  assert.deepEqual(archive.map((r) => strip(r[0]!)), ARCHIVE_TABS);
  const tabs = (prompt: string) => [...between(prompt, "```text", "\n```\n").matchAll(/^(?:\[[A-Za-z]+\] )?\d\. Tab "([^"]+)"/gm)].map((m) => m[1]);
  assert.deepEqual(tabs(await read("notion/prompts/07c-projects.md")), PROJECTS_TABS);
  assert.deepEqual(tabs(await read("notion/prompts/07d-meetings.md")), MEETINGS_TABS);
  assert.deepEqual(tabs(await read("notion/prompts/07h-archive.md")), ARCHIVE_TABS);
  const design = (await read("docs/notion-space-design.md")).split("\n");
  assert.ok(design.find((l) => l.startsWith("| **Meetings** |"))!.includes(MEETINGS_TABS.join(" · ")));
  assert.ok(design.find((l) => l.startsWith("| **Projects** |"))!.includes("Active (board by Status) · Deadlines (timeline) · By area · Gone quiet · Done"));
  assert.ok(design.find((l) => l.startsWith("| **Archive** ("))!.includes("Projects (Done, Cancelled or Archived) · Documents · Goals (Achieved, Dropped or Archived) · Areas · People · Orgs (Archived)"));
  const a8 = between(await read(MIGRATION), "### A8 · ", "\n## Part B");
  assert.match(a8, /^### A8 · The tabs' order in Projects, Meetings and Archive \(by hand; optional\)/);
  for (const order of [PROJECTS_TABS, MEETINGS_TABS, ARCHIVE_TABS]) assert.ok(a8.includes(order.join(", ")), order.join(", "));
  assert.match(a8, /rename the tab \*\*To review\*\* to `Review`/);
  assert.match(between(await read(MIGRATION), "## Verify", "Part B:"), /\(A8, if you did it\) Projects' tabs read Active, Deadlines, By area, Gone quiet, Done/);
  const decision = await read(DECISION);
  for (const order of [PROJECTS_TABS, MEETINGS_TABS, ARCHIVE_TABS]) assert.ok(decision.includes(order.join(", ")), `0136: ${order.join(", ")}`);
  assert.match(decision, /^\*\*Amended by:\*\* CC-443 \(2026-12-07, before 0\.20\.0's release\)/m);
});
