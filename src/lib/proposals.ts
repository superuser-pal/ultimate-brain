import { createHash } from "node:crypto";
import { isDeepStrictEqual } from "node:util";

import { BrainError } from "./errors.ts";
import { serializeNewFile } from "./frontmatter.ts";
import { generateId, generateItemId } from "./ids.ts";
import { assertNoProblems, isRecord, unknownKeys, type InputProblem } from "./input.ts";
import { assertStagedValid, checkedVersions, checkNoteInput, stageNotes, type CreatedNote, type NoteInput } from "./note-new.ts";
import { heldOnlyAsContested } from "./contested.ts";
import { contentLines, linkedPath, sectionLine, splitSection } from "./from-the-brain.ts";
import { compareCodePoints, type Note } from "./notes.ts";
import { checkNotionChange, defaultTitle, duplicateOf, resolveSetField } from "./notion-change.ts";
import { newNotePath } from "./paths.ts";
import { fingerprintProblem } from "./reflect.ts";
import { loadSchemas } from "./schemas.ts";
import type { Context } from "./eligibility.ts";
import { passageProblems, proposedText } from "./passages.ts";
import { countedTitle, shownProposal, type ShownProposal } from "./proposal-read.ts";
import { contextFor, publishableNote, publishedTitle, requireSuppressions, withheldSupport } from "./suppressions.ts";
import { formatDate } from "./time.ts";
import { hashOf } from "./weekly-state.ts";
import type { Workspace } from "./workspace.ts";
import { staysEnglish } from "../text/language.ts";
import { noteTexts } from "../text/remaining.ts";
import { NOTE_HEADINGS, readPattern, said } from "../text/words.ts";

export const PROPOSAL_KINDS = ["update_fact", "add_to_note", "update_body", "add_link", "supersede", "contradiction", "merge", "new_item", "review_notes", "answer", "notion_change", "set_field", "replace_line", "archive_draft", "fix_structure", "new_task", "split_note"] as const;
export const TIDY_KINDS = ["pair_half", "moved_link", "repeated_value", "exact_duplicate", "stale_draft"] as const;
const NOTION_KINDS = new Set(["notion_change", "new_task"]);
export const PROPOSAL_STATUSES = ["pending", "approved", "rejected", "edited", "applied", "closed"] as const;

const INPUT_KEYS = ["title", "kind", "target", "field", "notes", "answer", "answer_note", "before", "after", "from", "expires", "content", "note", "supersedes", "merge_into", "why", "source", "database", "page", "page_title", "property", "value_before", "value_after", "area", "finding", "fingerprint", "evidence", "passages", "note_passages", "note_flags", "unsure", "repeat", "line_before", "line_after", "correction", "needs_clarification", "subject", "section", "tidy", "task_title", "hub_body", "split_into"];
const ID = /^[a-z]{2,4}-[0-9a-hjkmnp-tv-z]{8}$/;
const KNOWLEDGE_TYPES = new Set(["domain", "area", "goal", "project", "person", "org", "meeting", "decision", "question", "concept", "reference", "memory"]);
const ADD_LINK_FIELDS = new Set(["aliases", "tags", "projects", "people", "attendees", "deciders"]);
export const CHANGE_KINDS = ["update_fact", "update_body", "add_to_note", "replace_line"];
const DEDUPE_KEYS = ["kind", "target", "field", "after", "expires", "content", "note", "supersedes", "merge_into", "answer", "answer_note", "line_before", "line_after"];
const CLAIM_KEY = /^[a-z]{2,4}-[0-9a-hjkmnp-tv-z]{8}(:[a-z][a-z0-9_]*|:rule:prp-[0-9a-hjkmnp-tv-z]{8})?$/;
const NEVER_LINE_TARGETS = new Set(["meeting", "decision", "memory"]);

export interface CreatedProposal {
  id: string;
  kind: string;
  title: string;
  target?: string;
  path: string;
  before?: unknown;
  input_indexes?: number[];
}

export interface SkippedProposal {
  input_index: number;
  reason: "DUPLICATE_PENDING" | "ALREADY_LINKED" | "NOTHING_TO_REVIEW" | "ALREADY_ANSWERED" | "NO_CHANGE" | "SOURCE_EXCLUDED" | "ALREADY_ADDED";
  existing?: string;
}

