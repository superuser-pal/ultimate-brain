import { createHash } from "node:crypto";

import { BrainError } from "./errors.ts";
import { modulesOf } from "./modules.ts";
import { serializeNewFile } from "./frontmatter.ts";
import { generateId, TYPE_PREFIX } from "./ids.ts";
import { assertNoProblems, escapePointer, isRecord, unknownKeys, type InputProblem } from "./input.ts";
import { compareCodePoints, type Note } from "./notes.ts";
import { newNotePath, slugify } from "./paths.ts";
import { citedTextFindings, QUOTE_RULE } from "./quote-check.ts";
import { databasesOf } from "./databases.ts";
import { isNoText, visibleText } from "./default-title.ts";
import { KeyRemoval, withoutKeys, type RemovedKeys } from "./pulled-keys.ts";
import { FILE_LINE } from "./ready-inputs.ts";
import { requireSwitch, switchLabel } from "./switches.ts";
import { answerNote, citeLabel, contextFor, requireSuppressions, titleWithheld } from "./suppressions.ts";
import { formatDate, formatTimestamp } from "./time.ts";
import type { Workspace } from "./workspace.ts";
import { findingsTexts } from "../text/findings.ts";
import { staysEnglish } from "../text/language.ts";
import { readPattern, said, WHAT_CHANGED, wordRead, type Word } from "../text/words.ts";

export interface NoteInput {
  type: string;
  id?: string;
  distinct_from?: string[];
  title: string;
  file_date?: string;
  frontmatter: Record<string, unknown>;
  body: string;
}

export interface CreatedNote {
  id: string;
  type: string;
  title: string;
  path: string;
  keys_removed?: RemovedKeys[];
}

export interface SkippedNote {
  input_index: number;
  reason: "DUPLICATE_SOURCE" | "ALREADY_KEPT" | "WITHHELD_MATCH";
  existing: string;
  cite?: string;
}

export interface StagedNotes {
  created: CreatedNote[];
  skipped: SkippedNote[];
  pointers: Map<string, string>;
}

const ITEM_KEYS = ["type", "id", "title", "file_date", "frontmatter", "body"];
const ENTITY_TYPES = new Set(["person", "org"]);
const KNOWLEDGE_TYPES = new Set(["domain", "area", "goal", "project", "person", "org", "meeting", "decision", "question", "concept", "reference", "memory"]);
export const NO_LIFECYCLE_PROPERTY = new Set(["domain", "area", "goal", "project", "org"]);
const NEW_NOTE_TYPES = new Set([...KNOWLEDGE_TYPES, "source"].filter((type) => type !== "concept"));
const FORBIDDEN_KEYS = ["id", "type", "title", "created", "updated", "lifecycle"];
const DATE = /^\d{4}-\d{2}-\d{2}$/;
const BLANK_LINE_BEFORE_BODY = 1;
const DATED_BY_FIELD = new Set(["meeting", "decision"]);

function isDate(value: unknown): boolean {
  if (typeof value !== "string" || !DATE.test(value)) return false;
  const time = Date.parse(`${value}T00:00:00Z`);
  return !Number.isNaN(time) && new Date(time).toISOString().startsWith(value);
}

