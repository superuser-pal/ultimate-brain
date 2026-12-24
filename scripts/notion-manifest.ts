import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

import { labelsRead, type ManifestDatabase, type ManifestProperty, type NotionManifest } from "../src/lib/notion-manifest.ts";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const START = "<!-- generated: notion manifest, pull -->";
const END = "<!-- end generated -->";
const HEADER = "Generated from notion/manifest.json by `npm run manifest` (spec/notion-manifest.md §5). Don't edit it: change the manifest, then run the command.";
const MODULE_NAMES: Readonly<Record<string, string>> = { domains: "Domains", orgs: "Orgs", documents: "Documents", reports: "Reports", tasks: "Tasks", planning: "Planning", factories: "Factories" };
const OWNERS: Readonly<Record<string, string>> = { brain: "Brain", you: "You", system: "System", notion: "Notion" };
const WRITERS: Readonly<Record<string, string>> = { you: "you", brain: "the brain", notion_ai: "Notion Brain Assistant", notion: "Notion" };
const TYPES: Readonly<Record<string, string>> = { title: "Title", rich_text: "Text", select: "Select", multi_select: "Multi-select", status: "Status", relation: "Relation", rollup: "Rollup", formula: "Formula", date: "Date", checkbox: "Checkbox", button: "Button", number: "Number", url: "URL", email: "Email", created_time: "Created time", last_edited_time: "Last edited time" };

const en = (entry: { labels: Readonly<Record<string, string>> }): string => entry.labels.en!;

export function readManifest(root = ROOT): NotionManifest {
  return JSON.parse(readFileSync(join(root, "notion", "manifest.json"), "utf8")) as NotionManifest;
}

function pulled(database: ManifestDatabase): ManifestProperty[] {
  return (database.pull ?? []).map((key) => {
    const property = database.properties.find((entry) => entry.key === key);
    if (property === undefined) throw new Error(`${database.key}.pull names ${key}, which ${database.key} doesn't have`);
    return property;
  });
}

export function pullTable(manifest: NotionManifest): string {
  const rows = manifest.databases.filter((database) => database.pull !== undefined).sort((a, b) => (a.key < b.key ? -1 : a.key > b.key ? 1 : 0))
    .map((database) => `| \`${database.key}\` | ${[...new Set(pulled(database).flatMap((property) => labelsRead(property)))].map((name) => `\`${name}\``).join(", ")} |`);
  return ["| Database | Properties |", "|---|---|", ...rows].join("\n");
}

function readWhen(database: ManifestDatabase): string {
  if (database.retired !== undefined) return `never: retired in ${database.retired}`;
  if (!database.snapshot) return "never by a pull";
  const when = database.module === "core" ? "always (core)" : `${MODULE_NAMES[database.module]!} is on`;
  return database.pull === undefined ? `${when}: by the properties you mapped in \`notion.tasks.properties\`` : when;
}

export function brainSyncRead(manifest: NotionManifest): string {
  const rows = manifest.databases.filter((database) => database.snapshot || database.mirrors !== undefined)
    .map((database) => `| ${en(database)} | \`${database.key}\` | ${readWhen(database)} |`);
  return [`<!-- ${HEADER} -->`, "", "| Database | Key | Read when |", "|---|---|---|", ...rows, ""].join("\n");
}

function typeCell(manifest: NotionManifest, property: ManifestProperty): string {
  const base = TYPES[property.type]!;
  if (property.type === "relation") {
    const target = manifest.databases.find((database) => database.key === property.target);
    return `${base} → ${target === undefined ? String(property.target) : en(target)}`;
  }
  if (property.options !== undefined) return `${base}: ${property.options.map(en).join(", ")}`;
  return base;
}

export function propertiesTable(manifest: NotionManifest): string {
  const lines = ["# The properties of the Notion space", "", `<!-- ${HEADER} -->`, "", `Template version ${manifest.template_version}. Owner and who may write each property, as docs/notion-space-design.md §2 defines them.`];
  for (const database of manifest.databases) {
    lines.push("", `## ${en(database)} (\`${database.key}\`)`, "");
    if (database.retired !== undefined) { lines.push(`Retired in ${database.retired}.`); continue; }
    lines.push(`Module: ${database.module === "core" ? "core" : MODULE_NAMES[database.module]}.`, "", "| Property | Key | Type | Owner | Who may write it | Module |", "|---|---|---|---|---|---|");
    for (const property of database.properties) {
      const name = property.retired === undefined ? en(property) : `${en(property)} (retired in ${property.retired})`;
      lines.push(`| ${name} | \`${property.key}\` | ${typeCell(manifest, property)} | ${OWNERS[property.owner]} | ${property.writers.map((writer) => WRITERS[writer]).join(", ")} | ${property.module === undefined ? "" : MODULE_NAMES[property.module]} |`);
    }
  }
  return `${lines.join("\n")}\n`;
}

function withBlock(text: string, block: string, file: string): string {
  const from = text.indexOf(START);
  const to = text.indexOf(END);
  if (from < 0 || to < from) throw new Error(`${file} has no ${START} … ${END} block`);
  return `${text.slice(0, from + START.length)}\n${block}\n${text.slice(to)}`;
}

export function generated(root = ROOT): Array<[string, string]> {
  const manifest = readManifest(root);
  const syncProperties = "spec/cli/sync-properties.md";
  return [
    [syncProperties, withBlock(readFileSync(join(root, syncProperties), "utf8"), pullTable(manifest), syncProperties)],
    ["notion/generated/brain-sync-read.md", brainSyncRead(manifest)],
    ["notion/generated/properties.md", propertiesTable(manifest)],
  ];
}

function current(path: string): string | undefined {
  try { return readFileSync(path, "utf8"); } catch { return undefined; }
}

function main(args: string[]): void {
  const check = args.includes("--check");
  const stale: string[] = [];
  for (const [file, text] of generated()) {
    const path = join(ROOT, file);
    if (current(path) === text) continue;
    if (check) { stale.push(file); continue; }
    mkdirSync(dirname(path), { recursive: true });
    writeFileSync(path, text);
    console.log(`wrote ${file}`);
  }
  if (check && stale.length > 0) {
    console.error(`Not what notion/manifest.json gives: ${stale.join(", ")}. Run npm run manifest.`);
    process.exitCode = 1;
  }
}

if (process.argv[1] !== undefined && fileURLToPath(import.meta.url) === process.argv[1]) main(process.argv.slice(2));
