import { labelsRead, manifestDatabase, normalName, notionManifest, type ManifestProperty } from "./notion-manifest.ts";

type Row = Record<string, unknown>;
type Reading = "text" | "tick" | "pages" | ReadonlySet<string>;

export const NOT_CAPTURES: ReadonlySet<string> = new Set(["Ask", "Report", "Catch-up", "Weekly"]);
const LEFT_OUT: ReadonlySet<string> = new Set(["Skipped"]);

const CONTROLS: Readonly<Record<string, Readonly<Record<string, Reading>>>> = {
  inbox: { kind: NOT_CAPTURES, only_keep: "text", document_asked: "tick", changed_from: "pages", what_changed: "text" },
  meetings: { brain_status: LEFT_OUT },
};

interface Control { english: string; reading: Reading; property: ManifestProperty; names: ReadonlySet<string> }

const everyLabel = (entry: Parameters<typeof labelsRead>[0]): string[] => notionManifest().languages.flatMap((language) => labelsRead(entry, language));

const known = new Map<string, Control[]>();

function controlsOf(database: string): Control[] {
  let controls = known.get(database);
  if (controls === undefined) {
    const properties = manifestDatabase(database)?.properties ?? [];
    controls = Object.entries(CONTROLS[database] ?? {}).map(([key, reading]) => {
      const property = properties.find((entry) => entry.key === key)!;
      return { english: property.labels.en!, reading, property, names: new Set(everyLabel(property).map(normalName)) };
    });
    known.set(database, controls);
  }
  return controls;
}

const pulledControls = (database: string): Control[] => controlsOf(database).filter(({ property }) => manifestDatabase(database)?.pull?.includes(property.key));

export function pulledControlNames(database: string, present: readonly string[]): string[] {
  const names = pulledControls(database).map((control) => control.names);
  return present.filter((name) => names.some((wanted) => wanted.has(normalName(name))));
}

export function otherControlNames(database: string, listed: readonly string[]): string[] {
  return pulledControls(database).flatMap(({ property }) => everyLabel(property)).filter((name) => !listed.includes(name));
}

const optionIn = ({ property }: Control, value: string): string =>
  property.options?.find((option) => everyLabel(option).some((name) => normalName(name) === normalName(value)))?.labels.en ?? value;

const texts = (values: readonly unknown[]): string[] => values.filter((value): value is string => typeof value === "string" && value.trim() !== "");
const different = (values: readonly unknown[]): boolean => new Set(values.map((value) => typeof value === "string" ? value.trim() : JSON.stringify(value))).size > 1;

function settled(control: Control, values: readonly unknown[], own: unknown): { value?: unknown; unclear?: true } {
  const { reading } = control;
  if (reading === "tick") return values.includes(true) ? { value: true } : {};
  if (reading === "text" || reading === "pages") {
    const held = reading === "text" ? texts(values) : values.filter((value) => Array.isArray(value) && value.length > 0);
    return held.length === 0 ? {} : different(held) ? { unclear: true } : { value: held[0] };
  }
  if (typeof own === "string" && reading.has(own)) return {};
  const options = texts(values).map((value) => optionIn(control, value));
  if (!options.some((option) => reading.has(option))) return {};
  return options.every((option) => reading.has(option)) ? { value: options[0] } : { unclear: true };
}

export function readControls(database: string, given: Row, english: Row): { properties: Row; unclear: string[][] } {
  const properties = { ...english };
  const unclear: string[][] = [];
  for (const control of controlsOf(database)) {
    const from = properties["Changed from"];
    if (control.property.key === "what_changed" && (!Array.isArray(from) || from.length === 0)) continue;
    const names = Object.keys(given).filter((name) => control.names.has(normalName(name)));
    const read = settled(control, names.map((name) => given[name]), properties[control.english]);
    if (read.unclear) unclear.push(names);
    else if (read.value !== undefined) properties[control.english] = read.value;
  }
  return { properties, unclear };
}
