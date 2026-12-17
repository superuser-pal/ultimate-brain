import assert from "node:assert/strict";
import { readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { test } from "node:test";

import { checkNotionSpace, removalTarget } from "../src/lib/notion-check.ts";
import { notionManifest } from "../src/lib/notion-manifest.ts";
import { brain, fixtureCopy } from "./helpers.ts";

const AREAS = "a1000000-0000-4000-8000-000000000001";
const PROJECTS = "a1000000-0000-4000-8000-000000000004";
const INBOX = "a1000000-0000-4000-8000-000000000009";
const TASKS = "a1000000-0000-4000-8000-00000000000b";

const config = (binding?: Record<string, Record<string, string>>) => ({
  modules: { domains: false, orgs: true, documents: true, reports: true, tasks: true, planning: true, factories: false },
  notion: {
    databases: { areas: AREAS, projects: PROJECTS, inbox: INBOX },
    tasks: {
      database: TASKS,
      properties: { title: "Name", status: "Status", due: "Due", project: "", area: "", owner: "Assignee", meeting: "", source: "", brain_id: "Brain ID", kind: "", document_asked: "", factory: "" },
      status_type: "select", owner_type: "people",
    },
    ...(binding === undefined ? {} : { properties: binding }),
  },
});

type Property = { id?: string; name: string; type: string; options?: string[] };
const p = (name: string, type: string, extra: Partial<Property> = {}): Property => ({ id: `id-${name.toLowerCase().replace(/\W+/g, "-")}`, name, type, ...extra });

const projectsProperties = (): Property[] => [
  p("Name", "title"), p("Summary", "rich_text"), p("Brain ID", "rich_text"), p("Last Synced", "date"),
  p("Status", "select", { options: ["Planned", "Active", "On Hold", "Done", "Cancelled"] }),
  p("Priority", "select", { options: ["High", "Medium", "Low"] }), p("Dates", "date"), p("Area", "relation"), p("Goal", "relation"),
  p("Client", "relation"), p("People", "relation"), p("Meetings", "relation"), p("Documents", "relation"), p("Inbox", "relation"),
  p("Tasks", "relation"), p("Key Facts", "rich_text"), p("Archived", "checkbox"), p("Archive", "button"), p("Countdown", "formula"),
  p("Alert", "formula"), p("Task Progress", "formula"), p("Workflow", "select"), p("Work type", "select"), p("Logging level", "select"),
  p("Log artifacts", "multi_select"), p("Last edited time", "last_edited_time"),
];

const areasProperties = (): Property[] => [
  p("Name", "title"), p("Summary", "rich_text"), p("Brain ID", "rich_text"), p("Last Synced", "date"), p("Goals", "relation"),
  p("Projects", "relation"), p("Meetings", "relation"), p("Documents", "relation"), p("Inbox", "relation"), p("Tasks", "relation"),
  p("Due", "formula"), p("Meetings to review", "formula"), p("At a glance", "formula"), p("Archived", "checkbox"), p("Archive", "button"),
  p("People via projects", "rollup"), p("Clients via projects", "rollup"), p("Workflow", "select"), p("Work type", "select"),
  p("Logging level", "select"), p("Log artifacts", "multi_select"),
];

const inboxProperties = (kinds = ["Capture", "File", "Email", "Chat", "Note", "Ask", "Catch-up", "Weekly", "Changed"]): Property[] => [
  p("Name", "title"), p("Keep", "button"), p("Kind", "select", { options: kinds }), p("Summary", "rich_text"), p("Documents", "relation"),
  p("People", "relation"), p("Project", "relation"), p("Area", "relation"), p("Brain Status", "select", { options: ["New", "Ready", "Done"] }),
  p("Document asked", "checkbox"), p("Only keep", "rich_text"), p("Changed from", "relation"), p("What changed", "rich_text"),
  p("Report", "relation"), p("Tasks", "relation"), p("Alert", "formula"), p("Brain ID", "rich_text"), p("Last Synced", "date"),
  p("Created", "created_time"), p("Tidy", "button"),
];

const tasksProperties = (): Property[] => [p("Name", "title"), p("Status", "select"), p("Due", "date"), p("Assignee", "people"), p("Brain ID", "rich_text"), p("Effort", "number")];

const homeViews = () => [
  { name: "What's in my inbox?", tab: null }, { name: "Areas", tab: "Areas" }, { name: "Due", tab: "Areas" }, { name: "What's active?", tab: "Projects" },
  { name: "Due today", tab: "Tasks" }, { name: "Recents", tab: "Documents" }, { name: "Favorites", tab: "Documents" }, { name: "Calendar", tab: "Calendar" },
  { name: "Came in", tab: "Came in" }, { name: "Meetings", tab: "Meetings" },
];

const snapshot = (over: { projects?: Property[]; areas?: Property[]; inbox?: Property[]; tasks?: Property[]; views?: unknown; sections?: unknown; extra?: unknown[]; pages?: unknown[] } = {}) => ({
  format: 1,
  databases: [
    { id: PROJECTS, title: "Projects", properties: over.projects ?? projectsProperties() },
    { id: AREAS.replaceAll("-", ""), title: "Areas", properties: over.areas ?? areasProperties() },
    { id: INBOX, title: "Inbox", properties: over.inbox ?? inboxProperties() },
    { id: TASKS, title: "My tasks", properties: over.tasks ?? tasksProperties() },
    ...(over.extra ?? []),
  ],
  pages: over.pages ?? [{ page: "home", views: over.views === undefined ? homeViews() : over.views, sections: over.sections === undefined ? ["What did the brain take in?"] : over.sections }],
});

const check = (input: unknown, binding?: Record<string, Record<string, string>>, removals: string[] = []) => checkNotionSpace(input, config(binding), removals);
const drifts = (result: ReturnType<typeof check>) => result.drift.map((entry) => entry.key);

test("a space as the design has it, written by hand, shows no drift", () => {
  const result = check(snapshot());
  assert.deepEqual(result.drift, []);
  assert.deepEqual(result.renamed, []);
  assert.deepEqual(result.checked.databases, ["areas", "projects", "inbox", "tasks"]);
  assert.deepEqual(result.yours, [{ kind: "property", database: "tasks", name: "Effort" }]);
});

test("a missing property is reported by name and key, with the writes it holds", () => {
  const result = check(snapshot({ projects: projectsProperties().filter((entry) => !["Key Facts", "Countdown"].includes(entry.name)) }));
  assert.deepEqual(drifts(result), ["projects.key_facts", "projects.countdown"]);
  assert.deepEqual(result.drift[0], { kind: "missing", database: "projects", key: "projects.key_facts", label: "Key Facts", owner: "brain", held: ["publish", "pull"] });
  assert.equal(result.lines[0], "projects: Key Facts (key projects.key_facts) is missing: publishing and pulling Key Facts are held");
  assert.equal(result.lines[1], "projects: Countdown (key projects.countdown) is missing: nothing is held");
  assert.deepEqual(result.held, ["publishing and pulling Key Facts"]);
});

test("a field the brain only publishes holds only publishing", () => {
  const result = check(snapshot({ projects: projectsProperties().filter((entry) => entry.name !== "Meetings") }));
  assert.equal(result.lines[0], "projects: Meetings (key projects.meetings) is missing: publishing Meetings is held");
});

test("a renamed or a translated field keeps its key and owner through the brain's binding", () => {
  const renamed = projectsProperties().map((entry) => (entry.name === "Key Facts" ? { ...entry, name: "Datos clave" } : entry));
  const areas = areasProperties().map((entry) => (entry.name === "Summary" ? { ...entry, name: "About" } : entry));
  const unbound = check(snapshot({ projects: renamed, areas }));
  assert.deepEqual(drifts(unbound), ["areas.summary", "projects.key_facts"]);
  assert.ok(unbound.yours.some((entry) => entry.name === "Datos clave"));
  const bound = check(snapshot({ projects: renamed, areas }), { projects: { key_facts: "id-key-facts" }, areas: { summary: "id-summary" } });
  assert.deepEqual(bound.drift, []);
  assert.deepEqual(bound.renamed, [
    { database: "areas", key: "areas.summary", label: "Summary", name: "About", owner: "brain" },
    { database: "projects", key: "projects.key_facts", label: "Key Facts", name: "Datos clave", owner: "brain" },
  ]);
  assert.ok(!bound.yours.some((entry) => ["Datos clave", "About"].includes(entry.name)));
});

test("the binding comes back with every property found once, and says when it changed", () => {
  const first = check(snapshot());
  assert.equal(first.binding_changed, true);
  assert.equal(first.binding.projects!.key_facts, "id-key-facts");
  assert.equal(first.binding.tasks!.people, "id-assignee");
  assert.equal(first.binding.projects!.budget, undefined);
  const again = check(snapshot(), first.binding);
  assert.equal(again.binding_changed, false);
  assert.deepEqual(again.binding, first.binding);
});

test("an ambiguous field holds only the writes that need it, and the rest go on", () => {
  const two = [...projectsProperties().filter((entry) => entry.name !== "Summary"), p("summary", "rich_text"), p("SUMMARY ", "rich_text", { id: "other" })];
  const result = check(snapshot({ projects: two }));
  assert.deepEqual(drifts(result), ["projects.summary"]);
  assert.deepEqual(result.drift[0]!.names, ["summary", "SUMMARY "]);
  assert.equal(result.lines[0], "projects: Summary (key projects.summary) is ambiguous (summary, SUMMARY ): publishing and pulling Summary are held");
  assert.deepEqual(result.held, ["publishing and pulling Summary"]);
  assert.equal(result.binding.projects!.key_facts, "id-key-facts");
  assert.equal(result.binding.projects!.summary, undefined);

  const boundAndNamed = check(snapshot({ projects: [...projectsProperties().filter((entry) => entry.name !== "Summary"), p("Synopsis", "rich_text"), p("Summary", "rich_text", { id: "new" })] }), { projects: { summary: "id-synopsis" } });
  assert.deepEqual(drifts(boundAndNamed), ["projects.summary"]);
  assert.equal(boundAndNamed.drift[0]!.kind, "ambiguous");
  assert.equal(boundAndNamed.binding.projects!.summary, "id-synopsis");
});

test("a changed type holds what a missing field holds", () => {
  const result = check(snapshot({ projects: projectsProperties().map((entry) => (entry.name === "Summary" ? { ...entry, type: "select" } : entry)) }));
  assert.deepEqual(result.drift, [{ kind: "changed_type", database: "projects", key: "projects.summary", label: "Summary", owner: "brain", held: ["publish", "pull"], type: "select" }]);
});

test("a missing option holds the brain's writes of it, and an option of yours is yours", () => {
  const result = check(snapshot({ inbox: inboxProperties(["Capture", "File", "Email", "Chat", "Note", "Ask", "Catch-up", "Changed", "Receipt"]) }));
  assert.deepEqual(drifts(result), ["inbox.kind.weekly"]);
  assert.equal(result.lines[0], "inbox: Kind has no option Weekly (key inbox.kind.weekly): publishing Kind Weekly is held");
  assert.ok(result.yours.some((entry) => entry.kind === "option" && entry.property === "inbox.kind" && entry.name === "Receipt"));

  const status = check(snapshot({ projects: projectsProperties().map((entry) => (entry.name === "Status" ? { ...entry, options: ["Planned", "Active", "Done", "Cancelled"] } : entry)) }));
  assert.equal(status.lines[0], "projects: Status has no option On Hold (key projects.status.on_hold): nothing is held");
});

test("your properties, views, sections and databases are yours, never drift", () => {
  const result = check(snapshot({
    projects: [...projectsProperties(), p("Budget", "number")],
    views: [...homeViews(), { name: "My clients", tab: "Areas" }, { name: "Reading list", tab: null }],
    sections: ["What did the brain take in?", "My journal"],
    extra: [{ id: "c1000000-0000-4000-8000-000000000001", title: "Clients", properties: [p("Name", "title")] }],
  }));
  assert.deepEqual(result.drift, []);
  assert.deepEqual(result.yours.filter((entry) => entry.kind === "view"), [
    { kind: "view", page: "home", tab: "Areas", name: "My clients" },
    { kind: "view", page: "home", tab: null, name: "Reading list" },
  ]);
  assert.deepEqual(result.yours.map((entry) => `${entry.kind}:${entry.name}`).sort(), ["database:Clients", "property:Budget", "property:Effort", "section:My journal", "view:My clients", "view:Reading list"]);
  assert.ok(!result.lines.some((line) => /is missing|ambiguous/.test(line)));
});

test("a product database with another id is yours, and a retired one is neither drift nor yours", () => {
  const result = check({ format: 1, databases: [{ id: "c1000000-0000-4000-8000-000000000002", title: "Projects", properties: [] }, { title: "Decisions", properties: [] }] });
  assert.deepEqual(result.yours, [{ kind: "database", name: "Projects" }]);
  assert.deepEqual(result.retired, ["decisions"]);
  assert.ok(result.not_checked.some((entry) => entry.kind === "database" && entry.database === "projects"));
});

test("what the connection can't read of a view is reported as not checked", () => {
  const noTabs = homeViews().map(({ name }) => ({ name }));
  const result = check(snapshot({ views: noTabs, pages: [{ page: "home", views: noTabs, sections: null }, { page: "projects_space", views: null, sections: null }] }));
  assert.deepEqual(result.drift, []);
  assert.ok(result.not_checked.some((entry) => entry.kind === "view_tab" && entry.key === "home.areas.areas"));
  assert.ok(result.not_checked.some((entry) => entry.kind === "sections" && entry.page === "home"));
  assert.ok(result.not_checked.some((entry) => entry.kind === "views" && entry.page === "projects_space"));
  assert.ok(!result.not_checked.some((entry) => entry.kind === "sections" && entry.page === "projects_space"));
  assert.ok(result.not_checked.some((entry) => entry.kind === "page" && entry.page === "meetings_space"));
  assert.ok(result.lines.some((line) => line.startsWith("Not checked: ")));
});

test("a missing view, and a missing section the brain writes, are drift", () => {
  const result = check(snapshot({
    views: homeViews().filter((view) => view.name !== "Calendar"),
    pages: [{ page: "home", views: homeViews().filter((view) => view.name !== "Calendar"), sections: [] }, { page: "projects_template", views: null, sections: ["Brief", "My notes"] }],
  }));
  assert.deepEqual(drifts(result), ["home.calendar.calendar", "home.what_did_the_brain_take_in", "projects_template.decision_log"]);
  assert.ok(result.lines.includes("home: the view Calendar (key home.calendar.calendar) is missing"));
  assert.ok(result.lines.includes("projects_template: the section Decision log (key projects_template.decision_log) is missing: writing Decision log is held"));
  assert.ok(result.lines.includes("home: the section What did the brain take in? (key home.what_did_the_brain_take_in) is missing: nothing is held"));
});

test("a module that is off expects nothing, and its fields in the space aren't yours", () => {
  const result = check(snapshot({ projects: [...projectsProperties(), p("Domain", "rollup")] }));
  assert.ok(!result.yours.some((entry) => entry.name === "Domain"));
  assert.ok(!result.not_checked.some((entry) => entry.database === "factories" || entry.database === "domains"));
  const withoutPlanning = checkNotionSpace(snapshot({ projects: projectsProperties().filter((entry) => entry.name !== "Goal") }), { ...config(), modules: { ...config().modules, planning: false } });
  assert.ok(!drifts(withoutPlanning).includes("projects.goal"));
});

test("Tasks is checked by the user's mapping, with its own types", () => {
  assert.deepEqual(drifts(check(snapshot())).filter((key) => key.startsWith("tasks.")), []);
  const result = check(snapshot({ tasks: tasksProperties().filter((entry) => entry.name !== "Assignee") }));
  assert.deepEqual(result.drift, [{ kind: "missing", database: "tasks", key: "tasks.people", label: "People", owner: "you", held: ["publish"] }]);
});

test("0031's removal of Home's Areas and Projects tabs asks first for the tab that holds a view of yours", () => {
  const views = [...homeViews(), { name: "My clients", tab: "Areas" }];
  const result = check(snapshot({ views }), undefined, ["home.areas", "home.projects"]);
  assert.deepEqual(result.removal, [
    { remove: "home.areas", yours: ["My clients"], not_checked: false, ask: true },
    { remove: "home.projects", yours: [], not_checked: false, ask: false },
  ]);
  assert.ok(result.lines.includes("Removing home.areas: ask first, it holds your view My clients"));
  assert.ok(result.lines.includes("Removing home.projects: nothing of yours"));
  const none = check(snapshot(), undefined, ["home.areas", "home.projects"]);
  assert.deepEqual(none.removal.map((entry) => entry.ask), [false, false]);
});

test("a removal asks first when what the tab holds can't be read", () => {
  const unread = check(snapshot({ views: null }), undefined, ["home.areas"]);
  assert.deepEqual(unread.removal, [{ remove: "home.areas", yours: [], not_checked: true, ask: true }]);
  const tabless = check(snapshot({ views: [...homeViews(), { name: "My clients" }] }), undefined, ["home.areas", "home.areas.due"]);
  assert.deepEqual(tabless.removal[0], { remove: "home.areas", yours: [], not_checked: true, ask: true });
  assert.deepEqual(tabless.removal[1], { remove: "home.areas.due", yours: [], not_checked: false, ask: false });
  const twin = check(snapshot({ views: [...homeViews(), { name: "Due", tab: "Areas" }] }), undefined, ["home.areas.due"]);
  assert.deepEqual(twin.removal[0], { remove: "home.areas.due", yours: ["Due"], not_checked: false, ask: true });
});

test("a tab's key is never the key of a view in no tab on the same page, so --remove names one thing", () => {
  for (const page of notionManifest().pages) {
    const tabs = new Set(page.views.filter((view) => view.block !== undefined).map((view) => view.key.split(".")[0]));
    for (const view of page.views.filter((entry) => entry.block === undefined)) assert.ok(!tabs.has(view.key), `${page.key}.${view.key}`);
  }
  assert.equal(removalTarget("home.areas").whole, true);
  assert.equal(removalTarget("home.areas.due").whole, false);
  assert.throws(() => removalTarget("home.nowhere"), { code: "USAGE" });
});

test("brain notion check writes nothing, prints its lines and refuses a wrong snapshot or removal", async (context) => {
  const root = await fixtureCopy(context);
  const before = await readFile(join(root, "brain.json"), "utf8");
  const input = join(root, "..", "snapshot.json");
  await writeFile(input, JSON.stringify({ format: 1, databases: [{ title: "Clients", properties: [] }], pages: [{ page: "home", views: [{ name: "My clients", tab: "Areas" }], sections: null }] }));
  const run = await brain(["notion", "check", "--input", input, "--remove", "home.areas", "--brain", root, "--json"]);
  assert.equal(run.code, 0, run.stdout);
  assert.deepEqual(run.json.data.removal, [{ remove: "home.areas", yours: ["My clients"], not_checked: false, ask: true }]);
  assert.equal(await readFile(join(root, "brain.json"), "utf8"), before);
  const human = await brain(["notion", "check", "--input", input, "--brain", root]);
  assert.match(human.stdout, /^home: the view .* is missing$/m);

  await writeFile(input, JSON.stringify({ format: 1, databases: [], colour: "blue" }));
  const invalid = await brain(["notion", "check", "--input", input, "--brain", root, "--json"]);
  assert.equal(invalid.json.error.code, "INPUT_INVALID");
  await writeFile(input, JSON.stringify({ format: 1, pages: [{ page: "nowhere" }] }));
  assert.equal((await brain(["notion", "check", "--input", input, "--brain", root, "--json"])).json.error.code, "INPUT_INVALID");
  await writeFile(input, JSON.stringify({ format: 1 }));
  assert.equal((await brain(["notion", "check", "--input", input, "--remove", "home.nowhere", "--brain", root, "--json"])).json.error.code, "USAGE");
  assert.equal((await brain(["notion", "check", "--brain", root, "--json"])).json.error.code, "USAGE");
});
