import { BrainError } from "./errors.ts";
import { isRecord } from "./input.ts";
import { databaseId, modulesOf } from "./modules.ts";
import { label, labelsRead, notionManifest, type ManifestDatabase, type ManifestPage, type ManifestProperty, type ManifestView, type NotionManifest } from "./notion-manifest.ts";
import { describeErrors, loadSchemas } from "./schemas.ts";

interface SnapshotProperty { id?: string; name: string; type: string; options?: string[] }
interface SnapshotDatabase { id?: string; title: string; properties: SnapshotProperty[] }
interface SnapshotView { name: string; tab?: string | null }
interface SnapshotPage { page: string; views?: SnapshotView[] | null; sections?: string[] | null }
interface Snapshot { format: 1; language?: string; databases?: SnapshotDatabase[]; pages?: SnapshotPage[] }

export type Held = "publish" | "pull" | "write";
export type Binding = Record<string, Record<string, string>>;

export interface Drift {
  kind: "missing" | "ambiguous" | "changed_type" | "missing_option" | "missing_view" | "missing_section";
  database?: string; page?: string; property?: string; key: string; label: string; owner?: string; held: Held[]; names?: string[]; type?: string;
}
export interface Yours { kind: "database" | "property" | "option" | "view" | "section"; database?: string; property?: string; page?: string; tab?: string | null; name: string }
export interface NotChecked { kind: "database" | "page" | "views" | "sections" | "view_tab"; database?: string; page?: string; key?: string }
export interface Renamed { database: string; key: string; label: string; name: string; owner: string }
export interface Removal { remove: string; yours: string[]; not_checked: boolean; ask: boolean }

export interface NotionCheck {
  template_version: string;
  language: string;
  checked: { databases: string[]; pages: string[] };
  drift: Drift[];
  renamed: Renamed[];
  yours: Yours[];
  not_checked: NotChecked[];
  retired: string[];
  held: string[];
  binding: Binding;
  binding_changed: boolean;
  removal: Removal[];
  lines: string[];
}

const TASK_ROLE: Readonly<Record<string, string>> = { name: "title", people: "owner" };
const HELD_ORDER: readonly Held[] = ["publish", "pull", "write"];
const HELD_WORD: Readonly<Record<Held, string>> = { publish: "publishing", pull: "pulling", write: "writing" };

const normal = (text: string) => text.normalize("NFKC").toLowerCase().replace(/\s+/g, " ").trim();
const sameId = (a: string, b: string) => a.replace(/-/g, "").toLowerCase() === b.replace(/-/g, "").toLowerCase();

function byName<T>(items: readonly T[], nameOf: (item: T) => string, wanted: readonly string[]): T[] {
  const exact = items.filter((item) => wanted.includes(nameOf(item)));
  if (exact.length > 0) return exact;
  const normalWanted = wanted.map(normal);
  return items.filter((item) => normalWanted.includes(normal(nameOf(item))));
}

function heldText(held: readonly Held[], name: string): string {
  if (held.length === 0) return "nothing is held";
  return `${held.map((entry) => HELD_WORD[entry]).join(" and ")} ${name} ${held.length === 1 ? "is" : "are"} held`;
}

function readSnapshot(input: unknown, manifest: NotionManifest): Snapshot {
  const validate = loadSchemas().notionSnapshot;
  if (!validate(input)) {
    const details = (validate.errors ?? []).map((error) => ({ pointer: error.instancePath, message: error.message ?? error.keyword }));
    throw new BrainError("INPUT_INVALID", `The snapshot isn't valid: ${describeErrors(validate.errors).join("; ").replaceAll("frontmatter: ", "")}`, details);
  }
  const snapshot = input as Snapshot;
  const language = snapshot.language ?? "en";
  if (!manifest.languages.includes(language)) throw new BrainError("INPUT_INVALID", `The manifest has no labels in ${language}`, [{ pointer: "/language", message: `not one of ${manifest.languages.join(", ")}` }]);
  const seen = new Set<string>();
  (snapshot.pages ?? []).forEach((page, index) => {
    if (!manifest.pages.some((entry) => entry.key === page.page)) throw new BrainError("INPUT_INVALID", `The manifest has no page ${page.page}`, [{ pointer: `/pages/${index}/page`, message: "not a page of the manifest" }]);
    if (seen.has(page.page)) throw new BrainError("INPUT_INVALID", `The page ${page.page} is in the snapshot twice`, [{ pointer: `/pages/${index}/page`, message: "already in the snapshot" }]);
    seen.add(page.page);
  });
  return snapshot;
}

