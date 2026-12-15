import { join } from "node:path";

import { readInFull } from "../../src/lib/answers.ts";
import { openBrain } from "../../src/lib/brain.ts";
import { scanNotes } from "../../src/lib/notes.ts";
import { queryTypes } from "../../src/lib/query.ts";

export const ANCHOR = "2026-12-01";
const SEARCHED = new Set([...queryTypes(undefined), "memory"]);
const BATCH = 20;

const textOf = (note) => [note.title, note.frontmatter.summary, ...Object.entries(note.frontmatter.facts ?? {}).map(([name, value]) => `facts.${name}: ${value}`), note.body].filter((part) => typeof part === "string").join("\n");

export async function openWorld(out, callers) {
  const brain = await openBrain({ brainFlag: join(out, "brain") });
  const { notes } = await scanNotes(brain.root);
  const searched = notes.filter((note) => SEARCHED.has(note.type));
  const folder = (caller) => ({ folder: join(out, "repos", caller) });
  const reach = new Map();
  for (const caller of callers) {
    for (const historical of [false, true]) {
      const texts = new Map();
      for (let at = 0; at < searched.length; at += BATCH) {
        const { data } = await readInFull(brain, folder(caller), { ids: searched.slice(at, at + BATCH).map((note) => note.id), historical });
        for (const note of data.notes) if (note.status === "ok") texts.set(note.id, textOf(note));
      }
      reach.set(`${caller} ${historical}`, texts);
    }
  }
  const eligible = (caller, historical = false) => reach.get(`${caller} ${historical}`);
  const raw = new Map(notes.map((note) => [note.id, note.raw]));
  const dateOf = (note) => note.attributes.date ?? /(\d{4}-\d{2}-\d{2})-[^/\\]*$/.exec(note.path)?.[1] ?? null;
  return {
    brain, folder, eligible,
    truth: (caller) => (id) => eligible(caller, true).get(id) ?? null,
    raw: (id) => raw.get(id) ?? null,
    about: (project, after) => searched.filter((note) => (note.attributes.projects ?? []).includes(project) && dateOf(note) !== null && dateOf(note) > after).map((note) => note.id),
  };
}
