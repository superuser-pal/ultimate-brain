// CC-432: migration 0032, part A (decisions 0119 §1 to §5, 0120 §2 and §3, 0121 §7): the steps, their checks and
// read-backs, the formulas against Prompt 4 and the design, the brief toggles against brain-assistant.md, the template's
// documents and the reference brain's seed. Text checks only.
import assert from "node:assert/strict";
import { readdir, readFile } from "node:fs/promises";
import { join } from "node:path";
import { test } from "node:test";

import { notionMigrations, notionMigrationsLine } from "../src/lib/notion-migrations.ts";

const root = join(import.meta.dirname, "..");
const read = (path: string) => readFile(join(root, path), "utf8");
const FILE = "0032-alert-archive-cancelled-people-countdown-and-needs-a-place.md";
const MIGRATION = `notion/migrations/${FILE}`;

function between(text: string, from: string, to: string): string {
  const start = text.indexOf(from);
  assert.ok(start >= 0, `has ${from}`);
  const end = text.indexOf(to, start + from.length);
  return text.slice(start, end < 0 ? undefined : end);
}

/** The text of each ```text block, in order. */
function blocks(text: string): string[] {
  return [...text.matchAll(/```text\n([\s\S]*?)\n```/g)].map((m) => m[1]!);
}

const PART_B = ["### B1 · ", "### B2 · ", "### B3 · ", "### B4 · ", "### B5 · ", "### B6 · ", "### B7 · ", "### B8 · "];
const STEPS = ["### A1 · ", "### A2 · ", "### A3 · ", "### A4 · ", "### A5 · ", "### A6 · ", "### A7 · ", "### A8 · ", "### A9 · ", "### A10 · ", "### A11 · ", "### A12 · "];

test("migration 0032 is 0.19.0's one migration: part A, then part B, in order, and the version last", async () => {
  const files = await readdir(join(root, "notion/migrations"));
  assert.deepEqual(files.filter((f) => f.startsWith("0032-")), [FILE]);
  const migration = await read(MIGRATION);
  const order = ["## Part A · ", ...STEPS, "### A13 · ", "## Part B · ", ...PART_B, "## The last steps", "### L1 · ", "## What this migration doesn't do", "## Verify"];
  const at = order.map((h) => migration.indexOf(h));
  at.forEach((i, n) => assert.ok(i >= 0, `${order[n]} is there`));
  assert.deepEqual([...at].sort((a, b) => a - b), at, "in order");
  assert.match(migration, /Needs migration 0031\./);
  assert.match(migration, /change it to `Template version: 0032`/);
  assert.match(migration, /- \[ \] \*\(API\)\* The System callout reads `Template version: 0032`\./);
  // Part B is CC-433's, written (tests/notion-views-and-layouts.test.ts checks its steps).
  const partB = between(migration, "## Part B · ", "\n## The last steps");
  assert.doesNotMatch(partB, /<!-- CC-433 writes this part|Not written yet/);
  assert.match(migration, /in this order: A1 to A12, then B1 to B8, then the last steps\./);
  assert.ok(migration.indexOf("after Part B, if it reads a lower number") > migration.indexOf("## Part B · "), "the version line waits for part B");
  const readme = await read("notion/migrations/README.md");
  assert.match(readme, new RegExp(`\\[0032\\]\\(${FILE.replace(/\./g, "\\.")}\\)[^\\n]*0\\.19\\.0's one migration[^\\n]*CC-432 \\(release 0\\.19\\.0\\)[^\\n]*CC-433[^\\n]*\\|$`, "m"));
  assert.equal((await read("notion/TEMPLATE.md")).match(/\| \*\*Template version\*\* \| `(\d{4})` \|/)?.[1], "0032");
});

