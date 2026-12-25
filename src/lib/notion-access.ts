import { readFile } from "node:fs/promises";
import { join } from "node:path";

import { notionTokenTexts, secureStoreTexts } from "../text/access.ts";
import { BrainError } from "./errors.ts";
import { isRecord } from "./input.ts";
import { RUNS_DIR } from "./run-log.ts";
import { platformOf } from "./schedule.ts";
import { pasteGuide, secretItem, systemStore, type Presence, type SecretKind, type SecureStore, type StoreItem } from "./secure-store.ts";

export const NOTION_TOKEN_NAME = "notion-token";
export const NOTION_API = "https://api.notion.com/v1";
export const REFUSAL_PATH = `${RUNS_DIR}/notion-token.json`;
const TEST_API = /^http:\/\/127\.0\.0\.1:\d{1,5}\/v1$/;

export const NOTION_SECRET: SecretKind = {
  name: NOTION_TOKEN_NAME,
  service: "eu.ultimate-brain.notion-token",
  get label() { return secureStoreTexts().notionLabel; },
  get windowsPrompt() { return secureStoreTexts().notionPrompt; },
  get guide() { return pasteGuide(secureStoreTexts().notionPaste, secureStoreTexts().notionPrompt); },
  rules: [
    { problem: "empty", pattern: "^$" },
    { problem: "characters", pattern: "[^A-Za-z0-9_]" },
    { problem: "characters", pattern: "^[0-9a-fA-F]+$" },
    { problem: "not-notion", pattern: "^(?!(ntn_[A-Za-z0-9]{40,}|secret_[A-Za-z0-9]{43})$)" },
  ],
};

export type AgentReason = "not-set" | "no-store" | "missing" | "unreadable" | "refused";

export type NotionAccess =
  | { path: "program"; token: string; base: string }
  | { path: "agent"; reason: AgentReason; says: string };

export interface NotionTokenStatus {
  name: string | null;
  state: Presence | null;
  path: "program" | "agent";
  refused: string | null;
}

export interface RefusalRecord {
  refused: string;
  status: number;
}

export const saysFor = (reason: AgentReason): string =>
  reason === "not-set" ? "" : notionTokenTexts().through(notionTokenTexts().reasons[reason]);

export function notionTokenItem(root: string): StoreItem {
  return secretItem(root, NOTION_SECRET);
}

export function testApi(env: NodeJS.ProcessEnv): string | null {
  const value = env.UB_TEST_NOTION_API;
  if (value === undefined || value === "") return null;
  if (!TEST_API.test(value)) throw new BrainError("USAGE", "UB_TEST_NOTION_API must be http://127.0.0.1:<port>/v1");
  return value;
}

export function tokenNamed(config: Record<string, unknown>): boolean {
  return isRecord(config.notion) && config.notion.token === NOTION_TOKEN_NAME;
}

export function storeFor(env: NodeJS.ProcessEnv, store?: SecureStore): SecureStore {
  return store ?? systemStore(platformOf(env), env);
}

export async function readRefusal(root: string): Promise<RefusalRecord | null> {
  try {
    const value: unknown = JSON.parse(await readFile(join(root, REFUSAL_PATH), "utf8"));
    if (isRecord(value) && typeof value.refused === "string") return { refused: value.refused, status: typeof value.status === "number" ? value.status : 401 };
    return { refused: "", status: 401 };
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return null;
    return { refused: "", status: 401 };
  }
}

export async function notionAccess(root: string, config: Record<string, unknown>, store: SecureStore | undefined, env: NodeJS.ProcessEnv = process.env): Promise<NotionAccess> {
  const test = testApi(env);
  if (test !== null) return { path: "program", token: "", base: test };
  const agent = (reason: AgentReason): NotionAccess => ({ path: "agent", reason, says: saysFor(reason) });
  if (!tokenNamed(config)) return agent("not-set");
  const secure = storeFor(env, store);
  if (!secure.available) return agent("no-store");
  if (await readRefusal(root) !== null) return agent("refused");
  const item = notionTokenItem(root);
  if (await secure.presence(item) !== "saved") return agent("missing");
  let token: string | null;
  try {
    token = await secure.read(item);
  } catch {
    token = null;
  }
  if (token === null || token.trim() === "") return agent("unreadable");
  return { path: "program", token: token.trim(), base: NOTION_API };
}

export async function notionTokenStatus(root: string, config: Record<string, unknown>, store: SecureStore | undefined, env: NodeJS.ProcessEnv): Promise<NotionTokenStatus> {
  const test = testApi(env) !== null;
  if (!tokenNamed(config)) return { name: null, state: null, path: test ? "program" : "agent", refused: null };
  const secure = storeFor(env, store);
  const state: Presence = secure.available ? await secure.presence(notionTokenItem(root)) : "unavailable";
  const refusal = await readRefusal(root);
  const refused = refusal === null ? null : refusal.refused;
  return { name: NOTION_TOKEN_NAME, state, path: test || (state === "saved" && refusal === null) ? "program" : "agent", refused };
}
