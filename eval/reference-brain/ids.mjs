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
// The last two lines are the inputs and reports of that world that have a row of their own: an Inbox row, a Documents row.
export const SHARED_KEYS = new Set([
  "area:client-work", "area:studio-ops", "org:velmor", "org:tandrel", "prj:harbor", "prj:orbit", "prj:quill",
  "src:harbor-kickoff", "src:harbor-infra-review", "src:orbit-kickoff", "src:orbit-scope-call", "src:quill-email-review", "src:quill-start", "src:studio-weekly",
  "vw:harbor-support-old", "vw:harbor-pricing-overview",
]);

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

/** The day, as an offset from the anchor, of a row that has no date of its own: 3 to 59 days back, from its key. */
export function dayOffset(key) {
  return -(3 + (parseInt(createHash("sha256").update(key, "utf8").digest("hex").slice(0, 4), 16) % 57));
}

/** A Notion page id (UUID shape) for a seed key, used when no map of the written space is given. */
export function placeholderPage(key) {
  const h = createHash("sha256").update(`reference-brain-page:${key}`).digest("hex");
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-4${h.slice(13, 16)}-8${h.slice(17, 20)}-${h.slice(20, 32)}`;
}

/**
 * A page body names another row's page as `{{page:<seed key>}}`: its Notion address, which only the written space
 * knows. `page` maps a key to its page id; the address is the one `sync render` writes for a published note (cli.md
 * §5.14.4): `https://www.notion.so/<page id without dashes>`.
 */
export function pageUrls(body, page) {
  return body.replace(/\{\{page:([^}]+)\}\}/g, (_, key) => `https://www.notion.so/${page(key).replaceAll("-", "")}`);
}
