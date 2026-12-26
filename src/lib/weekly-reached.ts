import { isRecord } from "./input.ts";
import { scanNotes } from "./notes.ts";

export const REACHED = ["nothing", "report", "published"] as const;
export type Reached = (typeof REACHED)[number];

export async function weeklyReached(root: string, started: string): Promise<Reached> {
  const { notes } = await scanNotes(root);
  const since = Date.parse(started);
  const after = (value: unknown): boolean => value !== undefined && new Date(value as string).getTime() >= since;
  const written = notes.filter((note) => note.type === "view" && note.attributes.view_kind === "weekly_review" && after(note.attributes.generated_at));
  if (written.length === 0) return "nothing";
  return written.some((note) => isRecord(note.attributes.notion_published) && after(note.attributes.last_synced)) ? "published" : "report";
}

interface WeeklyOutcome { outcome: string; reason?: string; nothing?: boolean; says?: string; reached?: Reached }

function rowExpected(config: Record<string, unknown>): boolean {
  const databases = isRecord(config.notion) && isRecord(config.notion.databases) ? config.notion.databases : {};
  return isRecord(config.settings) && config.settings.publish === "auto" && typeof databases.inbox === "string" && databases.inbox !== "";
}

export async function weeklyOutcome<T extends WeeklyOutcome>(root: string, config: Record<string, unknown>, started: string, ended: T): Promise<T | WeeklyOutcome> {
  const claimed = ended.outcome === "complete";
  if (!claimed && ended.reason !== "spending-limit" && ended.reason !== "not-published") return ended;
  const reached = await weeklyReached(root, started).catch(() => undefined);
  const known = reached === undefined ? {} : { reached };
  if (ended.reason === "spending-limit") return { ...ended, ...known };
  const says = ended.says ?? "";
  if (ended.reason === "not-published") return reached === "published" ? { outcome: "complete", nothing: false, says } : { ...ended, ...known };
  const enough = ended.nothing === true ? reached === "nothing" || reached === "published" : reached === "published";
  return enough || !rowExpected(config) ? ended : { outcome: "failed", reason: "not-published", says, ...known };
}
