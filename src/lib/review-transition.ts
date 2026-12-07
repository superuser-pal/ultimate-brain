import { createHash } from "node:crypto";

import { cleanupItemView, CLEANUP_KINDS } from "./cleanup-row.ts";
import { restrictedSources } from "./eligibility.ts";
import type { Note } from "./notes.ts";
import { linkRefs, proposalWithheld } from "./passages.ts";
import { bodyHash } from "./proposals.ts";
import { PASSAGE_REF } from "./selection.ts";
import { citeLabel, contextFor, eligibleNote, PASSAGE, publishableNote, requireSuppressions, titleWithheld, withoutWithheldLinks } from "./suppressions.ts";
import type { Workspace } from "./workspace.ts";

const sha = (text: string): string => createHash("sha256").update(text, "utf8").digest("hex");

const NOTE_TOGGLE = "Read or edit the note";

export interface Labels { byRef: Map<string, string>; byLabel: Map<string, string> }

export function pageLabels(passages: readonly string[]): Labels {
  const refs = [...new Set(passages.filter((passage) => PASSAGE.test(passage)))];
  const counts = new Map<string, number>();
  for (const ref of refs) { const n = PASSAGE.exec(ref)![2]!; counts.set(n, (counts.get(n) ?? 0) + 1); }
  const byRef = new Map<string, string>(); const byLabel = new Map<string, string>();
  for (const ref of refs) {
    const [, source, n] = PASSAGE.exec(ref)!;
    const label = counts.get(n!)! > 1 ? `¶${n} ${source}` : `¶${n}`;
    byRef.set(ref, label); byLabel.set(label, ref);
  }
  return { byRef, byLabel };
}

export function fromNotion(text: string): string {
  return text.replace(/\\([\\[\]])/g, "$1");
}

export function expand(text: string, labels: Labels): { text: string; unknown: string[]; cited: string[] } {
  const unknown: string[] = []; const cited: string[] = [];
  const out = text.replace(/(?<!\\)\[(¶\d+(?: src-[0-9a-z]{8})?)\]/g, (whole, label: string) => {
    const ref = labels.byLabel.get(label);
    if (ref === undefined) { unknown.push(label); return whole; }
    cited.push(ref);
    return `^[${ref}]`;
  }).replace(/\\\[¶/g, "[¶");
  for (const ref of out.matchAll(PASSAGE_REF)) if (!cited.includes(`${ref[1]}#¶${ref[2]}:${ref[3]}`)) cited.push(`${ref[1]}#¶${ref[2]}:${ref[3]}`);
  return { text: out, unknown, cited };
}

export const withoutMarkers = (text: string): string => text.replace(/\s*\^\[[^\]\n]*\]/g, "").replace(/\s*(?<!\\)\[¶\d+(?: src-[0-9a-z]{8})?\]/g, "").trim();

