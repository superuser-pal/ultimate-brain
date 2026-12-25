import { readFileSync } from "node:fs";

export type Labels = Readonly<Record<string, string>>;
export type FormerLabels = Readonly<Record<string, readonly string[]>>;

export interface ManifestOption { key: string; labels: Labels; former?: FormerLabels }
export interface ManifestProperty {
  key: string; labels: Labels; former?: FormerLabels; type: string; target?: string; options?: readonly ManifestOption[];
  owner: "brain" | "you" | "system" | "notion"; writers: readonly string[]; module?: string; retired?: string; compare?: string; keep?: string;
}
export interface ManifestDatabase { key: string; labels: Labels; module: string; mirrors?: string; snapshot: boolean; retired?: string; pull?: readonly string[]; properties: readonly ManifestProperty[] }
export interface ManifestView { key: string; labels: Labels; block?: Labels; module?: string }
export interface ManifestSection { key: string; labels: Labels; former?: FormerLabels; kind: string; owner: "brain" | "you"; added_by?: string; pattern?: boolean }
export interface ManifestPage { key: string; labels: Labels; kind: string; database?: string; module?: string; views: readonly ManifestView[]; sections: readonly ManifestSection[] }
export interface NotionManifest { format: 1; template_version: string; languages: readonly string[]; databases: readonly ManifestDatabase[]; pages: readonly ManifestPage[] }

export const MANIFEST_FILE = new URL("../../notion/manifest.json", import.meta.url);
export const ENGLISH = "en";

let loaded: NotionManifest | undefined;

export function notionManifest(): NotionManifest {
  if (loaded !== undefined) return loaded;
  const parsed = JSON.parse(readFileSync(MANIFEST_FILE, "utf8")) as NotionManifest;
  if (parsed.format !== 1) throw new Error(`notion/manifest.json has format ${String(parsed.format)}; this CLI reads format 1`);
  loaded = parsed;
  return loaded;
}

export function label(entry: { labels: Labels }, language = ENGLISH): string {
  return entry.labels[language] ?? entry.labels[ENGLISH]!;
}

export function labelsRead(entry: { labels: Labels; former?: FormerLabels }, language = ENGLISH): string[] {
  return [label(entry, language), ...(entry.former?.[language] ?? [])];
}

export const normalName = (text: string): string => text.normalize("NFKC").toLowerCase().replace(/\s+/g, " ").trim();

export function matching(present: readonly string[], wanted: readonly string[]): string[] {
  const exact = present.filter((name) => wanted.includes(name));
  if (exact.length > 0) return exact;
  const normalWanted = wanted.map(normalName);
  return present.filter((name) => normalWanted.includes(normalName(name)));
}

export function manifestDatabase(key: string, manifest = notionManifest()): ManifestDatabase | undefined {
  return manifest.databases.find((database) => database.key === key);
}

export function snapshotDatabases(manifest = notionManifest()): string[] {
  return manifest.databases.filter((database) => database.snapshot).map((database) => database.key);
}

function pulled(key: string, manifest: NotionManifest): ManifestProperty[] {
  const database = manifest.databases.find((entry) => entry.key === key);
  if (database?.pull === undefined) return [];
  return database.pull.map((name) => {
    const property = database.properties.find((entry) => entry.key === name);
    if (property === undefined) throw new Error(`notion/manifest.json: ${key}.pull names ${name}, which ${key} doesn't have`);
    return property;
  });
}

export function pullLabels(key: string, language = ENGLISH, manifest = notionManifest()): string[] | undefined {
  if (manifest.databases.find((entry) => entry.key === key)?.pull === undefined) return undefined;
  return [...new Set(pulled(key, manifest).flatMap((property) => labelsRead(property, language)))];
}

export function comparedProperties(key: string, language = ENGLISH, manifest = notionManifest()): Array<[string, string]> {
  return pulled(key, manifest).filter((property) => property.compare !== undefined).map((property) => [label(property, language), property.compare!]);
}

export function keptProperties(key: string, language = ENGLISH, manifest = notionManifest()): Array<[string, string]> {
  return pulled(key, manifest).filter((property) => property.keep !== undefined).map((property) => [label(property, language), property.keep!]);
}

export function optionKeyRead(database: string, property: string, value: string, manifest = notionManifest()): string | undefined {
  const options = manifestDatabase(database, manifest)?.properties.find((entry) => entry.key === property)?.options ?? [];
  return options.find((option) => manifest.languages.some((language) => labelsRead(option, language).some((name) => normalName(name) === normalName(value))))?.key;
}

export function propertyLabels(database: string, property: string, language = ENGLISH, manifest = notionManifest()): string[] {
  const found = manifest.databases.find((entry) => entry.key === database)?.properties.find((entry) => entry.key === property);
  if (found === undefined) throw new Error(`notion/manifest.json has no property ${database}.${property}`);
  return labelsRead(found, language);
}
