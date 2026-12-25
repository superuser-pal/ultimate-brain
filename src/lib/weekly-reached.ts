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