export function checkNoteInput(value: unknown, pointer: string, withId = true, distinctFrom = false): InputProblem[] {
  if (!isRecord(value)) return [{ pointer, message: "must be an object" }];
  const keys = withId ? ITEM_KEYS : ITEM_KEYS.filter((key) => key !== "id");
  const problems = unknownKeys(value, distinctFrom ? [...keys, "distinct_from"] : keys, pointer);
  const at = (key: string, message: string) => problems.push({ pointer: `${pointer}/${key}`, message });
  if (distinctFrom && value.distinct_from !== undefined) {
    if (!ENTITY_TYPES.has(String(value.type))) at("distinct_from", staysEnglish("goes only with a person or an org"));
    else if (!Array.isArray(value.distinct_from) || value.distinct_from.length === 0 || value.distinct_from.some((id) => typeof id !== "string")) at("distinct_from", staysEnglish("must be a non-empty list of note ids"));
  }

  if (value.type === "concept") {
    at("type", staysEnglish("concept is retired since 0.9.1: write a reference with origin: learned (decision 0071)"));
  } else if (typeof value.type !== "string" || !NEW_NOTE_TYPES.has(value.type)) {
    at("type", staysEnglish(`must be one of ${[...NEW_NOTE_TYPES].join(", ")} (views and proposals have their own commands)`));
  }
  if (typeof value.title !== "string" || value.title === "") at("title", staysEnglish("must be a non-empty string"));
  if (value.id !== undefined) {
    const prefix = TYPE_PREFIX[String(value.type)];
    if (typeof value.id !== "string" || prefix === undefined || !new RegExp(`^${prefix}-[0-9a-hjkmnp-tv-z]{8}$`).test(value.id)) {
      at("id", staysEnglish(`must be a ${prefix ?? "<prefix>"}- id from brain id new`));
    }
  }
  if (value.file_date !== undefined && !isDate(value.file_date)) at("file_date", staysEnglish("must be a real date, YYYY-MM-DD"));
  if (typeof value.body !== "string") at("body", staysEnglish("must be a string"));
  else if (value.type === "source" && value.body.includes("\r")) at("body", staysEnglish("must use LF line endings (a source is hashed byte for byte)"));
  if (!isRecord(value.frontmatter)) {
    at("frontmatter", staysEnglish("must be an object"));
  } else {
    const forbidden = value.type === "source" ? [...FORBIDDEN_KEYS, "content_hash"] : FORBIDDEN_KEYS;
    for (const key of Object.keys(value.frontmatter)) {
      if (forbidden.includes(key)) at(`frontmatter/${escapePointer(key)}`, staysEnglish("is set by the CLI"));
    }
    if (value.type === "source") {
      if (value.frontmatter.keep !== undefined) at("frontmatter/keep", staysEnglish("is the name before 0.6.0: use only_keep"));
      for (const key of ["notion_text", "notion_parts", "notion_text_requested"]) {
        if (value.frontmatter[key] !== undefined) at(`frontmatter/${key}`, staysEnglish("is retired in 0.6.0: Keep as document gives the whole text"));
      }
    }
    if (value.type === "reference" && value.frontmatter.origin === undefined) at("frontmatter/origin", staysEnglish("is required on a new Document: whole, part, promoted, workflow or session"));
  }
  return problems;
}

export interface StageOptions {
  now: Date;
  lifecycle?: string;
  withheldMatch?: boolean;
}

