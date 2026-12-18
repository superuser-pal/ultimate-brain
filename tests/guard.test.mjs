import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { spawnSync } from "node:child_process";
import { createGuard, loadSpace, Refused, repeatable, RETRIES, TIMEOUT_MS } from "../eval/guard/guard.mjs";

const id = (n) => n.toString(16).padStart(32, "0");
const ROOT = id(1), DATA = id(2), DB = id(3), SOURCE = id(4), ROW = id(5), CALLOUT = id(6);
const OTHER = id(20), OTHER_DB = id(21), OTHER_SOURCE = id(22), OTHER_ROW = id(23), MOVED = id(24);

function world(options = {}) {
  const objects = {
    [ROOT]: { kind: "pages", parent: { type: "workspace", workspace: true } },
    [DATA]: { kind: "pages", parent: { type: "page_id", page_id: ROOT } },
    [CALLOUT]: { kind: "blocks", parent: { type: "page_id", page_id: DATA } },
    [DB]: { kind: "databases", parent: { type: "block_id", block_id: CALLOUT }, data_sources: [{ id: SOURCE }] },
    [SOURCE]: { kind: "data_sources", parent: { type: "database_id", database_id: DB } },
    [ROW]: { kind: "pages", parent: { type: "data_source_id", data_source_id: SOURCE } },
    [OTHER]: { kind: "pages", parent: { type: "workspace", workspace: true } },
    [OTHER_DB]: { kind: "databases", parent: { type: "page_id", page_id: OTHER }, data_sources: [{ id: OTHER_SOURCE }] },
    [OTHER_SOURCE]: { kind: "data_sources", parent: { type: "database_id", database_id: OTHER_DB } },
    [OTHER_ROW]: { kind: "pages", parent: { type: "data_source_id", data_source_id: OTHER_SOURCE } },
    [MOVED]: { kind: "pages", parent: { type: "data_source_id", data_source_id: OTHER_SOURCE } },
  };
  const sent = [];
  const reply = (status, body) => ({ ok: status < 300, status, json: async () => body, text: async () => JSON.stringify(body), headers: new Map() });
  const fetchImpl = async (url, { method, body }) => {
    const path = url.replace("https://notion.test/v1", "").split("?")[0];
    sent.push(`${method} ${path.replace(/-/g, "")}`);
    const [, kind, key, tail] = path.split("/");
    if (kind === "search") return reply(200, { object: "list", results: Object.keys(objects).map((k) => ({ id: k, parent: objects[k].parent })) });
    if (method === "POST" && kind === "pages" && !key) { const made = id(100 + sent.length); objects[made] = { kind: "pages", parent: JSON.parse(body).parent }; return reply(200, { object: "page", id: made, parent: objects[made].parent }); }
    const o = objects[String(key).replace(/-/g, "")];
    if (!o || (o.kind !== kind && !(kind === "blocks" && o.kind === "pages"))) return reply(404, { message: "not found" });
    if (tail === "query") return reply(200, { object: "list", results: Object.entries(objects).filter(([, v]) => v.parent.data_source_id === key).map(([k, v]) => ({ object: "page", id: k, parent: v.parent })) });
    return reply(200, { object: kind === "pages" ? "page" : kind === "databases" ? "database" : kind.slice(0, -1), id: key, parent: o.parent, data_sources: o.data_sources });
  };
  const log = [];
  const guard = createGuard({ root: ROOT, token: "t", fetchImpl, base: "https://notion.test/v1", pause: 0, log: (l) => log.push(l), ...options });
  return { guard, sent, log, writes: () => sent.filter((s) => !s.startsWith("GET") && !s.endsWith("/query")) };
}
const refused = (p) => assert.rejects(p, (e) => e instanceof Refused);

test("a read and a write inside the space are allowed", async () => {
  const w = world();
  assert.equal((await w.guard.call("GET", `/pages/${ROW}`)).id, ROW);
  await w.guard.call("PATCH", `/pages/${ROW}`, { properties: {} });
  assert.deepEqual(w.writes(), [`PATCH /pages/${ROW}`]);
});

test("a dashed id is the same page", async () => {
  const w = world();
  const dashed = `${ROW.slice(0, 8)}-${ROW.slice(8, 12)}-${ROW.slice(12, 16)}-${ROW.slice(16, 20)}-${ROW.slice(20)}`;
  await w.guard.call("PATCH", `/pages/${dashed}`, { in_trash: true });
  assert.equal(w.writes().length, 1);
});

