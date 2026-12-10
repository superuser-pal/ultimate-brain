// CC-433: the author's views and layouts (decisions 0119 §6, 0120 §5, 0121 §7, 0122): Home in one layout, the Area and
// Project page templates as one tabs block, the label rule, Favorite on Documents, and migration 0032's part B. The design,
// the views guide, the prompts and the migration describe the same pages, view by view. Text checks only.
import assert from "node:assert/strict";
import { readFile, readdir } from "node:fs/promises";
import { join } from "node:path";
import { test } from "node:test";

const root = join(import.meta.dirname, "..");
const read = (path: string) => readFile(join(root, path), "utf8");
const MIGRATION = "notion/migrations/0032-alert-archive-cancelled-people-countdown-and-needs-a-place.md";

function between(text: string, from: string, to: string): string {
  const start = text.indexOf(from);
  assert.ok(start >= 0, `has ${from}`);
  const end = text.indexOf(to, start + from.length);
  return text.slice(start, end < 0 ? undefined : end);
}

/** A Markdown table's rows as cells, the header and separator left out. */
function rows(section: string): string[][] {
  return section.split("\n").filter((l) => l.startsWith("|")).map((l) => l.split("|").slice(1, -1).map((c) => c.trim())).slice(2);
}

/** A label of Home, the Domain home and the Area and Project pages: one or two words, never a question (the author's rule). */
function isShortLabel(label: string): boolean {
  const words = label.replace(/\s*\*\([^)]*\)\*/g, "").trim().split(/\s+/);
  return !label.includes("?") && words.length >= 1 && words.length <= 2;
}

const HOME_TABS = ["Areas", "Projects", "Tasks", "Documents", "Calendar"];
const HOME_QUESTIONS = ["What's in my inbox?", "What's active?", "What did the brain take in?"];
const AREA_TABS = ["Projects", "Goals", "Tasks", "Meetings", "Documents", "Factories"];
const PROJECT_TABS = ["Inbox", "Tasks", "Meetings", "People", "Documents"];

test("Home: the design, the views guide and Prompt 7a name the same views, in one layout for Domains on and off", async () => {
  const design = await read("docs/notion-space-design.md");
  const homeRow = design.split("\n").find((l) => l.startsWith("| **Home** |"))!;
  const guide = await read("notion/views-guide.md");
  const home = between(guide, "## 1. Home", "## 2. Tasks");
  const views = rows(between(home, "| # | Tab | View name |", "\n\n"));
  const named = views.filter(([id]) => !id!.startsWith("8"));
  assert.deepEqual(named.map(([id]) => id), ["5b", "0", "0b", "5", "3", "5c", "5d", "5e", "6", "7"]);
  assert.deepEqual(views.filter(([id]) => id!.startsWith("8")), [], "views 8a to 8f are Sort's (0136 §1)");
  const prompt = await read("notion/prompts/07a-home.md");
  for (const [id, , name] of named) {
    const label = name!.replace(/\s*\*\([^)]*\)\*/g, "");
    assert.ok(isShortLabel(name!) || HOME_QUESTIONS.includes(label), `view ${id}, ${name}: one or two words, no question, or one of the three`);
    assert.ok(homeRow.includes(`**${label}**`), `the design names view ${id}, ${label}`);
    assert.ok(prompt.includes(`"${label}"`), `Prompt 7a names view ${id}, ${label}`);
  }
  // The tabs, in order, in the three places.
  const tabsAt = (text: string) => HOME_TABS.map((t) => text.indexOf(`**${t}**`));
  const order = tabsAt(between(homeRow, "**Then one tabs block:**", "**Then** a toggle heading"));
  assert.deepEqual([...order].sort((a, b) => a - b), order, "the design's tab order");
  assert.ok(order.every((i) => i >= 0));
  assert.ok(home.includes(`one tabs block, ${HOME_TABS.map((t) => `**${t}**`).join(", ")}`), "the guide's tab order");
  const promptTabs = [...prompt.matchAll(/^(?:\[[A-Za-z ]+\] )*\d+[ab]?\. Tab "([^"]+)"(?!, named "[^"]* with no place")/gm)].map((m) => m[1]);
  assert.deepEqual(promptTabs, [...HOME_TABS, "Came in", "Meetings"], "Prompt 7a's tabs, then Taken in's");
  assert.match(homeRow, /a toggle heading 3 \*\*What did the brain take in\?\*\*, collapsed/);
  assert.match(prompt, /a toggle heading 3 "What did the brain take in\?", left closed/);
  assert.match(homeRow, /a \*\*Domains\*\* callout holding the text "Put shortcuts to your Domains or Areas here: type @ and pick the page\."/);
  assert.match(homeRow, /\*\*One layout, with Domains on or off\*\*/);
  assert.match(homeRow, /\*\*The top page holds Home's layout\*\*/);
  const block = prompt.slice(prompt.indexOf("```text"), prompt.indexOf("```\n", prompt.indexOf("```text") + 7));
  assert.doesNotMatch(block, /Needs you|Needs a place|"To review"/);
  for (const line of block.split("\n")) {
    for (const m of line.matchAll(/"([^"]*\?)"/g)) assert.ok(HOME_QUESTIONS.includes(m[1]!), `${m[1]} is one of Home's three questions`);
  }
});

