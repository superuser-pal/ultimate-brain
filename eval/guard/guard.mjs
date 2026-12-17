#!/usr/bin/env node
// The guard: the one way a test script or a test session reaches Notion (CC-425, decision 0118 §2, §4).
//
//   NOTION_TOKEN=… node eval/guard/guard.mjs <GET|POST|PATCH|DELETE> <path> [--body <file.json>] [--state <folder>] [--notion-version <date>]
//
// It lets a call through only when the page, block, database or data source the call names is inside the one test
// space, and it proves that by walking the parents up to the space's root page. It refuses a search (a search
// reaches the whole workspace), a path it does not know, and a page that was moved out of the space. The root's id
// comes from <state>/space.json, a local file outside this repository (default ~/.ub-test-space), never from the
// repo. The token comes from the environment and is never printed or logged. Every call is logged with what it
// touched.

import { appendFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

export const bare = (id) => String(id ?? "").replace(/-/g, "").toLowerCase();
export const defaultState = () => join(homedir(), ".ub-test-space");

export class Refused extends Error {
  constructor(message) { super(`refused: ${message}`); this.name = "Refused"; }
}

/** The space a state folder names: `{ root }`. With `root` given, the folder is claimed for it, once. */
export function loadSpace(state = defaultState(), root = null) {
  const file = join(state, "space.json");
  const held = existsSync(file) ? JSON.parse(readFileSync(file, "utf8")) : null;
  if (root && !/^[0-9a-f]{32}$/.test(bare(root))) throw new Error("the root is not a page id");
  if (held && root && bare(held.root) !== bare(root)) throw new Error(`the state folder ${state} belongs to another space; pass another --state`);
  if (!held && !root) throw new Error(`no test space is set: ${file} is missing (the reset writes it from --root)`);
  if (!held) { mkdirSync(state, { recursive: true }); writeFileSync(file, JSON.stringify({ root: bare(root) }, null, 1) + "\n"); }
  return { root: bare(held?.root ?? root) };
}

const KINDS = { pages: "pages", blocks: "blocks", databases: "databases", data_sources: "data_sources" };
const PARENT = { page_id: "pages", block_id: "blocks", database_id: "databases", data_source_id: "data_sources" };
/**
 * A parent as `{ kind, id }`. Notion's API takes a parent with no `type` when it names one id key (`{ database_id }`,
 * `{ data_source_id }`), so the type is taken from that key; a parent with no type and no key, or two, is no parent
 * (CC-447). The parent must still be proven inside the space, as any other.
 */
const parentOf = (parent) => {
  if (!parent || typeof parent !== "object") return null;
  const type = parent.type ?? (() => { const keys = Object.keys(PARENT).filter((k) => Object.hasOwn(parent, k)); return keys.length === 1 ? keys[0] : null; })();
  const kind = PARENT[type];
  return kind ? { kind, id: bare(parent[type]) } : null;
};

export const TIMEOUT_MS = 60_000;
export const RETRIES = 6;
const RETRIED = new Set([429, 500, 502, 503, 504, 529]);
const BEFORE_CONNECTION = new Set(["ECONNREFUSED", "ENOTFOUND", "EAI_AGAIN", "ENETUNREACH", "EHOSTUNREACH", "UND_ERR_CONNECT_TIMEOUT"]);

export function repeatable(method, path, body) {
  const p = path.split("?")[0];
  if (method === "GET" || method === "DELETE") return true;
  if (method === "POST") return p.endsWith("/query") || p.endsWith("/move");
  if (method === "PATCH") return !p.endsWith("/children") && (!p.endsWith("/markdown") || body?.type === "replace_content");
  return false;
}

export const removes = (method, path, body) => (method === "DELETE" && /^\/blocks\/[^/?]+$/.test(path.split("?")[0])) || (method === "PATCH" && body?.in_trash === true && /^\/(pages|blocks)\/[^/?]+$/.test(path.split("?")[0]));
const GONE = /archived|in_trash|in the trash|trashed/i;

async function within(ms, work) {
  const control = new AbortController();
  const expired = Object.assign(new Error(`no reply in ${ms / 1000} s`), { code: "TIMEOUT" });
  let timer;
  const late = new Promise((_, reject) => { timer = setTimeout(() => { control.abort(expired); reject(expired); }, ms); });
  try { return await Promise.race([work(control.signal), late]); }
  catch (e) { throw control.signal.aborted ? expired : e; }
  finally { clearTimeout(timer); }
}

/**
 * A guarded Notion client for one space. `call(method, path, body, note, { recover })` returns the reply's JSON or
 * throws `Refused` before anything is sent. `fetchImpl` is the network, so a test passes its own.
 */
export function createGuard({ root, token, log = () => {}, fetchImpl = globalThis.fetch, base = "https://api.notion.com/v1", version = "2026-03-11", pause = 340, dry = false, timeout = TIMEOUT_MS }) {
  const ROOT = bare(root);
  if (!/^[0-9a-f]{32}$/.test(ROOT)) throw new Error("the guard needs the root page id of the test space");
  const proven = new Set([ROOT]); // ids this process has seen to be inside the space
  let calls = 0;
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

  const codeOf = (text) => { try { return JSON.parse(text)?.code ?? null; } catch { return null; } };
  const causeOf = (e) => String(e?.cause?.code ?? e?.code ?? e?.cause?.name ?? e?.name ?? "error");
  async function send(method, path, body, recover) {
    const again = repeatable(method, path, body);
    let sentBefore = false;
    for (let attempt = 0; ; attempt++) {
      if (pause) await sleep(pause);
      let res, reply, text, failure;
      try {
        ({ res, reply, text } = await within(timeout, async (signal) => {
          const r = await fetchImpl(`${base}${path}`, { method, signal, headers: { Authorization: `Bearer ${token}`, "Notion-Version": version, "Content-Type": "application/json" }, body: body ? JSON.stringify(body) : undefined });
          return r.ok ? { res: r, reply: await r.json() } : { res: r, text: await r.text() };
        }));
      } catch (e) { failure = e; }
      if (res) calls++;
      if (!failure && res.ok) return reply;
      if (!failure && sentBefore && removes(method, path, body) && [400, 404].includes(res.status) && GONE.test(text)) {
        const id = path.split("?")[0].split("/")[2];
        log(`RECOVERED ${method} ${path}: ${res.status}${codeOf(text) ? ` ${codeOf(text)}` : ""} on a retry, so the earlier try had removed it`);
        return { id, archived: true };
      }
      const said = failure ? `no reply (${causeOf(failure)})` : `${res.status}${codeOf(text) ? ` ${codeOf(text)}` : ""}`;
      const fail = () => failure ?? new Error(`${method} ${path}: ${res.status} ${text.slice(0, 600)}`);
      const transient = failure ? true : RETRIED.has(res.status);
      if (!transient || attempt >= RETRIES) {
        log(`FAILED ${method} ${path}: ${said}${attempt ? ` after ${attempt} retries` : ""}`);
        throw fail();
      }
      const reached = failure ? !BEFORE_CONNECTION.has(causeOf(failure)) : res.status !== 429;
      sentBefore ||= reached;
      const seconds = Number(res?.headers?.get?.("retry-after")) || 2 ** attempt;
      if (!again && reached && !recover) {
        log(`FAILED ${method} ${path}: ${said}, not retried: it may have reached Notion${attempt ? ` (after ${attempt} retries)` : ""}`);
        throw fail();
      }
      if (!again && reached) {
        log(`RETRY ${method} ${path}: ${said}, looking in ${seconds} s for what it may have made (retry ${attempt + 1} of ${RETRIES})`);
        await sleep(seconds * (pause ? 1000 : 0));
        const found = await recover();
        if (found) { log(`RECOVERED ${method} ${path}: it had reached Notion (${found.id ?? "found"}), not sent again`); return found; }
        continue;
      }
      log(`RETRY ${method} ${path}: ${said}, again in ${seconds} s (retry ${attempt + 1} of ${RETRIES})`);
      await sleep(seconds * (pause ? 1000 : 0));
    }
  }

  // What a call touches: the object in its path, and the parent a create or a move names.
  function targets(method, path, body) {
    const seg = path.split("?")[0].split("/").filter(Boolean);
    if (seg[0] === "search") throw new Refused("a search reaches the whole workspace");
    const kind = KINDS[seg[0]];
    if (!kind) throw new Refused(`${method} /${seg[0] ?? ""} is not a path the guard lets through`);
    const out = [];
    if (seg[1]) out.push({ kind, id: bare(seg[1]) });
    else if (method !== "POST") throw new Refused(`${method} ${path} names no page`);
    if (body?.parent) {
      const parent = parentOf(body.parent);
      if (!parent) throw new Refused("the parent is not a page, block, database or data source");
      out.push(parent);
    } else if (!seg[1]) throw new Refused("a create with no parent");
    for (const t of out) if (!/^[0-9a-f]{32}$/.test(t.id)) throw new Refused(`${t.id || "(empty)"} is not an id`);
    return out;
  }

  // Walks the parents of an object until it meets the root, or the workspace.
  async function prove({ kind, id }) {
    const chain = [];
    for (let at = { kind, id }, depth = 0; depth < 16; depth++) {
      if (proven.has(at.id)) { for (const c of chain) proven.add(c); return; }
      chain.push(at.id);
      log(`GET /${at.kind}/${at.id} (the guard walks up from ${id})`);
      let object;
      try { object = await send("GET", `/${at.kind}/${at.id}`); }
      catch (e) { throw new Refused(`${id} can't be shown to be inside the test space (${e.message.slice(0, 80)})`); }
      const up = parentOf(object.parent);
      if (!up) throw new Refused(`${id} is not inside the test space (its parents end at ${object.parent?.type ?? "nothing"})`);
      at = up;
    }
    throw new Refused(`${id} is too deep to prove`);
  }

  // A reply shows more of the space: the rows of a proven data source, the blocks of a proven page, a created page.
  function learn(reply) {
    const see = (o) => { const up = parentOf(o?.parent); if (o?.id && up && proven.has(up.id)) proven.add(bare(o.id)); };
    if (reply?.object === "list") for (const r of reply.results ?? []) see(r);
    else see(reply);
    if (reply?.object === "database" && proven.has(bare(reply.id))) for (const s of reply.data_sources ?? []) proven.add(bare(s.id));
  }

  async function call(method, path, body, note = "", { recover } = {}) {
    const write = method !== "GET" && !path.split("?")[0].endsWith("/query");
    let touched;
    try {
      touched = targets(method, path, body);
      for (const t of touched) await prove(t);
    } catch (e) {
      if (e instanceof Refused) log(`REFUSED ${method} ${path} ${e.message}`);
      throw e;
    }
    log(`${dry && write ? "DRY " : ""}${method} ${path} ${note}`.trimEnd());
    if (dry && write) return { id: `dry-${calls++}` };
    const reply = await send(method, path, body, recover);
    learn(reply);
    // A page that was just moved, or put in the trash, is proven again from its parents the next time it is named.
    if (write && touched[0].id !== ROOT && (path.split("?")[0].endsWith("/move") || body?.in_trash)) proven.delete(touched[0].id);
    return reply;
  }

  return { call, inside: (id) => proven.has(bare(id)), calls: () => calls, root: ROOT };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const arg = (name) => { const i = process.argv.indexOf(name); return i === -1 ? null : process.argv[i + 1]; };
  const [method, path] = process.argv.slice(2);
  const state = arg("--state") || defaultState();
  const version = arg("--notion-version");
  if (!/^(GET|POST|PATCH|DELETE)$/.test(method || "") || !path?.startsWith("/") || (version !== null && !/^\d{4}-\d{2}-\d{2}$/.test(version))) { console.error("usage: guard.mjs <GET|POST|PATCH|DELETE> <path> [--body <file.json>] [--state <folder>] [--notion-version <date>]"); process.exit(2); }
  if (!process.env.NOTION_TOKEN) { console.error("NOTION_TOKEN is not set"); process.exit(2); }
  try {
    const { root } = loadSpace(state);
    const guard = createGuard({ root, token: process.env.NOTION_TOKEN, log: (line) => appendFileSync(join(state, "calls.log"), `${new Date().toISOString()} ${line}\n`), ...(version ? { version } : {}) });
    const body = arg("--body") ? JSON.parse(readFileSync(arg("--body"), "utf8")) : undefined;
    console.log(JSON.stringify(await guard.call(method, path, body, "(guard.mjs)"), null, 1));
  } catch (e) {
    console.error(e.message);
    process.exit(e instanceof Refused ? 3 : 1);
  }
}