function tasksConfig(config: Record<string, unknown>): Record<string, unknown> {
  return isRecord(config.notion) && isRecord(config.notion.tasks) ? config.notion.tasks : {};
}

function boundId(config: Record<string, unknown>, key: string): string {
  if (key !== "tasks") return databaseId(config, key);
  const value = tasksConfig(config).database;
  return typeof value === "string" ? value : "";
}

function storedBinding(config: Record<string, unknown>): Binding {
  const stored = isRecord(config.notion) && isRecord(config.notion.properties) ? config.notion.properties : {};
  const binding: Binding = {};
  for (const [database, properties] of Object.entries(stored)) {
    if (!isRecord(properties)) continue;
    binding[database] = Object.fromEntries(Object.entries(properties).filter((entry): entry is [string, string] => typeof entry[1] === "string"));
  }
  return binding;
}

interface Context {
  manifest: NotionManifest;
  config: Record<string, unknown>;
  language: string;
  on: (module: string | undefined) => boolean;
  result: NotionCheck;
}

function bindDatabases(snapshot: Snapshot, context: Context): Map<string, SnapshotDatabase> {
  const { manifest, config, language, result } = context;
  const bound = new Map<string, SnapshotDatabase>();
  const live = manifest.databases.filter((database) => database.retired === undefined);
  for (const database of snapshot.databases ?? []) {
    const byId = database.id === undefined ? undefined : live.find((entry) => boundId(config, entry.key) !== "" && sameId(boundId(config, entry.key), database.id!));
    const byTitle = byId ?? live.find((entry) => boundId(config, entry.key) === "" && !bound.has(entry.key) && byName([database.title], (title) => title, labelsRead(entry, language)).length > 0);
    if (byTitle !== undefined && !bound.has(byTitle.key)) {
      bound.set(byTitle.key, database);
      continue;
    }
    const retired = manifest.databases.find((entry) => entry.retired !== undefined && byName([database.title], (title) => title, labelsRead(entry, language)).length > 0);
    if (retired !== undefined && byTitle === undefined) result.retired.push(retired.key);
    else result.yours.push({ kind: "database", name: database.title });
  }
  return bound;
}

interface Expected { property: ManifestProperty; names: string[]; type: string; options: boolean }

function expectedProperties(database: ManifestDatabase, context: Context): { expected: Expected[]; silent: ManifestProperty[] } {
  const { config, language, on } = context;
  const expected: Expected[] = [];
  const silent: ManifestProperty[] = [];
  const tasks = tasksConfig(config);
  const mapped = database.key === "tasks" && isRecord(tasks.properties) ? tasks.properties : {};
  for (const property of database.properties) {
    if (property.retired !== undefined || !on(property.module ?? database.module)) {
      silent.push(property);
      continue;
    }
    if (database.key !== "tasks") {
      expected.push({ property, names: labelsRead(property, language), type: property.type, options: true });
      continue;
    }
    const name = mapped[TASK_ROLE[property.key] ?? property.key];
    if (typeof name !== "string" || name === "") {
      silent.push(property);
      continue;
    }
    const type = property.key === "status" && typeof tasks.status_type === "string" ? tasks.status_type
      : property.key === "people" && tasks.owner_type === "people" ? "people" : property.type;
    expected.push({ property, names: [name], type, options: false });
  }
  return { expected, silent };
}