test("Home keeps what the brain and the skills rely on: the Inbox view and the brain feed keep their filters; To review is the Meetings Space's", async () => {
  const guide = await read("notion/views-guide.md");
  const view = (id: string) => rows(between(between(guide, "## 1. Home", "## 2. Tasks"), "| # | Tab | View name |", "\n\n")).find(([n]) => n === id)!;
  assert.equal(view("2"), undefined);
  const meetingsSpace = rows(between(guide, "## 3. Meetings", "## 4. Projects")).find(([, tab]) => tab === "Review")!;
  assert.equal(meetingsSpace[4], "Brain Status is New · Date is on or before today");
  // The Weekly and Catch-up rows wait in the Inbox view (spec/weekly-review.md §15.7, decision 0110 §4).
  assert.equal(view("5b")[5], "Brain Status is New or Ready");
  assert.match(view("5b")[8]!, /The week's review \(Kind Weekly\) and a catch-up's summary \(Kind Catch-up\) show here until they are Done/);
  assert.equal(view("6")[5], "Brain Status is Done");
  assert.equal(view("7")[6], "Ingested At, descending");
  // "Which areas have no domain?" left Home for the Plan Space's Areas tab, with its filter.
  const plan = rows(between(guide, "## 5. Plan", "## 6. Review"));
  const noDomain = plan.find(([n]) => n === "3b")!;
  assert.deepEqual([noDomain[2], noDomain[4]], ["Which areas have no domain?", "Domain is empty · Archived is unchecked"]);
  assert.match(await read("notion/prompts/07b-plan.md"), /\[Domains\] 3b\. In the same tab, below it, a linked view of "Areas", List, named "Which areas have no domain\?": filter Domain is empty and Archived is unchecked/);
  assert.match(await read("docs/notion-space-design.md"), /Areas \(the way into each Area page; with the Domains module, also "Which areas have no domain\?", moved from Home in 0\.19\.0\)/);
  assert.match(await read("spec/capture-and-review.md"), /the areas with no Domain are in the Plan Space's Areas tab/);
});

test("Documents · Favorite is yours and Notion-only, in the design, the prompts, the module and 0032's B1", async () => {
  const design = await read("docs/notion-space-design.md");
  const documents = between(design, "### 3.14 Documents", "\n### 3.15");
  assert.match(documents, /\| Favorite \| Checkbox \(0\.19\.0, \[0122\][^|]*\| You \(Notion-only: the brain never reads or writes it/);
  assert.match(await read("notion/prompts/02-databases.md"), /\[Documents\] Also in "Documents": Accepted \(checkbox\), Accepted at \(date, with time\), Favorite \(checkbox\)\./);
  assert.match(await read("notion/prompts/05-ownership.md"), /Alert, Favorite, Task Progress/);
  assert.match(await read("notion/modules/documents.md"), /\*\*Favorite\*\* \(checkbox, described "Owner: you\."/);
  const b1 = between(await read(MIGRATION), "### B1 · ", "\n### B2");
  assert.ok(b1.includes('`{ "Favorite": { "checkbox": {}, "description": "Owner: you." } }`'));
  assert.match(b1, /\*\*Read back\*\* the data source: Favorite is a `checkbox`/);
  assert.match(b1, /Never rename or replace a property of yours/);
  // The CLI reads no property its table doesn't name (cli.md §5.14.2, "Not read"), so the brain never maps it.
  assert.match(await read("spec/cli/sync-plan.md"), /\*\*Not read \(0\.16\.1,[^\n]*A property this table and the rules above don't name is not read/);
  for (const path of ["spec/cli.md", ...(await readdir(join(root, "spec/cli"))).map((name) => `spec/cli/${name}`)]) assert.doesNotMatch(await read(path), /Favorite/, path);
});

test("the Areas and Projects page templates: the design, the views guide and Prompt 6 hold the same tabs, the toggles outside them", async () => {
  const design = await read("docs/notion-space-design.md");
  const guide = await read("notion/views-guide.md");
  const prompt = await read("notion/prompts/06-templates.md");
  const cases = [
    { db: "Areas", tabs: AREA_TABS, guide: between(guide, "### The Areas page template", "### The Projects page template"), prompt: between(prompt, "- Areas (", "[Planning] - Goals:"), row: design.split("\n").find((l) => l.startsWith("| Areas | **The area's home"))! },
    { db: "Projects", tabs: PROJECT_TABS, guide: between(guide, "### The Projects page template", "## 9a."), prompt: between(prompt, "- Projects (", "- Meetings:"), row: design.split("\n").find((l) => l.startsWith("| Projects | **The author's layout"))! },
  ];
  for (const c of cases) {
    const table = rows(between(c.guide, "| Tab | Database |", "\n\n"));
    assert.deepEqual(table.map(([tab]) => tab), c.tabs, `${c.db}: the guide's tabs`);
    const designTabs = [...between(c.row, "one tabs block", "Each tab holds").matchAll(/\*\*([A-Z][a-z]+)\*\* \(/g)].map((m) => m[1]);
    assert.deepEqual(designTabs, c.tabs, `${c.db}: the design's tabs`);
    const promptTabs = [...c.prompt.matchAll(/tab "([^"]+)"/g)].map((m) => m[1]);
    assert.deepEqual(promptTabs, c.tabs, `${c.db}: Prompt 6's tabs`);
    for (const [tab, , views, , show] of table) {
      assert.ok(isShortLabel(tab!), `${c.db} · ${tab}: a short label`);
      for (const name of [...views!.matchAll(/(?:^|· )([A-Z][A-Za-z ]+?) \(/g)].map((m) => m[1]!)) assert.ok(isShortLabel(name), `${c.db} · ${tab} · ${name}`);
      const line = c.prompt.split("\n").find((l) => l.includes(`tab "${tab}"`))!;
      assert.ok(line.endsWith(`showing ${show}.`), `${c.db} · ${tab}: Prompt 6 shows ${show}`);
    }
    // No Reports and no My notes in either template, and no question heading.
    assert.doesNotMatch(c.prompt, /My notes|"Reports"|\?"/, `${c.db}: Prompt 6`);
    assert.doesNotMatch(c.prompt, /Origin is Report[,.]/);
    assert.match(c.row, /Origin is not Report/);
  }
  // The brain's toggles are outside the tabs: the Area's last, the Project's after the tabs, then the gray line.
  const areas = cases[0]!.prompt, projects = cases[1]!.prompt;
  assert.ok(areas.indexOf('toggle heading 2 "Area brain brief"') > areas.indexOf('tab "Factories"'));
  assert.match(areas, /below the tabs block and outside it, a toggle heading 2 "Area brain brief"/);
  assert.ok(projects.indexOf('toggle heading 2 "Project brief"') > projects.indexOf('tab "Documents"'));
  assert.ok(projects.indexOf("The brain writes only inside its toggles") > projects.indexOf('toggle heading 2 "Decision log"'));
  assert.match(cases[0]!.row, /Last, the "Area brain brief" toggle heading/);
  assert.match(cases[0]!.row, /\*\*Gone from the template in 0\.19\.0:\*\* "What needs me here\?" \(what needs you is on Home\), "What came in\?" [^|]*"Reports" and "My notes"/);
  assert.match(cases[1]!.row, /No "Reports" and no "My notes" in the template/);
  // The Area page's heading: At a glance, Domain, then Archive this; the rest collapsed.
  assert.match(design, /\| Areas \| At a glance, Domain \(with the Domains module;[^|]*\), Archive \(0\.19\.0\) \| Brain ID, Last Synced; from 0\.19\.0 every other property too, in collapsed property groups/);
  // The unchanged templates keep their question headings.
  for (const heading of ['"How are the key results moving?"', '"Which meetings were they in?"', '"Who works there?"', 'A toggle "My notes".']) assert.ok(prompt.includes(heading), heading);
});

test("the label rule is recorded in the design's §4 and §5, and the Domain home already follows it", async () => {
  const design = await read("docs/notion-space-design.md");
  const s4 = between(design, "## 4. Templates", "### 4.1");
  assert.match(s4, /\*\*Labels on Home, the Domain home, the Area page and the Project page \(0\.19\.0, the author's answer of 2026-11-30; CC-433\)\.\*\* Every block heading, tab label and view name on these four pages is one or two descriptive words, never a question/);
  assert.match(s4, /The Spaces \(Tasks, Meetings, Projects, Plan, Knowledge\) keep their view names/);
  assert.match(between(design, "## 5. Layout", "## 6."), /Home is the exception: its headings, tabs and views are one or two words/);
  const domain = rows(between(await read("notion/views-guide.md"), "| Block | View name | Database | Layout |", "\n\n"));
  for (const [block, name] of domain) {
    assert.ok(isShortLabel(name!), `Domain home view ${name}`);
    if (block) assert.ok(isShortLabel(block.replace(/^Tabs: /, "")), `Domain home block ${block}`);
  }
});

test("part B: every step says who does it, how to tell it is done and its read-back, and it deletes nothing of yours", async () => {
  const migration = await read(MIGRATION);
  const partB = between(migration, "## Part B · ", "\n## The last steps");
  const steps = [...partB.matchAll(/^### (B\d) · (.*)$/gm)].map((m) => [m[1]!, m[2]!]);
  assert.deepEqual(steps.map(([id]) => id), ["B1", "B2", "B3", "B4", "B5", "B6", "B7", "B8"]);
  for (const [id, heading] of steps) {
    assert.match(heading, /agent|by hand/, `${id}: says who`);
    const body = between(partB, `### ${id} · `, "\n### ");
    if (id !== "B7") assert.match(body, /\*\*Already done\?\*\*/, `${id}: has its check`);
    assert.match(body, /\*\*Read back/, `${id}: has its read-back`);
  }
  assert.match(partB, /Notion's API can't put a view in a tab, change a view's filter, edit a page template or a page layout/);
  // The order: Plan takes "Which areas have no domain?" before Home's Domains tab goes.
  assert.match(between(partB, "### B2 · ", "\n### B3"), /before B3 deletes that tab/);
  assert.match(between(partB, "### B3 · ", "\n### B4"), /"Which areas have no domain\?" is in Plan already \(B2\)/);
  // Home: renamed views keep their filters; the replaced ones are named.
  const b3 = between(partB, "### B3 · ", "\n### B4");
  for (const [from, to] of [["Which minutes need review?", "To review"], ["What's in my inbox?", "Inbox"], ["How are my areas?", "Areas"], ["What's due across areas?", "Due"], ["What's active?", "Active"], ["What's due today?", "Due today"], ["What came in lately?", "Came in"], ["Which meetings did it take in?", "Meetings"]]) {
    assert.ok(b3.includes(`"${from}"`) && b3.includes(`\`${to}\``), `B3 renames ${from} to ${to}`);
  }
  assert.match(b3, /delete the heading "What's on today\?", and the views this layout replaces: the Domains tab's gallery "Which domain\?"[^.]*and the Meetings tab's "Which meetings are today\?"/);
  // Existing Area and Project pages: never changed by the template, never their My notes; two brain toggles stop the agent.
  const b7 = between(partB, "### B7 · ", "\n### B8");
  assert.match(b7, /\*\*Nothing changes on your pages here,\*\* and nothing deletes your My notes or any text you wrote/);
  assert.match(b7, /\*\*the agent stops\*\*/);
  assert.match(b7, /one of each/);
  for (const step of ["### B5 · ", "### B7 · "]) assert.match(between(partB, step, "\n### "), /never (the API's option that erases|erasing)/);
  const design = await read("docs/notion-space-design.md");
  assert.match(design, /\*\*An existing Area or Project page\*\* \(0\.19\.0, CC-433\) keeps its body too: a template change reaches new pages only/);
  // Verify lists part B; the README and the views guide point at it.
  const verify = between(migration, "Part B:\n", "\nThe last steps:");
  assert.ok(verify.split("\n").filter((l) => l.startsWith("- [ ] ")).length >= 7);
  assert.match(await read("notion/migrations/README.md"), /Part B: the author's views and layouts \(CC-433\): Documents · Favorite/);
  assert.match(await read("notion/views-guide.md"), /migration 0032, part B \(B4, B5\), gives it this one/);
});

test("the template's documents and setup describe one Home and the 0.19.0 page templates", async () => {
  const template = await read("notion/TEMPLATE.md");
  assert.match(template, /Home has one layout for Domains on and off/);
  assert.match(template, /The Areas and Projects page templates are the author's layout of 0\.19\.0/);
  assert.match(template, /Documents has the \*\*Favorite\*\* checkbox, yours and Notion-only/);
  const setup = await read("spec/setup.md");
  assert.ok(setup.includes('seeding\'s report ends with one by-hand line, with Domains on or off: "On Home, add a shortcut to each of your Domains or Areas in the Domains callout: type @ and pick its page."'));
  const templates = await read("notion/templates.md");
  assert.match(templates, /### Areas · "Default Area" \(default; 0\.19\.0 as designed, not yet pulled\)/);
  assert.match(templates, /### Projects · "Default Project" \(default; 0\.19\.0 as designed, not yet pulled\)/);
  for (const module of ["tasks", "planning", "reports", "documents", "domains"]) {
    assert.doesNotMatch(await read(`notion/modules/${module}.md`), /What needs me here\?|What's on my plate here\?|What am I working toward here\?|"What do we know\?"|Home's first tab/, `${module}.md`);
  }
});