test("a read outside the space is refused, and the page's content is never fetched", async () => {
  const w = world();
  await refused(w.guard.call("GET", `/pages/${OTHER_ROW}/markdown`));
  assert.ok(!w.sent.includes(`GET /pages/${OTHER_ROW}/markdown`));
  await refused(w.guard.call("POST", `/data_sources/${OTHER_SOURCE}/query`, {}));
  assert.ok(!w.sent.some((s) => s.endsWith("/query")));
});

test("a write outside the space is refused before it is sent", async () => {
  const w = world();
  await refused(w.guard.call("PATCH", `/pages/${OTHER_ROW}`, { in_trash: true }));
  await refused(w.guard.call("PATCH", `/pages/${OTHER}`, { properties: {} }));
  await refused(w.guard.call("DELETE", `/blocks/${OTHER}`));
  assert.deepEqual(w.writes(), []);
  assert.ok(w.log.some((l) => l.startsWith("REFUSED PATCH")));
});

test("a search is refused, and so is a path the guard does not know", async () => {
  const w = world();
  await refused(w.guard.call("POST", "/search", { query: "" }));
  await refused(w.guard.call("GET", "/users"));
  await refused(w.guard.call("POST", "/comments", { parent: { page_id: ROW } }));
  assert.deepEqual(w.sent, []);
});

test("a page moved out of the space is refused", async () => {
  const w = world();
  await refused(w.guard.call("PATCH", `/pages/${MOVED}`, { properties: {} }));
  assert.deepEqual(w.writes(), []);
});

test("a create is allowed under the space and refused outside it, or with no parent", async () => {
  const w = world();
  const made = await w.guard.call("POST", "/pages", { parent: { type: "data_source_id", data_source_id: SOURCE }, properties: {} });
  await w.guard.call("PATCH", `/pages/${made.id}`, { properties: {} });
  await refused(w.guard.call("POST", "/pages", { parent: { type: "data_source_id", data_source_id: OTHER_SOURCE }, properties: {} }));
  await refused(w.guard.call("POST", "/pages", { parent: { type: "workspace", workspace: true }, properties: {} }));
  await refused(w.guard.call("POST", "/pages", { properties: {} }));
  assert.equal(w.writes().length, 2);
});

test("a create whose parent names its id key with no type is taken as that type, and still proven (CC-447)", async () => {
  const w = world();
  await w.guard.call("POST", "/pages", { parent: { data_source_id: SOURCE }, properties: {} });
  await w.guard.call("POST", "/pages", { parent: { database_id: DB }, properties: {} });
  await w.guard.call("POST", "/pages", { parent: { page_id: DATA }, properties: {} });
  assert.equal(w.writes().length, 3);
  await refused(w.guard.call("POST", "/pages", { parent: { data_source_id: OTHER_SOURCE }, properties: {} }));
  await refused(w.guard.call("POST", "/pages", { parent: { database_id: OTHER_DB }, properties: {} }));
  await refused(w.guard.call("POST", "/pages", { parent: { database_id: DB, page_id: DATA }, properties: {} }), "two keys and no type name no parent");
  await refused(w.guard.call("POST", "/pages", { parent: { workspace: true }, properties: {} }));
  await refused(w.guard.call("POST", "/pages", { parent: {}, properties: {} }));
  assert.equal(w.writes().length, 3, "nothing refused was sent");
});

test("a move to a parent outside the space is refused", async () => {
  const w = world();
  await refused(w.guard.call("POST", `/pages/${ROW}/move`, { parent: { type: "page_id", page_id: OTHER } }));
  assert.deepEqual(w.writes(), []);
});

test("the rows of a query are known without a walk each", async () => {
  const w = world();
  await w.guard.call("POST", `/data_sources/${SOURCE}/query`, {});
  const before = w.sent.length;
  await w.guard.call("PATCH", `/pages/${ROW}`, { properties: {} });
  assert.equal(w.sent.length, before + 1);
});

test("a dry run sends the reads and no write", async () => {
  const w = world({ dry: true });
  assert.match((await w.guard.call("PATCH", `/pages/${ROW}`, { in_trash: true })).id, /^dry-/);
  await w.guard.call("POST", "/pages", { parent: { type: "data_source_id", data_source_id: SOURCE }, properties: {} });
  await w.guard.call("POST", `/data_sources/${SOURCE}/query`, {});
  assert.deepEqual(w.writes(), []);
  assert.ok(w.sent.includes(`POST /data_sources/${SOURCE}/query`));
  assert.ok(w.log.some((l) => l.startsWith("DRY PATCH")));
});