function checkDatabase(database: ManifestDatabase, snapshot: SnapshotDatabase, context: Context, binding: Binding): void {
  const { language, result } = context;
  const claimed = new Set<SnapshotProperty>();
  const { expected, silent } = expectedProperties(database, context);
  const yoursOptions: Yours[] = [];
  for (const { property, names, type, options } of expected) {
    const key = `${database.key}.${property.key}`;
    const name = label(property, language);
    const boundTo = binding[database.key]?.[property.key];
    const byBinding = boundTo === undefined ? [] : snapshot.properties.filter((entry) => entry.id === boundTo);
    const candidates = [...new Set([...byBinding, ...byName(snapshot.properties, (entry) => entry.name, names)])];
    candidates.forEach((entry) => claimed.add(entry));
    const held: Held[] = [...(property.writers.includes("brain") ? ["publish" as const] : []), ...(database.pull?.includes(property.key) ? ["pull" as const] : [])];
    const base = { database: database.key, key, label: name, owner: property.owner, held };
    if (candidates.length === 0) {
      result.drift.push({ kind: "missing", ...base });
      continue;
    }
    if (candidates.length > 1) {
      result.drift.push({ kind: "ambiguous", ...base, names: candidates.map((entry) => entry.name) });
      continue;
    }
    const found = candidates[0]!;
    if (found.type !== type) {
      result.drift.push({ kind: "changed_type", ...base, type: found.type });
      continue;
    }
    if (found.id !== undefined) (binding[database.key] ??= {})[property.key] = found.id;
    if (byBinding.includes(found) && byName([found], (entry) => entry.name, names).length === 0) {
      result.renamed.push({ database: database.key, key, label: name, name: found.name, owner: property.owner });
    }
    if (!options || property.options === undefined || found.options === undefined) continue;
    const claimedOptions = new Set<string>();
    for (const option of property.options) {
      const matches = byName(found.options, (entry) => entry, labelsRead(option, language));
      matches.forEach((entry) => claimedOptions.add(entry));
      if (matches.length > 0) continue;
      const optionLabel = label(option, language);
      result.drift.push({ kind: "missing_option", database: database.key, property: key, key: `${key}.${option.key}`, label: optionLabel, owner: property.owner, held: property.writers.includes("brain") ? ["publish"] : [] });
    }
    for (const option of found.options) if (!claimedOptions.has(option)) yoursOptions.push({ kind: "option", database: database.key, property: key, name: option });
  }
  for (const property of silent) byName(snapshot.properties, (entry) => entry.name, labelsRead(property, language)).forEach((entry) => claimed.add(entry));
  for (const entry of snapshot.properties) if (!claimed.has(entry)) result.yours.push({ kind: "property", database: database.key, name: entry.name });
  result.yours.push(...yoursOptions);
}

function pageOn(page: ManifestPage, context: Context): boolean {
  if (!context.on(page.module)) return false;
  if (page.database === undefined) return true;
  const database = context.manifest.databases.find((entry) => entry.key === page.database);
  return database !== undefined && database.retired === undefined && context.on(database.module);
}

function tabOf(view: ManifestView, language: string): string | null {
  return view.block === undefined ? null : label({ labels: view.block }, language);
}

function viewMatches(view: ManifestView, entry: SnapshotView, language: string): boolean {
  if (byName([entry.name], (name) => name, labelsRead(view, language)).length === 0) return false;
  if (entry.tab === undefined) return true;
  const tab = tabOf(view, language);
  return tab === null ? entry.tab === null : entry.tab !== null && normal(entry.tab) === normal(tab);
}

function sectionPattern(text: string): RegExp {
  const parts = text.split(/<[^>]+>/).map((part) => normal(part).replace(/[.*+?^${}()|[\]\\]/g, "\\$&"));
  return new RegExp(`^${parts.join(".+")}$`);
}