export function stageNotes(
  workspace: Workspace,
  given: readonly NoteInput[],
  pointerOf: (index: number) => string,
  options: StageOptions,
): StagedNotes {
  assertNoProblems([...pulledProblems(workspace, given, pointerOf), ...emptyCaptureProblems(given, pointerOf)]);
  for (const name of new Set(given.flatMap((item) => (isPulled(item) ? [String(item.frontmatter.pulled_by)] : [])))) requireSwitch(workspace.config, name);
  const { items, removals } = takeKeysOut(workspace, given);
  if (!modulesOf(workspace.config).domains && items.some((item) => item.type === "domain")) throw new BrainError("MODULE_OFF", findingsTexts().modules.domains);
  const existing = workspace.ids();
  const seen = new Set<string>();
  const clashes: InputProblem[] = [];
  items.forEach((item, index) => {
    if (item.id === undefined) return;
    if (existing.has(item.id) || seen.has(item.id)) clashes.push({ pointer: `${pointerOf(index)}/id`, message: `${item.id} is already in use` });
    seen.add(item.id);
  });
  if (clashes.length > 0) throw new BrainError("ID_IN_USE", `${clashes[0]!.pointer} ${clashes[0]!.message}`, clashes);

  const parents: InputProblem[] = [];
  items.forEach((item, index) => {
    const parent = item.type === "source" ? item.frontmatter.attached_to : undefined;
    if (parent === undefined) return;
    const existingParent = workspace.get(String(parent));
    const earlier = items.slice(0, index).find((candidate) => candidate.id === parent);
    const type = existingParent?.type ?? earlier?.type;
    const attached = existingParent !== undefined ? existingParent.attributes.attached_to : earlier?.frontmatter.attached_to;
    const problem = type === undefined ? staysEnglish(`${String(parent)} is not an existing source or one earlier in the batch`)
      : type !== "source" ? staysEnglish(`${String(parent)} is a ${type}, not a source`)
      : attached !== undefined ? staysEnglish(`${String(parent)} is attached to ${String(attached)} itself; attach to that source instead`)
      : undefined;
    if (problem !== undefined) parents.push({ pointer: `${pointerOf(index)}/frontmatter/attached_to`, message: problem });
  });
  const replaced = new Map<string, string>();
  for (const note of workspace.notes) if (note.type === "source" && typeof note.attributes.replaces === "string") replaced.set(note.attributes.replaces, note.id);
  items.forEach((item, index) => {
    const earlier = item.type === "source" ? item.frontmatter.replaces : undefined;
    if (earlier === undefined) return;
    const type = workspace.get(String(earlier))?.type ?? items.slice(0, index).find((candidate) => candidate.id === earlier)?.type;
    const problem = type === undefined ? staysEnglish(`${String(earlier)} is not an existing source or one earlier in the batch`)
      : type !== "source" ? staysEnglish(`${String(earlier)} is a ${type}, not a source`)
      : replaced.has(String(earlier)) ? staysEnglish(`${String(earlier)} is already replaced by ${replaced.get(String(earlier))}`)
      : undefined;
    if (problem !== undefined) parents.push({ pointer: `${pointerOf(index)}/frontmatter/replaces`, message: problem });
    replaced.set(String(earlier), item.id ?? `/notes/${index}`);
  });
  const repoNames = new Set(Array.isArray(workspace.config.repos) ? workspace.config.repos.filter(isRecord).map((repo) => repo.name) : []);
  items.forEach((item, index) => {
    const repo = item.type === "source" ? item.frontmatter.repo : undefined;
    if (repo !== undefined && !repoNames.has(repo)) parents.push({ pointer: `${pointerOf(index)}/frontmatter/repo`, message: `${String(repo)} is not a linked repo in brain.json repos` });
  });
  parents.push(...documentProblems(workspace, items, pointerOf));
  parents.push(...checkedSourceProblems(workspace, items, pointerOf));
  parents.push(...checkedOriginalProblems(workspace, items, pointerOf));
  items.forEach((item, index) => {
    (item.distinct_from ?? []).forEach((id, position) => {
      const type = workspace.get(id)?.type;
      if (type !== item.type) parents.push({ pointer: `${pointerOf(index)}/distinct_from/${position}`, message: type === undefined ? `${id} is not an existing note` : `${id} is a ${type}, not a ${item.type}` });
    });
  });
  assertNoProblems(parents);
  assertPlacesExist(workspace, items, pointerOf);

  const today = formatDate(options.now);
  const taken = new Set([...existing, ...seen]);
  const result: StagedNotes = { created: [], skipped: [], pointers: new Map() };
  const wholeKept = new Map<string, string>();
  const withheld = options.withheldMatch === true && items.some((item) => ENTITY_TYPES.has(item.type)) ? withheldNames(workspace.root, workspace.notes) : undefined;

  items.forEach((item, index) => {
    const lf = item.body.replace(/\r\n?/g, "\n");
    const body = lf === "" || lf.endsWith("\n") ? lf : `${lf}\n`;
    const attributes: Record<string, unknown> = { type: item.type, title: item.title, ...item.frontmatter };
    if (item.type === "source" && Array.isArray(attributes.changes)) attributes.changes = changesInEnglish(withoutFileLine(attributes.changes));
    if (KNOWLEDGE_TYPES.has(item.type)) attributes.lifecycle = options.lifecycle ?? (NO_LIFECYCLE_PROPERTY.has(item.type) ? "reviewed" : "draft");
    if (item.type === "reference" && attributes.origin === "whole") {
      const source = String((attributes.sources as unknown[])[0]);
      const kept = workspace.notes.find((note) => note.type === "reference" && note.attributes.origin === "whole" && Array.isArray(note.attributes.sources) && note.attributes.sources[0] === source)?.id
        ?? wholeKept.get(source);
      if (kept !== undefined) {
        result.skipped.push({ input_index: index, reason: "ALREADY_KEPT", existing: kept });
        return;
      }
      attributes.lifecycle = "reviewed";
    }
    if (item.type === "reference" && (attributes.origin === "workflow" || attributes.origin === "session")) attributes.lifecycle = "reviewed";
    if (item.type === "decision" && attributes.workflow !== undefined) attributes.lifecycle = "reviewed";
    if (item.type === "reference" && attributes.origin === "promoted") {
      attributes.lifecycle = workspace.get(String(attributes.promoted_from))?.attributes.lifecycle ?? attributes.lifecycle;
    }
    if (item.type === "source") {
      const hash = `sha256:${createHash("sha256").update(body, "utf8").digest("hex")}`;
      const sourceKey = attributes.source_key;
      const pulledVersion = attributes.pulled_by !== undefined && attributes.replaces !== undefined;
      const duplicateByKey =
        attributes.replaces === undefined && typeof sourceKey === "string" && (sourceKey.startsWith("file:") || attributes.kind === "capture" || attributes.kind === "task" || attributes.checked_from !== undefined || sourceKey.startsWith("app:") || attributes.kind === "row");
      const knownByKey = hasNoTextOfItsOwn(item) || captureHoldsFile(item, items) || (attributes.pulled_by !== undefined && !String(sourceKey).startsWith("app:drive/"));
      const duplicate = workspace.notes.find((note) => {
        if (attributes.extract === true || note.type !== "source") return false;
        const sameText = note.attributes.content_hash === hash && (note.id === attributes.replaces || !(knownByKey || pulledVersion));
        return sameText || (duplicateByKey && note.attributes.source_key === sourceKey);
      });
      if (duplicate !== undefined) {
        result.skipped.push({ input_index: index, reason: "DUPLICATE_SOURCE", existing: duplicate.id });
        return;
      }
      attributes.content_hash = hash;
      attributes.captured ??= formatTimestamp(options.now);
    }
    if (withheld !== undefined && ENTITY_TYPES.has(item.type)) {
      const names = [item.title, ...(Array.isArray(item.frontmatter.aliases) ? item.frontmatter.aliases : [])].filter((name): name is string => typeof name === "string");
      const slugs = new Set(names.map(slugify));
      const match = withheld.find((entry) => entry.type === item.type && !(item.distinct_from ?? []).includes(entry.id) && entry.slugs.some((slug) => slugs.has(slug)));
      if (match !== undefined) {
        result.skipped.push({ input_index: index, reason: "WITHHELD_MATCH", existing: match.id, ...(match.cite === undefined ? {} : { cite: match.cite }) });
        return;
      }
    }
    const id = item.id ?? generateId(TYPE_PREFIX[item.type]!, taken);
    taken.add(id);
    attributes.id = id;
    attributes.created = today;
    attributes.updated = today;

    const ownDate = DATED_BY_FIELD.has(item.type) && isDate(item.frontmatter.date) ? (item.frontmatter.date as string) : undefined;
    const date = ownDate ?? item.file_date ?? today;
    const removal = removals.get(index);
    if (removal !== undefined) attributes.keys_removed = removal.total;
    const path = newNotePath(item.type, item.title, date, (candidate) => workspace.exists(candidate), attributes.source_key);
    workspace.write(path, serializeNewFile(attributes, body));
    result.created.push({ id, type: item.type, title: item.title, path, ...(removal === undefined ? {} : { keys_removed: removal.removed }) });
    if (item.type === "reference" && attributes.origin === "whole") wholeKept.set(String((attributes.sources as unknown[])[0]), id);
    result.pointers.set(path, pointerOf(index));
  });
  return result;
}