export function stageProposals(
  workspace: Workspace,
  items: unknown,
  now: Date,
): { created: CreatedProposal[]; skipped: SkippedProposal[] } {
  if (!Array.isArray(items)) assertNoProblems([{ pointer: "/proposals", message: "must be a list" }]);
  const list = items as unknown[];
  const problems: InputProblem[] = [];
  list.forEach((item, index) => problems.push(...checkShape(item, `/proposals/${index}`)));
  assertNoProblems(problems);

  const today = formatDate(now);
  const created: CreatedProposal[] = [];
  const skipped: SkippedProposal[] = [];
  const pointers = new Map<string, string>();
  const links: Array<{ item: Record<string, unknown>; index: number; fields: Record<string, unknown> }> = [];
  const linkKeys = new Map<string, number>();
  const duplicateLinks: Array<{ input_index: number; key: string }> = [];
  (list as Array<Record<string, unknown>>).forEach((item, index) => {
    if (item.kind === "new_item") checkNewItem(workspace, item.note as NoteInput, `/proposals/${index}/note`, today);
  });
  (list as Array<Record<string, unknown>>).forEach((item, index) => checkPassages(workspace, item, `/proposals/${index}`));
  (list as Array<Record<string, unknown>>).forEach((item, index) => checkSubject(workspace, item, `/proposals/${index}`));
  const versions = checkedVersions(workspace.notes);
  (list as Array<Record<string, unknown>>).forEach((item, index) => checkCheckedOriginal(versions, item, `/proposals/${index}`));
  (list as Array<Record<string, unknown>>).forEach((item, index) => checkSection(workspace, item, `/proposals/${index}`));
  const partSources = new Set<string>();
  const reviews = new Map<string, { index: number; item: Record<string, unknown>; links: Array<{ index: number; fields: Record<string, unknown>; flags: Flags }>; changes: Array<{ index: number; change: Record<string, unknown>; passages: unknown; flags: Flags }>; duplicates: string[] }>();
  (list as Array<Record<string, unknown>>).forEach((item, index) => {
    if (item.kind !== "review_notes") return;
    const source = String(item.source);
    const key = typeof item.correction === "string" ? `\u0001${item.correction}` : typeof item.fingerprint === "string" ? `\u0000${item.fingerprint}` : partKey(source, item.subject);
    if (reviews.has(key)) assertNoProblems([{ pointer: `/proposals/${index}/${typeof item.correction === "string" ? "correction" : "source"}`, message: typeof item.correction === "string" ? `a second review_notes for the correction ${item.correction} in one input` : typeof item.fingerprint === "string" ? `a second review_notes for ${item.fingerprint} in one input` : `a second review_notes for ${source}${item.subject === undefined ? "" : ` and the subject ${String(item.subject)}`} in one input` }]);
    if (typeof item.correction !== "string" && typeof item.fingerprint !== "string") partSources.add(source);
    if (typeof item.correction === "string") checkCorrectionGroup(workspace, item, `/proposals/${index}`);
    else checkReviewNotes(workspace, item, `/proposals/${index}`);
    if (typeof item.fingerprint === "string") checkFingerprint(workspace, item, `/proposals/${index}`);
    reviews.set(key, { index, item, links: [], changes: [], duplicates: [] });
  });
  (list as Array<Record<string, unknown>>).forEach((item, index) => {
    if (item.kind !== "review_notes" && typeof item.correction === "string" && !reviews.has(`\u0001${item.correction}`)) assertNoProblems([{ pointer: `/proposals/${index}/correction`, message: `no review_notes for the correction ${item.correction} in this input` }]);
  });
  const excluded = contextFor(workspace.notes, requireSuppressions(workspace.root));
  const start = workspace.checkpoint();
  try {
    (list as Array<Record<string, unknown>>).forEach((item, index) => {
      const pointer = `/proposals/${index}`;
      if (item.kind === "review_notes") return;
      const text = proposedText(item);
      if (!NOTION_KINDS.has(String(item.kind)) && withheldSupport({ source: item.source, passages: item.passages, text }, excluded)) { skipped.push({ input_index: index, reason: "SOURCE_EXCLUDED" }); return; }
      const pendingSplit = item.kind === "split_note" ? workspace.notes.find((note) => note.type === "proposal" && note.attributes.status === "pending" && note.attributes.kind === "split_note" && note.attributes.target === item.target) : undefined;
      if (pendingSplit !== undefined) { skipped.push({ input_index: index, reason: "DUPLICATE_PENDING", existing: pendingSplit.id }); return; }
      const fields = resolveFields(workspace, item, pointer, today, excluded);
      if (typeof item.fingerprint === "string") {
        checkFingerprint(workspace, item, pointer);
        const held = fingerprintDuplicate(workspace, item.fingerprint);
        if (held !== undefined) { skipped.push({ input_index: index, reason: "DUPLICATE_PENDING", existing: held.id }); return; }
        createProposal(workspace, fields, [index], today, pointer, pointers, created);
        return;
      }
      if (item.kind === "split_note") {
        createProposal(workspace, fields, [index], today, pointer, pointers, created);
        return;
      }
      if (item.kind === "new_task") {
        const duplicate = workspace.notes.find((note) => note.type === "proposal" && ["pending", "approved", "edited"].includes(String(note.attributes.status)) && note.attributes.kind === "new_task" && note.attributes.target === fields.target && note.attributes.task_title === fields.task_title);
        if (duplicate !== undefined) { skipped.push({ input_index: index, reason: "DUPLICATE_PENDING", existing: duplicate.id }); return; }
        createProposal(workspace, fields, [index], today, pointer, pointers, created);
        return;
      }
      if (item.kind === "notion_change" || item.kind === "set_field") {
        if (fields.noChange === true) { skipped.push({ input_index: index, reason: "NO_CHANGE" }); return; }
        delete fields.noChange;
        const duplicate = duplicateOf(workspace, fields);
        if (duplicate !== undefined) { skipped.push({ input_index: index, reason: "DUPLICATE_PENDING", existing: duplicate.id }); return; }
        if (fields.title === undefined) fields.title = defaultTitle(workspace, fields);
        createProposal(workspace, fields, [index], today, pointer, pointers, created);
        return;
      }
      if (item.kind === "answer" && workspace.get(String(fields.target))!.attributes.answer !== undefined) {
        skipped.push({ input_index: index, reason: "ALREADY_ANSWERED" });
        return;
      }
      if (item.kind === "update_body" && bodyOf(String(fields.content)) === workspace.get(String(fields.target))!.body) {
        skipped.push({ input_index: index, reason: "NO_CHANGE" });
        return;
      }
      if (item.section !== undefined) {
        const target = workspace.get(String(fields.target))!;
        const present = new Set(splitSection(target.body).lines);
        const lines = contentLines(String(fields.content)).filter((line) => !present.has(line));
        if (lines.length === 0) { skipped.push({ input_index: index, reason: "ALREADY_ADDED" }); return; }
        fields.content = lines.join("\n");
      }
      const folds = item.section === undefined && (item.kind === "add_link" || item.kind === "add_to_note" || (item.kind === "update_fact" && fields.before === undefined));
      const review = typeof item.correction === "string" ? reviews.get(`\u0001${item.correction}`) : folds ? reviews.get(partKey(String(fields.source), fields.subject)) : undefined;
      if (folds && typeof item.correction !== "string" && review === undefined && partSources.has(String(fields.source))) assertNoProblems([{ pointer: `${pointer}/subject`, message: `${String(fields.source)} has a review_notes in this input, but none with ${fields.subject === undefined ? "no subject" : `the subject ${String(fields.subject)}`}` }]);
      delete fields.correction;
      if (review === undefined && (item.unsure !== undefined || item.repeat !== undefined)) assertNoProblems([{ pointer: `${pointer}/${item.unsure !== undefined ? "unsure" : "repeat"}`, message: "is only allowed on an item a review_notes of the same input folds" }]);
      const flags = flagsOf(item);

      if (item.kind === "add_link" && listField(workspace.get(String(fields.target))!, String(fields.field)).some((value) => isDeepStrictEqual(value, fields.after))) {
        skipped.push({ input_index: index, reason: "ALREADY_LINKED" });
        return;
      }

      const duplicate = workspace.notes.find((note) => note.type === "proposal" && note.attributes.status === "pending" &&
        (item.kind === "add_link"
          ? (note.attributes.kind === "review_notes"
            ? review !== undefined && reviewLinks(note.attributes).some((link) => link.target === fields.target && link.field === fields.field && isDeepStrictEqual(link.value, fields.after))
            : note.attributes.target === fields.target && proposalLinks(note.attributes).some((link) => link.field === fields.field && isDeepStrictEqual(link.value, fields.after)))
          : DEDUPE_KEYS.every((key) => isDeepStrictEqual(note.attributes[key], fields[key]))
            || (CHANGE_KINDS.includes(String(item.kind)) && note.attributes.kind === "review_notes" && listOf(note.attributes.changes).some((change) => sameChange(change, fields)))));
      if (duplicate !== undefined) {
        skipped.push({ input_index: index, reason: "DUPLICATE_PENDING", existing: duplicate.id });
        if (review !== undefined) review.duplicates.push(duplicate.id);
        return;
      }
      if (review !== undefined && CHANGE_KINDS.includes(String(item.kind))) {
        if (review.changes.some(({ change }) => sameChange(change, fields))) { skipped.push({ input_index: index, reason: "DUPLICATE_PENDING" }); return; }
        review.changes.push({ index, change: changeEntry(fields), passages: fields.passages, flags });
        return;
      }

      if (item.kind === "add_link") {
        const key = JSON.stringify([fields.target, fields.source, fields.field, fields.after]);
        if (linkKeys.has(key)) { duplicateLinks.push({ input_index: index, key }); return; }
        linkKeys.set(key, index);
        if (review !== undefined) review.links.push({ index, fields, flags });
        else links.push({ item, index, fields });
        return;
      }

      createProposal(workspace, fields, [index], today, pointer, pointers, created);
    });
    const groups = new Map<string, typeof links>();
    for (const link of links) {
      const key = `${link.fields.target}\u0000${link.fields.source}\u0000${String(link.fields.subject ?? "")}`;
      groups.set(key, [...(groups.get(key) ?? []), link]);
    }
    const createdLinks = new Map<string, string>();
    for (const group of groups.values()) {
      const first = group[0]!;
      const fields: Record<string, unknown> = { ...first.fields, links: group.map(({ fields }) => ({ field: fields.field, value: fields.after })) };
      delete fields.field; delete fields.after;
      fields.title = group.length === 1 ? first.fields.title : groupedTitle(workspace, workspace.get(String(first.fields.target))!, group);
      fields.why = [...new Set(group.map(({ fields }) => String(fields.why)))].join(" · ");
      fields.passages = [...new Set(group.flatMap(({ fields }) => fields.passages as string[]))];
      const proposal = createProposal(workspace, fields, group.map(({ index }) => index), today, `/proposals/${first.index}`, pointers, created);
      for (const link of group) createdLinks.set(JSON.stringify([link.fields.target, link.fields.source, link.fields.field, link.fields.after]), proposal.id);
    }
    for (const review of reviews.values()) {
      const notes = review.item.notes as string[];
      if (typeof review.item.fingerprint === "string") {
        const held = fingerprintDuplicate(workspace, review.item.fingerprint);
        if (held !== undefined) { skipped.push({ input_index: review.index, reason: "DUPLICATE_PENDING", existing: held.id }); continue; }
      }
      if (notes.length === 0 && review.links.length === 0 && review.changes.length === 0) {
        if (typeof review.item.correction === "string" && review.duplicates.length > 0) { skipped.push({ input_index: review.index, reason: "DUPLICATE_PENDING", existing: review.duplicates[0] }); continue; }
        skipped.push({ input_index: review.index, reason: "NOTHING_TO_REVIEW" });
        continue;
      }
      const source = String(review.item.source);
      const changes = [...review.changes].sort((a, b) => CHANGE_KINDS.indexOf(String(a.change.kind)) - CHANGE_KINDS.indexOf(String(b.change.kind)) || a.index - b.index);
      const taken = new Set<string>();
      const links = review.links.map(({ fields }) => ({ target: fields.target, field: fields.field, value: fields.after }));
      const fresh = () => { const id = generateItemId(taken); taken.add(id); return id; };
      const notePassages = review.item.note_passages as Record<string, unknown>;
      const noteFlags = (isRecord(review.item.note_flags) ? review.item.note_flags : {}) as Record<string, Flags>;
      const linkGroups = new Map<string, number[]>();
      review.links.forEach(({ fields }, index) => { const key = JSON.stringify([fields.target, fields.field]); linkGroups.set(key, [...(linkGroups.get(key) ?? []), index]); });
      const items = [
        ...changes.map(({ passages, flags }, index) => ({ item_id: fresh(), kind: "change", ref: index, passages, ...flags })),
        ...notes.map((note) => ({ item_id: fresh(), kind: "note", ref: note, passages: notePassages[note], ...flagsOf(noteFlags[note] ?? {}) })),
        ...[...linkGroups.values()].map((indexes) => {
          const members = indexes.map((index) => review.links[index]!);
          const passages = [...new Set(members.flatMap(({ fields }) => (Array.isArray(fields.passages) ? fields.passages : []) as string[]))];
          const unsure = members.flatMap(({ flags }) => flags.unsure ?? []);
          const repeat = members.find(({ flags }) => flags.repeat !== undefined)?.flags.repeat;
          return { item_id: fresh(), kind: "link", ref: indexes, passages, ...(unsure.length === 0 ? {} : { unsure }), ...(repeat === undefined ? {} : { repeat }) };
        }),
      ];
      const fields: Record<string, unknown> = {
        kind: "review_notes",
        title: review.item.title ?? reviewTitle(workspace, source, changes.length, notes.length, review.links.length, "From", typeof review.item.subject === "string" ? subjectLabel(workspace, review.item.subject, excluded) : undefined),
        notes,
        links,
        ...(changes.length === 0 ? {} : { changes: changes.map(({ change }) => change) }),
        items,
        why: review.item.why ?? noteTexts().proposal.came_in(sourceTitle(workspace, source)),
        source,
        ...(typeof review.item.subject === "string" ? { subject: review.item.subject } : {}),
        ...(typeof review.item.fingerprint === "string" ? { fingerprint: review.item.fingerprint, evidence: review.item.evidence } : {}),
        ...(typeof review.item.correction === "string" ? { correction: review.item.correction, ...(Array.isArray(review.item.needs_clarification) && review.item.needs_clarification.length > 0 ? { needs_clarification: review.item.needs_clarification } : {}) } : {}),
      };
      const held = [review.index, ...review.links.map(({ index }) => index), ...changes.map(({ index }) => index)].sort((a, b) => a - b);
      const proposal = createProposal(workspace, fields, held, today, `/proposals/${review.index}`, pointers, created);
      for (const link of review.links) createdLinks.set(JSON.stringify([link.fields.target, link.fields.source, link.fields.field, link.fields.after]), proposal.id);
    }
    for (const duplicate of duplicateLinks) skipped.push({ input_index: duplicate.input_index, reason: "DUPLICATE_PENDING", existing: createdLinks.get(duplicate.key) });
    assertStagedValid(workspace, pointers, "/proposals");
  } catch (error) {
    workspace.restore(start);
    throw error;
  }
  for (const proposal of created) if (proposal.before !== undefined) proposal.before = shownProposal(workspace.get(proposal.id)!, workspace, excluded).attributes.before;
  return { created, skipped };
}

