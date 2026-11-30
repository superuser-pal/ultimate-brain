// The reset, run as a script against a made-up Notion on this machine (CC-425): no network, on macOS and Windows.
import test from "node:test";
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { spawn } from "node:child_process";
import { mkdtempSync, readFileSync, existsSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { DATABASES } from "../eval/reference-brain/schema.mjs";

const ROOT_DIR = join(dirname(fileURLToPath(import.meta.url)), "..");
const id = (n) => n.toString(16).padStart(32, "0");
const SPACE = id(1), DATA = id(2);

// A space with the twelve databases, empty, and a counter of every write it is sent.
function fakeNotion() {
  const names = Object.keys(DATABASES);
  const dbs = Object.fromEntries(names.map((name, i) => [id(100 + i), { name, source: id(200 + i) }]));
  const sources = Object.fromEntries(Object.entries(dbs).map(([db, v]) => [v.source, db]));
  const pages = new Map(); // id → { parent, in_trash, properties, edited }
  const blocks = { [SPACE]: [{ id: DATA, type: "child_page", child_page: { title: "Brain Data" }, parent: { type: "page_id", page_id: SPACE } }], [DATA]: Object.keys(dbs).map((db) => ({ id: db, type: "child_database", parent: { type: "page_id", page_id: DATA } })) };
  const writes = [];
  let n = 1000, clock = 0;
  const page = (k) => ({ object: "page", id: k, parent: pages.get(k).parent, in_trash: pages.get(k).in_trash, properties: pages.get(k).properties, last_edited_time: pages.get(k).edited });
  const server = createServer((req, res) => {
    let raw = "";
    req.on("data", (d) => { raw += d; }).on("end", () => {
      const body = raw ? JSON.parse(raw) : {};
      const [, , kind, key, tail] = req.url.split("?")[0].split("/");
      const send = (status, value) => { res.writeHead(status, { "content-type": "application/json" }); res.end(JSON.stringify(value)); };
      if (req.method !== "GET" && tail !== "query") writes.push(`${req.method} /${kind}${key ? "/…" : ""}${tail ? `/${tail}` : ""}`);
      if (kind === "pages" && req.method === "POST") {
        const made = id(n++);
        pages.set(made, { parent: body.parent, in_trash: false, properties: body.properties, edited: `t${clock++}` });
        if (body.parent.page_id) (blocks[body.parent.page_id] ||= []).push({ id: made, type: "child_page", child_page: { title: body.properties.title.title[0].text.content }, parent: body.parent });
        return send(200, page(made));
      }
      if (kind === "pages" && key === SPACE) return send(200, { object: "page", id: SPACE, parent: { type: "workspace", workspace: true }, properties: { title: { title: [{ plain_text: "A test space" }] } } });
      if (kind === "pages" && pages.has(key)) {
        if (req.method === "PATCH") { const p = pages.get(key); if (body.in_trash) p.in_trash = true; if (body.properties) Object.assign(p.properties, body.properties); p.edited = `t${clock++}`; }
        return send(200, page(key));
      }
      if (kind === "blocks" && tail === "children") return send(200, { object: "list", results: blocks[key] || [], has_more: false });
      if (kind === "databases" && dbs[key]) return send(200, { object: "database", id: key, title: [{ plain_text: dbs[key].name }], data_sources: [{ id: dbs[key].source }], parent: { type: "page_id", page_id: DATA } });
      if (kind === "data_sources" && tail === "query" && sources[key]) return send(200, { object: "list", has_more: false, results: [...pages.keys()].filter((k) => pages.get(k).parent.data_source_id === key && !pages.get(k).in_trash).map(page) });
      send(404, { message: `no ${req.method} ${req.url}` });
    });
  });
  return { server, writes, pages, sources: Object.fromEntries(Object.entries(dbs).map(([, v]) => [v.name, v.source])) };
}

const run = (port, state, ...args) => new Promise((done) => {
  const child = spawn(process.execPath, [join(ROOT_DIR, "eval/reference-brain/reset.mjs"), "--state", state, "--anchor", "2026-12-01", "--zone", "UTC", ...args], { env: { ...process.env, NOTION_TOKEN: "made-up", UB_TEST_NOTION_API: `http://127.0.0.1:${port}/v1` } });
  let out = "";
  child.stdout.on("data", (d) => { out += d; }); child.stderr.on("data", (d) => { out += d; });
  child.on("close", (code) => done({ code, out }));
});

test("the reset seeds an empty space, leaves a seeded one alone, and sets back what was changed", async () => {
  const notion = fakeNotion();
  await new Promise((r) => notion.server.listen(0, "127.0.0.1", r));
  const port = notion.server.address().port;
  const state = mkdtempSync(join(tmpdir(), "ub-reset-"));
  try {
    const dry = await run(port, state, "--root", SPACE, "--dry-run");
    assert.equal(dry.code, 0, dry.out);
    assert.deepEqual(notion.writes, [], "a dry run sends no write");
    assert.ok(!existsSync(join(state, "map.json")), "a dry run keeps no map");

    const first = await run(port, state);
    assert.equal(first.code, 0, first.out);
    const total = Number(first.out.match(/(\d+) rows in the seed/)[1]);
    assert.match(first.out, new RegExp(`created ${total} · updated 0 · unchanged 0 · trashed 0`));
    assert.match(first.out, /Scratch: created/);
    assert.equal([...notion.pages.values()].filter((p) => p.parent.data_source_id).length, total);
    const map = JSON.parse(readFileSync(join(state, "map.json"), "utf8"));
    assert.equal(Object.keys(map).filter((k) => k !== "__root").length, total);
    assert.ok(!readFileSync(join(state, "calls.log"), "utf8").includes("made-up"), "the token is not in the log");

    notion.writes.length = 0;
    const second = await run(port, state);
    assert.match(second.out, new RegExp(`created 0 · updated 0 · unchanged ${total} · trashed 0`), second.out);
    assert.deepEqual(notion.writes, [], "a reset of a seeded space writes nothing");

    // By hand: one row added, one row changed.
    const post = (path, method, body) => fetch(`http://127.0.0.1:${port}/v1${path}`, { method, body: JSON.stringify(body) });
    await post("/pages", "POST", { parent: { type: "data_source_id", data_source_id: notion.sources.Inbox }, properties: { Name: { title: [{ text: { content: "Added by hand" } }] } } });
    const task = Object.values(map).find((v) => v.database === "Tasks").page;
    await post(`/pages/${task}`, "PATCH", { properties: { Name: { title: [{ text: { content: "Renamed by hand" } }] } } });
    const check = await run(port, state, "--check");
    assert.equal(check.code, 1, check.out);
    assert.match(check.out, /1 rows are not in the seed/);
    notion.writes.length = 0;
    const third = await run(port, state);
    assert.match(third.out, new RegExp(`created 0 · updated 1 · unchanged ${total - 1} · trashed 1`), third.out);
    assert.notEqual(notion.pages.get(task).properties.Name.title[0].text.content, "Renamed by hand");
    // The made-up Notion gives properties back as they were sent, so only the check's row counts are read here.
    assert.doesNotMatch((await run(port, state, "--check")).out, /not in the seed|rows, the seed has/);

    // A state folder belongs to one space.
    const other = await run(port, state, "--root", id(9));
    assert.equal(other.code, 2);
    assert.match(other.out, /belongs to another space/);
  } finally { notion.server.close(); }
});
