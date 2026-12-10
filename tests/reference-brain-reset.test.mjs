// The reset, run as a script against a made-up Notion on this machine (CC-425): no network, on macOS and Windows.
import test from "node:test";
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { spawn } from "node:child_process";
import { mkdtempSync, readFileSync, existsSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { createHash } from "node:crypto";
import { DATABASES } from "../eval/reference-brain/schema.mjs";
import { build } from "../eval/reference-brain/build.mjs";
import { bodyOf, planCounts, planOf, writtenAt } from "../eval/reference-brain/link.mjs";
import { writeBrain } from "../eval/reference-brain/make-brain.mjs";
import { convertMarkdown } from "../eval/e2e/lib/pull.mjs";

const ROOT_DIR = join(dirname(fileURLToPath(import.meta.url)), "..");
const id = (n) => n.toString(16).padStart(32, "0");
const SPACE = id(1), DATA = id(2);

const rc2ReadBack = (markdown) => markdown
  .replace(/https:\/\/www\.notion\.so\/([0-9a-f]{32})/g, "https://app.notion.com/p/$1")
  .replace(/(?<![\w[(/.])(Fly\.io)(?![\w\]])/g, "[$1](http://$1)");

// A space with the twelve databases, empty, and a counter of every write it is sent.
const richText = (content) => [{ type: "text", text: { content }, plain_text: content }];
const paragraph = (content) => ({ type: "paragraph", paragraph: { rich_text: content ? richText(content) : [] } });
const toggleHeading = (name, ...inside) => ({ type: "heading_2", heading_2: { rich_text: richText(name), is_toggleable: true }, inside });
const TEMPLATE = {
  Areas: () => [{ type: "callout", callout: { rich_text: richText("Buttons") }, inside: [paragraph("New project")] }, { type: "unsupported", unsupported: {} }, toggleHeading("Area brain brief", paragraph(""))],
  Projects: () => [{ type: "unsupported", unsupported: {} }, toggleHeading("Project brief", paragraph("")), toggleHeading("Decision log", paragraph("")), paragraph("The brain writes only inside its toggles.")],
};

function fakeNotion({ readBack = (markdown) => markdown, drop = () => null, templateAfter = 0 } = {}) {
  const names = Object.keys(DATABASES);
  const dbs = Object.fromEntries(names.map((name, i) => [id(100 + i), { name, source: id(200 + i) }]));
  const sources = Object.fromEntries(Object.entries(dbs).map(([db, v]) => [v.source, db]));
  const pages = new Map(); // id → { parent, in_trash, properties, edited }
  const blocks = { [SPACE]: [{ id: DATA, type: "child_page", child_page: { title: "Brain Data" }, parent: { type: "page_id", page_id: SPACE } }], [DATA]: Object.keys(dbs).map((db) => ({ id: db, type: "child_database", parent: { type: "page_id", page_id: DATA } })) };
  const writes = [], bodyReads = [], written = [];
  const blockOf = new Map();
  const late = new Map();
  let n = 1000, clock = 0, creates = 0;
  const page = (k) => ({ object: "page", id: k, parent: pages.get(k).parent, in_trash: pages.get(k).in_trash, properties: pages.get(k).properties, last_edited_time: pages.get(k).edited });
  const pageAbove = (key) => { let at = key; while (blockOf.has(at)) at = blockOf.get(at).parent.page_id ?? blockOf.get(at).parent.block_id; return at; };
  const put = (parent, list) => {
    for (const { inside = [], ...block } of list) {
      const made = id(n++);
      for (const t of block[block.type].rich_text ?? []) t.plain_text ??= t.text.content;
      const held = { object: "block", id: made, ...block, has_children: inside.length > 0, parent: pages.has(parent) ? { type: "page_id", page_id: parent } : { type: "block_id", block_id: parent } };
      blockOf.set(made, held);
      (blocks[parent] ||= []).push(held);
      put(made, inside);
    }
    if (blockOf.has(parent)) blockOf.get(parent).has_children = (blocks[parent] ?? []).length > 0;
    if (pages.has(pageAbove(parent))) pages.get(pageAbove(parent)).edited = `t${clock++}`;
  };
  const server = createServer((req, res) => {
    let raw = "";
    req.on("data", (d) => { raw += d; }).on("end", () => {
      const body = raw ? JSON.parse(raw) : {};
      const [, , kind, key, tail] = req.url.split("?")[0].split("/");
      const send = (status, value) => { res.writeHead(status, { "content-type": "application/json" }); res.end(JSON.stringify(value)); };
      if (req.method !== "GET" && tail !== "query") writes.push(`${req.method} /${kind}${key ? "/…" : ""}${tail ? `/${tail}` : ""}`);
      if (req.method !== "GET" && tail !== "query" && key) written.push(key);
      if (kind === "pages" && req.method === "POST") {
        const dropped = drop(++creates, body);
        if (dropped === "before") return req.socket.destroy();
        const made = id(n++);
        pages.set(made, { parent: body.parent, in_trash: false, properties: body.properties, markdown: body.markdown ?? "", edited: `t${clock++}` });
        if (body.parent.page_id) (blocks[body.parent.page_id] ||= []).push({ id: made, type: "child_page", created_time: `c${String(n).padStart(6, "0")}`, child_page: { title: body.properties.title.title[0].text.content }, parent: body.parent });
        const template = body.template?.type === "default" && TEMPLATE[dbs[sources[body.parent.data_source_id]]?.name];
        if (template && templateAfter) late.set(made, { reads: templateAfter, template });
        else if (template) put(made, template());
        if (dropped === "after") return req.socket.destroy();
        return send(200, page(made));
      }
      if (kind === "pages" && key === SPACE) return send(200, { object: "page", id: SPACE, parent: { type: "workspace", workspace: true }, properties: { title: { title: [{ plain_text: "A test space" }] } } });
      if (kind === "pages" && pages.has(key) && tail === "markdown") {
        const p = pages.get(key);
        if (req.method === "PATCH") { p.markdown = body.replace_content.new_str; p.edited = `t${clock++}`; }
        else bodyReads.push(key);
        return send(200, { object: "page_markdown", id: key, markdown: readBack(p.markdown), truncated: false, unknown_block_ids: [] });
      }
      if (kind === "pages" && pages.has(key)) {
        if (req.method === "PATCH") { const p = pages.get(key); if (body.in_trash) p.in_trash = true; if (body.properties) Object.assign(p.properties, body.properties); p.edited = `t${clock++}`; }
        return send(200, page(key));
      }
      if (kind === "blocks" && tail === "children" && req.method === "PATCH") { put(key, body.children); return send(200, { object: "list", results: blocks[key], has_more: false }); }
      if (kind === "blocks" && req.method === "DELETE" && blockOf.has(key)) {
        const above = blockOf.get(key).parent.page_id ?? blockOf.get(key).parent.block_id;
        blocks[above] = blocks[above].filter((b) => b.id !== key);
        put(above, []);
        return send(200, blockOf.get(key));
      }
      if (kind === "blocks" && !tail && blockOf.has(key)) return send(200, blockOf.get(key));
      if (kind === "blocks" && late.has(key) && late.get(key).reads-- === 0) { put(key, late.get(key).template()); late.delete(key); }
      if (kind === "blocks" && tail === "children") return send(200, { object: "list", results: (blocks[key] || []).filter((b) => !pages.get(b.id)?.in_trash), has_more: false });
      if (kind === "databases" && dbs[key]) return send(200, { object: "database", id: key, title: [{ plain_text: dbs[key].name }], data_sources: [{ id: dbs[key].source }], parent: { type: "page_id", page_id: DATA } });
      if (kind === "data_sources" && tail === "query" && sources[key]) return send(200, { object: "list", has_more: false, results: [...pages.keys()].filter((k) => pages.get(k).parent.data_source_id === key && !pages.get(k).in_trash).map(page) });
      send(404, { message: `no ${req.method} ${req.url}` });
    });
  });
  const outline = (key) => (blocks[key] ?? []).map((b) => [b.type, (b[b.type].rich_text ?? []).map((t) => t.plain_text).join(""), ...(b.has_children ? [outline(b.id)] : [])]);
  return { server, writes, written, bodyReads, pages, put, outline, blocks, sources: Object.fromEntries(Object.entries(dbs).map(([, v]) => [v.name, v.source])) };
}

const run = (port, state, ...args) => runIn({}, port, state, "--zone", "UTC", ...args);
const runIn = (env, port, state, ...args) => new Promise((done) => {
  const child = spawn(process.execPath, [join(ROOT_DIR, "eval/reference-brain/reset.mjs"), "--state", state, "--anchor", "2026-12-01", ...args], { env: { ...process.env, ...env, NOTION_TOKEN: "made-up", UB_TEST_NOTION_API: `http://127.0.0.1:${port}/v1` } });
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

    // A row an earlier seed wrote, which the map still knows under a key the seed no longer has, goes to the trash.
    const made = await (await post("/pages", "POST", { parent: { type: "data_source_id", data_source_id: notion.sources.Tasks }, properties: { Name: { title: [{ text: { content: "Dropped from the seed" } }] } } })).json();
    const stale = JSON.parse(readFileSync(join(state, "map.json"), "utf8"));
    stale["tsk:dropped-from-the-seed"] = { page: made.id, database: "Tasks", hash: "0" };
    writeFileSync(join(state, "map.json"), JSON.stringify(stale));
    assert.match((await run(port, state, "--check")).out, /1 rows are not in the seed/);
    const fourth = await run(port, state);
    assert.match(fourth.out, new RegExp(`created 0 · updated 0 · unchanged ${total} · trashed 1`), fourth.out);
    assert.equal(notion.pages.get(made.id).in_trash, true);
    assert.ok(!("tsk:dropped-from-the-seed" in JSON.parse(readFileSync(join(state, "map.json"), "utf8"))), "its key leaves the map");

    // A state folder belongs to one space.
    const other = await run(port, state, "--root", id(9));
    assert.equal(other.code, 2);
    assert.match(other.out, /belongs to another space/);
  } finally { notion.server.close(); }
});

// A seed date is a day, or a wall-clock time in the space's zone: the machine's own zone never moves it. The zone is
// set by TZ, which Node reads at start on macOS, Linux and Windows alike; each child reports the zone it ran in, so the
// test fails rather than passes quietly where TZ did not take.
test("a seed date reaches the space unchanged whatever the machine's zone", async () => {
  const build = pathToFileURL(join(ROOT_DIR, "eval", "reference-brain", "build.mjs")).href; // import() takes a URL on Windows
  const seedDates = (tz) => new Promise((done, fail) => {
    const child = spawn(process.execPath, ["--input-type=module", "-e", `const { build } = await import(${JSON.stringify(build)}); const out = {}; for (const r of build("2026-12-01").records.rows) for (const [n, p] of Object.entries(r.properties)) if (p.type === "date") out[r.key + " " + n] = p.value; console.log(JSON.stringify({ zone: Intl.DateTimeFormat().resolvedOptions().timeZone, offset: new Date("2026-12-01T12:00:00Z").getTimezoneOffset(), out }));`], { env: { ...process.env, TZ: tz } });
    let out = "", err = ""; child.stdout.on("data", (d) => { out += d; }); child.stderr.on("data", (d) => { err += d; });
    child.on("close", (code) => (code === 0 ? done(JSON.parse(out)) : fail(new Error(`the seed's dates under TZ=${tz}: exit ${code}\n${err}`))));
  });
  const offsets = { UTC: 0, "America/Los_Angeles": 480, "Pacific/Auckland": -780 }; // on 2026-12-01: PST, NZDT
  const ran = await seedDates("UTC");
  assert.deepEqual([ran.zone, ran.offset], ["UTC", 0], "the child ran in UTC");
  const utc = ran.out;
  assert.ok(Object.keys(utc).length > 50);
  for (const tz of ["America/Los_Angeles", "Pacific/Auckland"]) {
    const there = await seedDates(tz);
    assert.deepEqual([there.zone, there.offset], [tz, offsets[tz]], `the child ran in ${tz}`);
    assert.deepEqual(there.out, utc, `the seed's dates under TZ=${tz}`);
    const notion = fakeNotion();
    await new Promise((r) => notion.server.listen(0, "127.0.0.1", r));
    const state = mkdtempSync(join(tmpdir(), "ub-reset-tz-"));
    try {
      const done = await runIn({ TZ: tz }, notion.server.address().port, state, "--zone", "Europe/Brussels", "--root", SPACE);
      assert.equal(done.code, 0, done.out);
      const map = JSON.parse(readFileSync(join(state, "map.json"), "utf8"));
      for (const [where, value] of Object.entries(utc)) {
        const [key, ...name] = where.split(" ");
        const sent = notion.pages.get(map[key].page).properties[name.join(" ")].date;
        assert.equal(sent.start, value.start, `${where} under TZ=${tz}`);
        assert.equal(sent.end ?? undefined, value.end ?? undefined, `${where} end under TZ=${tz}`);
        assert.equal(sent.time_zone, value.start.includes("T") ? "Europe/Brussels" : undefined, `${where} zone under TZ=${tz}`);
      }
    } finally { notion.server.close(); }
  }
});

test("the reset keeps each compared body as Notion gives it back, and the next plan holds only what was planted (CC-463)", async () => {
  const notion = fakeNotion({ readBack: rc2ReadBack });
  await new Promise((r) => notion.server.listen(0, "127.0.0.1", r));
  const port = notion.server.address().port;
  const state = mkdtempSync(join(tmpdir(), "ub-reset-readback-"));
  const A = "2026-12-01";
  const sha = (text) => `sha256:${createHash("sha256").update(text, "utf8").digest("hex")}`;
  try {
    const first = await run(port, state, "--root", SPACE);
    assert.equal(first.code, 0, first.out);
    const map = JSON.parse(readFileSync(join(state, "map.json"), "utf8"));
    const { records } = build(A);
    const page = (key) => map[key].page;
    const back = (key) => convertMarkdown(rc2ReadBack(notion.pages.get(page(key)).markdown)).body_markdown;
    const compared = records.rows.filter((r) => r.database === "Documents" && r.brain_id && ["Promoted", "Workflow", "Report"].includes(r.properties.Origin?.value));
    assert.equal(compared.length, 23);
    assert.match(first.out, /· 23 bodies read back ·/);
    for (const r of compared) assert.equal(map[r.key].notion_body, sha(back(r.key)), r.key);
    const changed = compared.filter((r) => back(r.key) !== bodyOf(r, page)).map((r) => r.key);
    assert.equal(changed.length, 11, changed.join(", "));
    for (const key of changed) assert.notEqual(map[key].notion_body, sha(bodyOf(records.rows.find((r) => r.key === key), page)), key);
    assert.ok(Object.entries(map).every(([key, v]) => key === "__root" || (v.notion_body === undefined) === !compared.some((r) => r.key === key)));

    const out = mkdtempSync(join(tmpdir(), "ub-reset-readback-brain-"));
    const { linked, expected } = writeBrain({ out, anchor: A, map, databases: JSON.parse(readFileSync(join(state, "databases.json"), "utf8")) });
    assert.deepEqual(linked.remainder, []);
    const { plan } = planOf({ brain: join(out, "brain"), records, page, now: `${A}T09:00:00Z`, edited: writtenAt(A), read: (r) => back(r.key) });
    assert.deepEqual(planCounts(plan).wording_by_reason, { EDITED_AFTER_ACCEPTANCE: 1, NO_BASELINE: 3 });
    assert.deepEqual(planCounts(plan), expected.plan);

    notion.bodyReads.length = 0;
    const second = await run(port, state);
    assert.match(second.out, /unchanged \d+ · trashed 0 · 0 bodies read back/, second.out);
    assert.deepEqual(notion.bodyReads, []);
    const report = page("doc:report-orbit-budget");
    await fetch(`http://127.0.0.1:${port}/v1/pages/${report}/markdown`, { method: "PATCH", body: JSON.stringify({ type: "replace_content", replace_content: { new_str: "Changed by hand.\n" } }) });
    const third = await run(port, state);
    assert.match(third.out, /updated 1 · .* · 1 bodies read back/, third.out);
    assert.deepEqual(notion.bodyReads, [report]);
  } finally { notion.server.close(); }
});

test("a create whose connection drops is looked for before it is sent again, so the reset makes no page twice (CC-470)", { timeout: 60_000 }, async () => {
  const scratch = (body) => body.parent.page_id === SPACE;
  const notion = fakeNotion({ drop: (nth, body) => (nth === 5 || scratch(body) ? "after" : nth === 9 ? "before" : null) });
  await new Promise((r) => notion.server.listen(0, "127.0.0.1", r));
  const port = notion.server.address().port;
  const state = mkdtempSync(join(tmpdir(), "ub-reset-dropped-"));
  try {
    const first = await run(port, state, "--root", SPACE);
    assert.equal(first.code, 0, first.out);
    const total = Number(first.out.match(/(\d+) rows in the seed/)[1]);
    assert.match(first.out, new RegExp(`created ${total} · updated 0`));
    const rows = [...notion.pages.values()].filter((p) => p.parent.data_source_id);
    assert.equal(rows.length, total, "one page for each row of the seed");
    const map = JSON.parse(readFileSync(join(state, "map.json"), "utf8"));
    assert.equal(new Set(Object.entries(map).filter(([k]) => k !== "__root").map(([, v]) => v.page)).size, total);
    assert.equal([...notion.pages.values()].filter((p) => p.parent.page_id === SPACE).length, 1, "one Scratch");
    const log = readFileSync(join(state, "calls.log"), "utf8");
    assert.equal((log.match(/ RECOVERED POST \/pages: /g) ?? []).length, 2, "the fifth row and Scratch were made, and found");
    assert.equal((log.match(/ RETRY POST \/pages: no reply .*, looking in /g) ?? []).length, 3);
    const second = await run(port, state);
    assert.match(second.out, new RegExp(`created 0 · updated 0 · unchanged ${total} · trashed 0`), second.out);
  } finally { notion.server.close(); }
});

test("a second page named Scratch under the root is trashed by the reset, and the oldest kept (CC-470 review)", { timeout: 60_000 }, async () => {
  const notion = fakeNotion();
  await new Promise((r) => notion.server.listen(0, "127.0.0.1", r));
  const port = notion.server.address().port;
  const state = mkdtempSync(join(tmpdir(), "ub-reset-scratch-"));
  try {
    assert.equal((await run(port, state, "--root", SPACE)).code, 0);
    const scratches = () => [...notion.pages.entries()].filter(([, p]) => p.parent.page_id === SPACE && !p.in_trash).map(([k]) => k);
    const [kept] = scratches();
    for (let i = 0; i < 2; i++) await fetch(`http://127.0.0.1:${port}/v1/pages`, { method: "POST", body: JSON.stringify({ parent: { type: "page_id", page_id: SPACE }, properties: { title: { title: [{ text: { content: "Scratch" } }] } } }) });
    assert.equal(scratches().length, 3);
    const again = await run(port, state);
    assert.equal(again.code, 0, again.out);
    assert.match(again.out, /Scratch: 2 more pages named Scratch trashed; the oldest kept/);
    assert.deepEqual(scratches(), [kept]);
    assert.match(readFileSync(join(state, "calls.log"), "utf8"), /PATCH \/pages\/\S+ Scratch, a second page of that name, trashed/);
    const third = await run(port, state);
    assert.doesNotMatch(third.out, /more page/);
  } finally { notion.server.close(); }
});

test("the reset puts the brain's sections of an Area and a Project back to the seed and keeps every other block (CC-491)", { timeout: 60_000 }, async () => {
  const notion = fakeNotion();
  await new Promise((r) => notion.server.listen(0, "127.0.0.1", r));
  const port = notion.server.address().port;
  const state = mkdtempSync(join(tmpdir(), "ub-reset-sections-"));
  try {
    const first = await run(port, state, "--root", SPACE);
    assert.equal(first.code, 0, first.out);
    assert.match(first.out, /brain sections: 16 set back, 0 removed, 27 already the seed's, 0 not found/, "16 projects have a brief in the seed");
    const map = JSON.parse(readFileSync(join(state, "map.json"), "utf8"));
    const area = map["area:home"].page, project = map["prj:harbor"].page, bare = map["prj:podcast"].page;
    const seeded = Object.fromEntries([area, project, bare].map((page) => [page, notion.outline(page)]));
    assert.deepEqual(seeded[project][1], ["heading_2", "Project brief", [
      ["paragraph", "Loading-bay booking platform for Velmor Freight's depots."],
      ...build("2026-12-01").records.rows.find((r) => r.key === "prj:harbor").body.split("\n").filter((l) => l.startsWith("- ")).map((l) => ["bulleted_list_item", l.slice(2).replaceAll("**", "")]),
    ]]);
    const brief = notion.blocks[notion.blocks[project][1].id];
    assert.deepEqual(brief[1].bulleted_list_item.rich_text.map((t) => t.annotations.bold), [true, false], "the topic's name is bold");

    notion.writes.length = 0;
    const second = await run(port, state);
    assert.match(second.out, /updated 0 · .*brain sections: 0 set back, 0 removed, 43 already the seed's, 0 not found/);
    assert.deepEqual(notion.writes, [], "nothing is written to a body that matches");

    const section = (page, name) => notion.blocks[page].find((b) => b.type === "heading_2" && b.heading_2.rich_text[0].plain_text === name).id;
    const own = [
      toggleHeading("Project brief, my notes", paragraph("Mine")),
      toggleHeading("project brief", paragraph("Mine")),
      toggleHeading("Workflow ideas", paragraph("Mine")),
      toggleHeading("Repo tasks", paragraph("Mine")),
      { type: "toggle", toggle: { rich_text: richText("Decision log") }, inside: [paragraph("Mine")] },
      { type: "heading_2", heading_2: { rich_text: richText("Area brain brief"), is_toggleable: false } },
      { type: "callout", callout: { rich_text: richText("A box") }, inside: [toggleHeading("Workflow", paragraph("Mine"))] },
    ];
    const published = [{ type: "heading_3", heading_3: { rich_text: richText("Projects"), is_toggleable: false } }, { type: "bulleted_list_item", bulleted_list_item: { rich_text: richText("Published by a run") }, inside: [paragraph("Deeper")] }];
    notion.put(section(area, "Area brain brief"), published);
    notion.put(section(project, "Project brief"), published);
    notion.put(section(project, "Decision log"), published);
    notion.put(section(bare, "Project brief"), published);
    for (const page of [area, project]) notion.put(page, [...own, toggleHeading("Workflow", paragraph("A run's")), toggleHeading("Repo tasks · harbor-api", paragraph("A run's"))]);
    const stale = JSON.parse(readFileSync(join(state, "map.json"), "utf8"));
    for (const entry of Object.values(stale)) if (entry.page) entry.edited = notion.pages.get(entry.page).edited;
    writeFileSync(join(state, "map.json"), JSON.stringify(stale));

    notion.writes.length = 0;
    const dry = await run(port, state, "--dry-run");
    assert.equal(dry.code, 0, dry.out);
    assert.deepEqual(notion.writes, [], "a dry run sends no write");
    const third = await run(port, state);
    assert.equal(third.code, 0, third.out);
    assert.match(third.out, /updated 0 · .*brain sections: 4 set back, 4 removed, 39 already the seed's, 0 not found/, "a section an earlier reset left is found although its row is unchanged");
    const emptied = (outline, name) => outline.map((b) => (b[1] === name && b[0] === "heading_2" && b[2] ? b.slice(0, 2) : b));
    const before = { [area]: emptied(seeded[area], "Area brain brief"), [project]: emptied(seeded[project], "Decision log") };
    for (const page of [area, project]) {
      assert.deepEqual(notion.outline(page).slice(0, seeded[page].length), before[page]);
      assert.deepEqual(notion.outline(page).slice(seeded[page].length).map((b) => b[1]), ["Project brief, my notes", "project brief", "Workflow ideas", "Repo tasks", "Decision log", "Area brain brief", "A box"]);
      assert.doesNotMatch(JSON.stringify(notion.outline(page)), /Published by a run|A run's/);
      assert.equal(JSON.stringify(notion.outline(page)).match(/"Mine"/g).length, 6, "a person's own blocks keep their content");
    }
    assert.deepEqual(notion.outline(bare), emptied(seeded[bare], "Project brief"), "no text in the seed, none on the page");

    notion.writes.length = 0;
    const fourth = await run(port, state);
    assert.match(fourth.out, /updated 0 · .*brain sections: 0 set back, 0 removed, 43 already the seed's, 0 not found/);
    assert.deepEqual(notion.writes, []);
  } finally { notion.server.close(); }
});

test("the reset writes no section outside the space, waits for a late template and adds no heading (CC-491)", { timeout: 60_000 }, async () => {
  const notion = fakeNotion({ templateAfter: 2 });
  await new Promise((r) => notion.server.listen(0, "127.0.0.1", r));
  const port = notion.server.address().port;
  const state = mkdtempSync(join(tmpdir(), "ub-reset-sections-outside-"));
  try {
    const first = await run(port, state, "--root", SPACE);
    assert.match(first.out, /brain sections: 16 set back, .* 0 not found/, first.out);

    const map = JSON.parse(readFileSync(join(state, "map.json"), "utf8"));
    const outside = [];
    for (const key of ["area:home", "prj:harbor"]) {
      const page = map[key].page;
      notion.pages.get(page).parent = { type: "workspace", workspace: true };
      notion.put(page, [toggleHeading(key === "area:home" ? "Area brain brief" : "Decision log", paragraph("Someone's")), toggleHeading("Workflow", paragraph("Someone's"))]);
      outside.push([page, notion.outline(page), JSON.stringify(notion.blocks[page].flatMap((b) => [b.id, ...(notion.blocks[b.id] ?? []).map((c) => c.id)]))]);
    }
    const quill = map["prj:quill"].page;
    notion.blocks[quill] = notion.blocks[quill].filter((b) => b.heading_2?.rich_text[0].plain_text !== "Project brief");
    notion.written.length = 0;
    const second = await run(port, state);
    assert.equal(second.code, 0, second.out);
    assert.match(second.out, /created 2 · .* 1 not found/, "the two rows are made again inside the space");
    for (const [page, outline, ids] of outside) {
      assert.deepEqual(notion.outline(page), outline);
      assert.ok(!notion.written.includes(page) && !JSON.parse(ids).some((b) => notion.written.includes(b)), "no write names the page or a block of it");
    }
    assert.ok(!notion.outline(quill).some((b) => b[1] === "Project brief"));
  } finally { notion.server.close(); }
});
