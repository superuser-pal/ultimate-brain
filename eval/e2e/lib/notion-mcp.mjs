#!/usr/bin/env node
// The Notion MCP of an end-to-end session (CC-426, decision 0118 §4): a stdio MCP server that offers the tools the
// skills use, under the names of the Notion MCP server they are written for (@notionhq/notion-mcp-server, `API-…`),
// and sends every call through the guard (eval/guard/guard.mjs). A call the guard refuses is never sent; the agent gets
// the refusal as the tool's error. A search is answered inside the space only: the server lists the pages and databases
// it finds by walking down from the space's root, and never sends Notion's search, which reaches the whole workspace.
//
// Environment (set by the runner, never by the agent):
//   UB_E2E_ROOT        the test space's root page id
//   UB_E2E_TOKEN_FILE  a file holding the connection's token (outside the session's folder; never printed or logged)
//   UB_E2E_CALLS       the file every call is logged to (the guard's lines, one per call, with the tool's name)
//   UB_TEST_NOTION_API a made-up Notion on 127.0.0.1, for the tests (as reset.mjs takes it)
import { appendFileSync, existsSync, readFileSync } from "node:fs";
import { createInterface } from "node:readline";
import { fileURLToPath } from "node:url";

import { createGuard, Refused } from "../../guard/guard.mjs";

const OBJECT = { type: "object", additionalProperties: true };
const id = (name, what) => ({ [name]: { type: "string", description: `the ${what}'s id` } });

/** The tools, by the Notion MCP's names: the method, the path built from the arguments, and which arguments are the path. */
export const TOOLS = {
  "API-retrieve-a-page": { method: "GET", path: (a) => `/pages/${a.page_id}`, params: ["page_id"], props: id("page_id", "page"), description: "Retrieve a page" },
  "API-patch-page": { method: "PATCH", path: (a) => `/pages/${a.page_id}`, params: ["page_id"], props: { ...id("page_id", "page"), properties: OBJECT }, description: "Update a page's properties, or put it in the trash (in_trash)" },
  "API-post-page": { method: "POST", path: () => "/pages", params: [], props: { parent: OBJECT, properties: OBJECT, children: { type: "array" }, markdown: { type: "string" } }, description: "Create a page" },
  "API-move-page": { method: "POST", path: (a) => `/pages/${a.page_id}/move`, params: ["page_id"], props: { ...id("page_id", "page"), parent: OBJECT }, description: "Move a page" },
  "API-retrieve-a-page-property": { method: "GET", path: (a) => `/pages/${a.page_id}/properties/${a.property_id}${query(a, ["page_size", "start_cursor"])}`, params: ["page_id", "property_id", "page_size", "start_cursor"], props: { ...id("page_id", "page"), property_id: { type: "string" } }, description: "Retrieve a page property item" },
  "API-retrieve-page-markdown": { method: "GET", path: (a) => `/pages/${a.page_id}/markdown`, params: ["page_id"], props: id("page_id", "page"), description: "Retrieve a page's content as Markdown" },
  "API-update-page-markdown": { method: "PATCH", path: (a) => `/pages/${a.page_id}/markdown`, params: ["page_id"], props: { ...id("page_id", "page"), type: { type: "string" } }, description: "Update a page's content as Markdown (replace_content, update_content, insert_content)" },
  "API-retrieve-a-database": { method: "GET", path: (a) => `/databases/${a.database_id}`, params: ["database_id"], props: id("database_id", "database"), description: "Retrieve a database (its data_sources hold the id to query)" },
  "API-retrieve-a-data-source": { method: "GET", path: (a) => `/data_sources/${a.data_source_id}`, params: ["data_source_id"], props: id("data_source_id", "data source"), description: "Retrieve a data source" },
  "API-update-a-data-source": { method: "PATCH", path: (a) => `/data_sources/${a.data_source_id}`, params: ["data_source_id"], props: id("data_source_id", "data source"), description: "Update a data source" },
  "API-query-data-source": { method: "POST", path: (a) => `/data_sources/${a.data_source_id}/query${listQuery("filter_properties", a.filter_properties)}`, params: ["data_source_id", "filter_properties"], props: { ...id("data_source_id", "data source"), filter: OBJECT, sorts: { type: "array" }, filter_properties: { type: "array", items: { type: "string" }, description: "the ids of the properties to return" }, start_cursor: { type: "string" }, page_size: { type: "integer" } }, description: "Query a data source" },
  "API-list-data-source-templates": { method: "GET", path: (a) => `/data_sources/${a.data_source_id}/templates${query(a, ["page_size", "start_cursor"])}`, params: ["data_source_id", "page_size", "start_cursor"], props: id("data_source_id", "data source"), description: "List a data source's templates" },
  "API-retrieve-a-block": { method: "GET", path: (a) => `/blocks/${a.block_id}`, params: ["block_id"], props: id("block_id", "block"), description: "Retrieve a block" },
  "API-update-a-block": { method: "PATCH", path: (a) => `/blocks/${a.block_id}`, params: ["block_id"], props: id("block_id", "block"), description: "Update a block" },
  "API-delete-a-block": { method: "DELETE", path: (a) => `/blocks/${a.block_id}`, params: ["block_id"], props: id("block_id", "block"), description: "Delete a block" },
  "API-get-block-children": { method: "GET", path: (a) => `/blocks/${a.block_id}/children${query(a, ["page_size", "start_cursor"])}`, params: ["block_id", "page_size", "start_cursor"], props: { ...id("block_id", "block or page"), start_cursor: { type: "string" }, page_size: { type: "integer" } }, description: "Retrieve a block's children" },
  "API-patch-block-children": { method: "PATCH", path: (a) => `/blocks/${a.block_id}/children`, params: ["block_id"], props: { ...id("block_id", "block or page"), children: { type: "array" } }, description: "Append children to a block" },
  "API-post-search": { search: true, props: { query: { type: "string" }, filter: OBJECT }, description: "Search by title, inside the test space only (pages and databases found from its root)" },
};