function createProposal(workspace: Workspace, fields: Record<string, unknown>, inputIndexes: number[], today: string, pointer: string, pointers: Map<string, string>, created: CreatedProposal[]): CreatedProposal {
  const id = generateId("prp", workspace.ids());
  const attributes = { id, type: "proposal", created: today, updated: today, ...fields, status: "pending" };
  const path = newNotePath("proposal", String(fields.title), today, (candidate) => workspace.exists(candidate));
  workspace.write(path, serializeNewFile(attributes, ""));
  pointers.set(path, pointer);
  const proposal = { id, kind: String(fields.kind), title: String(fields.title), ...(fields.target === undefined ? {} : { target: String(fields.target) }), path, ...(fields.before === undefined ? {} : { before: fields.before }), input_indexes: inputIndexes };
  created.push(proposal);
  return proposal;
}

export function writeProposal(workspace: Workspace, fields: Record<string, unknown>, today: string): { id: string; path: string } {
  const { id, path } = createProposal(workspace, fields, [], today, "", new Map(), []);
  return { id, path };
}

function reviewLinks(attributes: Record<string, unknown>): Array<{ target: unknown; field: unknown; value: unknown }> {
  return Array.isArray(attributes.links) ? attributes.links.filter(isRecord).map((link) => ({ target: link.target, field: link.field, value: link.value })) : [];
}

function laterVersion(workspace: Workspace, source: string, earlier: string): boolean {
  const seen = new Set<string>();
  for (let current = workspace.get(source)?.attributes.replaces; typeof current === "string" && !seen.has(current); current = workspace.get(current)?.attributes.replaces) {
    if (current === earlier) return true;
    seen.add(current);
  }
  return false;
}

export function reviewedIds(workspace: Workspace): Map<string, string> {
  const listed = new Map<string, string>();
  for (const note of workspace.notes) {
    if (note.type !== "proposal" || note.attributes.kind !== "review_notes" || !Array.isArray(note.attributes.notes)) continue;
    for (const id of note.attributes.notes) if (typeof id === "string" && !listed.has(id)) listed.set(id, note.id);
  }
  return listed;
}

export function sourceTitle(workspace: Workspace, source: string): string {
  return String(workspace.get(source)?.attributes.title ?? source);
}

function partKey(source: string, subject: unknown): string {
  return `${source}\u0002${typeof subject === "string" ? subject : ""}`;
}

export function subjectLabel(workspace: Workspace, subject: string, context: Context): string {
  const note = ID.test(subject) ? workspace.get(subject) : undefined;
  if (note === undefined) return subject;
  return publishedTitle(publishableNote(note, context)) ?? subject;
}

export function reviewTitle(workspace: Workspace, source: string, changes: number, notes: number, links: number, lead = "From", subject?: string): string {
  return countedTitle(sourceTitle(workspace, source), changes, notes, links, lead, subject);
}

function changeEntry(fields: Record<string, unknown>): Record<string, unknown> {
  const keys = ["kind", "target", "why", "field", "before", "after", "from", "expires", "content", "before_hash", "line_before", "line_after"];
  return Object.fromEntries(keys.filter((key) => fields[key] !== undefined).map((key) => [key, fields[key]]));
}

function sameChange(change: unknown, fields: Record<string, unknown>): boolean {
  return isRecord(change) && ["kind", "target", "field", "after", "expires", "content", "line_before", "line_after"].every((key) => isDeepStrictEqual(change[key], fields[key]));
}

export function bodyOf(content: string): string {
  const text = content.replace(/\r\n?/g, "\n").replace(/^\n+/, "");
  return `\n${text.endsWith("\n") ? text : `${text}\n`}`;
}

export function bodyHash(body: string): string {
  return `sha256:${createHash("sha256").update(body, "utf8").digest("hex")}`;
}

const CHANGES_AFTER_WRITING = new Set(["updated", "status", "decision", "closed_reason", "undone_at", "dropped", "item_decisions", "revisions", "weekly", "notion", "notion_published", "last_synced"]);

export function decisionFingerprint(proposal: Record<string, unknown>): string {
  return hashOf(Object.fromEntries(Object.entries(proposal).filter(([key]) => !CHANGES_AFTER_WRITING.has(key))));
}

function listOf(value: unknown): unknown[] {
  return Array.isArray(value) ? value : [];
}