test("every step of part A says who does it, how to tell it is done, and what it reads back", async () => {
  const migration = await read(MIGRATION);
  for (const step of [...STEPS, "### A13 · "]) {
    const heading = migration.slice(migration.indexOf(step)).split("\n")[0]!;
    assert.match(heading, /agent|by hand/, `${heading}: says who`);
    if (step === "### A13 · ") continue; // the template's copy: template-examples.md holds its checks
    const body = between(migration, step, "\n###");
    assert.match(body, /\*\*Already done\?\*\*/, `${heading}: has its check`);
    assert.match(body, /\*\*Read back|What you should see|Check it took|\*\*Already done\?\*\* The Rules hold/, `${heading}: says how it is checked`);
  }
  // Agent steps read back by the API; by-hand steps that Notion's API can't do say so.
  for (const step of ["### A1 · ", "### A2 · ", "### A3 · ", "### A4 · ", "### A9 · "]) assert.match(between(migration, step, "\n###"), /\*\*Read back/, `${step}: an API read-back`);
  for (const step of ["### A5 · ", "### A6 · ", "### A7 · ", "### A8 · ", "### A10 · ", "### A11 · "]) assert.match(between(migration, step, "\n###"), /The API can't|Tabs are made by hand/, `${step}: why by hand`);
});

test("0032 warns before any delete, deletes nothing, and adds no database, automation or paid-plan feature", async () => {
  const migration = await read(MIGRATION);
  assert.match(migration, /\*\*Nothing is deleted\*\* by Part A\. No row, property, option, view, page or block of yours goes/);
  // Part B moves and renames views by hand; what it replaces it names, and you delete it, never a row, property, page or text.
  assert.match(migration, /Part B moves and renames your views by hand; the few views and empty headings it replaces, which each step names, you delete yourself, and never a row, property, page or text of yours\./);
  assert.match(migration, /stops, says which, and asks you/);
  const doesnt = between(migration, "## What this migration doesn't do", "\n## Verify");
  assert.match(doesnt, /\*\*It deletes nothing of yours\*\*: no row, property, option, page or text\./);
  assert.match(doesnt, /\*\*It adds no database, automation or paid-plan feature\*\*/);
  assert.match(doesnt, /\*\*The brain never writes\*\* Alert, Countdown, Archived or Cancelled/);
  assert.match(doesnt, /\*\*It changes no mapped tasks database without asking\*\*/);
  // A1 never sends Cancelled alone: an option list without the old ones would delete them.
  assert.match(between(migration, "### A1 · ", "\n###"), /never send Cancelled alone/);
  // A9 renames a toggle in place, never replaces or deletes it.
  const a9 = between(migration, "### A9 · ", "\n###");
  assert.match(a9, /the block is renamed, never replaced or deleted/);
  assert.match(a9, /same number of children as before, with the same first child's id/);
  assert.doesNotMatch(migration, /erase_content/);
});

test("the formulas of A3 and A4 are Prompt 4's, and give the design's words", async () => {
  const migration = await read(MIGRATION);
  const prompt4 = await read("notion/prompts/04-formula-rollup.md");
  const fromPrompt = blocks(prompt4);
  for (const expression of blocks(between(migration, "### A3 · ", "\n### A4"))) assert.ok(fromPrompt.includes(expression), `Prompt 4 holds A3's ${expression.split("\n")[0]}`);
  const a4 = between(migration, "### A4 · ", "\n### A5");
  const rows = a4.split("\n").filter((l) => l.startsWith("| ") && !l.startsWith("| Database") && !l.startsWith("|---"));
  assert.deepEqual(rows.map((r) => r.split(" | ")[0]!.slice(2)), ["Projects", "Tasks (the default database)", "Documents", "People", "Meetings", "Inbox", "Goals"]);
  for (const row of rows) {
    const expression = /`([^`]*prop\([^`]*)`/.exec(row.split(" | ")[2]!)?.[1];
    assert.ok(expression && fromPrompt.includes(expression), `Prompt 4 holds the Alert of ${row.split(" | ")[0]}`);
  }
  // The bands and the Alert words are the design's (docs/notion-space-design.md §3.4, §3.12).
  const design = await read("docs/notion-space-design.md");
  for (const word of ["🔴 Overdue", "🟠 Due today", "🟡 ", "🟢 ", "1 day left"]) assert.ok(design.includes(word) && migration.includes(word), word);
  assert.match(design, /`⚠️ Missing: ` and what is missing, in this order, joined by `, `: Status, Priority, Area, Dates/);
  assert.match(a4, /"Status", ""\), if\(empty\(prop\("Priority"\)\), "Priority", ""\), if\(empty\(prop\("Area"\)\), "Area", ""\), if\(empty\(prop\("Dates"\)\), "Dates", ""\)/);
  assert.match(design, /`⚠️ Missing: ` and what is missing, in this order, joined by `, `: Area, Due/);
  assert.match(design, /`⚠️ Missing: Org or Email` when both are empty/);
  assert.match(design, /`⚠️ Missing: Area` when Area is empty, Brain Status is Done and Kind is not Ask, Catch-up, Weekly or Changed/);
  assert.match(a4, /prop\("Kind"\) != "Ask" and prop\("Kind"\) != "Catch-up" and prop\("Kind"\) != "Weekly" and prop\("Kind"\) != "Changed"/);
  // Countdown leaves out Cancelled on Projects and Won't Do on Tasks; Projects' old formula is gone from Prompt 4.
  assert.match(migration, /prop\("Status"\) == "Done" or prop\("Status"\) == "Cancelled", ""/);
  assert.match(migration, /prop\("Status"\) == "Done" or prop\("Status"\) == "Won't Do", ""/);
  assert.doesNotMatch(prompt4, /if\(empty\(prop\("Dates"\)\) or prop\("Status"\) == "Done", ""/);
});

/**
 * Evaluates an Alert expression of A4 on one row, for the few Notion formula forms it uses: `if`, `lets` with one
 * name, `empty`, `prop`, `and`, `or`, `==`, `!=`, `+`, a list with `.filter(current != "")`, `.length()` and `.join`.
 * An empty value is "", null or []: a relation as a list of page ids, a date as null or a string.
 */
function alert(expression: string, row: Record<string, unknown>): string {
  const js = expression
    .replace(/\blets\(m, /g, "LET(m = ")
    .replace(/\.filter\(current != ""\)/g, '.filter((current) => current != "")')
    .replace(/\.length\(\)/g, ".length")
    .replace(/\band\b/g, "&&")
    .replace(/\bor\b/g, "||")
    .replace(/\bif\(/g, "IF(")
    .replace(/\bempty\(/g, "EMPTY(")
    .replace(/\bprop\(/g, "PROP(");
  assert.doesNotMatch(js, /\b(lets|ifs|dateBetween|format|today)\(/, "the evaluator knows every form the expression uses");
  const empty = (v: unknown) => v === undefined || v === null || v === "" || (Array.isArray(v) && v.length === 0);
  const prop = (name: string) => row[name] ?? null;
  // Notion's if: both branches are values here (no side effects), so eager evaluation gives the same result.
  // eslint-disable-next-line @typescript-eslint/no-implied-eval
  return new Function("IF", "EMPTY", "PROP", "LET", `let m; return (${js});`)(
    (c: boolean, a: unknown, b: unknown) => (c ? a : b), empty, prop, (_bound: unknown, body: unknown) => body,
  ) as string;
}

test("the Alert of a closed row is empty: closed rows show no Alert (the author's answer, 2026-11-30)", async () => {
  const migration = await read(MIGRATION);
  const a4 = between(migration, "### A4 · ", "\n### A5");
  const expressions = Object.fromEntries(a4.split("\n").filter((l) => /^\| [A-Z]/.test(l) && !l.startsWith("| Database"))
    .map((l) => [l.split(" | ")[0]!.slice(2), /`([^`]*prop\([^`]*)`/.exec(l.split(" | ")[2]!)![1]!]));
  const projects = expressions["Projects"]!, tasks = expressions["Tasks (the default database)"]!, documents = expressions["Documents"]!, goals = expressions["Goals"]!;
  // An open row says what it misses; a complete one says nothing.
  assert.equal(alert(projects, { Status: "Active", Priority: null, Area: [], Dates: null }), "⚠️ Missing: Priority, Area, Dates");
  assert.equal(alert(projects, { Status: null, Priority: "High", Area: ["a"], Dates: "2026-12-01" }), "⚠️ Missing: Status");
  assert.equal(alert(projects, { Status: "Active", Priority: "High", Area: ["a"], Dates: "2026-12-01" }), "");
  assert.equal(alert(tasks, { Status: "To Do", Area: [], Due: null }), "⚠️ Missing: Area, Due");
  assert.equal(alert(tasks, { Status: "Waiting On", Area: ["a"], Due: null }), "⚠️ Missing: Due");
  assert.equal(alert(documents, { Origin: "Meeting", Lifecycle: "Reviewed", Area: [] }), "⚠️ Missing: Area");
  assert.equal(alert(documents, { Origin: "Report", Lifecycle: "Reviewed", Area: [] }), "");
  assert.equal(alert(goals, { Status: "Active", Area: [] }), "⚠️ Missing: Area");
  // A closed row, missing everything it could, shows nothing.
  for (const status of ["Done", "Cancelled"]) assert.equal(alert(projects, { Status: status, Priority: null, Area: [], Dates: null }), "", `a ${status} project`);
  for (const status of ["Done", "Won't Do"]) assert.equal(alert(tasks, { Status: status, Area: [], Due: null }), "", `a ${status} task`);
  assert.equal(alert(documents, { Origin: "Meeting", Lifecycle: "Archived", Area: [] }), "", "an archived document");
  for (const status of ["Achieved", "Dropped"]) assert.equal(alert(goals, { Status: status, Area: [] }), "", `a ${status} goal`);
  // The design says so on each of these rows, and Prompt 4 asks for it in words.
  const design = await read("docs/notion-space-design.md");
  assert.match(design, /Status, Priority, Area, Dates; empty when nothing is, and on a closed project, Done or Cancelled/);
  assert.match(design, /Area, Due; empty when nothing is, and on a closed task, Done or Won't Do, and on your own tasks database its done and dropped statuses/);
  assert.match(design, /`⚠️ Missing: Area` when Area is empty, Origin is not Report and Lifecycle is not Archived/);
  const prompt4 = await read("notion/prompts/04-formula-rollup.md");
  assert.match(prompt4, /empty when Status is Done or Cancelled\. \[Tasks\] In "Tasks": Area, Due, in that order; empty when Status is Done or Won't Do\./);
  assert.match(a4, /Then a closed row that misses a field, .*: its Alert is empty\./);
});

test("A5 to A8 are the design's buttons, views and layouts", async () => {
  const migration = await read(MIGRATION);
  const design = await read("docs/notion-space-design.md");
  const guide = await read("notion/views-guide.md");
  const confirm = "Archive this? It leaves your views. Untick Archived to bring it back.";
  for (const [path, text] of [["design", design], ["views guide", guide], ["0032", migration]] as const) assert.ok(text.includes(confirm), `${path}: the confirmation text`);
  assert.match(between(migration, "### A5 · ", "\n###"), /On \*\*Domains, Areas, Goals, Projects and Orgs\*\*/);
  assert.match(guide, /\| Archive \| Archive this \| Domains, Areas, Goals, Projects, Orgs \|/);
  // A6's filters are the views guide's.
  for (const filter of ["Archived is unchecked · Status is not Done · Status is not Cancelled", "Status is Done **or** Status is Cancelled **or** Archived is checked"]) {
    assert.ok(guide.includes(filter) && migration.includes(filter), filter);
  }
  assert.match(guide, /\| 4 \| Waiting On \| What am I waiting on\? \| List \| Status is Waiting On \| Due, ascending \| — \| Name, People, Project, Due \|/);
  // A7: Needs a place, views 8a to 8f in the design's order.
  const a7 = between(migration, "### A7 · ", "\n###");
  const tabs = [...a7.matchAll(/\*\*(Tasks|Meetings|Inbox|Documents|Projects|Goals)\*\* \((8[a-f])/g)].map((m) => `${m[1]} ${m[2]}`);
  assert.deepEqual(tabs, ["Tasks 8a", "Meetings 8b", "Inbox 8c", "Documents 8d", "Projects 8e", "Goals 8f"]);
  assert.match(design, /one tab per database in this order, Tasks, Meetings, Inbox, Documents, Projects, Goals/);
  for (const view of ["| 8a | Tasks", "| 8b | Meetings", "| 8c | Inbox", "| 8d | Documents", "| 8e | Projects", "| 8f | Goals"]) assert.ok(guide.includes(view), view);
  // A8: Alert first where the design pins it, Archive this where it sits.
  const layouts = between(guide, "| Database | Heading (in order) |", "\n\n");
  for (const db of ["Goals", "Projects", "Meetings", "People", "Inbox", "Documents", "Tasks"]) assert.match(layouts, new RegExp(`\\n\\| ${db} \\| Alert, `), `${db}: Alert first`);
  for (const db of ["Goals", "Projects", "Orgs"]) assert.match(layouts, new RegExp(`\\n\\| ${db} \\| [^|]*, Archive \\|`), `${db}: Archive last`);
  // From 0.19.0 (CC-433, the author's layout) the Area heading holds Domain between At a glance and Archive this.
  assert.match(layouts, /\n\| Areas \| At a glance, \*\(Domains\)\* Domain, Archive \|/);
  assert.match(layouts, /\n\| Domains \| Archive, Archived \|/);
  assert.match(design, /\| Areas \| At a glance, Domain \(with the Domains module; [^|]*\), Archive \(0\.19\.0\) \|/);
});

test("the brief toggles: A9 to A12 rename what cli.md finds, and brain-assistant.md says the new names only", async () => {
  const migration = await read(MIGRATION);
  const cli = await read("spec/cli.md");
  assert.match(cli, /else of a toggle heading named "Brief" \(its name before 0\.19\.0; migration 0032 renames it, and the skill never does\)/);
  const a9 = between(migration, "### A9 · ", "\n###");
  assert.match(a9, /\*\*Area brain brief\*\* on an Area page and \*\*Project brief\*\* on a Project page/);
  // A9's step 3 puts each appended toggle where B6 and the design's §4 have it (CC-446): the Area brain brief last, the Project brief below the tabs.
  const step3 = a9.split("\n").find((l) => l.startsWith("3. **No \"Brief\" toggle**"))!;
  assert.doesNotMatch(step3, /drag it to the top/);
  assert.match(step3, /the \*\*Area brain brief\*\* stays last, as B6 and the Areas template have it/);
  assert.match(step3, /the \*\*Project brief\*\* belongs below the tabs block, outside it, followed by the \*\*Decision log\*\* \(docs\/notion-space-design\.md §4/);
  const design = await read("docs/notion-space-design.md");
  assert.match(design, /tabs block[^|]*Then the "Project brief" toggle heading/, "the design puts the Project brief below the Projects template's tabs");
  assert.match(migration, /Drag the \*\*Area brain brief\*\* toggle heading below the tabs block, outside it, last/);
  // The Projects template's gray line is the design's, and Prompt 6 builds it.
  const gray = "The brain writes only inside its toggles: Project brief and Decision log, and Workflow or Repo tasks when you connect work or link a repo.";
  for (const path of [MIGRATION, "docs/notion-space-design.md", "notion/prompts/06-templates.md", "notion/templates.md"]) assert.ok((await read(path)).includes(gray), `${path}: the gray line`);
  assert.doesNotMatch(await read("notion/prompts/06-templates.md"), /toggle heading 2 "Brief"/);
  // brain-assistant.md: every passage 0032 replaces is gone, and what it copies is there.
  const assistant = await read("notion/brain-assistant.md");
  assert.doesNotMatch(assistant, /"Brief" and "Decision log" toggles|project's or area's "Brief"|page's Brief or Decision log|project's or area's Brief or Decision log|the Brief's "Open questions/);
  const never = assistant.split("\n").find((l) => l.startsWith("- Never touch a project's \"Project brief\""));
  assert.ok(never, "the Instructions' rule");
  assert.match(never, /an area's "Area brain brief" \(each "Brief" on an older page\)/);
  const a11 = between(migration, "### A11 · ", "\n###");
  assert.ok(a11.includes("`- Never touch a project's \"Project brief\"`") && a11.includes("`- Never touch a project's or area's \"Brief\"`"));
  const refuse = assistant.split("\n").find((l) => l.startsWith("- Asked to change anything else"))!;
  assert.ok(refuse.includes("or a project's Project brief or Decision log, or an area's Area brain brief"));
  assert.ok(a11.includes("`or a project's Project brief or Decision log, or an area's Area brain brief`"), "A11 copies the refusal's new words");
  // A12: the three skills that named the toggles hold the new names, and the old phrase A12 checks for is gone.
  const skill = (name: string) => between(assistant, `### ${name}\n`, "\n### ");
  for (const name of ["Prep", "Write up", "Refresh report"]) {
    const text = skill(name);
    assert.ok(text.includes('"Project brief"'), `${name}: names the Project brief`);
    for (const old of ['its "Brief" and "Decision log" toggles', 'their "Brief" and "Decision log" toggles']) assert.ok(!text.includes(old) && migration.includes(old), `${name}: ${old}`);
  }
  for (const name of ["Write up", "Refresh report"]) assert.ok(skill(name).includes('"Area brain brief"'), `${name}: names the Area brain brief`);
  // A12 names the pages as the template does, and finds them ignoring case (CC-446): a space whose pages you made may say "Write up".
  const a12 = between(migration, "### A12 · ", "\n###");
  assert.match(a12, /the pages \*\*Prep\*\*, \*\*Write Up\*\* and \*\*Refresh Report\*\*, as the template names them/);
  assert.match(a12, /find each page by its name ignoring case, and rename none/);
  // Verify holds right after the migration (CC-446): no page holds a brain toggle twice; an Area page without one waits for the publish,
  // which appends it at the end of the page as cli.md says.
  const verify = between(migration, "## Verify", "\nThe last steps:");
  assert.doesNotMatch(verify, /Every Area and Project page holds one toggle heading of each brain name/);
  assert.match(verify, /No Area or Project page holds two toggle headings of one brain name/);
  assert.match(verify, /An Area page with no \*\*Area brain brief\*\* is expected right after the migration/);
  assert.match(verify, /appends one \*\*Area brain brief\*\* toggle heading at the end of the page/);
  assert.match(cli, /a page with neither gets an "Area brain brief" toggle heading appended at the \*\*end\*\* of the page, then filled/);
});

test("brain upgrade names 0032 to a space at 0031, and nothing to a space at 0032", async () => {
  const at0031 = await notionMigrations(root, { notion: { template_version: "0031" } });
  assert.deepEqual(at0031.newer, [FILE]);
  assert.match(notionMigrationsLine(root, at0031), new RegExp(`1 migration newer than your space: .*${FILE.replace(/\./g, "\\.")}`));
  const at0032 = await notionMigrations(root, { notion: { template_version: "0032" } });
  assert.deepEqual(at0032.newer, []);
  assert.match(notionMigrationsLine(root, at0032), /your space has every migration \(template 0032\)/);
});

test("the template's examples: People on the two tasks that wait on Sam, an Area on the Inbox row, nothing else", async () => {
  const examples = await read("notion/template-examples.md");
  const story = between(examples, "## The story", "\nRows 1 to 7");
  assert.match(story, /\| 8 \| Tasks \| `Example · Brand guidelines from Sam` \| Status Waiting On;[^\n]*\| Project → 5, Meeting → 6, Area → 2, People → 4 \|/);
  assert.match(story, /\| 10 \| Tasks \| `Example · Can the site go live by the end of March\?` \|[^\n]*\| Project → 5, Meeting → 6, Area → 2, People → 4 \|/);
  assert.match(story, /\| 7 \| Tasks \| `Example · Send the project plan` \|[^\n]*\| Project → 5, Meeting → 6, Area → 2, Factory → 14 \|/, "your own task names no one");
  assert.match(story, /\| 9 \| Inbox \|[^\n]*\| Project → 5, Area → 2, People → 4 \|/);
  // Every Example row the Needs a place views could list has an Area (0120): rows 5 to 12, row 13 being a key result.
  for (const n of [5, 6, 7, 8, 9, 10, 11, 12]) assert.match(story, new RegExp(`\\n\\| ${n} \\|[^\\n]*(Area → 2|Area → 2,)`), `row ${n} has an Area`);
  const update = between(examples, "## Updating a copy to 0.19.0", "\n## ");
  assert.match(update, /migration 0032's Part A/);
  assert.match(update, /\*\*Nothing else changes:\*\*/);
  assert.match(update, /`Example · Send the project plan` \(row 7\) is yours, so its People stays empty/);
  assert.match(await read(MIGRATION), /\[\.\.\/template-examples\.md\]\(\.\.\/template-examples\.md\), "Updating a copy to 0\.19\.0"/);
  const template = await read("notion/TEMPLATE.md");
  assert.match(template, /Fourteen invented rows/);
  assert.match(template, /\| Tasks \| `Example · Brand guidelines from Sam` \| Waiting On \| the Project, the Meeting, the Area, People the Person \(0\.19\.0\) \|/);
  assert.match(template, /"Updating a copy to 0\.19\.0"/);
});

test("the build prompts and the module files hold what 0032 adds", async () => {
  assert.match(await read("notion/prompts/02-databases.md"), /Status \(select: Planned, Active, On Hold, Done, Cancelled\)/);
  assert.ok((await read("notion/prompts/03-relations.md")).includes('[Tasks] - Tasks "People" ↔ People "Tasks"'));
  const home = await read("notion/prompts/07a-home.md");
  assert.ok(home.indexOf('heading 3 "Needs a place"') > home.indexOf('heading 3 "Needs you"'));
  for (const prompt of ["07b-plan", "07c-projects"]) assert.match(await read(`notion/prompts/${prompt}.md`), /Status is not Done and Status is not Cancelled/);
  assert.match(await read("notion/prompts/07h-archive.md"), /Status is Done or Status is Cancelled or Archived is checked/);
  for (const module of ["tasks", "planning", "documents", "orgs"]) assert.ok((await read(`notion/modules/${module}.md`)).includes(`../migrations/${FILE}`), `${module}.md points at 0032`);
});