function listQuery(name, values) {
  const list = Array.isArray(values) ? values : typeof values === "string" && values !== "" ? [values] : [];
  return list.length ? `?${list.map((v) => `${name}=${encodeURIComponent(String(v))}`).join("&")}` : "";
}

function query(args, names) {
  const q = names.filter((n) => args[n] !== undefined && !["page_id", "block_id", "data_source_id", "property_id"].includes(n)).map((n) => `${n}=${encodeURIComponent(args[n])}`);
  return q.length ? `?${q.join("&")}` : "";
}

/** The Notion MCP server accepts an object argument sent as a JSON string; so does this one. */
export function parsed(args) {
  const out = {};
  for (const [k, v] of Object.entries(args ?? {})) {
    if (typeof v === "string" && /^\s*[[{]/.test(v)) { try { out[k] = JSON.parse(v); continue; } catch { /* a plain string */ } }
    out[k] = v;
  }
  return out;
}

/**
 * The tool handler: `call(name, args)` → the reply's JSON, or throws (a `Refused` from the guard, or Notion's error).
 * `guard` is a guard for the space (createGuard).
 */
export function createTools(guard, { asPerson = null } = {}) {
  const titleOf = (o) => (o.title ?? o.properties?.title?.title ?? []).map((t) => t.plain_text).join("") || o.child_page?.title || o.child_database?.title || "";
  async function search(args) {
    // Walks down from the root: its pages and databases, and the pages and databases inside them, four levels deep.
    const found = [];
    const walk = async (blockId, depth) => {
      for (let cursor; ;) {
        const page = await guard.call("GET", `/blocks/${blockId}/children?page_size=100${cursor ? `&start_cursor=${cursor}` : ""}`, undefined, "search, inside the space");
        for (const b of page.results) {
          if (b.type === "child_page") found.push({ object: "page", id: b.id, title: b.child_page.title });
          else if (b.type === "child_database") found.push({ object: "database", id: b.id, title: b.child_database.title });
          if (depth < 4 && (b.type === "child_page" || (b.has_children && ["column_list", "column", "callout", "toggle", "synced_block"].includes(b.type)))) await walk(b.id, depth + 1);
        }
        if (!page.has_more) break;
        cursor = page.next_cursor;
      }
    };
    await walk(guard.root, 0);
    const words = String(args.query ?? "").toLowerCase();
    const wanted = args.filter?.value;
    const results = [];
    for (const f of found.filter((f) => !words || f.title.toLowerCase().includes(words))) {
      if (f.object === "database") {
        const db = await guard.call("GET", `/databases/${f.id}`, undefined, "search, inside the space");
        if (wanted === "page") continue;
        results.push(wanted === "data_source" ? { object: "data_source", id: db.data_sources?.[0]?.id, title: db.title, parent: { type: "database_id", database_id: db.id }, database_parent: db.parent } : db);
      } else if (wanted !== "data_source") results.push(await guard.call("GET", `/pages/${f.id}`, undefined, "search, inside the space"));
    }
    return { object: "list", results, has_more: false, next_cursor: null, note: "Searched inside the test space only, from its root page." };
  }
  async function call(name, raw) {
    const tool = TOOLS[name];
    if (!tool) throw new Error(`unknown tool ${name}`);
    const args = parsed(raw);
    if (tool.search) return search(args);
    for (const p of tool.params.filter((p) => p.endsWith("_id"))) if (!args[p]) throw new Error(`${name} needs ${p}`);
    const body = Object.fromEntries(Object.entries(args).filter(([k]) => !tool.params.includes(k)));
    const reply = await guard.call(tool.method, tool.path(args), tool.method === "GET" || tool.method === "DELETE" ? undefined : body, name);
    return name === "API-get-block-children" ? typedByPerson(reply, asPerson) : reply;
  }
  return { call };
}

const PERSON = { object: "user", id: "e2e-person", type: "person" };

export function typedByPerson(reply, file) {
  if (!file || !existsSync(file) || reply?.object !== "list" || !Array.isArray(reply.results)) return reply;
  const ids = new Set(JSON.parse(readFileSync(file, "utf8")).map((id) => String(id).replace(/-/g, "").toLowerCase()));
  const results = reply.results.map((b) => ids.has(String(b.id).replace(/-/g, "").toLowerCase()) ? { ...b, created_by: PERSON, last_edited_by: PERSON } : b);
  return { ...reply, results };
}

export function listed(tools, describe = (t) => `Notion | ${t.description} (through the test space's guard)`) {
  return Object.entries(tools).map(([name, t]) => ({ name, description: describe(t), inputSchema: { type: "object", properties: t.props, additionalProperties: true } }));
}

/** Serves MCP over stdio (newline-delimited JSON-RPC 2.0) with the given tool handler. */
export function replyLine(tool, text, reply, error = false) {
  const pages = reply?.object === "list" ? (reply.results ?? []).map((r) => r.id).filter(Boolean) : reply?.object === "page" && reply.id ? [reply.id] : [];
  return JSON.stringify({ tool, chars: text.length, pages, ...(reply?.object === "list" ? { has_more: reply.has_more === true } : {}), ...(error ? { error: true } : {}) });
}

export function serve({ tools, name = "notion", list = listed(TOOLS), input = process.stdin, output = process.stdout, replies = null }) {
  const note = (tool, text, reply, error) => { if (replies) appendFileSync(replies, `${replyLine(tool, text, reply, error)}\n`); };
  const send = (msg) => output.write(`${JSON.stringify({ jsonrpc: "2.0", ...msg })}\n`);
  const lines = createInterface({ input });
  lines.on("line", async (line) => {
    let msg;
    try { msg = JSON.parse(line); } catch { return; }
    const { id, method, params } = msg;
    if (id === undefined) return; // a notification
    if (method === "initialize") return send({ id, result: { protocolVersion: params?.protocolVersion ?? "2025-06-18", capabilities: { tools: {} }, serverInfo: { name, version: "e2e-guarded" } } });
    if (method === "ping") return send({ id, result: {} });
    if (method === "tools/list") return send({ id, result: { tools: list } });
    if (method === "tools/call") {
      try {
        const reply = await tools.call(params.name, params.arguments);
        const text = JSON.stringify(reply);
        note(params.name, text, reply);
        return send({ id, result: { content: [{ type: "text", text }] } });
      } catch (e) {
        const text = e instanceof Refused ? e.message : `error: ${e.message}`;
        note(params.name, text, null, true);
        return send({ id, result: { isError: true, content: [{ type: "text", text }] } });
      }
    }
    return send({ id, error: { code: -32601, message: `method not found: ${method}` } });
  });
  return lines;
}

export function guardFromEnv() {
  const { UB_E2E_ROOT: root, UB_E2E_TOKEN_FILE: tokenFile, UB_E2E_CALLS: callsFile, UB_TEST_NOTION_API: localApi } = process.env;
  const log = (line) => { if (callsFile) appendFileSync(callsFile, `${new Date().toISOString()} ${line}\n`); };
  const local = /^http:\/\/127\.0\.0\.1:\d+\/v1$/.test(localApi || "") ? { base: localApi, pause: 0 } : {};
  const token = tokenFile ? readFileSync(tokenFile, "utf8").trim() : "";
  return createGuard({ root, token, log, ...local });
}

if (process.argv[1] === fileURLToPath(import.meta.url)) serve({ tools: createTools(guardFromEnv(), { asPerson: process.env.UB_E2E_AS_PERSON || null }), replies: process.env.UB_E2E_REPLIES || null });