function checkCorrectionGroup(workspace: Workspace, item: Record<string, unknown>, pointer: string): void {
  const problems: InputProblem[] = [];
  if (typeof item.title !== "string") problems.push({ pointer: `${pointer}/title`, message: "is required on a correction group" });
  if (Array.isArray(item.notes) && item.notes.length > 0) problems.push({ pointer: `${pointer}/notes`, message: "a correction group lists no notes" });
  if (typeof item.source === "string" && ID.test(item.source) && workspace.get(item.source) === undefined) throw new BrainError("UNKNOWN_ID", `${pointer}/source: no note with id ${item.source}`, [{ pointer: `${pointer}/source`, message: "does not exist" }]);
  if (item.needs_clarification !== undefined) {
    if (!Array.isArray(item.needs_clarification)) problems.push({ pointer: `${pointer}/needs_clarification`, message: "must be a list of {note, line}" });
    else item.needs_clarification.forEach((entry, index) => {
      const at = `${pointer}/needs_clarification/${index}`;
      if (!isRecord(entry)) { problems.push({ pointer: at, message: "must be {note, line}" }); return; }
      problems.push(...unknownKeys(entry, ["note", "line"], at));
      if (typeof entry.note !== "string" || workspace.get(entry.note) === undefined) problems.push({ pointer: `${at}/note`, message: `no note with id ${String(entry.note)}` });
      if (entry.line !== null && !oneLine(entry.line)) problems.push({ pointer: `${at}/line`, message: "must be one line or null" });
    });
  }
  assertNoProblems(problems);
}

function checkReviewNotes(workspace: Workspace, item: Record<string, unknown>, pointer: string): void {
  const source = workspace.get(String(item.source));
  if (source === undefined) throw new BrainError("UNKNOWN_ID", `${pointer}/source: no note with id ${String(item.source)}`, [{ pointer: `${pointer}/source`, message: "does not exist" }]);
  if (source.type !== "meeting" && source.type !== "source") assertNoProblems([{ pointer: `${pointer}/source`, message: "must be a meeting or a source" }]);
  const listed = reviewedIds(workspace);
  const seen = new Set<string>();
  const problems: InputProblem[] = [];
  (item.notes as unknown[]).forEach((id, index) => {
    const at = `${pointer}/notes/${index}`;
    const note = typeof id === "string" ? workspace.get(id) : undefined;
    if (note === undefined) problems.push({ pointer: at, message: `no note with id ${String(id)}` });
    else if (!KNOWLEDGE_TYPES.has(note.type)) problems.push({ pointer: at, message: `is a ${note.type}, not a knowledge note` });
    else if (seen.has(note.id)) problems.push({ pointer: at, message: "is listed twice" });
    else if (listed.has(note.id)) problems.push({ pointer: at, message: `is already listed by ${listed.get(note.id)}` });
    if (typeof id === "string") seen.add(id);
  });
  assertNoProblems(problems);
}

function checkFingerprint(workspace: Workspace, item: Record<string, unknown>, pointer: string): void {
  const allowed = ["contradiction", "update_fact", "merge", "add_to_note", "review_notes", "new_item", "fix_structure", "archive_draft"];
  if (!allowed.includes(String(item.kind))) assertNoProblems([{ pointer: `${pointer}/fingerprint`, message: `a fingerprint goes on ${allowed.join(", ")}` }]);
  for (const [index, id] of (item.evidence as string[]).entries()) {
    if (workspace.get(id) === undefined) throw new BrainError("UNKNOWN_ID", `${pointer}/evidence/${index}: no note with id ${id}`, [{ pointer: `${pointer}/evidence/${index}`, message: "does not exist" }]);
  }
  const problem = fingerprintProblem(item, (id) => workspace.get(id));
  if (problem !== null) assertNoProblems([{ pointer: `${pointer}/${problem.key}`, message: problem.message }]);
}

function fingerprintDuplicate(workspace: Workspace, fingerprint: string): Note | undefined {
  return workspace.notes.find((note) => note.type === "proposal" && note.attributes.fingerprint === fingerprint && ["pending", "approved", "edited"].includes(String(note.attributes.status)));
}

function proposalLinks(attributes: Record<string, unknown>): Array<{ field: unknown; value: unknown }> {
  if (Array.isArray(attributes.links)) return attributes.links.filter(isRecord).map((link) => ({ field: link.field, value: link.value }));
  return attributes.field === undefined ? [] : [{ field: attributes.field, value: attributes.after }];
}

function groupedTitle(workspace: Workspace, target: Note, group: Array<{ fields: Record<string, unknown> }>): string {
  const { proposal, linked } = noteTexts();
  const order = ["people", "projects", "attendees", "deciders", "aliases", "tags"] as const;
  const parts = order.flatMap((field) => {
    const values = group.filter(({ fields }) => fields.field === field).map(({ fields }) => fields.after);
    if (values.length === 0) return [];
    const shown = values.slice(0, 3).map((value) => ["people", "projects", "attendees", "deciders"].includes(field) ? String(workspace.get(String(value))?.attributes.title ?? value) : String(value));
    if (values.length > 3) shown.push("…");
    return [`${values.length} ${linked[field](values.length)} (${shown.join(", ")})`];
  });
  const title = proposal.add(String(target.attributes.title), parts.join(", "));
  return title.length > 120 ? `${title.slice(0, 119)}…` : title;
}

function checkSubject(workspace: Workspace, item: Record<string, unknown>, pointer: string): void {
  const subject = item.subject;
  if (subject === undefined) return;
  const at = `${pointer}/subject`;
  if (typeof subject !== "string") assertNoProblems([{ pointer: at, message: "must be a note id or a plain name" }]);
  const value = subject as string;
  if (ID.test(value)) {
    const note = workspace.get(value);
    if (note === undefined) throw new BrainError("UNKNOWN_ID", `${at}: no note with id ${value}`, [{ pointer: at, message: "does not exist" }]);
    if (!KNOWLEDGE_TYPES.has(note.type)) assertNoProblems([{ pointer: at, message: `is a ${note.type}; a subject is a knowledge note or a plain name` }]);
    return;
  }
  if (value.trim() === "" || value.includes("\n") || value.includes("\r") || value.length > 80) assertNoProblems([{ pointer: at, message: "must be a plain name of one line, at most 80 characters" }]);
}

function checkCheckedOriginal(versions: ReadonlyMap<string, string>, item: Record<string, unknown>, pointer: string): void {
  if (versions.size === 0) return;
  const refused = (at: string, original: string): never => {
    const message = staysEnglish(`CHECKED_ORIGINAL: ${original} was taken in as its checked version ${versions.get(original)!}; cite that`);
    throw new BrainError("INPUT_INVALID", `${at} ${message}`, [{ pointer: at, message }]);
  };
  const named = (entry: unknown): string | undefined => typeof entry === "string" ? entry.split("#")[0] : undefined;
  if (typeof item.source === "string" && versions.has(item.source)) refused(`${pointer}/source`, item.source);
  const lists: Array<[string, unknown]> = [[`${pointer}/passages`, item.passages]];
  if (isRecord(item.note_passages)) for (const [note, value] of Object.entries(item.note_passages)) lists.push([`${pointer}/note_passages/${note}`, value]);
  for (const [at, value] of lists) {
    if (!Array.isArray(value)) continue;
    value.forEach((entry, position) => { const id = named(entry); if (id !== undefined && versions.has(id)) refused(`${at}/${position}`, id); });
  }
}

function checkSection(workspace: Workspace, item: Record<string, unknown>, pointer: string): void {
  if (item.section === undefined) return;
  const invalid = (key: string, message: string): never => { throw new BrainError("INPUT_INVALID", `${pointer}/${key} ${message}`, [{ pointer: `${pointer}/${key}`, message }]); };
  if (item.section !== "from_the_brain") invalid("section", "must be from_the_brain");
  if (item.kind !== "add_to_note") invalid("section", "is only allowed on an add_to_note");
  const target = typeof item.target === "string" ? workspace.get(item.target) : undefined;
  if (target === undefined) return;
  const sources = target.attributes.sources;
  const source = Array.isArray(sources) && typeof sources[0] === "string" ? workspace.get(sources[0]) : undefined;
  if (target.type !== "reference" || target.attributes.origin !== "whole" || source?.attributes.kind !== "task") invalid("target", "a From the brain section goes only on a whole Document kept from a task");
  if (typeof item.content !== "string" || item.content.trim() === "") invalid("content", "must be one or more lines of the From the brain section");
  const passages = new Set(Array.isArray(item.passages) ? item.passages.map(String) : []);
  contentLines(String(item.content)).forEach((line, position) => {
    const parsed = sectionLine(line);
    if (parsed === null) invalid("content", `line ${position + 1} is not "- <text> ([<title>](<relative link>))"`);
    const cited = workspace.notes.find((note) => note.path === linkedPath(target!.path, parsed!.link));
    if (cited === undefined || !KNOWLEDGE_TYPES.has(cited.type)) invalid("content", `line ${position + 1} links ${parsed!.link}, which is not a knowledge note`);
    if (cited!.id === target!.id) invalid("content", `line ${position + 1} links the Document itself`);
    if (!passages.has(cited!.id)) invalid("passages", `must name ${cited!.id}, the note line ${position + 1} cites`);
  });
}

