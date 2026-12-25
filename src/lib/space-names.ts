import { LANGUAGES, inLanguage } from "../text/language.ts";
import { isRecord } from "./input.ts";
import { ENGLISH, label, labelsRead, manifestDatabase, matching, normalName, notionManifest, type ManifestDatabase, type ManifestProperty } from "./notion-manifest.ts";
import type { NotionAnswer, NotionSend } from "./notion-read.ts";

type Row = Record<string, unknown>;
interface OptionName { english: string; label: string; read: string[]; englishRead: string[] }
interface PropertyName extends OptionName { options: OptionName[] }

const OWN_MAP = "tasks";
const CHOICES: ReadonlySet<unknown> = new Set(["select", "status", "multi_select"]);
const CONDITIONS: ReadonlySet<string> = new Set(["equals", "does_not_equal", "contains", "does_not_contain"]);
const compact = (id: string): string => id.replaceAll("-", "").toLowerCase();
const indexes = new Map<string, Map<string, PropertyName[]>>();

export function spaceLanguage(config: Readonly<Record<string, unknown>>): string {
  const language = isRecord(config.notion) ? config.notion.language : undefined;
  return typeof language === "string" && notionManifest().languages.includes(language) ? language : ENGLISH;
}

function named(entry: ManifestDatabase | ManifestProperty | { labels: ManifestProperty["labels"] }, language: string): OptionName {
  return { english: label(entry), label: label(entry, language), read: labelsRead(entry, language), englishRead: labelsRead(entry) };
}

function propertiesOf(language: string, database: string): PropertyName[] | undefined {
  if (language === ENGLISH || database === OWN_MAP) return undefined;
  let index = indexes.get(language);
  if (index === undefined) {
    index = new Map(notionManifest().databases.filter((entry) => entry.retired === undefined && entry.key !== OWN_MAP).map((entry) =>
      [entry.key, entry.properties.map((property) => ({ ...named(property, language), options: (property.options ?? []).map((option) => named(option, language)) }))]));
    indexes.set(language, index);
  }
  return index.get(database);
}

function englishOf(present: readonly string[], known: readonly OptionName[]): Map<string, string | null> {
  const out = new Map<string, string | null>();
  for (const entry of known) {
    const found = matching(present, entry.read);
    for (const name of found) out.set(name, found.length === 1 ? entry.english : null);
  }
  const english = new Set(known.flatMap((entry) => entry.englishRead));
  for (const name of present) if (!out.has(name)) out.set(name, english.has(name) ? null : name);
  return out;
}

const readEither = (known: readonly OptionName[], name: string): string =>
  (known.find((entry) => entry.read.includes(name)) ?? known.find((entry) => matching([name], entry.read).length > 0))?.english ?? name;

function splitName(name: string): [string, string] {
  const at = name.indexOf("/");
  return at === -1 ? [name, ""] : [name.slice(0, at), name.slice(at)];
}

export function databaseName(language: string, database: string): string {
  const found = notionManifest().databases.find((entry) => entry.key === database);
  return found === undefined ? database : label(found, language);
}

export function propertyName(language: string, database: string, name: string): string {
  const known = propertiesOf(language, database);
  if (known === undefined) return name;
  const whole = known.find((entry) => entry.english === name);
  if (whole !== undefined) return whole.label;
  const [head, rest] = splitName(name);
  return `${known.find((entry) => entry.english === head)?.label ?? head}${rest}`;
}

export function rowForSpace(config: Readonly<Record<string, unknown>>, database: string, row: Row): Row {
  const language = spaceLanguage(config);
  return Object.fromEntries(Object.entries(row).map(([name, value]) => [propertyName(language, database, name), propertyValue(language, database, name, value)]));
}

export function englishPropertyName(language: string, database: string, name: string): string {
  const known = propertiesOf(language, database);
  if (known === undefined) return name;
  const whole = readEither(known, name);
  if (whole !== name) return whole;
  const [head, rest] = splitName(name);
  return `${readEither(known, head)}${rest}`;
}