function checkPage(page: ManifestPage, snapshot: SnapshotPage, context: Context): Set<SnapshotView> {
  const { language, result, on } = context;
  const claimed = new Set<SnapshotView>();
  if (snapshot.views === null || snapshot.views === undefined) {
    if (page.views.length > 0) result.not_checked.push({ kind: "views", page: page.key });
  } else {
    for (const view of page.views) {
      const found = snapshot.views.find((entry) => !claimed.has(entry) && viewMatches(view, entry, language));
      if (found !== undefined) {
        claimed.add(found);
        if (found.tab === undefined && on(view.module)) result.not_checked.push({ kind: "view_tab", page: page.key, key: `${page.key}.${view.key}` });
        continue;
      }
      if (on(view.module)) result.drift.push({ kind: "missing_view", page: page.key, key: `${page.key}.${view.key}`, label: label(view, language), held: [] });
    }
    for (const entry of snapshot.views) if (!claimed.has(entry)) result.yours.push({ kind: "view", page: page.key, ...(entry.tab === undefined ? {} : { tab: entry.tab }), name: entry.name });
  }
  const expected = page.sections.filter((section) => section.added_by === undefined);
  if (snapshot.sections === null || snapshot.sections === undefined) {
    if (expected.length > 0) result.not_checked.push({ kind: "sections", page: page.key });
    return claimed;
  }
  const claimedSections = new Set<string>();
  for (const section of page.sections) {
    const names = labelsRead(section, language);
    const matches = snapshot.sections.filter((entry) => names.some((name) => (section.pattern === true ? sectionPattern(name).test(normal(entry)) : normal(entry) === normal(name))));
    matches.forEach((entry) => claimedSections.add(entry));
    if (matches.length > 0 || section.added_by !== undefined) continue;
    result.drift.push({ kind: "missing_section", page: page.key, key: `${page.key}.${section.key}`, label: label(section, language), owner: section.owner, held: section.owner === "brain" ? ["write"] : [] });
  }
  for (const entry of snapshot.sections) if (!claimedSections.has(entry)) result.yours.push({ kind: "section", page: page.key, name: entry });
  return claimed;
}

interface Target { page: ManifestPage; remove: string; views: ManifestView[]; tab: string | null; whole: boolean }

export function removalTarget(remove: string, manifest: NotionManifest = notionManifest(), language = "en"): Target {
  const dot = remove.indexOf(".");
  const page = dot === -1 ? undefined : manifest.pages.find((entry) => entry.key === remove.slice(0, dot));
  const rest = dot === -1 ? "" : remove.slice(dot + 1);
  const view = page?.views.find((entry) => entry.key === rest);
  if (page !== undefined && view !== undefined) return { page, remove, views: [view], tab: tabOf(view, language), whole: false };
  const views = page?.views.filter((entry) => entry.block !== undefined && entry.key.startsWith(`${rest}.`)) ?? [];
  if (page === undefined || views.length === 0) throw new BrainError("USAGE", `--remove ${remove} names no tab or view of the manifest: give <page>.<tab> or <page>.<view>, such as home.areas or home.areas.due`);
  return { page, remove, views, tab: tabOf(views[0]!, language), whole: true };
}

function checkRemoval(target: Target, snapshot: Snapshot, claimedByPage: Map<string, Set<SnapshotView>>, context: Context): Removal {
  const page = (snapshot.pages ?? []).find((entry) => entry.page === target.page.key);
  if (page?.views === null || page?.views === undefined) return { remove: target.remove, yours: [], not_checked: true, ask: true };
  const claimed = claimedByPage.get(target.page.key) ?? new Set();
  const mine = page.views.filter((entry) => !claimed.has(entry));
  const inTab = (entry: SnapshotView) => entry.tab !== undefined && (target.tab === null ? entry.tab === null : entry.tab !== null && normal(entry.tab) === normal(target.tab));
  const yours = target.whole
    ? mine.filter(inTab)
    : mine.filter((entry) => (entry.tab === undefined || inTab(entry)) && viewMatches(target.views[0]!, { name: entry.name }, context.language));
  const notChecked = target.whole && mine.some((entry) => entry.tab === undefined);
  return { remove: target.remove, yours: yours.map((entry) => entry.name), not_checked: notChecked, ask: yours.length > 0 || notChecked };
}

function propertyLabel(drift: Drift, manifest: NotionManifest, language: string): string {
  const [databaseKey, propertyKey] = drift.property!.split(".");
  return label(manifest.databases.find((entry) => entry.key === databaseKey)!.properties.find((entry) => entry.key === propertyKey)!, language);
}

function subject(drift: Drift, manifest: NotionManifest, language: string): string {
  return drift.kind === "missing_option" ? `${propertyLabel(drift, manifest, language)} ${drift.label}` : drift.label;
}

function describe(entry: NotChecked): string {
  if (entry.kind === "database") return `the database ${entry.database}`;
  if (entry.kind === "page") return `the page ${entry.page}`;
  if (entry.kind === "view_tab") return `the tab of ${entry.key}`;
  return `the ${entry.kind} of ${entry.page}`;
}