function checkPassages(workspace: Workspace, item: Record<string, unknown>, pointer: string): void {
  if (typeof item.source === "string" && ID.test(item.source) && workspace.get(item.source) === undefined) {
    throw new BrainError("UNKNOWN_ID", `${pointer}/source: no note with id ${item.source}`, [{ pointer: `${pointer}/source`, message: "does not exist" }]);
  }
  const problems: InputProblem[] = [];
  const unknown: Array<{ pointer: string; id: string }> = [];
  const check = (value: unknown, at: string, text: string | null) => {
    const found = passageProblems(workspace, value, at, text);
    problems.push(...found.problems);
    unknown.push(...found.unknown.map((id) => ({ pointer: at, id })));
  };
  if (NOTION_KINDS.has(String(item.kind))) {
    if (item.passages !== undefined) problems.push({ pointer: `${pointer}/passages`, message: `a ${String(item.kind)} changes Notion, not the brain: it takes no passages` });
  } else if (item.kind === "review_notes") {
    if (item.passages !== undefined) problems.push({ pointer: `${pointer}/passages`, message: "a review_notes names its notes' passages in note_passages" });
    const notes = Array.isArray(item.notes) ? item.notes.map(String) : [];
    const given = item.note_passages;
    if (notes.length > 0 && !isRecord(given)) problems.push({ pointer: `${pointer}/note_passages`, message: "is required: one list of passages per listed note (eligibility.md §9.1)" });
    else if (given !== undefined && !isRecord(given)) problems.push({ pointer: `${pointer}/note_passages`, message: "must be an object: note id → passages" });
    else {
      const map = (given ?? {}) as Record<string, unknown>;
      for (const key of Object.keys(map)) if (!notes.includes(key)) problems.push({ pointer: `${pointer}/note_passages/${key}`, message: "is not a note of notes" });
      for (const note of notes) check(map[note], `${pointer}/note_passages/${note}`, null);
    }
  } else {
    const text = proposedText(item);
    check(item.passages, `${pointer}/passages`, text);
  }
  assertNoProblems(problems);
  const first = unknown[0];
  if (first !== undefined) throw new BrainError("UNKNOWN_ID", `${first.pointer}: no note with id ${first.id}`, [{ pointer: first.pointer, message: `${first.id} does not exist` }]);
}

type Flags = { unsure?: string[]; repeat?: string };
function flagsOf(item: Record<string, unknown>): Flags {
  return { ...(Array.isArray(item.unsure) ? { unsure: item.unsure.map(String) } : {}), ...(typeof item.repeat === "string" ? { repeat: item.repeat } : {}) };
}
const oneLine = (value: unknown): boolean => typeof value === "string" && value.trim() !== "" && !value.includes("\n");
function flagProblems(value: Record<string, unknown>, pointer: string): InputProblem[] {
  const problems: InputProblem[] = [];
  if (value.unsure !== undefined && (!Array.isArray(value.unsure) || value.unsure.length === 0 || !value.unsure.every(oneLine))) problems.push({ pointer: `${pointer}/unsure`, message: "must be a non-empty list of one-line strings" });
  if (value.repeat !== undefined && !oneLine(value.repeat)) problems.push({ pointer: `${pointer}/repeat`, message: "must be a one-line string" });
  return problems;
}

function checkShape(item: unknown, pointer: string): InputProblem[] {
  if (!isRecord(item)) return [{ pointer, message: "must be an object" }];
  const problems = unknownKeys(item, INPUT_KEYS, pointer);
  const at = (key: string, message: string) => problems.push({ pointer: `${pointer}/${key}`, message });
  if (item.kind === "notion_correction" || item.kind === "tracked_task" || item.kind === "orphan") at("kind", `a ${item.kind} is written only by brain sync apply, from what it read in Notion`);
  else if (!(PROPOSAL_KINDS as readonly unknown[]).includes(item.kind)) at("kind", `must be one of ${PROPOSAL_KINDS.join(", ")}`);
  const titled = item.kind !== "review_notes" && item.kind !== "notion_change" && item.kind !== "set_field";
  for (const key of titled ? ["title", "why", "source"] : item.kind === "review_notes" ? ["source"] : ["why", "source"]) {
    if (typeof item[key] !== "string" || item[key] === "") at(key, "must be a non-empty string");
  }
  for (const key of item.kind === "review_notes" ? ["title", "why"] : titled ? [] : ["title"]) {
    if (item[key] !== undefined && (typeof item[key] !== "string" || item[key] === "")) at(key, "must be a non-empty string");
  }
  if (item.kind === "review_notes") {
    if (item.target !== undefined) at("target", "a review_notes has no target");
    if (!Array.isArray(item.notes)) at("notes", "must be a list of note ids");
  } else if (item.notes !== undefined) {
    at("notes", "is only allowed on review_notes");
  }
  if (item.kind !== "review_notes" && item.note_passages !== undefined) at("note_passages", "is only allowed on review_notes");
  if (item.kind !== "review_notes" && item.note_flags !== undefined) at("note_flags", "is only allowed on review_notes");
  if (item.unsure !== undefined || item.repeat !== undefined) {
    if (item.kind !== "add_link" && !CHANGE_KINDS.includes(String(item.kind))) at(item.unsure !== undefined ? "unsure" : "repeat", "is only allowed on an item a review_notes folds");
    else problems.push(...flagProblems(item, pointer));
  }
  if (item.kind === "review_notes" && item.note_flags !== undefined) {
    if (!isRecord(item.note_flags)) at("note_flags", "must be an object: note id → { unsure?, repeat? }");
    else for (const [note, flags] of Object.entries(item.note_flags)) {
      const at2 = `${pointer}/note_flags/${note}`;
      if (!Array.isArray(item.notes) || !item.notes.includes(note)) problems.push({ pointer: at2, message: "is not a note of notes" });
      else if (!isRecord(flags)) problems.push({ pointer: at2, message: "must be an object" });
      else problems.push(...unknownKeys(flags, ["unsure", "repeat"], at2), ...flagProblems(flags, at2));
    }
  }
  if (item.expires !== undefined && item.kind !== "update_fact" && item.kind !== "contradiction") at("expires", "is only allowed on update_fact and contradiction");
  if (item.kind === "answer" && (typeof item.answer !== "string" || item.answer.trim() === "")) at("answer", "must be a non-empty string");
  if (item.kind === "update_body" && (typeof item.content !== "string" || item.content.trim() === "")) at("content", "must be the whole new body");
  const lineFix = item.kind === "fix_structure" && item.tidy === "moved_link";
  if (item.kind === "replace_line" || lineFix) {
    for (const key of ["line_before", "line_after"]) if (!oneLine(item[key])) at(key, "must be one non-empty line");
    if (oneLine(item.line_before) && item.line_before === item.line_after) at("line_after", "must differ from line_before");
  } else {
    for (const key of ["line_before", "line_after"]) if (item[key] !== undefined) at(key, "is only allowed on replace_line and a moved_link fix_structure");
  }
  const tidyKinds: Record<string, readonly string[]> = { fix_structure: ["pair_half", "moved_link", "repeated_value"], archive_draft: ["stale_draft"], merge: ["exact_duplicate"] };
  if (item.tidy !== undefined && !(tidyKinds[String(item.kind)] ?? []).includes(String(item.tidy))) at("tidy", tidyKinds[String(item.kind)] === undefined ? "is only allowed on fix_structure, archive_draft and merge" : `must be ${tidyKinds[String(item.kind)]!.join(" or ")} on a ${String(item.kind)}`);
  if ((item.kind === "fix_structure" || item.kind === "archive_draft") && item.tidy === undefined) at("tidy", `is required on a ${String(item.kind)}`);
  if (item.kind === "fix_structure" && item.tidy !== "moved_link" && (typeof item.field !== "string" || !Object.hasOwn(item, "after"))) at("after", "a pair_half or repeated_value fix gives field and after");
  if (item.kind === "split_note") problems.push(...splitShape(item, pointer));
  else for (const key of ["hub_body", "split_into"]) if (item[key] !== undefined) at(key, "is only allowed on split_note");
  if (item.kind === "new_task" && !oneLine(item.task_title)) at("task_title", "must be one non-empty line: the task's words");
  if (item.kind !== "new_task" && item.task_title !== undefined) at("task_title", "is only allowed on new_task");
  if (item.correction !== undefined) {
    if (typeof item.correction !== "string" || !CLAIM_KEY.test(item.correction)) at("correction", "must be a claim key: <target>:<field>, <decision id> or <target>:rule:<proposal id>");
    else if (!["review_notes", "update_fact", "replace_line"].includes(String(item.kind))) at("correction", "goes on a correction group's review_notes and its update_fact and replace_line items");
    else if (item.kind === "review_notes" && (item.fingerprint !== undefined || item.note_passages !== undefined || item.note_flags !== undefined)) at("correction", "a correction group has no fingerprint and no notes");
  }
  if (item.needs_clarification !== undefined && (item.kind !== "review_notes" || item.correction === undefined)) at("needs_clarification", "is only allowed on a correction group");
  if (item.kind !== "answer") {
    for (const key of ["answer", "answer_note"]) if (item[key] !== undefined) at(key, "is only allowed on answer");
  }
  if (item.kind === "review_notes") {
  } else if (item.kind === "new_item") {
    if (item.target !== undefined) at("target", "a new_item has no target");
    problems.push(...checkNoteInput(item.note, `${pointer}/note`, false));
  } else if (item.kind === "notion_change") {
  } else if (item.kind === "new_task" && typeof item.target !== "string") {
    at("target", "must be the project's id");
  } else if (typeof item.target !== "string") {
    at("target", "must be the id of an existing note");
  }
  for (const key of ["supersedes", "merge_into"]) {
    if (item[key] !== undefined && typeof item[key] !== "string") at(key, "must be a note id");
  }
  if ((item.fingerprint === undefined) !== (item.evidence === undefined)) at(item.fingerprint === undefined ? "evidence" : "fingerprint", "fingerprint and evidence are given together");
  if (item.fingerprint !== undefined && item.finding !== undefined) at("finding", "is never given with a fingerprint");
  if (item.fingerprint !== undefined && typeof item.fingerprint !== "string") at("fingerprint", "must be a string");
  if (item.evidence !== undefined && (!Array.isArray(item.evidence) || item.evidence.some((id) => typeof id !== "string"))) at("evidence", "must be a list of meeting and source ids");
  return problems;
}

