export interface DesignProperty { label: string; type: string; options: string[]; target?: string; owner?: string }
export interface DesignView { page: string; tab?: string; label: string; module?: string }

const DATABASE_SECTIONS: ReadonlyArray<[RegExp, string]> = [
  [/^### 3\.1 Areas/m, "areas"], [/^### 3\.2 Goals/m, "goals"], [/^### 3\.3 Key Results/m, "key_results"], [/^### 3\.4 Projects/m, "projects"],
  [/^### 3\.5 Meetings/m, "meetings"], [/^### 3\.6 People/m, "people"], [/^### 3\.7 Orgs/m, "orgs"], [/^### 3\.11 Inbox/m, "inbox"],
  [/^### 3\.12 Tasks/m, "tasks"], [/^### 3\.14 Documents/m, "documents"], [/^### 3\.20 Factories/m, "factories"],
];
const WITH_COMMON = ["areas", "goals", "projects", "people", "orgs", "documents"];
const WITH_LIFECYCLE = new Set(["people", "documents"]);

export const DATABASE_LABELS: Readonly<Record<string, string>> = {
  areas: "Areas", domains: "Domains", goals: "Goals", key_results: "Key Results", projects: "Projects", meetings: "Meetings", people: "People",
  orgs: "Orgs", inbox: "Inbox", tasks: "Tasks", documents: "Documents", factories: "Factories",
};
const KEY_OF_LABEL: Readonly<Record<string, string>> = Object.fromEntries(Object.entries(DATABASE_LABELS).map(([key, label]) => [label, key]));

export function section(text: string, start: RegExp, end = /^#{2,3} /m): string {
  const from = text.search(start);
  if (from < 0) throw new Error(`no section ${start}`);
  const rest = text.slice(from);
  const body = rest.indexOf("\n") + 1;
  const to = rest.slice(body).search(end);
  return to < 0 ? rest : rest.slice(0, body + to);
}

export function tableRows(text: string): Array<Record<string, string>> {
  const rows: Array<Record<string, string>> = [];
  let header: string[] | undefined;
  for (const line of text.split("\n")) {
    const trimmed = line.trim();
    if (!trimmed.startsWith("|")) { header = undefined; continue; }
    const cells = trimmed.slice(1, trimmed.endsWith("|") ? -1 : undefined).split("|").map((cell) => cell.trim());
    if (header === undefined) { header = cells; continue; }
    if (cells.every((cell) => /^-+$/.test(cell))) continue;
    rows.push(Object.fromEntries(header.map((name, index) => [name, cells[index] ?? ""])));
  }
  return rows;
}

export function designType(cell: string): Omit<DesignProperty, "label" | "owner"> {
  const plain = cell.replace(/\*\*/g, "");
  const relation = /^Relation → ([A-Z][A-Za-z]*(?: [A-Z][a-z]+)?)/.exec(plain);
  if (relation !== null) return { type: "relation", options: [], target: KEY_OF_LABEL[relation[1]!] ?? relation[1]! };
  const choice = /^(Select|Multi-select|Status): (.+)$/.exec(plain);
  if (choice !== null) {
    const type = choice[1] === "Select" ? "select" : choice[1] === "Status" ? "status" : "multi_select";
    const list = choice[2]!.split(/;|\. | \(/)[0]!;
    return { type, options: list.split(", ").map((option) => option.trim()) };
  }
  const simple: ReadonlyArray<[RegExp, string]> = [
    [/^Title/, "title"], [/^Text/, "rich_text"], [/^Rollup/, "rollup"], [/^Formula/, "formula"], [/^Date/, "date"], [/^Checkbox/, "checkbox"],
    [/^Button/, "button"], [/^Number/, "number"], [/^URL/, "url"], [/^Email/, "email"], [/^Created time/, "created_time"], [/^Last edited time/, "last_edited_time"],
  ];
  const found = simple.find(([pattern]) => pattern.test(plain));
  if (found === undefined) throw new Error(`unknown type cell: ${cell}`);
  return { type: found[1], options: [] };
}

function designOwner(cell: string | undefined): string | undefined {
  if (cell === undefined) return undefined;
  const word = /^(Brain|You|System|Notion)\b/.exec(cell.replace(/^Owned by /, ""))?.[1];
  return word?.toLowerCase();
}

export function designDatabases(design: string): Record<string, DesignProperty[]> {
  const common = tableRows(section(design, /^## 3\. Databases/m, /^### /m));
  const out: Record<string, DesignProperty[]> = {};
  for (const [heading, key] of DATABASE_SECTIONS) {
    const own = tableRows(section(design, heading)).filter((row) => row.Property !== undefined && row.Type !== undefined);
    const rows = [...(WITH_COMMON.includes(key) ? common.filter((row) => row.Property !== "Lifecycle" || WITH_LIFECYCLE.has(key)) : []), ...own];
    const seen = new Map<string, DesignProperty>();
    for (const row of rows) {
      const property: DesignProperty = { label: row.Property!, ...designType(row.Type!), owner: designOwner(row.Owner) };
      if (seen.has(property.label)) throw new Error(`${key}: ${property.label} has two rows`);
      seen.set(property.label, property);
    }
    out[key] = [...seen.values()];
  }
  return out;
}

const MODULE_MARK = /\s*\*\((Tasks|Documents|Reports|Planning|Orgs|Domains|Factories)\)\*/;

function moduleOf(cell: string): string | undefined { return MODULE_MARK.exec(cell)?.[1]?.toLowerCase(); }
function withoutModule(cell: string): string { return cell.replace(MODULE_MARK, "").trim(); }

const GUIDE_PAGES: ReadonlyArray<[RegExp, string]> = [
  [/^## 1\. Home/m, "home"], [/^## 2\. Tasks/m, "tasks_space"], [/^## 3\. Meetings/m, "meetings_space"], [/^## 4\. Projects/m, "projects_space"],
  [/^## 5\. Plan/m, "plan_space"], [/^## 7\. Knowledge/m, "knowledge_space"], [/^## 7a\. Sort/m, "sort_space"], [/^## 8\. Archive/m, "archive"],
  [/^### The Areas page template/m, "areas_template"], [/^### The Projects page template/m, "projects_template"],
  [/^## 9a\. The Domains page template/m, "domains_template"], [/^## 9b\. Factories/m, "factories_database"],
];

export function guideViews(guide: string): DesignView[] {
  const views: DesignView[] = [];
  for (const [heading, page] of GUIDE_PAGES) {
    const end = page.endsWith("_template") ? /^#{2,3} /m : /^## /m;
    let previous: string | undefined;
    for (const row of tableRows(section(guide, heading, end))) {
      if (row["View name"] !== undefined) {
        const given = row.Tab ?? row.Block;
        const place = given === "" ? previous : given;
        previous = place;
        const tabCell = place === undefined || place === "—" ? undefined : place.replace(/^Tabs: /, "").replace(/ \(.*\)$/, "");
        const tab = tabCell === undefined ? undefined : withoutModule(tabCell);
        if (page === "factories_database" && row.Layout === undefined) continue;
        const module = moduleOf(`${tabCell ?? ""} ${row["View name"]}`) ?? (row.Module === undefined || row.Module === "core" ? undefined : row.Module.split(/[;,]/)[0]!.trim().toLowerCase());
        views.push({ page, ...(tab === undefined ? {} : { tab }), label: withoutModule(row["View name"]), ...(module === undefined ? {} : { module }) });
        continue;
      }
      const list = Object.entries(row).find(([name]) => name.startsWith("Views ("))?.[1];
      if (list === undefined || row.Tab === undefined) continue;
      const module = row.Module === undefined || row.Module === "core" ? undefined : row.Module.toLowerCase();
      for (const item of list.split(" · ")) views.push({ page, tab: row.Tab, label: item.replace(/ \(.*$/, "").trim(), ...(module === undefined ? {} : { module }) });
    }
  }
  return views;
}

interface ManifestLike {
  databases: ReadonlyArray<{ key: string; labels: Record<string, string>; retired?: string; properties: ReadonlyArray<{ key: string; labels: Record<string, string>; type: string; target?: string; options?: ReadonlyArray<{ labels: Record<string, string> }>; owner: string; retired?: string }> }>;
  pages: ReadonlyArray<{ key: string; views: ReadonlyArray<{ labels: Record<string, string>; block?: Record<string, string> }>; sections: ReadonlyArray<{ labels: Record<string, string> }> }>;
}

const PROSE: ReadonlyArray<[string, RegExp, RegExp?]> = [
  ["domains", /^### Domains database/m], ["documents", /^### 3\.14 Documents/m, /^## 4\. /m], ["inbox", /^### 3\.11 Inbox/m, /^## 4\. /m], ["skills", /^## 5\. Layout/m, /^## 6\. /m],
];

export function designDifferences(manifest: ManifestLike, design: string, guide: string): string[] {
  const out: string[] = [];
  const tables = designDatabases(design);
  for (const database of manifest.databases.filter((entry) => entry.retired === undefined)) {
    const designed = tables[database.key];
    const current = database.properties.filter((property) => property.retired === undefined);
    if (designed === undefined) {
      const prose = PROSE.find(([key]) => key === database.key);
      if (prose === undefined) { out.push(`${database.key}: the design has no table for it`); continue; }
      const text = section(design, prose[1], prose[2]);
      for (const property of current) if (!text.includes(property.labels.en!)) out.push(`${database.key}.${property.key}: "${property.labels.en}" is not in the design's text`);
      continue;
    }
    for (const row of designed) {
      const property = current.find((entry) => entry.labels.en === row.label);
      if (property === undefined) { out.push(`${database.key}: the design has ${row.label}, the manifest doesn't`); continue; }
      const at = `${database.key}.${property.key}`;
      if (property.type !== row.type) out.push(`${at}: type ${property.type}, the design says ${row.type}`);
      if ((property.target ?? undefined) !== row.target) out.push(`${at}: target ${String(property.target)}, the design says ${String(row.target)}`);
      const options = (property.options ?? []).map((option) => option.labels.en);
      if (JSON.stringify(options) !== JSON.stringify(row.options)) out.push(`${at}: options ${options.join(", ")}, the design says ${row.options.join(", ")}`);
      if (row.owner !== undefined && property.owner !== row.owner) out.push(`${at}: owner ${property.owner}, the design says ${row.owner}`);
    }
    const prose = PROSE.find(([key]) => key === database.key);
    for (const property of current.filter((entry) => !designed.some((row) => row.label === entry.labels.en))) {
      const text = prose === undefined ? "" : section(design, prose[1], prose[2]);
      if (!text.includes(property.labels.en!)) out.push(`${database.key}.${property.key}: "${property.labels.en}" is in no table and not in the design's text`);
    }
  }
  const views = guideViews(guide);
  for (const page of new Set(views.map((view) => view.page))) {
    const manifestPage = manifest.pages.find((entry) => entry.key === page);
    const want = views.filter((view) => view.page === page).map((view) => `${view.tab ?? ""} / ${view.label}`).sort();
    const have = (manifestPage?.views ?? []).map((view) => `${view.block?.en ?? ""} / ${view.labels.en}`).sort();
    if (JSON.stringify(want) !== JSON.stringify(have)) out.push(`${page}: views ${have.join("; ")}, the views guide says ${want.join("; ")}`);
  }
  const templates = section(design, /^## 4\. Templates/m, /^## 5\. /m);
  for (const page of manifest.pages.filter((entry) => !views.some((view) => view.page === entry.key))) {
    for (const view of page.views) for (const text of [view.labels.en!, view.block?.en].filter((entry): entry is string => entry !== undefined)) {
      if (!templates.includes(text)) out.push(`${page.key}: view "${text}" is not in the design's §4`);
    }
  }
  for (const page of manifest.pages) for (const part of page.sections) {
    const text = part.labels.en!.replace(/ · <[a-z]+>$/, "");
    if (!design.includes(text)) out.push(`${page.key}: section "${part.labels.en}" is not in the design`);
  }
  return out;
}