const optionsOf = (language: string, database: string, property: string): OptionName[] =>
  propertiesOf(language, database)?.find((entry) => entry.english === property)?.options ?? [];

const eachText = (value: unknown, change: (text: string) => string): unknown =>
  typeof value === "string" ? change(value) : Array.isArray(value) ? value.map((item) => typeof item === "string" ? change(item) : item) : value;

export function propertyValue(language: string, database: string, property: string, value: unknown): unknown {
  const options = optionsOf(language, database, property);
  return options.length === 0 ? value : eachText(value, (text) => options.find((option) => option.english === text)?.label ?? text);
}

export function englishValue(language: string, database: string, property: string, value: unknown): unknown {
  const options = optionsOf(language, database, property);
  return options.length === 0 ? value : eachText(value, (text) => readEither(options, text));
}

export function optionShown(language: string, database: string, property: string, value: string): string {
  return optionsOf(language, database, property).find((option) => option.english.toLowerCase() === value.toLowerCase())?.label ?? value;
}

type TaskProperty = "Status" | "Kind" | "Agent";

const taskOptions = (language: string, property: TaskProperty): OptionName[] => language === ENGLISH ? []
  : (manifestDatabase(OWN_MAP)?.properties.find((entry) => label(entry) === property)?.options ?? []).map((option) => named(option, language));

export function taskOption(language: string, property: TaskProperty, option: string): string {
  return taskOptions(language, property).find((entry) => entry.english === option)?.label ?? option;
}

export function englishTaskOption(language: string, property: TaskProperty, value: string): string {
  return readEither(taskOptions(language, property), value);
}

function fixedTaskProperty(config: Readonly<Record<string, unknown>>, name: string): "Kind" | "Agent" | undefined {
  const tasks = isRecord(config.notion) && isRecord(config.notion.tasks) ? config.notion.tasks : {};
  const mapped = isRecord(tasks.properties) ? tasks.properties : {};
  return name === "" ? undefined : name === mapped.kind ? "Kind" : name === mapped.agent ? "Agent" : undefined;
}

export function taskForSpace(config: Readonly<Record<string, unknown>>, properties: Row): Row {
  const language = spaceLanguage(config);
  if (language === ENGLISH) return properties;
  return Object.fromEntries(Object.entries(properties).map(([name, property]) => {
    const fixed = fixedTaskProperty(config, name);
    return [name, fixed !== undefined && isRecord(property) && typeof property.value === "string" ? { ...property, value: taskOption(language, fixed, property.value) } : property];
  }));
}

function taskRowInEnglish(config: Readonly<Record<string, unknown>>, language: string, row: Row): Row {
  const tasks = isRecord(config.notion) && isRecord(config.notion.tasks) ? config.notion.tasks : {};
  const mapped = isRecord(tasks.properties) ? tasks.properties : {};
  const yours = new Set([tasks.new_task_status, tasks.waiting_on_status, tasks.wont_do_status].filter((name) => typeof name === "string").map((name) => normalName(name as string)));
  const property = (name: string): TaskProperty | undefined => name === "status" || (name !== "" && name === mapped.status) ? "Status"
    : name === "kind" ? "Kind" : name === "agent" ? "Agent" : fixedTaskProperty(config, name);
  return Object.fromEntries(Object.entries(row).map(([name, value]) => {
    const known = property(name);
    return [name, known === undefined || typeof value !== "string" || (known === "Status" && yours.has(normalName(value))) ? value : englishTaskOption(language, known, value)];
  }));
}

export function rowInEnglish(config: Readonly<Record<string, unknown>>, database: string, row: Row): Row {
  const language = spaceLanguage(config);
  if (language === ENGLISH) return row;
  if (database === OWN_MAP) return taskRowInEnglish(config, language, row);
  const keys = new Map((manifestDatabase(database)?.properties ?? []).map((property) => [property.key, label(property)]));
  const byKey: Row = {};
  const byName: Row = {};
  for (const [name, value] of Object.entries(row)) {
    const known = keys.get(name);
    if (known === undefined) byName[name] = value;
    else byKey[name] = englishValue(language, database, known, value);
  }
  return { ...byKey, ...englishRow(language, database, byName).row };
}

