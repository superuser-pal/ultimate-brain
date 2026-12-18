import test from "node:test";
import assert from "node:assert/strict";

import { createGuard } from "../eval/guard/guard.mjs";
import { serveGuard } from "../eval/guard/serve.mjs";

const id = (n) => n.toString(16).padStart(32, "0");
const ROOT = id(1), DB = id(3), SOURCE = id(4), ROW = id(5), OTHER = id(20), OTHER_ROW = id(23);
const TOKEN = `ntn_${"Synthetic0Guard".repeat(3)}`;

function notion() {
  const objects = {
    [ROOT]: { kind: "pages", parent: { type: "workspace", workspace: true } },
    [DB]: { kind: "databases", parent: { type: "page_id", page_id: ROOT }, data_sources: [{ id: SOURCE }] },
    [SOURCE]: { kind: "data_sources", parent: { type: "database_id", database_id: DB } },
    [ROW]: { kind: "pages", parent: { type: "data_source_id", data_source_id: SOURCE } },
    [OTHER]: { kind: "pages", parent: { type: "workspace", workspace: true } },
    [OTHER_ROW]: { kind: "pages", parent: { type: "page_id", page_id: OTHER } },
  };
  const sent = [];
  const reply = (status, body) => ({ ok: status < 300, status, json: async () => body, text: async () => JSON.stringify(body), headers: new Map() });
  const fetchImpl = async (url, { method, headers, body }) => {
    const path = url.replace("https://notion.test/v1", "");
    sent.push({ method, path, authorization: headers.Authorization, body: body ? JSON.parse(body) : undefined });
    const [bare] = path.split("?");
    const [, kind, key, tail] = bare.split("/");
    const o = objects[key];
    if (!o || o.kind !== kind) return reply(404, { object: "error", status: 404, code: "object_not_found", message: "Could not find it." });
    if (tail === "query") return reply(200, { object: "list", results: [{ object: "page", id: ROW, parent: objects[ROW].parent }], has_more: false, next_cursor: null });
    return reply(200, { object: kind === "pages" ? "page" : kind.slice(0, -1), id: key, parent: o.parent, data_sources: o.data_sources });
  };
  const log = [];
  const guard = createGuard({ root: ROOT, token: TOKEN, fetchImpl, base: "https://notion.test/v1", pause: 0, log: (line) => log.push(line) });
  return { guard, sent, log, objects };
}

async function served(t, world = notion()) {
  const server = await serveGuard({ guard: world.guard });
  t.after(() => server.close());
  const call = async (method, path, body, headers = {}) => {
    const res = await fetch(`${server.base.slice(0, -"/v1".length)}${path}`, { method, headers: { "content-type": "application/json", ...headers }, body: body === undefined ? undefined : JSON.stringify(body) });
    return { status: res.status, body: await res.json() };
  };
  return { ...world, server, call };
}

test("it listens on 127.0.0.1 only, and its address is the one the CLI's test API takes", async (t) => {
  const w = await served(t);
  assert.match(w.server.base, /^http:\/\/127\.0\.0\.1:\d+\/v1$/);
});

test("a read inside the space goes through with the guard's own token, whatever the caller sends; the query string is kept", async (t) => {
  const w = await served(t);
  const read = await w.call("POST", `/v1/data_sources/${SOURCE}/query?filter_properties=title&filter_properties=abc`, { page_size: 100 }, { authorization: "Bearer someone-else" });
  assert.equal(read.status, 200);
  assert.equal(read.body.results[0].id, ROW);
  const query = w.sent.find((s) => s.path.includes("/query"));
  assert.equal(query.path, `/data_sources/${SOURCE}/query?filter_properties=title&filter_properties=abc`);
  assert.deepEqual(query.body, { page_size: 100 });
  assert.ok(w.sent.every((s) => s.authorization === `Bearer ${TOKEN}`));
  assert.deepEqual(w.server.seen.writes, 0);
});

test("a call outside the space is refused with 403 and never sent; a search too", async (t) => {
  const w = await served(t);
  const outside = await w.call("PATCH", `/v1/pages/${OTHER_ROW}`, { properties: {} });
  assert.equal(outside.status, 403);
  assert.equal(outside.body.code, "refused_by_guard");
  assert.ok(!w.sent.some((s) => s.method === "PATCH"));
  const search = await w.call("POST", "/v1/search", { query: "x" });
  assert.equal(search.status, 403);
  assert.ok(!w.sent.some((s) => s.path.startsWith("/search")));
  assert.equal(w.server.seen.refused, 2);
});

test("Notion's own refusal comes back with its status and its body", async (t) => {
  const w = notion();
  w.objects[id(30)] = { kind: "pages", parent: { type: "page_id", page_id: ROOT } };
  const s = await served(t, w);
  await s.call("GET", `/v1/pages/${id(30)}`);
  delete w.objects[id(30)];
  const gone = await s.call("GET", `/v1/pages/${id(30)}`);
  assert.equal(gone.status, 404, JSON.stringify(gone.body));
  assert.equal(gone.body.code, "object_not_found");
});

test("a write is counted, a path other than /v1/ or a body that isn't JSON is answered without a call", async (t) => {
  const w = await served(t);
  assert.equal((await w.call("PATCH", `/v1/pages/${ROW}`, { properties: {} })).status, 200);
  assert.equal(w.server.seen.writes, 1);
  const before = w.sent.length;
  assert.equal((await w.call("GET", `/v2/pages/${ROW}`)).status, 404);
  const res = await fetch(`${w.server.base}/pages/${ROW}`, { method: "PATCH", body: "{not json" });
  assert.equal(res.status, 400);
  assert.equal(w.sent.length, before);
});

test("the token is in no answer the server gives", async (t) => {
  const w = await served(t);
  const answers = [await w.call("GET", `/v1/pages/${ROW}`), await w.call("GET", `/v1/pages/${OTHER_ROW}`), await w.call("POST", "/v1/search", {})];
  for (const a of answers) assert.ok(!JSON.stringify(a.body).includes(TOKEN));
  assert.ok(!w.log.join("\n").includes(TOKEN));
});