const EMPTY_CAPTURE = staysEnglish("EMPTY_CAPTURE: the capture has no text (a blank body, or only a default name) and no file. A row with no text and no file is not taken in: leave it out and name it under Check. A row with a real Name has that Name as its text: put it in the body. Only if a file is on the row, write the file's source in this batch with attached_to = this capture's id, or give that file's name in frontmatter.file_name");

function hasNoTextOfItsOwn(item: NoteInput): boolean {
  return item.type === "source" && item.frontmatter.kind === "capture" && item.frontmatter.extract !== true && isNoText(item.body);
}

function captureHoldsFile(item: NoteInput, items: readonly NoteInput[]): boolean {
  if (item.type !== "source" || item.frontmatter.kind !== "capture") return false;
  const fileName = item.frontmatter.file_name;
  const namesFile = typeof fileName === "string" && visibleText(fileName) !== "";
  return namesFile || (item.id !== undefined && items.some((other) => other.type === "source" && other.frontmatter.attached_to === item.id));
}

function emptyCaptureProblems(items: readonly NoteInput[], pointerOf: (index: number) => string): InputProblem[] {
  return items.flatMap((item, index) => {
    if (!hasNoTextOfItsOwn(item)) return [];
    return captureHoldsFile(item, items) ? [] : [{ pointer: `${pointerOf(index)}/body`, message: EMPTY_CAPTURE }];
  });
}

