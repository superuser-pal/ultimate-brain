import { findCandidates, findMemories, readInFull } from "../../src/lib/answers.ts";
import { BrainError } from "../../src/lib/errors.ts";
import { queryTerms, queryTypes, stem } from "../../src/lib/query.ts";
import { estimateTokens } from "../../src/lib/recall.ts";

export const LIMIT = 10;
const READS_PER_PART = 3;
const PASSAGES_PER_NOTE = 2;
const MORE = "More was found: ask again to continue.";
const SMALLEST_CALL = estimateTokens(MORE) + 1;
const KNOWLEDGE = queryTypes(undefined);

const dateOf = (found) => found.date ?? /(\d{4}-\d{2}-\d{2})-[^/]*$/.exec(found.path ?? "")?.[1] ?? null;
const itemOf = (found, text) => ({
  id: found.id, title: found.title ?? found.cite ?? null, path: found.path, date: dateOf(found), text,
  ...(found.superseded_by === undefined ? {} : { superseded_by: found.superseded_by }),
});
export const render = (item) => [
  [item.id, item.title, item.date, item.path, item.superseded_by === undefined ? null : `superseded by ${item.superseded_by}`].filter((part) => part !== null && part !== undefined).join(" | "),
  item.text,
].join("\n");

class Budget {
  constructor(total) { this.total = total; this.calls = []; }
  get spent() { return this.total - this.used < SMALLEST_CALL; }
  get used() { return this.calls.reduce((sum, call) => sum + call.tokens, 0); }
  add(tool, items, { failed, emptyText = "Nothing found." } = {}) {
    const left = this.total - this.used;
    const kept = [];
    let cut = false;
    for (const item of items) {
      if (estimateTokens([[...kept, item].map(render).join("\n\n"), failed ?? "", MORE].join("\n\n")) <= left) kept.push(item);
      else cut = true;
    }
    const output = [kept.map(render).join("\n\n"), failed, cut ? MORE : null, kept.length === 0 && !cut && failed === undefined ? emptyText : null].filter(Boolean).join("\n\n");
    this.calls.push({ tool, items: kept, output, tokens: estimateTokens(output), cut, ...(failed === undefined ? {} : { failed }) });
    return kept;
  }
}

async function attempt(work) {
  try { return { data: (await work()).data }; } catch (error) {
    if (!(error instanceof BrainError)) throw error;
    return { failed: `Error ${error.code}: the read failed.` };
  }
}

export async function search(brain, caller, part, limit = LIMIT) {
  if (part.in === "memories") {
    const { data, failed } = await attempt(() => findMemories(brain, caller, { query: part.ask, limit, includeSuperseded: part.history === true }));
    return { failed, found: (data?.results ?? []).map((memory) => itemOf(memory, memory.text)) };
  }
  const { data, failed } = await attempt(() => findCandidates(brain, caller, { question: part.ask, types: KNOWLEDGE, limit }));
  return { failed, found: (data?.candidates ?? []).map((candidate) => itemOf(candidate, candidate.snippets.map((snippet) => snippet.text).join("\n"))) };
}

export async function read(brain, caller, ids, historical) {
  if (ids.length === 0) return { notes: [] };
  const { data, failed } = await attempt(() => readInFull(brain, caller, { ids, historical }));
  const withheld = (data?.notes ?? []).filter((note) => note.status === "withheld").map((note) => `Error withheld: ${note.id} (${note.reason}).`);
  const notes = (data?.notes ?? []).filter((note) => note.status === "ok");
  return { notes, failed: failed ?? (withheld.length > 0 ? withheld.join("\n") : undefined) };
}

read.raw = (brain, caller, ids, historical) => attempt(() => readInFull(brain, caller, { ids, historical }));

const firstUnread = (found, seen, count) => {
  const ids = found.map((item) => item.id).filter((id) => !seen.has(id)).slice(0, count);
  for (const id of ids) seen.add(id);
  return ids;
};

const replacedBy = (notes) => notes.flatMap((note) => (note.frontmatter.relations ?? []).filter((relation) => relation.type === "supersedes").map((relation) => relation.target));

