import { readFile } from "node:fs/promises";
import { join } from "node:path";

import type { Brain } from "./brain.ts";
import { atomicWriteFile, ensureDirectory } from "./fs-safe.ts";
import { ID_ALPHABET } from "./ids.ts";
import { isRecord } from "./input.ts";
import { RUNS_DIR, RUNS_IGNORE } from "./run-log.ts";
import { formatDate } from "./time.ts";

export const DELIVERIES_PATH = `${RUNS_DIR}/memory-deliveries.json`;
const VERSION = 1;
const KINDS = ["loads", "searches"] as const;
const MEMORY_ID = new RegExp(`^mem-[${ID_ALPHABET}]{8}$`);
const DAY = /^\d{4}-\d{2}-\d{2}$/;

export type DeliveryKind = (typeof KINDS)[number];
interface Tally { count: number; last: string }
interface Deliveries { version: typeof VERSION; since: string; memories: Record<string, Partial<Record<DeliveryKind, Tally>>> }

export interface DeliveredItem {
  id: string;
  status?: string;
  title?: string | null;
  summary?: string | null;
  text?: string;
  body?: string;
  snippets?: readonly unknown[];
}

export async function countDeliveries({ root }: Pick<Brain, "root">, kind: DeliveryKind, items: readonly DeliveredItem[], now: Date): Promise<void> {
  const ids = new Set(items.filter(hasContent).map((item) => item.id).filter((id) => MEMORY_ID.test(id)));
  if (ids.size === 0) return;
  try {
    if (!(await runsIgnored(root))) return;
    const today = formatDate(now);
    const file = await readDeliveries(root, today);
    if (file === null) return;
    for (const id of ids) {
      const counted = file.memories[id] ?? {};
      file.memories[id] = { ...counted, [kind]: { count: (counted[kind]?.count ?? 0) + 1, last: today } };
    }
    await ensureDirectory(root, RUNS_DIR);
    await atomicWriteFile(root, DELIVERIES_PATH, `${JSON.stringify(file, null, 2)}\n`);
  } catch {
    return;
  }
}

function hasContent({ status, title, summary, text, body, snippets }: DeliveredItem): boolean {
  if (status === "withheld") return false;
  return [title, summary, text, body].some((value) => typeof value === "string" && value.trim() !== "") || (snippets?.length ?? 0) > 0;
}

async function runsIgnored(root: string): Promise<boolean> {
  return (await readFile(join(root, ".gitignore"), "utf8")).split(/\r?\n/).some((line) => line.trim() === RUNS_IGNORE);
}

async function readDeliveries(root: string, today: string): Promise<Deliveries | null> {
  const fresh: Deliveries = { version: VERSION, since: today, memories: {} };
  let text: string;
  try {
    text = await readFile(join(root, DELIVERIES_PATH), "utf8");
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return fresh;
    throw error;
  }
  let value: unknown;
  try {
    value = JSON.parse(text);
  } catch {
    return fresh;
  }
  if (isDeliveries(value)) return value;
  return isRecord(value) && typeof value.version === "number" && value.version > VERSION ? null : fresh;
}

function isDeliveries(value: unknown): value is Deliveries {
  return isRecord(value) && onlyKeys(value, ["version", "since", "memories"]) && value.version === VERSION && isDay(value.since) && isRecord(value.memories)
    && Object.entries(value.memories).every(([id, counted]) => MEMORY_ID.test(id) && isRecord(counted) && onlyKeys(counted, KINDS) && Object.values(counted).every(isTally));
}

const isTally = (value: unknown): boolean => isRecord(value) && onlyKeys(value, ["count", "last"]) && Number.isSafeInteger(value.count) && (value.count as number) > 0 && isDay(value.last);
const isDay = (value: unknown): boolean => typeof value === "string" && DAY.test(value);
const onlyKeys = (value: object, keys: readonly string[]): boolean => Object.keys(value).every((key) => keys.includes(key));

export interface DeliveryHistory { since: string; last: ReadonlyMap<string, string> }

export async function readDeliveryHistory(root: string): Promise<DeliveryHistory | null> {
  let value: unknown;
  try {
    value = JSON.parse(await readFile(join(root, DELIVERIES_PATH), "utf8"));
  } catch {
    return null;
  }
  if (!isDeliveries(value)) return null;
  const last = new Map<string, string>();
  for (const [id, counted] of Object.entries(value.memories)) {
    const days = KINDS.map((kind) => counted[kind]?.last).filter((day): day is string => day !== undefined).sort();
    if (days.length > 0) last.set(id, days.at(-1)!);
  }
  return { since: value.since, last };
}