function isPulled(item: NoteInput): boolean {
  return item.type === "source" && item.frontmatter.pulled_by !== undefined;
}

function takeKeysOut(workspace: Workspace, given: readonly NoteInput[]): { items: NoteInput[]; removals: Map<number, KeyRemoval> } {
  const removals = new Map<number, KeyRemoval>();
  const fromPulled = (item: NoteInput): boolean => {
    const id = Array.isArray(item.frontmatter.sources) ? item.frontmatter.sources[0] : undefined;
    return item.type === "reference" && item.frontmatter.origin === "whole" && typeof id === "string"
      && (workspace.get(id)?.attributes.pulled_by !== undefined || given.some((candidate) => candidate.id === id && isPulled(candidate)));
  };
  const items = given.map((item, index) => {
    if (fromPulled(item)) return { ...item, body: withoutKeys(item.body) };
    if (!isPulled(item)) return item;
    const removal = new KeyRemoval();
    const cleaned = { ...item, body: removal.text(item.body), title: removal.text(item.title), frontmatter: removal.strings(item.frontmatter) as Record<string, unknown> };
    if (removal.total > 0) removals.set(index, removal);
    return cleaned;
  });
  return { items, removals };
}

const ROW_REFUSED = ["notion", "digest", "only_keep", "attached_to", "extract", "checked_from", "file_name"];

function pulledProblems(workspace: Workspace, items: readonly NoteInput[], pointerOf: (index: number) => string): InputProblem[] {
  const problems: InputProblem[] = [];
  const databases = databasesOf(workspace.config);
  items.forEach((item, index) => {
    if (item.type !== "source") return;
    const at = (key: string, message: string) => problems.push({ pointer: `${pointerOf(index)}/frontmatter/${key}`, message });
    const { source_key: sourceKey, kind, pulled_by: pulledBy, keys_removed: keysRemoved, replaces } = item.frontmatter;
    const key = typeof sourceKey === "string" ? sourceKey : "";
    const app = /^app:([^/]*)\//.exec(key)?.[1];
    const row = kind === "row";
    const database = databases.find((entry) => `database:${entry.name}` === pulledBy);
    if (keysRemoved !== undefined) at("keys_removed", staysEnglish("is set by the CLI"));
    if ((app === "slack" || app === "teams") && replaces !== undefined) at("replaces", staysEnglish(`goes on no ${switchLabel(app)} message: a message is never a version`));
    if (pulledBy !== undefined && app !== "drive" && typeof replaces === "string") {
      const replaced = workspace.get(replaces)?.attributes.source_key ?? items.slice(0, index).find((candidate) => candidate.id === replaces)?.frontmatter.source_key;
      if (replaced !== undefined && replaced !== key) at("replaces", staysEnglish("must be an earlier version of the same item: a source with the same source_key"));
    }
    if (row && !key.startsWith("notion:") && app !== "sheets") at("source_key", staysEnglish("a database row is keyed notion:<row page id> or app:sheets/<spreadsheet id>/<row key>"));
    if (row) for (const field of ROW_REFUSED) if (item.frontmatter[field] !== undefined) at(field, staysEnglish("is not allowed on a database row: it has no Inbox row, and its body is the mapped values"));
    if (pulledBy === undefined) {
      if (key.startsWith("app:") || row) at("pulled_by", staysEnglish("is required on a pulled item: the switch it was pulled under"));
      return;
    }
    if (!key.startsWith("app:") && !row) at("pulled_by", staysEnglish("goes only on an app: key or a database row"));
    else if (row || app === "sheets") {
      const expected = app === "sheets" ? "sheets" : "notion";
      if (database?.state !== "source" || database.app !== expected) at("pulled_by", staysEnglish(`must be database:<name> of a connected ${expected} database in source mode (brain.json databases)`));
    } else if (app !== pulledBy) at("pulled_by", staysEnglish("must be the app of its source key"));
  });
  return problems;
}

