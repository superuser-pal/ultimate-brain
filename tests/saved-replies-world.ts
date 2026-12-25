import { mkdir, mkdtemp, realpath, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { TestContext } from "node:test";

import { runCli } from "../src/cli.ts";
import type { SecureStore } from "../src/lib/secure-store.ts";
import { homeOf } from "./weekly-world.ts";

type Json = Record<string, any>;
export interface Call { tool: string; input: Json }
export interface Fake {
  tables: Record<string, { schema: Json; pages: Json[] }>;
  blocks: Record<string, Json[]>;
  calls: Call[];
  sources: Json[];
  answer: ((call: Call, whole: Json) => string | null | undefined) | null;
}

const rich = (value: string) => value === "" ? [] : [{ type: "text", text: { content: value }, plain_text: value }];
export const sourceOf = (database: string) => `5${database.slice(1)}`;
export const title = (value: string) => ({ id: "title", type: "title", title: rich(value) });
export const text = (id: string, value: string) => ({ id, type: "rich_text", rich_text: rich(value) });
export const select = (id: string, name: string | null) => ({ id, type: "select", select: name === null ? null : { id: name, name } });
export const status = (id: string, name: string | null) => ({ id, type: "status", status: name === null ? null : { id: name, name } });
export const date = (id: string, start: string | null) => ({ id, type: "date", date: start === null ? null : { start, end: null } });
export const box = (id: string, checked: boolean) => ({ id, type: "checkbox", checkbox: checked });
export const relation = (id: string, ...ids: string[]) => ({ id, type: "relation", relation: ids.map((page) => ({ id: page })), has_more: false });
export const paragraph = (value: string) => ({ object: "block", id: "b", type: "paragraph", paragraph: { rich_text: rich(value) } });
export const page = (id: string, database: string, properties: Json, created = "2026-10-01T09:00:00.000Z", edited = "2026-11-05T09:00:00.000Z") => ({
  object: "page", id, created_time: created, last_edited_time: edited, in_trash: false, archived: false, parent: { type: "data_source_id", data_source_id: sourceOf(database), database_id: database }, properties,
});
export const schema = (properties: Record<string, { id: string; type: string; held?: unknown }>) => Object.fromEntries(Object.entries(properties).map(([name, { id, type, held }]) => [name, { id, name, type, [type]: held ?? {} }]));
export const options = (...names: string[]) => ({ options: names.map((name) => ({ id: name, name })) });
export const TASK_STATUS = {
  options: ["To Do", "Doing", "Waiting On", "Done", "Won't Do"].map((name) => ({ id: name, name })),
  groups: [{ name: "To-do", option_ids: ["To Do", "Waiting On"] }, { name: "In progress", option_ids: ["Doing"] }, { name: "Complete", option_ids: ["Done", "Won't Do"] }],
};

function matches(row: Json, filter: Json | undefined): boolean {
  if (filter === undefined) return true;
  if (Array.isArray(filter.and)) return filter.and.every((part: Json) => matches(row, part));
  if (Array.isArray(filter.or)) return filter.or.some((part: Json) => matches(row, part));
  if (filter.timestamp !== undefined) return Date.parse(row[filter.timestamp]) >= Date.parse(filter[filter.timestamp].on_or_after);
  const property = row.properties[filter.property];
  const [type, condition] = Object.entries(filter).find(([key]) => key !== "property")! as [string, Json];
  const held = property?.[type];
  if (condition.equals !== undefined) return (held?.name ?? held) === condition.equals;
  if (condition.on_or_before !== undefined) return held !== null && held !== undefined && held.start.slice(0, 10) <= condition.on_or_before;
  if (condition.is_not_empty === true) return Array.isArray(held) ? held.length > 0 : held !== null && held !== undefined;
  throw new Error(`the made-up Notion has no ${JSON.stringify(filter)}`);
}

function listed(all: Json[], input: Json): Json {
  const from = input.start_cursor === undefined ? 0 : Math.max(0, all.findIndex((row) => row.id === input.start_cursor));
  const size = input.page_size ?? 100;
  const next = all[from + size]?.id ?? null;
  return { object: "list", results: all.slice(from, from + size), next_cursor: next, has_more: next !== null };
}

export function answerOf(fake: Fake, { tool, input }: Call): Json {
  const none = { object: "error", status: 404, code: "object_not_found", message: "Could not find it" };
  const tableOf = (id: string) => Object.entries(fake.tables).find(([database]) => database === id || sourceOf(database) === id);
  if (tool === "API-retrieve-a-database") return tableOf(input.database_id) === undefined ? none : { object: "database", id: input.database_id, data_sources: [{ id: sourceOf(input.database_id), name: "x" }] };
  if (tool === "API-retrieve-a-data-source") return { object: "data_source", id: input.data_source_id, properties: tableOf(input.data_source_id)![1].schema };
  if (tool === "API-query-data-source") {
    const { pages } = tableOf(input.data_source_id)![1];
    const asked: string[] | undefined = input.filter_properties;
    const rows = pages.filter((row) => matches(row, input.filter)).sort((a, b) => a.created_time.localeCompare(b.created_time));
    return listed(rows.map((row) => asked === undefined ? row : { ...row, properties: Object.fromEntries(Object.entries(row.properties as Json).filter(([, property]) => asked.includes(property.id))) }), input);
  }
  if (tool === "API-post-search") return listed(fake.sources, input);
  if (tool === "API-get-block-children") return listed(fake.blocks[input.block_id] ?? [], {});
  if (tool === "API-retrieve-a-page") return Object.values(fake.tables).flatMap(({ pages }) => pages).find((row) => row.id === input.page_id) ?? none;
  if (tool === "API-retrieve-a-block") return { object: "block", id: input.block_id, parent: { type: "page_id", page_id: "e0000000-0000-4000-8000-000000000009" } };
  throw new Error(`the made-up Notion has no ${tool}`);
}

export const noStore: SecureStore = {
  available: true,
  async prompt() { return { problem: "empty", copyLeft: null }; },
  async read() { return null; },
  async presence() { return "missing"; },
  async remove() { return { removed: false, message: "" }; },
};

export interface ScheduledRun { files: string; replies: string; env: NodeJS.ProcessEnv }
export async function scheduledRun(context: TestContext, id = "run-a1b2c3d4"): Promise<ScheduledRun> {
  const base = await realpath(await mkdtemp(join(tmpdir(), "saved replies ")));
  context.after(() => rm(base, { recursive: true, force: true }));
  const files = join(base, `ultimate-brain-${id}`, "files");
  const replies = join(files, "notion", "replies");
  await mkdir(replies, { recursive: true });
  return { files, replies, env: { PATH: process.env.PATH, UB_RUN_JOB: "weekly-review", UB_RUN_ID: id, UB_RUN_SLOT: "2026-11-09T08:00:00Z", UB_RUN_FOLDER: files, UB_RUN_REPLIES: replies } };
}

export async function cli(args: string[], env: NodeJS.ProcessEnv, root?: string, input?: string) {
  const out: string[] = [];
  const err: string[] = [];
  const code = await runCli([...args, ...(root === undefined ? [] : ["--brain", root, "--json"])], {
    io: { stdout: { write: (value) => out.push(String(value)) }, stderr: { write: (value) => err.push(String(value)) } }, env, secureStore: noStore,
    ...(root === undefined ? {} : { homeDirectory: homeOf(root) }), ...(input === undefined ? {} : { stdin: { isTTY: false, async read() { return input; } } }),
  });
  return { code, stdout: out.join(""), stderr: err.join(""), json: root === undefined ? null : JSON.parse(out.join("")) };
}

export async function agentCalls(fake: Fake, run: ScheduledRun, call: Call): Promise<string | null> {
  fake.calls.push(call);
  const whole = answerOf(fake, call);
  const given = fake.answer?.(call, whole);
  if (given === null) return null;
  const reply = given ?? JSON.stringify(whole);
  const tool_response = reply.startsWith("Error: result") ? reply : [{ type: "text", text: reply }];
  const hook = await cli(["run-due", "reply", "--into", run.replies], run.env, undefined, JSON.stringify({ hook_event_name: "PostToolUse", tool_name: `mcp__notion__${call.tool}`, tool_input: call.input, tool_response }));
  return hook.stdout + hook.stderr;
}

export async function untilWhole(fake: Fake, run: ScheduledRun, root: string, args: string[], now: string, rounds = 40) {
  for (let turn = 1; turn <= rounds; turn += 1) {
    const answer = await cli([...args, "--now", now], run.env, root);
    if (answer.code !== 0 || (answer.json.data.calls ?? []).length === 0) return { ...answer, turns: turn };
    for (const call of answer.json.data.calls as Call[]) await agentCalls(fake, run, call);
  }
  throw new Error("the command kept asking");
}
