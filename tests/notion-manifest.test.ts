import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";

import { Ajv2020 } from "ajv/dist/2020.js";

import { MODULE_DATABASES } from "../src/lib/modules.ts";
import { comparedProperties, keptProperties, label, pullLabels, snapshotDatabases, type NotionManifest } from "../src/lib/notion-manifest.ts";
import { DATABASES, pullProperties } from "../src/lib/sync.ts";
import { brainSyncRead, generated, propertiesTable, pullTable } from "../scripts/notion-manifest.ts";
import { designDifferences } from "./notion-design-read.ts";

const root = join(import.meta.dirname, "..");
const read = (path: string) => readFileSync(join(root, path), "utf8");
const manifestText = read("notion/manifest.json");
const manifest = JSON.parse(manifestText) as NotionManifest;
const copy = (): NotionManifest => JSON.parse(manifestText);
const design = read("docs/notion-space-design.md");
const guide = read("notion/views-guide.md");

const everyModuleOn = { modules: { domains: true, orgs: true, documents: true, reports: true, tasks: true, planning: true, factories: true }, notion: { databases: Object.fromEntries(["areas", "projects", "people", "inbox", "meetings", "domains", "orgs", "documents", "goals", "key_results", "factories"].map((key) => [key, `db-${key}`])) } };

test("the manifest passes its schema", () => {
  const validate = new Ajv2020({ allErrors: true, strict: false }).compile(JSON.parse(read("spec/schemas/notion-manifest.schema.json")));
  assert.ok(validate(manifest), JSON.stringify(validate.errors));
  assert.equal(manifest.languages[0], "en");
});