export function taskStatusInEnglish(config: Readonly<Record<string, unknown>>, status: string): string {
  return String(rowInEnglish(config, OWN_MAP, { status }).status);
}

export function rowsInEnglish(config: Readonly<Record<string, unknown>>, database: string, rows: readonly Row[]): readonly Row[] {
  return spaceLanguage(config) === ENGLISH ? rows : rows.map((row) => rowInEnglish(config, database, row));
}

export function isProductOption(language: string, database: string, property: string, option: string): boolean {
  return optionsOf(language, database, property).some((entry) => entry.english === option);
}

export function missingOption(language: string, database: string, property: string, column: unknown, value: unknown): boolean {
  if (optionsOf(language, database, property).length === 0 || !isRecord(column) || !CHOICES.has(column.type)) return false;
  const inner = column[column.type as string];
  if (!isRecord(inner) || !Array.isArray(inner.options)) return false;
  const present = new Set(inner.options.filter(isRecord).map((option) => option.name));
  return (Array.isArray(value) ? value : [value]).some((item) => typeof item === "string" && isProductOption(language, database, property, item) && !present.has(item));
}

export function englishRow(language: string, database: string, row: Row): { row: Row; twice: string[] } {
  if (propertiesOf(language, database) === undefined) return { row, twice: [] };
  const out: Row = {};
  const twice: string[] = [];
  for (const [name, value] of Object.entries(row)) {
    const english = name.startsWith("@") ? name : englishPropertyName(language, database, name);
    if (Object.hasOwn(out, english)) twice.push(name);
    else out[english] = englishValue(language, database, english, value);
  }
  return { row: out, twice };
}

function englishChoice(option: unknown, names: Map<string, string | null>): unknown {
  return isRecord(option) && typeof option.name === "string" ? { ...option, name: names.get(option.name) } : option;
}

const choicesIn = (value: unknown): string[] => (Array.isArray(value) ? value : [value]).filter(isRecord).map((option) => option.name).filter((name): name is string => typeof name === "string");

export function englishPage(language: string, database: string, properties: Row): Row {
  const known = propertiesOf(language, database);
  if (known === undefined) return properties;
  const names = englishOf(Object.keys(properties), known);
  const out: Row = {};
  for (const [name, property] of Object.entries(properties)) {
    const english = names.get(name);
    if (typeof english !== "string") continue;
    const options = optionsOf(language, database, english);
    if (options.length === 0 || !isRecord(property) || !CHOICES.has(property.type)) { out[english] = property; continue; }
    const type = property.type as string;
    const held = property[type];
    const choices = englishOf(choicesIn(held), options);
    if ([...choices.values()].includes(null)) continue;
    out[english] = { ...property, [type]: Array.isArray(held) ? held.map((option) => englishChoice(option, choices)) : englishChoice(held, choices) };
  }
  return out;
}

interface Present { properties: Map<string, string>; options: Map<string, Map<string, string>> }

const turned = (names: Map<string, string | null>): Map<string, string> => new Map([...names].filter((entry): entry is [string, string] => entry[1] !== null).map(([name, english]) => [english, name]));

function englishSchema(language: string, database: string, schema: Row): { schema: Row; present: Present } {
  const names = englishOf(Object.keys(schema), propertiesOf(language, database) ?? []);
  const present: Present = { properties: turned(names), options: new Map() };
  const out: Row = {};
  for (const [name, column] of Object.entries(schema)) {
    const english = names.get(name);
    if (typeof english !== "string") continue;
    out[english] = column;
    const options = optionsOf(language, database, english);
    const inner = isRecord(column) && CHOICES.has(column.type) ? column[column.type as string] : undefined;
    if (options.length === 0 || !isRecord(inner) || !Array.isArray(inner.options)) continue;
    const choices = englishOf(choicesIn(inner.options), options);
    present.options.set(english, turned(choices));
    out[english] = { ...(column as Row), [(column as Row).type as string]: { ...inner, options: inner.options.filter((option) => isRecord(option) && choices.get(String(option.name)) !== null).map((option) => englishChoice(option, choices)) } };
  }
  return { schema: out, present };
}