function linesOf(result: NotionCheck, manifest: NotionManifest, language: string): string[] {
  const lines: string[] = [];
  for (const drift of result.drift) {
    const where = drift.database ?? drift.page;
    if (drift.kind === "missing") lines.push(`${where}: ${drift.label} (key ${drift.key}) is missing: ${heldText(drift.held, drift.label)}`);
    if (drift.kind === "ambiguous") lines.push(`${where}: ${drift.label} (key ${drift.key}) is ambiguous (${drift.names!.join(", ")}): ${heldText(drift.held, drift.label)}`);
    if (drift.kind === "changed_type") lines.push(`${where}: ${drift.label} (key ${drift.key}) is a ${drift.type}, not what the design has: ${heldText(drift.held, drift.label)}`);
    if (drift.kind === "missing_option") lines.push(`${where}: ${propertyLabel(drift, manifest, language)} has no option ${drift.label} (key ${drift.key}): ${heldText(drift.held, subject(drift, manifest, language))}`);
    if (drift.kind === "missing_view") lines.push(`${where}: the view ${drift.label} (key ${drift.key}) is missing`);
    if (drift.kind === "missing_section") lines.push(`${where}: the section ${drift.label} (key ${drift.key}) is missing: ${heldText(drift.held, drift.label)}`);
  }
  if (result.yours.length > 0) lines.push(`${result.yours.length} of yours: ${result.yours.map((entry) => `${entry.database ?? entry.page ?? "database"} · ${entry.name}`).join(", ")}`);
  if (result.not_checked.length > 0) lines.push(`Not checked: ${result.not_checked.map(describe).join(", ")}`);
  for (const removal of result.removal) {
    if (removal.yours.length > 0) lines.push(`Removing ${removal.remove}: ask first, it holds your view${removal.yours.length === 1 ? "" : "s"} ${removal.yours.join(", ")}`);
    else if (removal.not_checked) lines.push(`Removing ${removal.remove}: ask first, what it holds couldn't be read`);
    else lines.push(`Removing ${removal.remove}: nothing of yours`);
  }
  return lines;
}

export function checkNotionSpace(input: unknown, config: Record<string, unknown>, removals: readonly string[] = [], manifest: NotionManifest = notionManifest()): NotionCheck {
  const snapshot = readSnapshot(input, manifest);
  const language = snapshot.language ?? "en";
  const targets = removals.map((remove) => removalTarget(remove, manifest, language));
  const modules: Record<string, boolean> = modulesOf(config);
  const result: NotionCheck = {
    template_version: manifest.template_version, language, checked: { databases: [], pages: [] }, drift: [], renamed: [], yours: [],
    not_checked: [], retired: [], held: [], binding: {}, binding_changed: false, removal: [], lines: [],
  };
  const context: Context = { manifest, config, language, on: (module) => module === undefined || module === "core" || modules[module] === true, result };
  const stored = storedBinding(config);
  const binding: Binding = structuredClone(stored);
  const bound = bindDatabases(snapshot, context);
  for (const database of manifest.databases) {
    if (database.retired !== undefined || !context.on(database.module)) continue;
    if (database.key === "tasks" && boundId(config, "tasks") === "") continue;
    const found = bound.get(database.key);
    if (found === undefined) {
      result.not_checked.push({ kind: "database", database: database.key });
      continue;
    }
    result.checked.databases.push(database.key);
    checkDatabase(database, found, context, binding);
  }
  const claimedByPage = new Map<string, Set<SnapshotView>>();
  for (const page of manifest.pages) {
    if (!pageOn(page, context)) continue;
    const found = (snapshot.pages ?? []).find((entry) => entry.page === page.key);
    if (found === undefined) {
      result.not_checked.push({ kind: "page", page: page.key });
      continue;
    }
    result.checked.pages.push(page.key);
    claimedByPage.set(page.key, checkPage(page, found, context));
  }
  result.removal = targets.map((target) => checkRemoval(target, snapshot, claimedByPage, context));
  result.held = [...new Set(result.drift.filter((drift) => drift.held.length > 0)
    .map((drift) => `${HELD_ORDER.filter((entry) => drift.held.includes(entry)).map((entry) => HELD_WORD[entry]).join(" and ")} ${subject(drift, manifest, language)}`))];
  result.binding = binding;
  result.binding_changed = JSON.stringify(stored) !== JSON.stringify(binding);
  result.lines = linesOf(result, manifest, language);
  return result;
}