test("the manifest holds no Notion id", () => {
  assert.doesNotMatch(manifestText, /[0-9a-f]{32}|[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/i);
});

test("keys are unique where the contract says, and every reference resolves", () => {
  const unique = (keys: string[], where: string) => assert.equal(new Set(keys).size, keys.length, `${where}: a key twice`);
  unique(manifest.databases.map((database) => database.key), "databases");
  unique(manifest.pages.map((page) => page.key), "pages");
  const databases = new Set(manifest.databases.map((database) => database.key));
  for (const database of manifest.databases) {
    unique(database.properties.map((property) => property.key), database.key);
    for (const property of database.properties) {
      if (property.options !== undefined) unique(property.options.map((option) => option.key), `${database.key}.${property.key}`);
      if (property.target !== undefined) assert.ok(databases.has(property.target), `${database.key}.${property.key} points to ${property.target}`);
      for (const entry of [property, ...(property.options ?? [])]) assert.deepEqual(Object.keys(entry.labels).filter((language) => !manifest.languages.includes(language)), []);
    }
    for (const key of database.pull ?? []) assert.ok(database.properties.some((property) => property.key === key), `${database.key}.pull: ${key}`);
  }
  for (const page of manifest.pages) {
    unique(page.views.map((view) => view.key), `${page.key} views`);
    unique(page.sections.map((part) => part.key), `${page.key} sections`);
    if (page.database !== undefined) assert.ok(databases.has(page.database), `${page.key}.database`);
  }
});

test("the manifest equals today's design: the design document's tables and text, and the views guide", () => {
  assert.deepEqual(designDifferences(manifest, design, guide), []);
});

test("a wrong declaration fails against the design, written by hand, not against a table made from the manifest", () => {
  const owner = copy();
  owner.databases.find((database) => database.key === "projects")!.properties.find((property) => property.key === "status")!.owner = "brain";
  assert.deepEqual(designDifferences(owner, design, guide), ["projects.status: owner brain, the design says you"]);

  const options = copy() as unknown as { databases: Array<{ key: string; properties: Array<{ key: string; options?: unknown[] }> }> };
  options.databases.find((database) => database.key === "meetings")!.properties.find((property) => property.key === "brain_status")!.options!.pop();
  assert.match(designDifferences(options as unknown as NotionManifest, design, guide).join("\n"), /^meetings\.brain_status: options New, Ready, Done, the design says New, Ready, Done, Skipped$/m);

  const missing = copy() as unknown as { databases: Array<{ key: string; properties: Array<{ key: string }> }> };
  const projects = missing.databases.find((database) => database.key === "projects")!;
  projects.properties = projects.properties.filter((property) => property.key !== "key_facts");
  assert.deepEqual(designDifferences(missing as unknown as NotionManifest, design, guide), ["projects: the design has Key Facts, the manifest doesn't"]);

  const view = copy() as unknown as { pages: Array<{ key: string; views: Array<{ labels: Record<string, string> }> }> };
  view.pages.find((page) => page.key === "tasks_space")!.views[0]!.labels.en = "Today";
  assert.match(designDifferences(view as unknown as NotionManifest, design, guide).join("\n"), /^tasks_space: views /m);
});

test("the CLI reads the manifest: the snapshot databases, the pull lists, the compared and the Notion-owned fields", () => {
  assert.deepEqual([...DATABASES], snapshotDatabases());
  const lists = pullProperties(everyModuleOn);
  for (const [database, names] of Object.entries(lists)) assert.deepEqual(names, pullLabels(database), database);
  assert.deepEqual(comparedProperties("projects"), [["Name", "title"], ["Summary", "summary"], ["Key Facts", "facts"], ["Area", "area"], ["Goal", "goal"], ["Client", "client"], ["People", "people"]]);
  assert.deepEqual(keptProperties("goals"), [["Status", "status"], ["Progress", "progress"], ["Archived", "archived"]]);
});

test("src/lib/modules.ts gives each module the manifest's databases", () => {
  for (const [module, databases] of Object.entries(MODULE_DATABASES)) {
    if (module === "tasks" || module === "reports") continue;
    const want = manifest.databases.filter((database) => database.module === module && database.retired === undefined).map((database) => database.key);
    assert.deepEqual([...databases].sort(), want.sort(), module);
  }
});

test("every generated table is what the manifest gives (npm run manifest -- --check)", () => {
  for (const [file, text] of generated(root)) assert.equal(read(file), text, `${file} is stale: run npm run manifest`);
});

test("a property added to the manifest reaches every generated table", () => {
  const added = copy() as unknown as { databases: Array<{ key: string; pull?: string[]; properties: unknown[] }> } & NotionManifest;
  const projects = added.databases.find((database) => database.key === "projects")!;
  projects.properties.push({ key: "stage", labels: { en: "Stage" }, type: "select", options: [{ key: "early", labels: { en: "Early" } }], owner: "you", writers: ["you"], keep: "stage" });
  projects.pull = [...projects.pull!, "stage"];
  assert.match(pullTable(added), /^\| `projects` \| .*`Archived`, `Stage` \|$/m);
  assert.match(propertiesTable(added), /^\| Stage \| `stage` \| Select: Early \| You \| you \| {2}\|$/m);
  assert.deepEqual(pullLabels("projects", "en", added as unknown as NotionManifest)!.at(-1), "Stage");
  assert.deepEqual(keptProperties("projects", "en", added as unknown as NotionManifest).at(-1), ["Stage", "stage"]);
});

test("brain-sync step 2's table in the vendored skills has a row for every database a snapshot carries, and once a fork release carries the generated table, it is that table", () => {
  const skill = read(".agents/skills/brain-sync/SKILL.md");
  const step2 = skill.slice(skill.indexOf("2. **Read**"), skill.indexOf("Meetings are not read here"));
  const table = step2.split("\n").filter((line) => /^\s*\| /.test(line)).map((line) => line.trim());
  const firstCells = table.slice(1).map((line) => line.split("|")[1]!);
  for (const key of snapshotDatabases()) {
    if (key === "inbox") { assert.match(skill, /Of the Inbox, read only:/); continue; }
    const name = label(manifest.databases.find((database) => database.key === key)!);
    assert.ok(firstCells.some((cell) => new RegExp(`\\b${name}\\b`).test(cell)), `step 2's table has no row for ${name}`);
  }
  const generatedTable = brainSyncRead(manifest).split("\n").filter((line) => line.startsWith("|"));
  if (table[0] === generatedTable[0]) assert.deepEqual(table, generatedTable);
});

test("brain-sync formats.md and spec/cli/sync-snapshot-format.md list every snapshot database key", () => {
  const formats = read(".agents/skills/brain-sync/references/formats.md").split("\n").find((line) => line.startsWith("- `database`:"))!;
  const spec = read("spec/cli/sync-snapshot-format.md").split("\n").find((line) => line.startsWith("- `database`: a key of `brain.json` `notion.databases`"))!;
  for (const key of snapshotDatabases()) {
    assert.ok(formats.includes(`\`${key}\``), `formats.md doesn't list ${key}`);
    assert.ok(spec.includes(`\`${key}\``), `sync-snapshot-format.md doesn't list ${key}`);
  }
});

test("a Spanish label on a synthetic manifest changes no code and no English output (0144 §7)", () => {
  const spanish = copy() as unknown as { languages: string[]; databases: Array<{ key: string; properties: Array<{ key: string; labels: Record<string, string>; owner: string; writers: string[] }> }> };
  const keyFacts = spanish.databases.find((database) => database.key === "projects")!.properties.find((property) => property.key === "key_facts")!;
  keyFacts.labels.es = "Datos clave";
  const synthetic = spanish as unknown as NotionManifest;
  for (const database of manifest.databases) {
    assert.deepEqual(pullLabels(database.key, "en", synthetic), pullLabels(database.key, "en", manifest), database.key);
    assert.deepEqual(comparedProperties(database.key, "en", synthetic), comparedProperties(database.key, "en", manifest), database.key);
    assert.deepEqual(keptProperties(database.key, "en", synthetic), keptProperties(database.key, "en", manifest), database.key);
  }
  assert.equal(pullTable(synthetic), pullTable(manifest));
  assert.equal(propertiesTable(synthetic), propertiesTable(manifest));
  assert.equal(brainSyncRead(synthetic), brainSyncRead(manifest));
  assert.deepEqual(comparedProperties("projects", "es", synthetic).find(([, field]) => field === "facts"), ["Datos clave", "facts"]);
  assert.ok(pullLabels("projects", "es", synthetic)!.includes("Datos clave"));
  const original = manifest.databases.find((database) => database.key === "projects")!.properties.find((property) => property.key === "key_facts")!;
  assert.deepEqual([keyFacts.key, keyFacts.owner, keyFacts.writers], [original.key, original.owner, original.writers]);
});

test("a former label is read after the label, so a renamed field keeps its key and owner", () => {
  assert.deepEqual(pullLabels("documents")!.slice(-3), ["Refresh asked", "Refresh", "What to fix"]);
  const renamed = copy() as unknown as { databases: Array<{ key: string; properties: Array<{ key: string; labels: Record<string, string>; former?: Record<string, string[]> }> }> };
  const summary = renamed.databases.find((database) => database.key === "areas")!.properties.find((property) => property.key === "summary")!;
  summary.labels.en = "About";
  summary.former = { en: ["Summary"] };
  assert.deepEqual(pullLabels("areas", "en", renamed as unknown as NotionManifest), ["Name", "About", "Summary", "Brain ID", "Domain", "Archived"]);
  assert.deepEqual(comparedProperties("areas", "en", renamed as unknown as NotionManifest)[1], ["About", "summary"]);
});