export function spaceSections(language: string, database: string, sections: Record<string, string> | null): Record<string, string> | null {
  if (language === ENGLISH || sections === null) return sections;
  const known = notionManifest().pages.filter((page) => page.kind === "template" && page.database === database).flatMap((page) => page.sections);
  return Object.fromEntries(Object.entries(sections).map(([name, text]) => {
    const section = known.find((entry) => label(entry) === name);
    return [section === undefined ? name : label(section, language), text];
  }));
}

export function sectionName(config: Readonly<Record<string, unknown>>, database: string, name: string): string {
  const known = notionManifest().pages.filter((page) => page.database === database).flatMap((page) => page.sections);
  const section = known.find((entry) => label(entry) === name);
  return section === undefined ? name : label(section, spaceLanguage(config));
}

export function inSpaceLanguage<T>(config: Readonly<Record<string, unknown>>, write: () => T): T {
  const space = spaceLanguage(config);
  return inLanguage(LANGUAGES.find((language) => language === space) ?? ENGLISH, write);
}

export interface DatabaseNames { name: string; properties: Record<string, string>; options: Record<string, Record<string, string>> }

export function databaseNames(language: string, database: string): DatabaseNames | undefined {
  const known = propertiesOf(language, database);
  return known === undefined ? undefined : {
    name: databaseName(language, database),
    properties: Object.fromEntries(known.map((entry) => [entry.english, entry.label])),
    options: Object.fromEntries(known.filter((entry) => entry.options.length > 0).map((entry) => [entry.english, Object.fromEntries(entry.options.map((option) => [option.english, option.label]))])),
  };
}

function eachItem(value: unknown, change: (item: Row) => Row): unknown {
  return Array.isArray(value) ? value.map((item) => isRecord(item) ? change(item) : item) : value;
}

function changedItem(item: Row, name: (database: string, property: string) => string, change: (database: string, english: string, value: unknown) => unknown, english: (database: string, property: string) => string): Row {
  if (typeof item.database !== "string" || typeof item.property !== "string") return item;
  const { database, property } = item;
  return { ...item, property: name(database, property), ...(Object.hasOwn(item, "notion_value") ? { notion_value: change(database, english(database, property), item.notion_value) } : {}) };
}

const PLAN_LISTS = ["corrections", "conflicts", "ignored"] as const;

export function planForSpace<T extends object>(language: string, plan: T): T {
  if (language === ENGLISH) return plan;
  const change = (item: Row): Row => changedItem(item, (database, name) => propertyName(language, database, name), (database, name, value) => propertyValue(language, database, name, value), (_database, name) => name);
  const lists = Object.fromEntries(PLAN_LISTS.filter((key) => Object.hasOwn(plan, key)).map((key) => [key, eachItem((plan as Row)[key], change)]));
  return { ...plan, ...lists };
}

export function planInEnglish(language: string, plan: unknown): unknown {
  if (language === ENGLISH || !isRecord(plan)) return plan;
  const english = (database: string, name: string): string => englishPropertyName(language, database, name);
  const change = (item: Row): Row => changedItem(item, english, (database, name, value) => englishValue(language, database, name, value), english);
  return { ...plan, ...Object.fromEntries(PLAN_LISTS.filter((key) => Object.hasOwn(plan, key)).map((key) => [key, eachItem(plan[key], change)])) };
}

const spaceProperty = (language: string, database: string, name: string, property: unknown): unknown =>
  isRecord(property) && Object.hasOwn(property, "value") ? { ...property, value: propertyValue(language, database, name, property.value) } : property;