function resolveFields(workspace: Workspace, item: Record<string, unknown>, pointer: string, today: string, excluded: Context): Record<string, unknown> {
  const fields: Record<string, unknown> = {};
  for (const key of INPUT_KEYS) if (item[key] !== undefined) fields[key] = item[key];
  const kind = item.kind as string;
  const invalid = (key: string, message: string): never => {
    throw new BrainError("INPUT_INVALID", `${pointer}/${key} ${message}`, [{ pointer: `${pointer}/${key}`, message }]);
  };
  const existing = (key: string): Note => {
    const id = item[key];
    const note = typeof id === "string" ? workspace.get(id) : undefined;
    if (note === undefined) {
      throw new BrainError("UNKNOWN_ID", `${pointer}/${key}: no note with id ${String(id)}`, [{ pointer: `${pointer}/${key}`, message: "does not exist" }]);
    }
    return note;
  };

  if (typeof item.source === "string" && ID.test(item.source)) existing("source");
  if (kind === "new_item") return fields;
  if (kind === "notion_change") return { ...fields, noChange: checkNotionChange(workspace, item, pointer).noChange };
  if (kind === "set_field") {
    const { noChange } = resolveSetField(workspace, item, fields, pointer);
    return { ...fields, noChange };
  }
  const target = existing("target");
  if (!KNOWLEDGE_TYPES.has(target.type)) invalid("target", `is a ${target.type}; proposals change knowledge notes only`);
  if (kind === "answer") {
    if (target.type !== "question") invalid("target", `is a ${target.type}; an answer targets a question`);
    if (item.answer_note !== undefined) {
      const note = existing("answer_note");
      if (!KNOWLEDGE_TYPES.has(note.type)) invalid("answer_note", `is a ${note.type}, not a knowledge note`);
    }
  }

  if (kind === "split_note") return resolveSplit(workspace, target, fields, pointer, today);
  if (kind === "new_task") {
    if (target.type !== "project") invalid("target", `is a ${target.type}; a new_task's target is its project`);
    return fields;
  }
  if (kind === "archive_draft" && target.attributes.lifecycle !== "draft") invalid("target", `is ${String(target.attributes.lifecycle)}; archive_draft archives a draft`);
  if (kind === "fix_structure") {
    if (item.tidy === "moved_link") {
      const count = target.body.split("\n").filter((line) => line === item.line_before).length;
      if (count !== 1) invalid("line_before", count === 0 ? `is not a line of ${target.id}'s body` : `is ${count} lines of ${target.id}'s body; it must be exactly one`);
      fields.before_hash = bodyHash(target.body);
    } else {
      const current = target.attributes[String(item.field)];
      if (item.before !== undefined && !isDeepStrictEqual(item.before, current)) {
        throw new BrainError("BEFORE_MISMATCH", `${pointer}/before differs from ${target.id}'s ${String(item.field)}`, [{ pointer: `${pointer}/before`, message: "differs from the note's current value" }]);
      }
      if (current === undefined) delete fields.before;
      else fields.before = current;
      if (isDeepStrictEqual(current, item.after)) invalid("after", `is ${target.id}'s ${String(item.field)} already`);
    }
  }
  if (kind === "update_fact" || kind === "contradiction") {
    if (typeof item.field !== "string") invalid("field", "is required for this kind");
    const facts = isRecord(target.attributes.facts) ? target.attributes.facts : {};
    const contested = heldOnlyAsContested(target, item.field as string, excluded)?.entries;
    const current = Object.hasOwn(facts, item.field as string) ? facts[item.field as string] : contested;
    if (contested !== undefined && item.correction !== undefined) invalid("field", `${target.id} holds facts.${String(item.field)} only as contested; a correction group corrects a current value`);
    if (kind === "contradiction" && current === undefined) invalid("field", `${target.id} has no current facts.${String(item.field)} to contradict`);
    if (item.before !== undefined && !isDeepStrictEqual(item.before, current)) {
      throw new BrainError(
        "BEFORE_MISMATCH",
        excluded.suppressions.length > 0
          ? `${pointer}/before differs from what ${target.id} holds for facts.${String(item.field)}`
          : `${pointer}/before is ${JSON.stringify(item.before)}, but ${target.id} facts.${String(item.field)} is ${current === undefined ? "absent" : JSON.stringify(current)}`,
        [{ pointer: `${pointer}/before`, message: "differs from the note's current value" }],
      );
    }
    if (current === undefined) delete fields.before;
    else fields.before = current;
    if (fields.from === undefined) {
      const meeting = typeof item.source === "string" && item.source.startsWith("mtg-") ? workspace.get(item.source) : undefined;
      fields.from = typeof meeting?.attributes.date === "string" ? meeting.attributes.date : today;
    }
  }
  if (kind === "update_body") {
    if (target.type !== "reference") invalid("target", `is a ${target.type}; update_body replaces the body of a reference`);
    if (target.attributes.origin === "promoted") invalid("target", `is a promoted Document; its body is yours, edited in Notion (0049)`);
    if (target.attributes.origin === "session") invalid("target", `is a Session Document; its body is yours, edited in Notion (0133 §3)`);
    if (target.attributes.origin === "whole") {
      const kept = Array.isArray(target.attributes.sources) ? String(target.attributes.sources[0]) : "";
      if (!laterVersion(workspace, String(item.source), kept)) invalid("source", `must be a later version of ${kept}, the whole Document's source (its replaces chain leads back to it)`);
    }
    fields.before_hash = bodyHash(target.body);
  }
  if (kind === "replace_line") {
    const archived = target.attributes.lifecycle === "archived" || target.path.startsWith("archive/");
    const whole = target.type === "reference" && (target.attributes.origin === undefined || ["promoted", "whole", "part", "workflow", "session"].includes(String(target.attributes.origin)));
    if (NEVER_LINE_TARGETS.has(target.type) || whole || archived) invalid("target", `is ${archived ? "archived" : whole ? "a whole or promoted Document" : `a ${target.type}`}; a replace_line changes a current note's restatement, never a record (weekly-review.md §8.2)`);
    const count = target.body.split("\n").filter((line) => line === item.line_before).length;
    if (count !== 1) invalid("line_before", count === 0 ? `is not a line of ${target.id}'s body` : `is ${count} lines of ${target.id}'s body; it must be exactly one`);
    fields.before_hash = bodyHash(target.body);
  }
  if (kind === "add_link") {
    const field = typeof item.field === "string" ? item.field : "";
    if (!ADD_LINK_FIELDS.has(field)) invalid("field", "must be aliases, tags, projects, people, attendees or deciders");
    if (!loadSchemas().knownKeys(target.type)?.has(field)) invalid("field", `is not declared by ${target.type}`);
    if (["projects", "people", "attendees", "deciders"].includes(field)) {
      const linked = existing("after");
      const prefix = field === "projects" ? "prj-" : "per-";
      if (!linked.id.startsWith(prefix)) invalid("after", `must be an existing ${prefix} id for ${field}`);
    }
  }
  if (kind === "supersede") {
    const older = existing("supersedes");
    if (older.id === target.id) invalid("supersedes", "must differ from target");
    if (older.type !== target.type) invalid("supersedes", `is a ${older.type}, target is a ${target.type}`);
    const relations = Array.isArray(older.attributes.relations) ? older.attributes.relations : [];
    if (relations.some((relation) => isRecord(relation) && relation.type === "superseded_by")) invalid("supersedes", `${older.id} is already superseded`);
  }
  if (kind === "merge") {
    const survivor = existing("merge_into");
    if (survivor.id === target.id) invalid("merge_into", "must differ from target");
    if (survivor.type !== target.type) invalid("merge_into", `is a ${survivor.type}, target is a ${target.type}`);
  }
  return fields;
}