test("a page the guard moved or trashed is proven again", async () => {
  const w = world();
  await w.guard.call("PATCH", `/pages/${ROW}`, { in_trash: true });
  assert.equal(w.guard.inside(ROW), false);
  await w.guard.call("GET", `/pages/${ROW}`);
  assert.equal(w.guard.inside(ROW), true);
});

test("the space's id is kept in a local file, and a state folder belongs to one space", () => {
  const state = mkdtempSync(join(tmpdir(), "ub-guard-"));
  assert.throws(() => loadSpace(state), /no test space is set/);
  assert.equal(loadSpace(state, ROOT).root, ROOT);
  assert.equal(JSON.parse(readFileSync(join(state, "space.json"), "utf8")).root, ROOT);
  assert.equal(loadSpace(state).root, ROOT);
  assert.throws(() => loadSpace(state, OTHER), /belongs to another space/);
  assert.throws(() => loadSpace(mkdtempSync(join(tmpdir(), "ub-guard-")), "not-an-id"), /not a page id/);
});

test("a retried call and a failed call are written to the log, by status and code only", async () => {
  const log = [];
  const replies = [];
  const CODE = { 400: "validation_error", 429: "rate_limited", 503: "service_unavailable", 504: "gateway_timeout" };
  const flaky = createGuard({ root: ROOT, token: "secret-token", base: "https://notion.test/v1", pause: 0, log: (l) => log.push(l), fetchImpl: async () => {
    const next = replies.shift();
    if (next === "network") throw Object.assign(new TypeError("fetch failed"), { cause: { code: "ECONNRESET" } });
    if (next) return { ok: false, status: next, text: async () => JSON.stringify({ object: "error", status: next, code: CODE[next], message: "page text is never logged" }), headers: new Map(next === 429 ? [["retry-after", "3"]] : []) };
    return { ok: true, status: 200, json: async () => ({ object: "page", id: ROW, parent: { type: "data_source_id", data_source_id: SOURCE } }) };
  } });
  log.length = 0;
  replies.push(429, 504);
  assert.equal((await flaky.call("GET", `/blocks/${ROOT}/children`)).id, ROW);
  assert.deepEqual(log.filter((l) => /^(RETRY|FAILED)/.test(l)), [
    `RETRY GET /blocks/${ROOT}/children: 429 rate_limited, again in 3 s (retry 1 of 6)`,
    `RETRY GET /blocks/${ROOT}/children: 504 gateway_timeout, again in 2 s (retry 2 of 6)`,
  ]);
  log.length = 0;
  replies.push(429, 429, 429, 429, 429, 429, 429);
  await assert.rejects(flaky.call("GET", `/blocks/${ROOT}/children`), /429/);
  assert.equal(log.filter((l) => l.startsWith("RETRY")).length, 6);
  assert.equal(log.at(-1), `FAILED GET /blocks/${ROOT}/children: 429 rate_limited after 6 retries`);
  log.length = 0;
  replies.push(400);
  await assert.rejects(flaky.call("GET", `/blocks/${ROOT}/children`), /400/);
  assert.deepEqual(log.filter((l) => /^(RETRY|FAILED)/.test(l)), [`FAILED GET /blocks/${ROOT}/children: 400 validation_error`]);
  log.length = 0;
  replies.push("network");
  await assert.rejects(flaky.call("POST", "/pages", { parent: { type: "page_id", page_id: ROOT } }), /fetch failed/);
  assert.deepEqual(log.filter((l) => /^(RETRY|FAILED)/.test(l)), ["FAILED POST /pages: no reply (ECONNRESET), not retried: it may have reached Notion"]);
  assert.ok(!log.join("\n").includes("secret-token") && !log.join("\n").includes("page text"), "no token and no reply text in the log");
});

