import { BrainError } from "./errors.ts";
import { assertNoProblems, isRecord, unknownKeys, type InputProblem } from "./input.ts";
import { modulesOf } from "./modules.ts";
import { CHANGE_LINE, changesSaid, CHECKABLE_KINDS } from "./note-new.ts";
import { localNotes, namingLocal } from "./reach.ts";
import { inSpaceLanguage, rowForSpace } from "./space-names.ts";
import type { Workspace } from "./workspace.ts";
import { findingsTexts } from "../text/findings.ts";
import { staysEnglish } from "../text/language.ts";
import { said, WHAT_CHANGED } from "../text/words.ts";

export interface CheckedRow {
  database: "inbox";
  action: "create";
  properties: Record<string, unknown>;
  body: string;
}

const NOTION_KEY = /^notion:(.+)$/;

function publishedPages(ids: readonly unknown[], workspace: Workspace): string[] {
  return ids.map((id) => workspace.get(String(id))?.attributes.notion).filter((page): page is string => typeof page === "string");
}

export function renderCheckedRow(workspace: Workspace, input: unknown): CheckedRow {
  if (!isRecord(input)) assertNoProblems([{ pointer: "", message: "must be an object" }]);
  const value = input as Record<string, unknown>;
  const problems: InputProblem[] = unknownKeys(value, ["original", "file", "title", "text", "changes", "document_asked"], "");
  const at = (key: string, message: string) => problems.push({ pointer: `/${key}`, message });
  if (typeof value.title !== "string" || value.title.trim() === "" || value.title.length > 120) at("title", staysEnglish("must be a non-empty string of at most 120 characters"));
  if (typeof value.text !== "string" || value.text.trim() === "") at("text", staysEnglish("must be the changed text, non-empty Markdown"));
  else if (value.text.includes("\r")) at("text", staysEnglish("must use LF line endings"));
  if (!Array.isArray(value.changes) || value.changes.length === 0) at("changes", staysEnglish("must list what the change dropped or altered, one line each"));
  else value.changes.forEach((line, index) => { if (typeof line !== "string" || !CHANGE_LINE.test(line)) at(`changes/${index}`, staysEnglish("must be one line starting Dropped: or Altered:, with text after it")); });
  if (typeof value.document_asked !== "boolean") at("document_asked", staysEnglish("must be true or false"));
  if (value.file !== undefined && value.file !== null && (typeof value.file !== "string" || value.file === "")) at("file", staysEnglish("must be null or the attached file's name"));
  if (typeof value.original !== "string") at("original", staysEnglish("must be the original's source id"));
  assertNoProblems(problems);

  const original = workspace.get(String(value.original));
  if (original === undefined) throw new BrainError("UNKNOWN_ID", `/original: no note with id ${String(value.original)}`, [{ pointer: "/original", message: "does not exist" }]);
  const invalid = (key: string, message: string): never => { throw new BrainError("INPUT_INVALID", `/${key} ${message}`, [{ pointer: `/${key}`, message }]); };
  const local = localNotes(workspace.notes);
  if (local.has(original.id)) invalid("original", staysEnglish(`${original.id} stays on your computer (reach: local): check the changed text in the session`));
  assertNoProblems(namingLocal(local, { title: value.title, file: value.file, text: value.text, changes: value.changes }, ""));
  const kind = original.attributes.kind;
  if (original.type !== "source") invalid("original", staysEnglish(`${original.id} is a ${original.type}, not a source`));
  if (typeof kind !== "string" || !CHECKABLE_KINDS.has(kind)) invalid("original", staysEnglish(`${original.id} is a ${String(kind ?? "minutes")} source: only a document, email, chat or note is checked as a row (capture-and-review §12.1, §12.9)`));
  if (value.document_asked === true && !modulesOf(workspace.config).documents) throw new BrainError("MODULE_OFF", findingsTexts().modules.documents, [{ pointer: "/document_asked", message: "Documents is off" }]);

  const file = typeof value.file === "string" ? value.file : null;
  let page: string | undefined;
  const parentId = original.attributes.attached_to;
  if (typeof parentId === "string") {
    const parent = workspace.get(parentId);
    page = NOTION_KEY.exec(String(parent?.attributes.source_key ?? ""))?.[1];
    if (page === undefined) invalid("original", staysEnglish(`${original.id} is attached to ${parentId}, which has no Inbox row`));
  } else {
    if (typeof original.attributes.notion !== "string") throw new BrainError("INPUT_INVALID", `/original ORIGINAL_NOT_PUBLISHED: ${original.id} has no Inbox row yet: publish it first (sync render --ids, then sync record)`, [{ pointer: "/original", message: `ORIGINAL_NOT_PUBLISHED: ${original.id} has no Inbox row yet` }]);
    page = original.attributes.notion;
  }
  if (file !== null && original.attributes.file_name !== file) invalid("file", staysEnglish(`must be ${String(original.attributes.file_name ?? "absent")}, the original's file name`));

  const leaves = (id: unknown): boolean => !local.has(id);
  const area = (typeof original.attributes.area === "string" ? [original.attributes.area] : []).filter(leaves);
  const projects = (Array.isArray(original.attributes.projects) ? original.attributes.projects : []).filter(leaves);
  const changes = value.changes as string[];
  return {
    database: "inbox",
    action: "create",
    properties: rowForSpace(workspace.config, "inbox", {
      Name: value.title,
      Kind: "Changed",
      "Changed from": [page!],
      "What changed": inSpaceLanguage(workspace.config, () => [...(file === null ? [] : [`${said(WHAT_CHANGED.file)}: ${file}`]), ...changesSaid(changes)]).join("\n"),
      "Brain Status": "New",
      "Document asked": value.document_asked,
      Project: publishedPages(projects, workspace),
      Area: publishedPages(area, workspace),
    }),
    body: String(value.text),
  };
}