export async function ordinary(brain, caller, c, tokens, { follow = false } = {}) {
  const budget = new Budget(tokens);
  const searches = [];
  for (const part of c.parts) {
    const { found, failed } = await search(brain, caller, part);
    searches.push({ part, kept: budget.add("search", found, { failed }) });
  }
  const seen = new Set();
  const replaced = new Set();
  for (const { part, kept } of searches) {
    const ids = firstUnread(kept, seen, READS_PER_PART);
    if (ids.length === 0 || budget.spent) continue;
    const { notes, failed } = await read(brain, caller, ids, part.history === true);
    const shown = new Set(budget.add("read", notes.map((note) => itemOf(note, note.body.trim())), { failed }).map((item) => item.id));
    for (const id of replacedBy(notes.filter((note) => shown.has(note.id)))) replaced.add(id);
  }
  if (follow && c.parts.some((part) => part.history === true)) {
    const { notes, failed } = await read(brain, caller, [...replaced].filter((id) => !seen.has(id)), true);
    if (notes.length > 0 || failed !== undefined) budget.add("second read", notes.map((note) => itemOf(note, note.body.trim())), { failed });
  }
  return { calls: budget.calls, tokens: budget.used };
}

const stems = (text) => new Set(queryTerms(text).map(stem));
const HEADING = /^#{1,6}\s[^\n]*$/;

function sections(body) {
  const found = [];
  let heading = null;
  for (const block of body.split(/\r?\n(?:[ \t]*\r?\n)+/)) {
    const lines = [];
    for (const line of block.trim().split(/\r?\n/)) {
      if (HEADING.test(line)) heading = line;
      else if (!/^-{3,}$/.test(line)) lines.push(line);
    }
    if (lines.join("").trim() !== "") found.push({ heading, text: lines.join("\n") });
  }
  return found;
}

export function passagesOf(note, ask, perNote = PASSAGES_PER_NOTE) {
  const asked = stems(ask);
  return sections(note.body)
    .map(({ heading, text }, at) => ({ text: heading === null ? text : `${heading}\n${text}`, at }))
    .map((passage) => ({ ...passage, hits: [...stems(passage.text)].filter((term) => asked.has(term)).length }))
    .sort((a, b) => b.hits - a.hits || a.at - b.at)
    .slice(0, perNote)
    .sort((a, b) => a.at - b.at)
    .map(({ text }) => text);
}

export async function assembled(brain, caller, c, tokens, { follow = false, perNote } = {}) {
  const budget = new Budget(tokens);
  const columns = [];
  const errors = [];
  for (const part of c.parts) {
    const { found, failed } = await search(brain, caller, part);
    const { notes, failed: unread } = await read(brain, caller, found.map((item) => item.id), part.history === true);
    errors.push(...[failed, unread].filter((text) => text !== undefined));
    if (follow && part.history === true) {
      const second = await read(brain, caller, replacedBy(notes).filter((id) => !notes.some((note) => note.id === id)), true);
      if (second.failed !== undefined) errors.push(second.failed);
      notes.unshift(...second.notes);
    }
    columns.push(notes.map((note) => passagesOf(note, part.ask, perNote).map((text) => itemOf(note, text))));
  }
  const seen = new Set();
  const items = [];
  for (let rank = 0; rank < LIMIT; rank++) {
    for (const column of columns) {
      for (const item of column[rank] ?? []) {
        const passage = `${item.id}\n${item.text}`;
        if (seen.has(passage)) continue;
        seen.add(passage);
        items.push(item);
      }
    }
  }
  budget.add("evidence", items, errors.length === 0 ? {} : { failed: [...new Set(errors)].join("\n") });
  return { calls: budget.calls, tokens: budget.used };
}

export async function operator(brain, caller, c) {
  const calls = [];
  const record = (tool, data, items, failed) => {
    const output = JSON.stringify({ ok: failed === undefined, data: data ?? null, ...(failed === undefined ? {} : { failed }) });
    calls.push({ tool, items, output, tokens: estimateTokens(output), ...(failed === undefined ? {} : { failed }) });
  };
  const seen = new Set();
  for (const part of [...(c.parts.some((each) => each.in !== "memories") ? [{ ask: c.question }] : []), ...c.parts]) {
    const raw = part.in === "memories"
      ? await attempt(() => findMemories(brain, caller, { query: part.ask, limit: LIMIT, includeSuperseded: part.history === true }))
      : await attempt(() => findCandidates(brain, caller, { question: part.ask, types: KNOWLEDGE, limit: LIMIT }));
    const { found } = await search(brain, caller, part);
    record("search", raw.data, found, raw.failed);
    const ids = firstUnread(found, seen, 5);
    if (ids.length === 0) continue;
    const full = await attempt(() => readInFull(brain, caller, { ids, historical: part.history === true }));
    const { notes, failed } = await read(brain, caller, ids, part.history === true);
    record("read", full.data, notes.map((note) => itemOf(note, note.body.trim())), failed);
  }
  return { calls, tokens: calls.reduce((sum, call) => sum + call.tokens, 0) };
}

export const ARMS = { ordinary, assembled, operator };