interface WithheldNames { id: string; type: string; slugs: string[]; cite?: string }

function withheldNames(root: string, notes: readonly Note[]): WithheldNames[] {
  const people = notes.filter((note) => ENTITY_TYPES.has(note.type));
  if (people.length === 0) return [];
  const loaded = requireSuppressions(root);
  if (loaded.suppressions.length === 0) return [];
  const context = contextFor(notes, loaded);
  const result: WithheldNames[] = [];
  for (const note of [...people].sort((a, b) => compareCodePoints(a.id, b.id))) {
    const names = (attributes: Record<string, unknown>) => [attributes.title, ...(Array.isArray(attributes.aliases) ? attributes.aliases : [])].filter((name): name is string => typeof name === "string" && name !== "");
    const shown = answerNote(note, context);
    const hidden = shown === null || titleWithheld(shown);
    const visible = new Set(hidden ? [] : names(shown.attributes).map(slugify));
    const slugs = [...new Set(names(note.attributes).map(slugify))].filter((slug) => !visible.has(slug));
    if (slugs.length > 0) result.push({ id: note.id, type: note.type, slugs, ...(hidden ? { cite: citeLabel(note) } : {}) });
  }
  return result;
}

function writtenBody(body: string): string {
  const lf = body.replace(/\r\n?/g, "\n");
  return lf === "" || lf.endsWith("\n") ? lf : `${lf}\n`;
}

function sha256(body: string): string {
  return `sha256:${createHash("sha256").update(body, "utf8").digest("hex")}`;
}

function documentProblems(workspace: Workspace, items: readonly NoteInput[], pointerOf: (index: number) => string): InputProblem[] {
  const problems: InputProblem[] = [];
  const promoted = new Map<string, string>();
  for (const note of workspace.notes) if (note.type === "reference" && note.attributes.origin === "promoted") promoted.set(String(note.attributes.promoted_from), note.id);
  items.forEach((item, index) => {
    if (item.type !== "reference") return;
    const at = (key: string, message: string) => problems.push({ pointer: `${pointerOf(index)}/${key}`, message });
    const { origin, sources, promoted_from: from, question } = item.frontmatter;
    if (origin === "part") return at("frontmatter/origin", staysEnglish("a part is no longer written: the part goes to the Inbox as a checked row, whose Document is whole (decision 0098 §4)"));
    if (origin === "session" && sources !== undefined) return at("frontmatter/sources", staysEnglish("a Session Document is the session's own text and names no source (decision 0133 §3)"));
    if (question !== undefined) {
      if (typeof question !== "string" || workspace.get(question)?.type !== "question") at("frontmatter/question", staysEnglish(`${String(question)} is not an existing question`));
      const id = Array.isArray(sources) && typeof sources[0] === "string" ? sources[0] : undefined;
      const kind = id === undefined ? undefined : workspace.get(id)?.attributes.kind ?? items.slice(0, index).find((candidate) => candidate.id === id && candidate.type === "source")?.frontmatter.kind;
      if (origin !== "whole" || kind !== "task") at("frontmatter/question", staysEnglish("goes only on a whole Document kept from a task (a task source)"));
    }
    if (origin === "whole") {
      if (!Array.isArray(sources) || sources.length !== 1 || typeof sources[0] !== "string" || !sources[0].startsWith("src-")) {
        return at("frontmatter/sources", staysEnglish("a whole Document names exactly one source (src-)"));
      }
      const id = sources[0];
      const existing = workspace.get(id);
      const earlier = items.slice(0, index).find((candidate) => candidate.id === id && candidate.type === "source");
      const hash = existing?.type === "source" ? existing.attributes.content_hash : earlier !== undefined ? sha256(writtenBody(earlier.body)) : undefined;
      if (hash === undefined) return at("frontmatter/sources", staysEnglish(`${id} is not an existing source or one earlier in the batch`));
      if (sha256(writtenBody(item.body)) !== hash) at("body", staysEnglish(`a whole Document's body must be ${id}'s body byte for byte`));
    }
    if (origin === "promoted" && typeof from === "string") {
      const type = workspace.get(from)?.type;
      if (type !== "decision") return at("frontmatter/promoted_from", staysEnglish(`${from} is not an existing decision`));
      const lifecycle = workspace.get(from)?.attributes.lifecycle;
      if (lifecycle !== "reviewed" && lifecycle !== "disputed") return at("frontmatter/promoted_from", staysEnglish(`${from} is ${String(lifecycle)}: only a reviewed or disputed note is promoted (approve it first)`));
      const other = promoted.get(from);
      if (other !== undefined) return at("frontmatter/promoted_from", staysEnglish(`${from} is already promoted to ${other}`));
      promoted.set(from, item.id ?? `${pointerOf(index)}`);
    }
  });
  return problems;
}