const SPLIT_TYPES = new Set(["person", "meeting", "decision", "question", "reference"]);
const NEVER_SPLIT = new Set(["source", "memory", "view", "proposal", "domain"]);
const STAYS_ON_THE_HUB = ["facts", "timeline", "relations"];
const SPLIT_HEADING = new RegExp(`^## ${readPattern(NOTE_HEADINGS.split_into)}$`);

function splitShape(item: Record<string, unknown>, pointer: string): InputProblem[] {
  const problems: InputProblem[] = [];
  const at = (key: string, message: string) => problems.push({ pointer: `${pointer}/${key}`, message });
  if (typeof item.hub_body !== "string" || item.hub_body.trim() === "") at("hub_body", "must be the text that stays on the old note");
  const heading = typeof item.hub_body === "string" ? item.hub_body.split("\n").map((line) => line.trim()).find((line) => SPLIT_HEADING.test(line)) : undefined;
  if (heading !== undefined) at("hub_body", `holds "${heading}": the CLI writes that list`);
  if (!Array.isArray(item.split_into) || item.split_into.length === 0) { at("split_into", "must hold one new draft or more"); return problems; }
  const ids = new Set<string>();
  item.split_into.forEach((entry, index) => {
    const here = `${pointer}/split_into/${index}`;
    problems.push(...checkNoteInput(entry, here, true));
    if (!isRecord(entry)) return;
    if (typeof entry.id !== "string") problems.push({ pointer: `${here}/id`, message: "is required: the draft's id, from brain id new" });
    else if (ids.has(entry.id)) problems.push({ pointer: `${here}/id`, message: `${entry.id} is given twice` });
    else ids.add(entry.id);
    if (!SPLIT_TYPES.has(String(entry.type))) problems.push({ pointer: `${here}/type`, message: `must be a type written as a draft: ${[...SPLIT_TYPES].join(", ")}` });
    if (entry.file_date !== undefined) problems.push({ pointer: `${here}/file_date`, message: "is set by the CLI" });
    const frontmatter = isRecord(entry.frontmatter) ? entry.frontmatter : {};
    for (const key of STAYS_ON_THE_HUB) if (frontmatter[key] !== undefined) problems.push({ pointer: `${here}/frontmatter/${key}`, message: "stays on the old note, which keeps its structured values" });
    if (entry.type === "reference" && frontmatter.origin !== "learned") problems.push({ pointer: `${here}/frontmatter/origin`, message: "a new reference draft has origin learned" });
  });
  return problems;
}

function resolveSplit(workspace: Workspace, target: Note, fields: Record<string, unknown>, pointer: string, today: string): Record<string, unknown> {
  const invalid = (key: string, message: string): never => {
    throw new BrainError("INPUT_INVALID", `${pointer}/${key} ${message}`, [{ pointer: `${pointer}/${key}`, message }]);
  };
  const origin = target.attributes.origin;
  if (NEVER_SPLIT.has(target.type)) invalid("target", `is a ${target.type}; a split targets a knowledge note whose body the brain writes`);
  if (target.type === "reference" && origin !== "learned") invalid("target", "is a Document whose text is someone's own; report it without a split");
  if (target.attributes.lifecycle === "archived" || target.path.startsWith("archive/")) invalid("target", "is archived");
  const items = (fields.split_into as NoteInput[]).map((entry) => ({ ...entry, file_date: today }));
  const taken = workspace.notes.filter((note) => note.type === "proposal" && ["pending", "approved", "edited"].includes(String(note.attributes.status)) && note.attributes.kind === "split_note")
    .flatMap((note) => (Array.isArray(note.attributes.split_into) ? note.attributes.split_into : []).filter(isRecord).map((entry) => String(entry.id)));
  const clash = items.findIndex((entry) => taken.includes(String(entry.id)));
  if (clash !== -1) throw new BrainError("ID_IN_USE", `${pointer}/split_into/${clash}/id ${String(items[clash]!.id)} is in another pending split`, [{ pointer: `${pointer}/split_into/${clash}/id`, message: "is in another pending split" }]);
  const start = workspace.checkpoint();
  try {
    const staged = stageNotes(workspace, items, (index) => `${pointer}/split_into/${index}`, { now: new Date(`${today}T00:00:00Z`), lifecycle: "draft" });
    if (staged.created.length !== items.length) invalid("split_into", "holds a note the brain would not write as a new draft");
    const paths = new Map(staged.created.map((note) => [note.id, note.path]));
    const hubBody = splitHubBody(String(fields.hub_body), target.path, items.map((entry) => ({ title: entry.title, path: paths.get(String(entry.id))! })));
    const document = workspace.edit(target);
    document.body = hubBody;
    workspace.save(target.path, document);
    const pointers = new Map(staged.pointers);
    pointers.set(target.path, `${pointer}/hub_body`);
    assertStagedValid(workspace, pointers, pointer);
    return {
      ...fields,
      hub_body: hubBody,
      split_into: items.map((entry) => ({ id: entry.id, type: entry.type, title: entry.title, file_date: today, path: paths.get(String(entry.id))!, frontmatter: entry.frontmatter, body: entry.body })),
      file_hash: `sha256:${createHash("sha256").update(target.raw, "utf8").digest("hex")}`,
    };
  } finally {
    workspace.restore(start);
  }
}

export function splitHubBody(kept: string, hubPath: string, drafts: ReadonlyArray<{ title: string; path: string }>): string {
  const from = hubPath.split("/").slice(0, -1);
  const link = (path: string) => {
    const to = path.split("/");
    let shared = 0;
    while (shared < from.length && shared < to.length - 1 && from[shared] === to[shared]) shared += 1;
    return [...Array(from.length - shared).fill(".."), ...to.slice(shared)].join("/");
  };
  return `${kept.replace(/\s+$/, "")}\n\n## ${said(NOTE_HEADINGS.split_into)}\n\n${drafts.map((draft) => `- [${draft.title}](${link(draft.path)})`).join("\n")}\n`;
}

function listField(note: Note, field: string): unknown[] {
  return Array.isArray(note.attributes[field]) ? note.attributes[field] : [];
}

function checkNewItem(workspace: Workspace, note: NoteInput, pointer: string, today: string): void {
  const before = workspace.checkpoint();
  try {
    const staged = stageNewItem(workspace, note, pointer, new Date(`${today}T00:00:00Z`));
    assertStagedValid(workspace, staged.pointers, pointer);
  } finally {
    workspace.restore(before);
  }
}