const PAGE = { object: "page", id: ROW, parent: { type: "data_source_id", data_source_id: SOURCE } };
function scripted(steps, options = {}) {
  const sent = [], log = [];
  const fetchImpl = (url, { method, signal }) => {
    sent.push(`${method} ${url.replace("https://notion.test/v1", "")}`);
    const step = steps.shift();
    if (step === "hang") return new Promise((_, reject) => signal?.addEventListener("abort", () => reject(signal.reason)));
    if (step === "network") return Promise.reject(Object.assign(new TypeError("fetch failed"), { cause: { code: "ECONNRESET" } }));
    if (step === "headers") return Promise.reject(Object.assign(new TypeError("fetch failed"), { cause: { name: "HeadersTimeoutError", code: "UND_ERR_HEADERS_TIMEOUT" } }));
    if (step === "refused") return Promise.reject(Object.assign(new TypeError("fetch failed"), { cause: { code: "ECONNREFUSED" } }));
    if (step?.status) return Promise.resolve({ ok: false, status: step.status, text: async () => JSON.stringify({ object: "error", status: step.status, code: step.code, message: step.message }), headers: new Map() });
    if (typeof step === "number") return Promise.resolve({ ok: false, status: step, text: async () => JSON.stringify({ object: "error", status: step, code: "service_unavailable" }), headers: new Map() });
    return Promise.resolve({ ok: true, status: 200, json: async () => ({ ...PAGE, id: id(500 + sent.length) }) });
  };
  const guard = createGuard({ root: ROOT, token: "t", base: "https://notion.test/v1", pause: 0, timeout: 50, log: (l) => log.push(l), fetchImpl, ...options });
  return { guard, sent, log, marked: () => log.filter((l) => /^(RETRY|FAILED|RECOVERED)/.test(l)) };
}
const create = { parent: { type: "page_id", page_id: ROOT }, properties: {} };

test("a call that hangs past the timeout is sent again, once, and its reply returned (CC-470)", { timeout: 10_000 }, async () => {
  assert.ok(TIMEOUT_MS <= 60_000, "well under undici's 300 s");
  const w = scripted(["hang"]);
  const reply = await w.guard.call("GET", `/blocks/${ROOT}/children`);
  assert.equal(reply.id, id(502));
  assert.equal(w.sent.length, 2);
  assert.deepEqual(w.marked(), [`RETRY GET /blocks/${ROOT}/children: no reply (TIMEOUT), again in 1 s (retry 1 of 6)`]);
});

test("a network error, then a reply: one retry, and the reply (CC-470)", { timeout: 10_000 }, async () => {
  for (const step of ["network", "headers"]) {
    const w = scripted([step]);
    assert.equal((await w.guard.call("PATCH", `/pages/${ROOT}`, { properties: {} })).id, id(502));
    assert.equal(w.sent.length, 2);
    assert.deepEqual(w.marked(), [`RETRY PATCH /pages/${ROOT}: no reply (${step === "network" ? "ECONNRESET" : "UND_ERR_HEADERS_TIMEOUT"}), again in 1 s (retry 1 of 6)`]);
  }
  const w = scripted([500, 503]);
  assert.equal((await w.guard.call("GET", `/pages/${ROOT}`)).id, id(503));
  assert.equal(w.marked().length, 2);
});

test("a 503 that never stops ends in FAILED after six retries (CC-470)", { timeout: 10_000 }, async () => {
  const w = scripted(Array(20).fill(503));
  await assert.rejects(w.guard.call("GET", `/pages/${ROOT}`), /503/);
  assert.equal(w.sent.length, RETRIES + 1);
  assert.equal(w.marked().filter((l) => l.startsWith("RETRY")).length, RETRIES);
  assert.equal(w.marked().at(-1), `FAILED GET /pages/${ROOT}: 503 service_unavailable after 6 retries`);
});