export const CHECKABLE_KINDS = new Set(["document", "email", "chat", "note"]);
const CHANGES = { dropped: WHAT_CHANGED.dropped, altered: WHAT_CHANGED.altered };
export const CHANGE_LINE = new RegExp(`^(${readPattern(CHANGES.dropped, CHANGES.altered)}): ([^\\n]*\\S[^\\n]*)$`);

const changeLines = (lines: readonly string[], mark: (word: Word) => string): string[] => lines.map((line) => {
  const [, given, text] = CHANGE_LINE.exec(line) ?? [];
  const change = wordRead(CHANGES, given ?? "");
  return change === undefined ? line : `${mark(CHANGES[change])}: ${text}`;
});
const withoutFileLine = <T>(lines: readonly T[]): readonly T[] => typeof lines[0] === "string" && FILE_LINE.test(lines[0]) ? lines.slice(1) : lines;
export const changesInEnglish = (lines: readonly string[]): string[] => changeLines(lines, (word) => word.en);
export const changesSaid = (lines: readonly string[]): string[] => changeLines(lines, said);

function checkedSourceProblems(workspace: Workspace, items: readonly NoteInput[], pointerOf: (index: number) => string): InputProblem[] {
  const problems: InputProblem[] = [];
  items.forEach((item, index) => {
    if (item.type !== "source") return;
    const at = (key: string, message: string) => problems.push({ pointer: `${pointerOf(index)}/frontmatter/${key}`, message });
    const f = item.frontmatter;
    const key = typeof f.source_key === "string" ? f.source_key : "";
    if (f.kind === "task") {
      if (!key.startsWith("notion:")) at("source_key", staysEnglish("a task source is keyed by its task page: notion:<page id>"));
      for (const field of ["notion", "digest", "only_keep", "attached_to", "extract", "checked_from"]) {
        if (f[field] !== undefined) at(field, staysEnglish("is not allowed on a task source: it has no Inbox row, and its body is the page's text word for word (decision 0100 §2)"));
      }
      return;
    }
    if (f.checked_from === undefined) {
      if (f.changes !== undefined) at("changes", staysEnglish("goes only with checked_from, on a checked row's source (decision 0098 §5)"));
      return;
    }
    const original = String(f.checked_from);
    const existing = workspace.get(original);
    const earlier = items.slice(0, index).find((candidate) => candidate.id === original);
    const type = existing?.type ?? earlier?.type;
    const kind = existing !== undefined ? existing.attributes.kind : earlier?.frontmatter.kind;
    if (type !== "source") at("checked_from", type === undefined ? staysEnglish(`${original} is not an existing source or one earlier in the batch`) : staysEnglish(`${original} is a ${type}, not a source`));
    else if (typeof kind !== "string" || !CHECKABLE_KINDS.has(kind)) at("checked_from", staysEnglish(`${original} is a ${String(kind ?? "minutes")} source: only a document, email, chat or note is checked as a row (capture-and-review §12.1)`));
    else if (f.kind !== kind) at("kind", staysEnglish(`must be ${kind}, the kind of its original ${original}`));
    if (!key.startsWith("notion:")) at("source_key", staysEnglish("a checked row's source is keyed by its Inbox row: notion:<row page id>"));
    if (!Array.isArray(f.changes) || withoutFileLine(f.changes).length === 0) at("changes", staysEnglish("must list what the change dropped or altered, one line each"));
    else f.changes.forEach((line, position, lines) => { if (position === 0 && withoutFileLine(lines) !== lines) return; if (typeof line !== "string" || !CHANGE_LINE.test(line)) at(`changes/${position}`, staysEnglish("must be one line starting Dropped: or Altered:, with text after it")); });
    if (f.only_keep !== undefined) at("only_keep", staysEnglish("is not allowed on a checked row's source: its Document, when asked, is a whole one (decision 0098 §4)"));
  });
  return problems;
}

