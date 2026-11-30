// One id function for both sides of the reference brain (CC-424, decision 0118 §3): the Brain ID a Notion row carries
// (build.mjs) and the id of the note or brain.json entry that holds it (make-brain.mjs) come from here.
//
// An id is `<prefix>-<8 characters>` (spec/schema.md §1, decision 0017's alphabet), the 8 characters a hash of the seed
// key, so the same key gives the same id on every run. A key the story shares with eval/memory-0.12's world is the same
// entity there: it keeps memory-0.12's id, so that evaluation's 108 cases stay valid on the reference brain.

import { createHash } from "node:crypto";
import { memoryId } from "../memory-0.12/make-brain.mjs";

const ALPHA = "0123456789abcdefghjkmnpqrstvwxyz";

// The seed keys that name an entity of memory-0.12's world (eval/memory-0.12/world.mjs), key for key.
export const SHARED_KEYS = new Set(["area:client-work", "area:studio-ops", "org:velmor", "org:tandrel", "prj:harbor", "prj:orbit", "prj:quill"]);

/** The id of the record `prefix` the seed key names: memory-0.12's for a shared key, else a hash of the key. */
export function idFor(prefix, key) {
  if (SHARED_KEYS.has(key)) {
    const id = memoryId(key);
    if (!id.startsWith(`${prefix}-`)) throw new Error(`${key} is a ${id.split("-")[0]} in memory-0.12, not a ${prefix}`);
    return id;
  }
  const bytes = createHash("sha256").update(`reference-brain:${key}`).digest();
  let s = "";
  for (let i = 0; i < 8; i++) s += ALPHA[bytes[i] % 32];
  return `${prefix}-${s}`;
}

/** A Notion page id (UUID shape) for a seed key, used when no map of the written space is given. */
export function placeholderPage(key) {
  const h = createHash("sha256").update(`reference-brain-page:${key}`).digest("hex");
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-4${h.slice(13, 16)}-8${h.slice(17, 20)}-${h.slice(20, 32)}`;
}
