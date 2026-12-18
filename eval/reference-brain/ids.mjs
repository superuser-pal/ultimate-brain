import { createHash } from "node:crypto";
import { memoryId } from "../memory-0.12/make-brain.mjs";

const ALPHA = "0123456789abcdefghjkmnpqrstvwxyz";

export const SHARED_KEYS = new Set([
  "area:client-work", "area:studio-ops", "org:velmor", "org:tandrel", "prj:harbor", "prj:orbit", "prj:quill",
  "src:harbor-kickoff", "src:harbor-infra-review", "src:orbit-kickoff", "src:orbit-scope-call", "src:quill-email-review", "src:quill-start", "src:studio-weekly",
  "vw:harbor-support-old", "vw:harbor-pricing-overview",
]);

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

export function dayOffset(key) {
  return -(3 + (parseInt(createHash("sha256").update(key, "utf8").digest("hex").slice(0, 4), 16) % 57));
}

export function placeholderPage(key) {
  const h = createHash("sha256").update(`reference-brain-page:${key}`).digest("hex");
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-4${h.slice(13, 16)}-8${h.slice(17, 20)}-${h.slice(20, 32)}`;
}

export function pageUrls(body, page) {
  return body.replace(/\{\{page:([^}]+)\}\}/g, (_, key) => `https://www.notion.so/${page(key).replaceAll("-", "")}`);
}
