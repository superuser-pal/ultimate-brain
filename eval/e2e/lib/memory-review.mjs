import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

export const REVIEW_MEMORY = { id: "mem-e2er0001", text: "Book the quarterly print run two weeks ahead", path: "memories/2025/01/mem-e2er0001.md" };
export const KEPT_MEMORY = { id: "mem-e2er0002", text: "Label the kiln shelves by glaze", path: "memories/2025/01/mem-e2er0002.md" };

const memoryFile = ({ id, text }, reviewOn) => `---\nid: ${id}\ntype: memory\ntitle: ${text}\nsummary: ${text}\nlifecycle: reviewed\nscope: general\nconfidence: verified\norigin: brain\nsources:\n  - agent:brain-query/20250110T090000Z\ncreated: 2025-01-10\nupdated: 2025-01-10\nreview_on: ${reviewOn}\n---\nLearned in a session.\n`;

export function seedReviewMemories(brain) {
  for (const memory of [REVIEW_MEMORY, KEPT_MEMORY]) {
    mkdirSync(join(brain, "memories", "2025", "01"), { recursive: true });
    writeFileSync(join(brain, memory.path), memoryFile(memory, "2025-06-01"));
  }
}

export const memoryText = (brain, memory) => { try { return readFileSync(join(brain, memory.path), "utf8"); } catch { return null; } };

export function reviewChecks(check, cli, brain) {
  seedReviewMemories(brain);
  const listed = cli(["memory", "review"]).json?.data ?? null;
  const byId = new Map((listed?.candidates ?? []).map((entry) => [entry.id, entry]));
  const review = byId.get(REVIEW_MEMORY.id);
  const kept = byId.get(KEPT_MEMORY.id);
  const retire = review ? cli(["memory", "retire", REVIEW_MEMORY.id, "--hash", review.version]).json?.data?.result : null;
  const keep = kept ? cli(["memory", "keep", KEPT_MEMORY.id, "--hash", kept.version]).json?.data?.result : null;
  const after = cli(["memory", "review"]).json?.data?.candidates?.map((entry) => entry.id) ?? null;
  const current = cli(["recall", "--search", "quarterly print run"]).json?.data?.results?.map((entry) => entry.id) ?? null;
  const historical = cli(["query", "--read", REVIEW_MEMORY.id, "--historical"]).json?.data?.notes?.[0] ?? {};
  const output = JSON.stringify(listed);
  return [
    check("brain memory review names both memories past their review date, with the reason", review?.reasons?.includes("review_date") && kept?.reasons?.includes("review_date"), listed ? `${listed.count} candidates` : "no answer"),
    check("the review shows no delivery record", !/"(loads|searches|since)"/.test(output), "checked"),
    check("retire and keep record the answers", retire === "retired" && keep === "kept", `${retire ?? "none"}, ${keep ?? "none"}`),
    check("neither is a candidate after the answers", Array.isArray(after) && !after.includes(REVIEW_MEMORY.id) && !after.includes(KEPT_MEMORY.id), JSON.stringify(after)),
    check("current recall no longer returns the retired memory", Array.isArray(current) && !current.includes(REVIEW_MEMORY.id), JSON.stringify(current)),
    check("the historical read returns it, marked retired", historical.status === "ok" && historical.historical === true && typeof historical.retired_on === "string", historical.status ?? "no answer"),
  ];
}