export function renderForSpace<T extends { database: string; properties: Record<string, unknown>; sections: Record<string, string> | null; pending_relations: ReadonlyArray<Record<string, unknown>> }>(language: string, item: T): T {
  if (propertiesOf(language, item.database) === undefined) return item;
  return {
    ...item,
    properties: Object.fromEntries(Object.entries(item.properties).map(([name, property]) => [propertyName(language, item.database, name), spaceProperty(language, item.database, name, property)])),
    sections: spaceSections(language, item.database, item.sections),
    pending_relations: item.pending_relations.map((entry) => ({ ...entry, property: propertyName(language, item.database, String(entry.property)) })),
  };
}

export function renderInEnglish(language: string, render: unknown): unknown {
  if (language === ENGLISH || !isRecord(render)) return render;
  return { ...render, items: eachItem(render.items, (item) => {
    if (typeof item.database !== "string") return item;
    const { database } = item;
    const english = (name: string): string => englishPropertyName(language, database, name);
    return {
      ...item,
      ...(isRecord(item.properties) ? { properties: Object.fromEntries(Object.entries(item.properties).map(([name, property]) => [english(name), isRecord(property) && Object.hasOwn(property, "value") ? { ...property, value: englishValue(language, database, english(name), property.value) } : property])) } : {}),
      ...(Array.isArray(item.pending_relations) ? { pending_relations: eachItem(item.pending_relations, (entry) => typeof entry.property === "string" ? { ...entry, property: english(entry.property) } : entry) } : {}),
    };
  }) };
}

function spaceFilter(filter: unknown, name: (property: string) => string, option: (property: string, value: string) => string): unknown {
  if (Array.isArray(filter)) return filter.map((entry) => spaceFilter(entry, name, option));
  if (!isRecord(filter)) return filter;
  if (typeof filter.property !== "string") return Object.fromEntries(Object.entries(filter).map(([key, value]) => [key, key === "and" || key === "or" ? spaceFilter(value, name, option) : value]));
  const english = filter.property;
  return Object.fromEntries(Object.entries(filter).map(([key, value]) => [key, key === "property" ? name(english)
    : CHOICES.has(key) && isRecord(value) ? Object.fromEntries(Object.entries(value).map(([condition, wanted]) => [condition, CONDITIONS.has(condition) && typeof wanted === "string" ? option(english, wanted) : wanted])) : value]));
}

function databaseIds(config: Readonly<Record<string, unknown>>): Map<string, string> {
  const notion = isRecord(config.notion) ? config.notion : {};
  const databases = isRecord(notion.databases) ? notion.databases : {};
  const ids = new Map<string, string>();
  for (const [key, id] of Object.entries(databases)) if (typeof id === "string" && id !== "") ids.set(compact(id), key === "references" ? "documents" : key);
  if (isRecord(notion.tasks) && typeof notion.tasks.database === "string" && notion.tasks.database !== "") ids.set(compact(notion.tasks.database), OWN_MAP);
  return ids;
}

