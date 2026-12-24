import { mkdir, rm } from "node:fs/promises";
import { join } from "node:path";

import { ensureIgnored } from "../commands/schedule.ts";
import { BrainError } from "./errors.ts";
import { atomicWriteFile } from "./fs-safe.ts";
import { isRecord } from "./input.ts";
import { RUNS_DIR } from "./run-log.ts";
import type { Refusal } from "./secure-store.ts";
import { formatTimestamp } from "./time.ts";
import { REFUSAL_PATH, saysFor, type NotionAccess } from "./notion-access.ts";

export { NOTION_TOKEN_NAME, NOTION_API, REFUSAL_PATH, NOTION_SECRET, saysFor, notionTokenItem, testApi, tokenNamed, storeFor, readRefusal, notionAccess, notionTokenStatus, type AgentReason, type NotionAccess, type NotionTokenStatus, type RefusalRecord } from "./notion-access.ts";

export const NOTION_VERSION = "2026-03-11";
const TIMEOUT_MS = 10_000;

export async function recordRefusal(root: string, now: Date, status: number): Promise<void> {
  await ensureIgnored(root, `${RUNS_DIR}/`);
  await mkdir(join(root, RUNS_DIR), { recursive: true });
  await atomicWriteFile(root, REFUSAL_PATH, `${JSON.stringify({ refused: formatTimestamp(now), status }, null, 2)}\n`);
}

export async function clearRefusal(root: string): Promise<void> {
  await rm(join(root, REFUSAL_PATH), { force: true });
}

export interface NotionAnswer {
  status: number;
  headers: Record<string, string>;
  body: unknown;
}

export class NoAnswer extends Error {}

export async function notionRequest(base: string, token: string, method: string, path: string, body?: unknown): Promise<NotionAnswer> {
  const headers: Record<string, string> = { "Notion-Version": NOTION_VERSION, "Content-Type": "application/json" };
  if (token !== "") headers.Authorization = `Bearer ${token}`;
  let response: Response;
  try {
    response = await fetch(`${base}${path}`, { method, headers, signal: AbortSignal.timeout(TIMEOUT_MS), redirect: "error", ...(body === undefined ? {} : { body: JSON.stringify(body) }) });
  } catch (error) {
    throw new NoAnswer(error instanceof Error ? error.name : "no answer");
  }
  const text = await response.text().catch(() => "");
  let parsed: unknown = null;
  try {
    parsed = text === "" ? null : JSON.parse(text);
  } catch {
    parsed = null;
  }
  return { status: response.status, headers: Object.fromEntries(response.headers.entries()), body: parsed };
}

function unreachable(): BrainError {
  return new BrainError("NOTION_UNREACHABLE", "Notion couldn't be reached to check the token, so it wasn't saved, and a token you saved before is still the one in use. Run brain notion token set again in a moment.");
}

export async function notionCall(root: string, access: Extract<NotionAccess, { path: "program" }>, method: string, path: string, body?: unknown, now: Date = new Date()): Promise<NotionAnswer> {
  let answer: NotionAnswer;
  try {
    answer = await notionRequest(access.base, access.token, method, path, body);
  } catch (error) {
    if (error instanceof NoAnswer) throw new BrainError("NOTION_UNREACHABLE", "Notion didn't answer, so it isn't known whether the call reached it.", { method, path });
    throw error;
  }
  if (answer.status === 401) {
    await recordRefusal(root, now, 401);
    throw new BrainError("NOTION_TOKEN_REFUSED", `Notion refused the brain's token, so nothing more was sent. ${saysFor("refused")} In Notion, make a new secret for your integration, then in a terminal run brain notion token set.`);
  }
  return answer;
}

export function databaseIds(config: Record<string, unknown>): Array<{ key: string; id: string }> {
  const notion = isRecord(config.notion) ? config.notion : {};
  const databases = isRecord(notion.databases) ? notion.databases : {};
  const seen = new Set<string>();
  const out: Array<{ key: string; id: string }> = [];
  for (const [key, value] of Object.entries(databases)) {
    if (typeof value !== "string" || value.trim() === "") continue;
    const id = value.replace(/-/g, "").toLowerCase();
    if (seen.has(id)) continue;
    seen.add(id);
    out.push({ key, id: value });
  }
  return out;
}

export async function checkAgainstNotion(base: string, token: string, databases: ReadonlyArray<{ key: string; id: string }>): Promise<{ refusal: Refusal | null; read: number }> {
  const unreached: string[] = [];
  for (const { key, id } of databases) {
    let answer: NotionAnswer;
    try {
      answer = await notionRequest(base, token, "GET", `/databases/${encodeURIComponent(id)}`);
    } catch (error) {
      if (error instanceof NoAnswer) throw unreachable();
      throw error;
    }
    if (answer.status === 401) return { refusal: { reason: "refused-by-notion" }, read: 0 };
    if (answer.status === 429 || answer.status >= 500) throw unreachable();
    if (answer.status >= 300) unreached.push(key);
  }
  if (unreached.length > 0) return { refusal: { reason: "top-page-not-shared", details: { unreached } }, read: databases.length - unreached.length };
  return { refusal: null, read: databases.length };
}