export function checkedVersions(notes: readonly Note[], items: readonly NoteInput[] = []): Map<string, string> {
  const versions = new Map<string, string>();
  for (const note of notes) if (note.type === "source" && typeof note.attributes.checked_from === "string" && !versions.has(note.attributes.checked_from)) versions.set(note.attributes.checked_from, note.id);
  items.forEach((item, index) => {
    if (item.type === "source" && typeof item.frontmatter.checked_from === "string" && !versions.has(item.frontmatter.checked_from)) versions.set(item.frontmatter.checked_from, item.id ?? `/notes/${index}`);
  });
  return versions;
}

function checkedOriginalProblems(workspace: Workspace, items: readonly NoteInput[], pointerOf: (index: number) => string): InputProblem[] {
  const problems: InputProblem[] = [];
  items.forEach((item, index) => {
    if (!KNOWLEDGE_TYPES.has(item.type) || !Array.isArray(item.frontmatter.sources)) return;
    const versions = checkedVersions(workspace.notes, items.slice(0, index));
    for (const id of item.frontmatter.sources) {
      const version = typeof id === "string" ? versions.get(id) : undefined;
      if (version !== undefined) { problems.push({ pointer: `${pointerOf(index)}/frontmatter/sources`, message: `CHECKED_ORIGINAL: ${String(id)} was taken in as its checked version ${version}; cite that` }); break; }
    }
  });
  return problems;
}

function assertPlacesExist(workspace: Workspace, items: readonly NoteInput[], pointerOf: (index: number) => string): void {
  const problems: InputProblem[] = [];
  items.forEach((item, index) => {
    if (item.type !== "source") return;
    const { area, projects } = item.frontmatter;
    if (typeof area === "string" && workspace.get(area)?.type !== "area") problems.push({ pointer: `${pointerOf(index)}/frontmatter/area`, message: `${area} is not an existing area` });
    (Array.isArray(projects) ? projects : []).forEach((project, position) => {
      if (typeof project === "string" && workspace.get(project)?.type !== "project") problems.push({ pointer: `${pointerOf(index)}/frontmatter/projects/${position}`, message: `${project} is not an existing project` });
    });
  });
  if (problems.length > 0) throw new BrainError("UNKNOWN_ID", `${problems[0]!.pointer} ${problems[0]!.message}`, problems);
}

export function assertStagedValid(workspace: Workspace, pointers: ReadonlyMap<string, string>, root = ""): void {
  const problems = workspace.newErrors().map((issue) => {
    const pointer = pointers.get(issue.path);
    return pointer === undefined
      ? { pointer: root, message: `${issue.path}: ${issue.rule}: ${issue.message}` }
      : { pointer, message: `${issue.rule}: ${issue.message}` };
  });
  assertNoProblems(problems);
}

export function assertQuotesInPassages(workspace: Workspace, pointers: ReadonlyMap<string, string>): void {
  const drafts = new Set(workspace.notes.filter((note) => pointers.has(note.path) && note.attributes.lifecycle === "draft").map((note) => note.path));
  if (drafts.size === 0) return;
  const problems = citedTextFindings(workspace.root, workspace.notes, drafts)
    .filter((finding) => finding.kind === "quote" && finding.basis === "passage")
    .map((finding) => ({ pointer: `${pointers.get(finding.path)!}/body`, message: `${QUOTE_RULE}: line ${finding.bodyLine - BLANK_LINE_BEFORE_BODY} of the body: a quote is not in ${finding.cited.join(", ")}` }));
  assertNoProblems(problems);
}