export function sendInEnglish(send: NotionSend, config: Readonly<Record<string, unknown>>): NotionSend {
  const language = spaceLanguage(config);
  if (language === ENGLISH) return send;
  const ids = databaseIds(config);
  const sources = new Map<string, string>();
  const pages = new Map<string, string>();
  const present = new Map<string, Present>();
  let taskSchema: Row = {};
  const nameIn = (database: string, name: string): string => present.get(database)?.properties.get(name) ?? propertyName(language, database, name);
  const valueIn = (database: string, name: string, value: string): string => present.get(database)?.options.get(name)?.get(value) ?? String(propertyValue(language, database, name, value));

  const databaseOfParent = (parent: unknown): string | undefined => !isRecord(parent) ? undefined
    : typeof parent.database_id === "string" ? ids.get(compact(parent.database_id))
      : typeof parent.data_source_id === "string" ? sources.get(compact(parent.data_source_id)) : undefined;

  function pageIn(page: unknown, known?: string): unknown {
    if (!isRecord(page) || !isRecord(page.properties)) return page;
    const id = typeof page.id === "string" ? compact(page.id) : "";
    const database = known ?? databaseOfParent(page.parent) ?? pages.get(id);
    if (database === undefined) return page;
    pages.set(id, database);
    return { ...page, properties: englishPage(language, database, page.properties) };
  }

  function taskOut(body: unknown): unknown {
    if (!isRecord(body) || !isRecord(body.properties)) return body;
    return { ...body, properties: Object.fromEntries(Object.entries(body.properties).map(([name, property]) => {
      const fixed = fixedTaskProperty(config, name);
      if (fixed === undefined || !isRecord(property) || !isRecord(property.select) || typeof property.select.name !== "string") return [name, property];
      const column = taskSchema[name];
      const held = isRecord(column) && isRecord(column.select) ? choicesIn(column.select.options) : [];
      const translated = taskOption(language, fixed, property.select.name);
      return [name, held.includes(property.select.name) && !held.includes(translated) ? property : { ...property, select: { ...property.select, name: translated } }];
    })) };
  }

  function payloadOut(database: string | undefined, body: unknown): unknown {
    if (database === OWN_MAP) return taskOut(body);
    if (database === undefined || propertiesOf(language, database) === undefined || !isRecord(body) || !isRecord(body.properties)) return body;
    const option = (name: string, value: unknown): unknown => isRecord(value) && typeof value.name === "string" ? { ...value, name: valueIn(database, name, value.name) } : value;
    return { ...body, properties: Object.fromEntries(Object.entries(body.properties).map(([name, property]) => [nameIn(database, name), !isRecord(property) ? property
      : Object.fromEntries(Object.entries(property).map(([type, value]) => [type, !CHOICES.has(type) ? value : Array.isArray(value) ? value.map((entry) => option(name, entry)) : option(name, value)]))])) };
  }

  return async (method, path, body) => {
    const [, kind, id, rest] = /^\/(databases|data_sources|pages)(?:\/([^/?]+))?(.*)$/.exec(path) ?? [];
    const key = compact(id ?? "");
    const answered = (answer: NotionAnswer, english: unknown): NotionAnswer => ({ ...answer, body: english, raw: answer.body });
    if (kind === "databases" && method === "GET") {
      const answer = await send(method, path, body);
      const database = ids.get(key);
      const listed = isRecord(answer.body) && Array.isArray(answer.body.data_sources) ? answer.body.data_sources.filter(isRecord) : [];
      if (database !== undefined) for (const source of listed) if (typeof source.id === "string") sources.set(compact(source.id), database);
      return answer;
    }
    if (kind === "data_sources" && method === "GET" && rest === "") {
      const answer = await send(method, path, body);
      if (!isRecord(answer.body) || !isRecord(answer.body.properties)) return answer;
      const database = sources.get(key) ?? databaseOfParent(answer.body.parent);
      if (database === OWN_MAP) { sources.set(key, database); taskSchema = answer.body.properties; }
      if (database === undefined || propertiesOf(language, database) === undefined) return answer;
      sources.set(key, database);
      const read = englishSchema(language, database, answer.body.properties);
      present.set(database, read.present);
      return answered(answer, { ...answer.body, properties: read.schema });
    }
    if (kind === "data_sources" && method === "POST" && /^\/query(\?|$)/.test(rest ?? "")) {
      const database = sources.get(key);
      const asked = database === undefined || propertiesOf(language, database) === undefined || !isRecord(body) || body.filter === undefined ? body
        : { ...body, filter: spaceFilter(body.filter, (name) => nameIn(database, name), (name, value) => valueIn(database, name, value)) };
      const answer = await send(method, path, asked);
      if (!isRecord(answer.body) || !Array.isArray(answer.body.results)) return answer;
      return answered(answer, { ...answer.body, results: answer.body.results.map((page) => pageIn(page, database)) });
    }
    if (kind === "pages" && rest === "") {
      const database = method === "GET" ? undefined : key === "" ? databaseOfParent(isRecord(body) ? body.parent : undefined) : pages.get(key);
      const answer = await send(method, path, method === "GET" ? body : payloadOut(database, body));
      return isRecord(answer.body) && isRecord(answer.body.properties) ? answered(answer, pageIn(answer.body)) : answer;
    }
    return send(method, path, body);
  };
}