test("a create that may have reached Notion is never sent twice (CC-470)", { timeout: 10_000 }, async () => {
  for (const step of ["hang", "network", 500, 502, 503, 504, 529]) {
    const w = scripted([step]);
    await assert.rejects(w.guard.call("POST", "/pages", create));
    assert.deepEqual(w.sent, ["POST /pages"], `${step}: sent once, with no way to look for what it made`);
    assert.match(w.marked().at(-1), /^FAILED POST \/pages: .*not retried: it may have reached Notion$/);
  }
  const found = { ...PAGE, id: id(77) };
  const looked = [];
  const w = scripted(["hang"]);
  assert.equal((await w.guard.call("POST", "/pages", create, "", { recover: async () => { looked.push(1); return found; } })).id, id(77));
  assert.deepEqual(w.sent, ["POST /pages"], "what it made is the reply; it is not sent again");
  assert.equal(looked.length, 1);
  assert.match(w.marked().at(-1), new RegExp(`^RECOVERED POST /pages: it had reached Notion \\(${id(77)}\\)`));
  const v = scripted([504]);
  assert.equal((await v.guard.call("POST", "/pages", create, "", { recover: async () => null })).id, id(502));
  assert.deepEqual(v.sent, ["POST /pages", "POST /pages"], "nothing made: sent again");
  for (const step of ["refused", 429]) {
    const u = scripted([step]);
    assert.equal((await u.guard.call("POST", "/pages", create)).id, id(502));
    assert.equal(u.sent.length, 2, `${step}: Notion never took it, so it is sent again`);
  }
  assert.equal(repeatable("PATCH", `/blocks/${ROOT}/children`, {}), false);
  assert.equal(repeatable("PATCH", `/pages/${ROOT}/markdown`, { type: "insert_content" }), false);
  assert.equal(repeatable("PATCH", `/pages/${ROOT}/markdown`, { type: "replace_content" }), true);
  assert.equal(repeatable("POST", `/data_sources/${SOURCE}/query`, {}), true);
  assert.equal(repeatable("DELETE", `/blocks/${ROOT}`), true);
});

test("a removal retried after it reached Notion takes an archived reply as done; nothing else does (CC-470 review)", { timeout: 10_000 }, async () => {
  const archived = { status: 400, code: "validation_error", message: "Can't edit block that is archived. You must unarchive the block before editing." };
  const trashed = { status: 404, code: "object_not_found", message: "Could not find page. It may be in the trash." };
  const w = scripted(["network", archived]);
  assert.deepEqual(await w.guard.call("DELETE", `/blocks/${ROOT}`), { id: ROOT, archived: true });
  assert.equal(w.sent.length, 2);
  assert.match(w.marked().at(-1), new RegExp(`^RECOVERED DELETE /blocks/${ROOT}: 400 validation_error on a retry`));
  const t = scripted([504, trashed]);
  assert.equal((await t.guard.call("PATCH", `/pages/${ROOT}`, { in_trash: true })).archived, true);
  for (const [steps, method, body, why] of [
    [[archived], "DELETE", undefined, "on the first try an archived block is an error"],
    [["refused", archived], "DELETE", undefined, "a try that never reached Notion removed nothing"],
    [["network", { ...archived, message: "body failed validation" }], "DELETE", undefined, "another 400 stays an error"],
    [["network", archived], "PATCH", { properties: {} }, "only a removal"],
  ]) {
    const v = scripted(steps);
    await assert.rejects(v.guard.call(method, method === "DELETE" ? `/blocks/${ROOT}` : `/pages/${ROOT}`, body), /400/, why);
    assert.match(v.marked().at(-1), /^FAILED /, why);
  }
});

test("the guard sends the API version it is given, and its command refuses one that isn't a date", async () => {
  const headers = [];
  const guard = createGuard({ root: ROOT, token: "t", base: "https://notion.test/v1", pause: 0, version: "2025-09-03", fetchImpl: async (url, init) => { headers.push(init.headers["Notion-Version"]); return { ok: true, status: 200, json: async () => ({ object: "page", id: ROOT, parent: { type: "workspace", workspace: true } }), headers: new Map() }; } });
  await guard.call("GET", `/pages/${ROOT}`);
  assert.deepEqual([...new Set(headers)], ["2025-09-03"]);
  const cli = join(import.meta.dirname, "..", "eval", "guard", "guard.mjs");
  const r = spawnSync(process.execPath, [cli, "GET", `/pages/${ROOT}`, "--notion-version", "latest"], { encoding: "utf8", env: { ...process.env, NOTION_TOKEN: "" } });
  assert.equal(r.status, 2);
  assert.match(r.stderr, /--notion-version <date>/);
});

test("a path with dot segments, encoded dots or slashes, an empty segment or a segment too many is refused and never sent", async () => {
  for (const path of [`/pages/${ROW}/../../users`, `/pages/${ROW}/%2e%2e/%2e%2e/users`, `/pages/${ROW}/%2E%2E/search`, "/../../search", `/pages/${ROW}/./x`, `/pages//${ROW}`, `/pages/${ROW}%2fx`, `/pages/${ROW}/markdown/extra`, `/blocks/${ROW}/markdown`]) {
    const w = world();
    await refused(w.guard.call("GET", path));
    assert.deepEqual(w.sent, [], path);
  }
  const w = world();
  assert.equal((await w.guard.call("GET", `/pages/${ROW}`)).id, ROW);
});