export function stageNewItem(
  workspace: Workspace,
  note: NoteInput,
  pointer: string,
  now: Date,
  lifecycle?: string,
): { note: CreatedNote; meetingPath?: string; pointers: Map<string, string> } {
  const staged = stageNotes(workspace, [note], () => pointer, { now, ...(lifecycle === undefined ? {} : { lifecycle }) });
  const created = staged.created[0];
  if (created === undefined) {
    const existingId = staged.skipped[0]?.existing;
    throw new BrainError("INPUT_INVALID", `${pointer} duplicates source ${String(existingId)}`, [{ pointer, message: `same content as existing source ${String(existingId)}` }]);
  }
  const pointers = new Map(staged.pointers);
  const link = note.type === "decision" ? ["decided_in", "decisions"] : note.type === "question" ? ["raised_in", "questions"] : undefined;
  const meetingId = link === undefined ? undefined : note.frontmatter[link[0]!];
  const meeting = typeof meetingId === "string" ? workspace.get(meetingId) : undefined;
  if (link === undefined || meeting === undefined || meeting.type !== "meeting") return { note: created, pointers };

  const document = workspace.edit(meeting);
  const ids = Array.isArray(document.attributes[link[1]!]) ? (document.attributes[link[1]!] as unknown[]) : [];
  if (!ids.includes(created.id)) {
    document.attributes[link[1]!] = [...ids, created.id];
    document.attributes.updated = formatDate(now);
    workspace.save(meeting.path, document);
  }
  pointers.set(meeting.path, pointer);
  return { note: created, meetingPath: meeting.path, pointers };
}

function selectProposals(workspace: Workspace, statuses: readonly string[], target: string | undefined): Note[] {
  return workspace.notes
    .filter((note) => note.type === "proposal")
    .filter((note) => statuses.length === 0 || statuses.includes(String(note.attributes.status)))
    .filter((note) => target === undefined || note.attributes.target === target
      || (note.attributes.kind === "review_notes" && ((Array.isArray(note.attributes.notes) && note.attributes.notes.includes(target)) || reviewLinks(note.attributes).some((link) => link.target === target) || listOf(note.attributes.changes).some((change) => isRecord(change) && change.target === target))));
}

function listed({ path, attributes }: ShownProposal): Record<string, unknown> {
  return path === undefined ? { ...attributes } : { ...attributes, path };
}

const byCreated = (a: Record<string, unknown>, b: Record<string, unknown>): number => compareCodePoints(String(a.created), String(b.created)) || compareCodePoints(String(a.id), String(b.id));

export function listProposals(workspace: Workspace, statuses: readonly string[], target: string | undefined): Array<Record<string, unknown>> {
  const selected = selectProposals(workspace, statuses, target);
  const context = selected.length === 0 ? undefined : contextFor(workspace.notes, requireSuppressions(workspace.root));
  return selected.map((note) => listed(shownProposal(note, workspace, context!))).sort(byCreated);
}

export function waitingGroup(a: Record<string, unknown>): 1 | 2 | 3 | 4 {
  const kind = String(a.kind);
  if (kind === "review_notes") return typeof a.correction === "string" ? 1 : isRecord(a.cleanup) ? 2 : 3;
  if ((kind === "update_fact" && a.before !== undefined) || ["contradiction", "supersede", "replace_line", "update_body", "set_field", "notion_change", "notion_correction", "fix_structure", "archive_draft", "new_task", "split_note"].includes(kind)) return 1;
  if (["merge", "answer", "new_item", "tracked_task", "orphan"].includes(kind)) return 2;
  return 4;
}

export function waitingProposals(workspace: Workspace, target: string | undefined): { waiting: Array<Record<string, unknown>>; held: Array<Record<string, unknown>>; counts: { waiting: number; held: number; in_weekly_row: number } } {
  const selected = selectProposals(workspace, ["pending"], target);
  const pending = selected.filter((note) => typeof note.attributes.weekly !== "string");
  const inWeeklyRow = selected.length - pending.length;
  const context = pending.length === 0 ? undefined : contextFor(workspace.notes, requireSuppressions(workspace.root));
  const correction = (item: Record<string, unknown>) => item.kind === "notion_correction" ? 0 : 1;
  const order = (a: Record<string, unknown>, b: Record<string, unknown>) => Number(a.group) - Number(b.group) || correction(a) - correction(b) || byCreated(a, b);
  const waiting: Array<Record<string, unknown>> = [];
  const held: Array<Record<string, unknown>> = [];
  for (const note of pending) {
    const group = waitingGroup(note.attributes);
    const read = shownProposal(note, workspace, context!);
    if (read.attributes.held === true) {
      held.push({ ...listed(read), group, reason: "SOURCE_EXCLUDED", ...(legacyProposal(note.attributes) ? { legacy: true } : {}) });
    } else {
      waiting.push({ ...listed(read), group });
    }
  }
  waiting.sort(order);
  held.sort(order);
  return { waiting: sourcesTogether(waiting), held, counts: { waiting: waiting.length, held: held.length, in_weekly_row: inWeeklyRow } };
}

function legacyProposal(a: Record<string, unknown>): boolean {
  if (a.kind !== "review_notes") return a.passages === undefined;
  return !listOf(a.items).some((item) => isRecord(item) && item.passages !== undefined);
}

function sourcesTogether(sorted: Array<Record<string, unknown>>): Array<Record<string, unknown>> {
  const isPart = (item: Record<string, unknown>) => item.group === 3 && item.fingerprint === undefined && typeof item.source === "string";
  const out: Array<Record<string, unknown>> = [];
  const placed = new Set<Record<string, unknown>>();
  for (const item of sorted) {
    if (placed.has(item)) continue;
    out.push(item); placed.add(item);
    if (!isPart(item)) continue;
    for (const other of sorted) if (!placed.has(other) && isPart(other) && other.source === item.source) { out.push(other); placed.add(other); }
  }
  return out;
}

export function unreviewedDrafts(workspace: Workspace, source: Note, listed: ReadonlyMap<string, string>): { provenance: string; drafts: Note[] } {
  const minutes = (source.attributes.kind ?? "minutes") === "minutes";
  const meeting = minutes ? workspace.notes.find((note) => note.type === "meeting" && note.attributes.source === source.id) : undefined;
  const provenance = meeting?.id ?? source.id;
  const drafts = workspace.notes.filter((note) => KNOWLEDGE_TYPES.has(note.type) && note.attributes.lifecycle === "draft" && !listed.has(note.id)
    && (note.id === meeting?.id || (Array.isArray(note.attributes.sources) && note.attributes.sources.includes(provenance))));
  return { provenance, drafts };
}

export function stageBacklog(workspace: Workspace, now: Date): CreatedProposal[] {
  const today = formatDate(now);
  const listed = reviewedIds(workspace);
  const claimed = new Set<string>();
  const created: CreatedProposal[] = [];
  const pointers = new Map<string, string>();
  const sources = workspace.notes
    .filter((note) => note.type === "source")
    .sort((a, b) => compareCodePoints(String(a.attributes.captured ?? ""), String(b.attributes.captured ?? "")) || compareCodePoints(a.id, b.id));
  const start = workspace.checkpoint();
  try {
    for (const source of sources) {
      const { provenance, drafts } = unreviewedDrafts(workspace, source, listed);
      const notes = drafts
        .filter((note) => !claimed.has(note.id))
        .sort((a, b) => compareCodePoints(String(a.attributes.created), String(b.attributes.created)) || compareCodePoints(a.id, b.id));
      if (notes.length === 0) continue;
      for (const note of notes) claimed.add(note.id);
      const fields = {
        kind: "review_notes",
        title: reviewTitle(workspace, provenance, 0, notes.length, 0),
        notes: notes.map((note) => note.id),
        links: [],
        why: noteTexts().proposal.waiting(sourceTitle(workspace, provenance)),
        source: provenance,
      };
      const { input_indexes: _unused, ...proposal } = createProposal(workspace, fields, [], today, "", pointers, []);
      created.push(proposal);
    }
    assertStagedValid(workspace, pointers, "");
  } catch (error) {
    workspace.restore(start);
    throw error;
  }
  return created;
}