const VISIBLE = /^[\s\\]*(?:#|>|\*Why:|ref it-|<span|<\/?details|<summary|<!--|Decision:|Revision request:|Agreed in review:)/i;
const IN_TOGGLE = /^[\s\\]*(?:<\/?details|<summary)/i;

export function unescape2(text: string, toggle = false): string {
  const rule = toggle ? IN_TOGGLE : VISIBLE;
  return text.split("\n").map((line) => (line.startsWith("\\") && rule.test(line.slice(1)) ? line.slice(1) : line)).join("\n");
}

export function canon2(text: string): string {
  const lines = text.replace(/\r\n?/g, "\n").normalize("NFC").split("\n").map((line) => line.replace(/[ \t]+$/g, ""));
  const filled = lines.filter((line) => line !== "");
  const shared = filled.length === 0 ? "" : filled.map((line) => /^[ \t]*/.exec(line)![0]).reduce((common, indent) => { let i = 0; while (i < common.length && i < indent.length && common[i] === indent[i]) i += 1; return common.slice(0, i); });
  return lines.map((line) => (line.startsWith(shared) ? line.slice(shared.length) : line)).join("\n").replace(/^\n+|\n+$/g, "");
}

export const wordingSha = (text: string): string => sha(canon2(text).split("\n").filter((line) => line.trim() !== "").join("\n"));

export function linkNames(text: string): string[] {
  return canon2(text).split("\n").map((line) => line.replace(/^\s*\\?[+\-*]\s*/, "").trim()).filter((line) => line !== "");
}

export interface Section2 {
  item_id: string;
  wording: string | null;
  decision_text: string | null; decision_lines: number; revision_lines: number; revision_request: string | null;
  agreed: string | null;
  section: string; duplicate: boolean;
}

const REF_LINE = /^\s*(?:<span[^>]*>\s*)?ref (it-[0-9a-z]{8})\s*(?:<\/span>)?\s*$/;
const HEADING = /^#{1,6}\s/;
const OPEN = /^\s*<details\b/i;
const CLOSE = /^\s*<\/details>\s*$/i;
const SUMMARY = /^\s*<summary>\s*(.*?)\s*<\/summary>\s*$/i;

export function parseReviewPage2(markdown: string, unconvertible: string): Map<string, Section2> {
  const lines = markdown.replace(/\r\n?/g, "\n").split("\n");
  const parts: string[][] = [];
  let current: string[] = []; let depth = 0;
  for (const line of lines) {
    if (depth === 0 && HEADING.test(line.trim())) {
      parts.push(current); current = [line];
      if (line.replace(/^\s*#+\s*/, "").startsWith("For Brain Assistant")) { current = []; break; }
      continue;
    }
    if (OPEN.test(line)) depth += 1;
    if (CLOSE.test(line)) depth = Math.max(0, depth - 1);
    current.push(line);
  }
  parts.push(current);
  const result = new Map<string, Section2>();
  for (const part of parts) {
    const refs: string[] = []; let level = 0;
    for (const line of part) { if (OPEN.test(line)) level += 1; if (CLOSE.test(line)) level = Math.max(0, level - 1); else if (level === 0) { const match = REF_LINE.exec(line); if (match !== null) refs.push(match[1]!); } }
    if (refs.length !== 1) continue;
    const id = refs[0]!;
    const entry = readSection(id, part, unconvertible);
    const seen = result.get(id);
    if (seen !== undefined) { seen.duplicate = true; continue; }
    result.set(id, entry);
  }
  return result;
}

function readSection(id: string, part: string[], unconvertible: string): Section2 {
  const wording: string[] = []; const decisions: string[] = []; const revisions: string[] = []; const agreed: string[] = [];
  let noteText: string | null = null; let broken = false; let sawToggle = false;
  const body = HEADING.test((part[0] ?? "").trim()) ? part.slice(1) : part;
  for (let index = 0; index < body.length; index += 1) {
    const line = body[index]!;
    const trimmed = line.trim();
    if (OPEN.test(line)) {
      let level = 1; const children: string[] = []; let title: string | null = null;
      const inline = SUMMARY.exec(line.replace(/^\s*<details[^>]*>/i, ""));
      if (inline !== null) title = inline[1]!;
      let at = index + 1;
      for (; at < body.length; at += 1) {
        const inner = body[at]!;
        if (OPEN.test(inner)) level += 1;
        if (CLOSE.test(inner)) { level -= 1; if (level === 0) break; }
        if (title === null && SUMMARY.test(inner) && children.every((child) => child.trim() === "")) { title = SUMMARY.exec(inner)![1]!; continue; }
        children.push(inner);
      }
      index = at;
      if (title !== null && title.toLowerCase() === NOTE_TOGGLE.toLowerCase()) {
        sawToggle = true;
        const text = children.join("\n");
        noteText = text.includes(unconvertible) ? null : canon2(unescape2(fromNotion(canon2(text)), true));
        if (noteText === null) broken = true;
      } else if (title === null || title.toLowerCase() !== "previous proposal") broken = true;
      continue;
    }
    if (trimmed === "" ) { wording.push(""); continue; }
    if (REF_LINE.test(line)) continue;
    if (/^\s*Decision:/i.test(line)) { decisions.push(line.replace(/^\s*Decision:\s*/i, "").trim()); continue; }
    if (/^\s*Revision request:/i.test(line)) { revisions.push(line.replace(/^\s*Revision request:\s*/i, "").trim()); continue; }
    if (/^\s*Agreed in review:/i.test(line)) { const text = line.replace(/^\s*Agreed in review:\s*/i, "").trim(); if (text !== "") agreed.push(text); continue; }
    if (/^\s*>/.test(line) || /^\s*\*Why:/i.test(line)) continue;
    if (line.includes(unconvertible)) { broken = true; continue; }
    wording.push(line);
  }
  const visible = canon2(unescape2(fromNotion(canon2(wording.join("\n")))));
  const text = sawToggle ? noteText : visible;
  const decisionText = decisions.length === 1 ? decisions[0]! : null;
  const revision = revisions.length === 1 ? revisions[0]! : null;
  return {
    item_id: id, wording: broken || text === null ? null : text, decision_text: decisionText, decision_lines: decisions.length, revision_lines: revisions.length,
    revision_request: revision === null || revision === "" ? null : revision, agreed: agreed.length === 0 ? null : agreed.join("\n"),
    section: canon2(part.join("\n")), duplicate: false,
  };
}

const ONES = ["zero", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten", "eleven", "twelve", "thirteen", "fourteen", "fifteen", "sixteen", "seventeen", "eighteen", "nineteen"];
const TENS = ["", "", "twenty", "thirty", "forty", "fifty", "sixty", "seventy", "eighty", "ninety"];
const MONTHS = ["january", "february", "march", "april", "may", "june", "july", "august", "september", "october", "november", "december"];

function numberWords(n: number): string[] {
  if (n < 20) return [ONES[n]!];
  if (n < 100) { const tens = TENS[Math.floor(n / 10)]!; return n % 10 === 0 ? [tens] : [`${tens}-${ONES[n % 10]}`, `${tens} ${ONES[n % 10]}`]; }
  const rest = n % 100; const head = `${ONES[Math.floor(n / 100)]} hundred`;
  return rest === 0 ? [head] : numberWords(rest).flatMap((words) => [`${head} and ${words}`, `${head} ${words}`]);
}

export function valueForms(value: string, aliases: readonly string[] = []): string[] {
  const text = value.trim().replace(/^[\s"'“”‘’.,;:!?()]+|[\s"'“”‘’.,;:!?()]+$/g, "");
  const forms = new Set<string>([text, ...aliases]);
  if (/^-?\d+(?:\.\d+)?$/.test(text)) {
    const n = Number(text);
    if (Number.isInteger(n) && n >= 0 && n < 1000) for (const words of numberWords(n)) forms.add(words);
    if (Number.isInteger(n) && n >= 1000) forms.add(n.toLocaleString("en-US"));
  }
  const date = /^(\d{4})(?:-(\d{2})(?:-(\d{2}))?)?$/.exec(text);
  if (date !== null) {
    const [, year, month, day] = date;
    if (month !== undefined) {
      const m = Number(month); const name = MONTHS[m - 1];
      if (name !== undefined) {
        const short = name.slice(0, 3);
        if (day === undefined) for (const form of [`${name} ${year}`, `${short} ${year}`, `${name}, ${year}`, `${month}/${year}`, `${m}/${year}`, `${year}/${month}`]) forms.add(form);
        else {
          const d = Number(day);
          for (const form of [`${d} ${name}`, `${d} ${short}`, `${name} ${d}`, `${short} ${d}`, `${day}/${month}/${year}`, `${d}/${m}/${year}`, `${day}.${month}.${year}`, `${month}/${day}/${year}`, `${d}/${m}`, `${name} ${d}th`, `${d}th ${name}`, `${name} ${d}st`, `${name} ${d}nd`, `${name} ${d}rd`]) forms.add(form);
        }
      }
    }
  }
  return [...forms].filter((form) => form !== "");
}

const escapeRegExp = (text: string): string => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

export function holdsValue(passage: string, forms: readonly string[]): boolean {
  const haystack = passage.normalize("NFC").toLowerCase();
  return forms.some((form) => new RegExp(`(?<![\\p{L}\\p{N}])${escapeRegExp(form.normalize("NFC").toLowerCase())}(?![\\p{L}\\p{N}]|[.,]\\d)`, "u").test(haystack));
}

export function canon(text: string): string {
  const lines = text.replace(/\r\n?/g, "\n").normalize("NFC").split("\n").map((line) => line.replace(/[ \t]+$/g, ""));
  const filled = lines.filter((line) => line !== "");
  const shared = filled.length === 0 ? "" : filled.map((line) => /^[ \t]*/.exec(line)![0]).reduce((common, indent) => { let i = 0; while (i < common.length && i < indent.length && common[i] === indent[i]) i += 1; return common.slice(0, i); });
  return lines.map((line) => (line.startsWith(shared) ? line.slice(shared.length) : line)).join("\n").replace(/^\n+|\n+$/g, "");
}

const STRUCTURAL = /^[\s\\]*(?:## \[|<\/?details|<summary|Decision:|Revision request:)/i;

export function unescapeSection(text: string): string {
  return text.split("\n").map((line) => (line.startsWith("\\") && STRUCTURAL.test(line.slice(1)) ? line.slice(1) : line)).join("\n");
}

export function reviewFormat(proposal: Note, config?: Record<string, unknown>): 1 | 2 {
  if (record(proposal.attributes.cleanup)) return 1;
  const published = proposal.attributes.notion_published;
  const review = record(published) && record(published["@review"]) ? published["@review"] : undefined;
  if (review === undefined) return record(config?.notion) && config.notion.review_format === 1 ? 1 : 2;
  return review.format === 2 ? 2 : 1;
}

export const DECISIONS = ["pending", "accept", "reject", "defer", "request revision"] as const;
export type Token = (typeof DECISIONS)[number];

export interface ParsedSection {
  item_id: string;
  proposed: string | null;
  decision: Token | null;
  decision_text: string | null;
  revision_request: string | null;
  section: string;
  duplicate: boolean;
}

export const UNCONVERTIBLE = "<!-- unconvertible block -->";

export function parseReviewPage(markdown: string): Map<string, ParsedSection> {
  const lines = markdown.replace(/\r\n?/g, "\n").split("\n");
  const heads: Array<{ index: number; id: string }> = [];
  lines.forEach((line, index) => { const match = /^## \[[a-z]+ · (it-[0-9a-z]{8})\]/.exec(line); if (match !== null) heads.push({ index, id: match[1]! }); });
  const result = new Map<string, ParsedSection>();
  heads.forEach((head, position) => {
    const block = lines.slice(head.index, position + 1 < heads.length ? heads[position + 1]!.index : lines.length);
    const opened = block.findIndex((line, index) => /^<details>\s*$/.test(line.trim()) && /^<summary>\s*Proposed final wording\s*<\/summary>\s*$/i.test((block[index + 1] ?? "").trim()));
    let proposed: string | null = null;
    let after = block;
    if (opened >= 0) {
      const closed = block.findIndex((line, index) => index > opened + 1 && line.trim() === "</details>");
      if (closed > opened) {
        const rows = block.slice(opened + 2, closed);
        const filled = rows.filter((row) => row.trim() !== "");
        const shared = filled.length === 0 ? "" : filled.map((row) => /^[ \t]*/.exec(row)![0]).reduce((common, indent) => { let i = 0; while (i < common.length && i < indent.length && common[i] === indent[i]) i += 1; return common.slice(0, i); });
        const children = rows.map((row) => (row.startsWith(shared) ? row.slice(shared.length) : row)).join("\n");
        proposed = children.includes(UNCONVERTIBLE) ? null : canon(unescapeSection(children));
        after = block.slice(closed + 1);
      }
    }
    const decisionLines = after.filter((line) => /^\s*Decision:/i.test(line));
    const revisionLines = after.filter((line) => /^\s*Revision request:/i.test(line));
    const decisionLine = decisionLines.length === 1 ? decisionLines[0] : undefined;
    const text = decisionLine === undefined ? null : decisionLine.replace(/^\s*Decision:\s*/i, "").trim();
    const normalized = text === null ? null : text.replace(/\s+/g, " ").toLowerCase();
    const decision = normalized !== null && (DECISIONS as readonly string[]).includes(normalized) ? (normalized as Token) : null;
    const revision = revisionLines.length !== 1 ? null : revisionLines[0]!.replace(/^\s*Revision request:\s*/i, "").trim();
    const entry: ParsedSection = { item_id: head.id, proposed, decision: revisionLines.length > 1 ? null : decision, decision_text: text, revision_request: revision === "" ? null : revision, section: canon(block.join("\n")), duplicate: result.has(head.id) };
    if (result.has(head.id)) result.get(head.id)!.duplicate = true;
    if (!result.has(head.id)) result.set(head.id, entry);
  });
  return result;
}

export const sectionHash = (section: string): string => sha(canon(section));
export const textSha = sha;

export interface TransitionItem {
  item_id: string;
  held: boolean;
  source_excluded: boolean;
  current_base_hash: string;
  warn: boolean; flags: string[];
  passages: string[];
  labels: Labels;
  link_values?: LinkValue[];
}

export interface LinkValue { index: number; title: string; names: string[] }

const record = (value: unknown): value is Record<string, unknown> => typeof value === "object" && value !== null && !Array.isArray(value);

const base = (exists: boolean, value: unknown): string => JSON.stringify(exists ? { v: value ?? null } : { missing: true });

export function transitionItems(proposal: Note, workspace: Workspace): TransitionItem[] {
  const a = proposal.attributes;
  const links = (Array.isArray(a.links) ? a.links : []).filter(record);
  const changes = (Array.isArray(a.changes) ? a.changes : []).filter(record);
  const context = contextFor(workspace.notes, requireSuppressions(workspace.root));
  const seen = (note: Note | undefined): { note: Note | undefined; held: boolean } => {
    if (note === undefined) return { note: undefined, held: false };
    const visible = eligibleNote(note, context);
    return { note: visible ?? note, held: visible === null || visible.body !== note.body };
  };
  const sourceRestricted = typeof a.source === "string" && restrictedSources(context).has(a.source);
  const stored = (Array.isArray(a.items) ? a.items : []).filter(record);
  const withheld = proposalWithheld(proposal, workspace, context);
  const factValues = new Map<string, Set<string>>();
  for (const change of changes) if (change.kind === "update_fact") { const key = `${String(change.target)}\u0000${String(change.field)}`; factValues.set(key, (factValues.get(key) ?? new Set()).add(String(change.after))); }
  const drafts = stored.map((entry) => {
    const refs = linkRefs(entry.ref);
    const itemExcluded = entry.kind === "note" ? withheld.notes.has(String(entry.ref)) : entry.kind === "link" ? refs.some((ref) => withheld.links.has(ref)) : entry.kind === "change" ? withheld.changes.has(Number(entry.ref)) : false;
    const cleanup = CLEANUP_KINDS.includes(entry.kind as never);
    let held = false; let now: string; let warn = false; let factKey: string | undefined; let linkValues: LinkValue[] | undefined;
    if (cleanup) {
      now = cleanupItemView(proposal, entry, workspace).base;
    } else if (entry.kind === "note") {
      const note = workspace.get(String(entry.ref));
      held = seen(note).held;
      now = base(note !== undefined, bodyHash(note?.body ?? ""));
    } else if (entry.kind === "link") {
      const link = links[refs[0] ?? -1] ?? {};
      const target = typeof link.target === "string" ? workspace.get(link.target) : undefined;
      const view = seen(target);
      held = view.held;
      const field = String(link.field);
      const values = view.note !== undefined && Array.isArray(view.note.attributes[field]) ? (view.note.attributes[field] as unknown[]) : [];
      now = base(view.note !== undefined, [...values.map(String)].sort());
      let namesWithheld = false;
      const titleOf = (value: unknown): string => {
        if (typeof value !== "string") return String(value ?? "");
        const note = workspace.get(value);
        if (note === undefined) return value;
        const form = note.type === "source" || note.type === "proposal" ? note : publishableNote(note, context);
        if (titleWithheld(form)) { namesWithheld = true; return citeLabel(form); }
        return String(note.attributes.title ?? value);
      };
      const visible = target === undefined ? null : eligibleNote(target, context);
      if (visible !== null && withoutWithheldLinks(visible, context).body !== visible.body) namesWithheld = true;
      for (const value of values) titleOf(value);
      titleOf(link.target);
      linkValues = refs.map((ref) => {
        const value = links[ref]?.value;
        const note = typeof value === "string" ? workspace.get(value) : undefined;
        const title = titleOf(value);
        const aliases = note === undefined || namesWithheld ? [] : (Array.isArray(note.attributes.aliases) ? note.attributes.aliases.map(String) : []);
        return { index: ref, title, names: [...new Set([title, String(value ?? ""), ...aliases].map((name) => name.toLowerCase()))] };
      });
    } else {
      const change = changes[Number(entry.ref)] ?? {};
      const target = typeof change.target === "string" ? workspace.get(change.target) : undefined;
      const view = seen(target);
      held = view.held;
      if (change.kind === "update_fact") {
        const facts = view.note?.attributes.facts;
        const live = facts !== null && typeof facts === "object" ? (facts as Record<string, unknown>)[String(change.field)] : undefined;
        now = base(view.note !== undefined, live === undefined ? null : String(live));
        warn = change.before !== undefined;
        factKey = `${String(change.target)}\u0000${String(change.field)}`;
      } else {
        now = base(view.note !== undefined, bodyHash(target?.body ?? ""));
        warn = change.kind === "replace_line";
      }
    }
    const cleanupHeld = sourceRestricted && cleanup;
    if (cleanupHeld || itemExcluded) held = true;
    return { entry, held, now, warn, factKey, linkValues, sourceExcluded: cleanupHeld || itemExcluded };
  });
  const labels = pageLabels(drafts.filter((draft) => !draft.held).flatMap(({ entry }) => (Array.isArray(entry.passages) ? entry.passages : []).map(String)));
  return drafts.map(({ entry, held, now, warn, factKey, linkValues, sourceExcluded }) => {
    const flags = [...(Array.isArray(entry.unsure) ? entry.unsure.map(String) : [])];
    if (factKey !== undefined && (factValues.get(factKey)?.size ?? 0) > 1) flags.push(`Two values: ${[...factValues.get(factKey)!].join(" and ")}.`);
    return {
      item_id: String(entry.item_id), held, source_excluded: sourceExcluded, current_base_hash: sha(now), warn, flags,
      passages: (Array.isArray(entry.passages) ? entry.passages : []).map(String), labels, ...(linkValues === undefined ? {} : { link_values: linkValues }),
    };
  });
}

