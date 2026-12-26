import { isDeepStrictEqual } from "node:util";

import { isNoText } from "./default-title.ts";
import { isRecord, type InputProblem } from "./input.ts";
import { NOT_CAPTURES } from "./intake-controls.ts";
import { compareCodePoints } from "./notes.ts";
import { formatTimestamp } from "./time.ts";
import { readPattern, WHAT_CHANGED } from "../text/words.ts";

export interface ReadyRow {
  database: "inbox" | "meetings";
  page_id: string;
  last_edited: string;
  at: string;
  default_name: boolean;
  files: boolean;
  document_asked: boolean;
  only_keep: boolean;
  changed_from: string[];
  file: string | null;
}

export interface SnapshotInputs {
  databases: string[];
  rows: ReadyRow[];
}

const READY: Record<ReadyRow["database"], ReadonlySet<unknown>> = { inbox: new Set(["Ready"]), meetings: new Set(["Ready", "Reviewed"]) };
export const FILE_LINE = new RegExp(`^${readPattern(WHAT_CHANGED.file)}: (.+)$`);

export const isReadyDatabase = (database: string): database is ReadyRow["database"] => database === "inbox" || database === "meetings";

export const isReady = (database: ReadyRow["database"], properties: Record<string, unknown>): boolean =>
  READY[database].has(properties["Brain Status"]) && !(database === "inbox" && NOT_CAPTURES.has(String(properties.Kind)));

const utc = (value: unknown): string | null => typeof value === "string" && !Number.isNaN(Date.parse(value)) ? formatTimestamp(new Date(value)) : null;
const filled = (value: unknown): boolean => typeof value === "string" && value.trim() !== "";
const strings = (value: unknown): string[] => Array.isArray(value) ? value.filter((item): item is string => typeof item === "string") : [];

export class ReadyRows {
  private readonly pages = new Map<string, { ready: boolean; row: ReadyRow }>();

  add(database: ReadyRow["database"], page: Record<string, unknown>, properties: Record<string, unknown>, title: string | null, pointer: string, held = false): InputProblem | undefined {
    if (!Object.hasOwn(properties, "Brain Status")) return undefined;
    const edited = utc(page.last_edited_time);
    if (edited === null) return { pointer: `${pointer}/last_edited_time`, message: "must be a timestamp" };
    const ready = isReady(database, properties) && !held;
    const date = database === "meetings" && isRecord(properties.Date) ? utc(properties.Date.start) : null;
    const at = date ?? utc(page.created_time);
    if (ready && at === null) return { pointer: `${pointer}/created_time`, message: "must be a timestamp" };
    const raw = isRecord(page.properties) ? page.properties.Files : undefined;
    const file = FILE_LINE.exec(String(properties["What changed"] ?? "").split("\n")[0]!.trim());
    const row: ReadyRow = {
      database,
      page_id: String(page.id),
      last_edited: edited,
      at: at ?? edited,
      default_name: isNoText(title),
      files: isRecord(raw) && Array.isArray(raw.files) && raw.files.length > 0,
      document_asked: properties["Document asked"] === true,
      only_keep: filled(properties["Only keep"]),
      changed_from: strings(properties["Changed from"]),
      file: file === null ? null : file[1]!.trim(),
    };
    const key = row.page_id.replaceAll("-", "").toLowerCase();
    const seen = this.pages.get(key);
    if (seen === undefined || seen.row.last_edited < edited) this.pages.set(key, { ready, row });
    else if (seen.row.last_edited === edited && !isDeepStrictEqual(seen, { ready, row })) return { pointer, message: `page ${row.page_id} gives two different inputs with the same last_edited_time` };
    return undefined;
  }

  ready(): ReadyRow[] {
    return [...this.pages.values()].filter((page) => page.ready).map((page) => page.row)
      .sort((a, b) => compareCodePoints(a.database, b.database) || compareCodePoints(a.page_id, b.page_id));
  }
}
