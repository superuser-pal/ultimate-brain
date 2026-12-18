import assert from "node:assert/strict";
import { readFile, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { test } from "node:test";

import { parseFrontmatter } from "../src/lib/frontmatter.ts";
import { fixtureCopy } from "./helpers.ts";
import { brain } from "./pull-fixture.ts";

const AREA = "area-2m7c4h8n";
const PROJECT = "prj-9x4t1b7e";
const NOW = "2026-12-10T09:00:00Z";

async function file(root: string, value: unknown): Promise<string> {
  const path = join(dirname(root), `record-${Math.random().toString(36).slice(2)}.json`);
  await writeFile(path, JSON.stringify(value));
  return path;
}

async function published(root: string, path: string): Promise<Record<string, unknown>> {
  return parseFrontmatter(await readFile(join(root, path), "utf8")).attributes.notion_published as Record<string, unknown>;
}

type Item = { id: string; page_id: string; sections: Record<string, string> | null; published: Record<string, unknown> };

test("a Brief that can't be written is recorded once, named in status with its fix, and not sent again until it changes or is asked for", async (context) => {
  const dir = await fixtureCopy(context);
  const run = (args: string[], now = NOW) => brain([...args, "--brain", dir, "--now", now, "--json"]);
  const changed = async (): Promise<Item[]> => (await run(["sync", "render", "--changed"])).json.data.items;
  const record = async (records: unknown[]) => run(["sync", "record", "--input", await file(dir, { records })]);

  const [area] = (await run(["sync", "render", "--ids", AREA])).json.data.items as Item[];
  assert.ok(area!.sections !== null && typeof area!.published["@content"] === "string");
  const hash = area!.published["@content"] as string;
  const { "@content": _sent, ...properties } = area!.published;
  const failed = await record([{ id: AREA, notion: area!.page_id, synced_at: NOW, published: { ...properties, "@content_failed": { hash, reason: "SECTION_NOT_FOUND" } } }]);
  assert.equal(failed.code, 0, failed.stdout);
  const stored = await published(dir, "areas/clients.md");
  assert.deepEqual(stored["@content_failed"], { hash, reason: "SECTION_NOT_FOUND" });
  assert.equal(stored["@content"], undefined, "the page doesn't hold that content");

  for (let catchUp = 0; catchUp < 3; catchUp++) assert.equal((await changed()).find((item) => item.id === AREA), undefined, "no item, so no Notion call, on any later catch-up");

  const status = (await run(["status"])).json.data;
  assert.deepEqual(status.briefs_not_written, [{ id: AREA, type: "area", title: "Clients", reason: "SECTION_NOT_FOUND", notion_code: null }]);
  const warnings = status.attention.warnings.filter((warning: { key: string }) => warning.key.startsWith("brief-not-written:"));
  assert.deepEqual(warnings.map((warning: { key: string }) => warning.key), ["brief-not-written:section-not-found"], "named once");
  assert.equal(warnings[0].message, 'The brief on 1 Notion page wasn\'t written (Clients): each page has toggle headings but none named "Area brain brief" or "Project brief"; name one so, then say "write the brief again".');
  assert.equal(warnings[0].acknowledgeable, true);

  const asked = (await run(["sync", "render", "--ids", AREA])).json.data.items[0] as Item;
  assert.deepEqual(asked.sections, area!.sections, "--ids sends it again, after you fixed the page");
  assert.equal(asked.published["@content"], hash);
  const written = await record([{ id: AREA, notion: area!.page_id, synced_at: NOW, published: asked.published }]);
  assert.equal(written.code, 0, written.stdout);
  assert.equal((await published(dir, "areas/clients.md"))["@content_failed"], undefined, "a written section clears the failure");
  assert.deepEqual((await run(["status"])).json.data.briefs_not_written, []);
});

test("a held Brief stays held when only a property changes, and a changed Brief is tried again once", async (context) => {
  const dir = await fixtureCopy(context);
  const run = (args: string[], now = NOW) => brain([...args, "--brain", dir, "--now", now, "--json"]);
  const record = async (records: unknown[]) => run(["sync", "record", "--input", await file(dir, { records })]);
  const [project] = (await run(["sync", "render", "--ids", PROJECT])).json.data.items as Item[];
  const hash = project!.published["@content"] as string;
  const { "@content": _sent, ...properties } = project!.published;
  const failed = await record([{ id: PROJECT, notion: project!.page_id, synced_at: NOW, published: { ...properties, "@content_failed": { hash, reason: "WRITE_REFUSED", notion_code: "validation_error" } } }]);
  assert.equal(failed.code, 0, failed.stdout);
  const status = (await run(["status"])).json.data;
  assert.match(status.attention.warnings.find((warning: { key: string }) => warning.key === "brief-not-written:write-refused").message, /\(Acme website\): Notion refused the write \(validation_error\);/);

  const path = join(dir, "projects/acme-website/project.md");
  await writeFile(path, (await readFile(path, "utf8")).replace(/^summary: .*$/m, "summary: Rebuild of the marketing website."));
  const renamed = (await run(["sync", "render", "--changed"])).json.data.items.find((item: Item) => item.id === PROJECT) as Item;
  assert.ok(renamed !== undefined && "Summary" in (renamed as unknown as { properties: Record<string, unknown> }).properties);
  assert.equal(renamed.sections, null, "a property change doesn't send the held sections");
  assert.equal(renamed.published["@content"], undefined);
  assert.equal((await record([{ id: PROJECT, notion: project!.page_id, synced_at: NOW, published: renamed.published }])).code, 0);
  assert.equal(((await published(dir, "projects/acme-website/project.md"))["@content_failed"] as { hash: string }).hash, hash, "still named");

  const briefPath = join(dir, "projects/acme-website/brief.md");
  await writeFile(briefPath, (await readFile(briefPath, "utf8")).replace("Budget: 80000 EUR", "Budget: 90000 EUR"));
  const again = (await run(["sync", "render", "--changed"])).json.data.items.find((item: Item) => item.id === PROJECT) as Item | undefined;
  assert.ok(again !== undefined && again.sections !== null, "a changed brief is sent again");
  assert.notEqual(again.published["@content"], hash);
});

test("sync record refuses a @content_failed it can't read, on a type with no sections, or beside a @content hash", async (context) => {
  const dir = await fixtureCopy(context);
  const run = (args: string[]) => brain([...args, "--brain", dir, "--now", NOW, "--json"]);
  const [area] = (await run(["sync", "render", "--ids", AREA])).json.data.items as Item[];
  const hash = area!.published["@content"] as string;
  const before = await readFile(join(dir, "areas/clients.md"), "utf8");
  const bad = [
    { "@content_failed": { hash, reason: "SOMETHING_ELSE" } },
    { "@content_failed": { hash: "sha256:short", reason: "SECTION_NOT_FOUND" } },
    { "@content_failed": { hash, reason: "SECTION_NOT_FOUND", notion_code: "validation_error" } },
    { "@content_failed": { hash, reason: "WRITE_REFUSED", text: "a reply" } },
    { "@content": hash, "@content_failed": { hash, reason: "SECTION_NOT_FOUND" } },
  ];
  for (const extra of bad) {
    const result = await run(["sync", "record", "--input", await file(dir, { records: [{ id: AREA, notion: area!.page_id, synced_at: NOW, published: extra }] })]);
    assert.equal(result.code, 1, JSON.stringify(extra));
    assert.equal(result.json.data.records[0].reason, "INVALID_RESULT");
  }
  assert.equal(await readFile(join(dir, "areas/clients.md"), "utf8"), before, "nothing changed");
  const person = await run(["sync", "record", "--input", await file(dir, { records: [{ id: "per-3h8w2n6c", synced_at: NOW, published: { "@content_failed": { hash, reason: "SECTION_NOT_FOUND" } } }] })]);
  assert.equal(person.json.data.records[0].reason, "INVALID_RESULT", "only an area or a project has sections");
});

test("before 0.22.0's record: a page recorded with @content null is sent again, sections and Last Synced, at every render", async (context) => {
  const dir = await fixtureCopy(context);
  const run = (args: string[]) => brain([...args, "--brain", dir, "--now", NOW, "--json"]);
  const [area] = (await run(["sync", "render", "--ids", AREA])).json.data.items as Item[];
  const recorded = await run(["sync", "record", "--input", await file(dir, { records: [{ id: AREA, notion: area!.page_id, synced_at: NOW, published: { ...area!.published, "@content": null } }] })]);
  assert.equal(recorded.code, 0, recorded.stdout);
  for (let catchUp = 0; catchUp < 3; catchUp++) {
    const item = (await run(["sync", "render", "--changed"])).json.data.items.find((entry: Item) => entry.id === AREA) as Item & { properties: Record<string, unknown> };
    assert.ok(item !== undefined && item.sections !== null && "Last Synced" in item.properties, "the old record retries every time");
  }
});

test("an acknowledged brief warning stays quiet when the page is renamed or Notion's code changes, and speaks again for another page", async (context) => {
  const dir = await fixtureCopy(context);
  const run = (args: string[]) => brain([...args, "--brain", dir, "--now", NOW, "--json"]);
  const fail = async (id: string, code: string) => {
    const [item] = (await run(["sync", "render", "--ids", id])).json.data.items as Item[];
    const { "@content": _sent, ...properties } = item!.published;
    const recorded = await run(["sync", "record", "--input", await file(dir, { records: [{ id, notion: item!.page_id, synced_at: NOW, published: { ...properties, "@content_failed": { hash: item!.published["@content"], reason: "WRITE_REFUSED", notion_code: code } } }] })]);
    assert.equal(recorded.code, 0, recorded.stdout);
  };
  const key = "brief-not-written:write-refused";
  const keys = async () => ((await run(["status"])).json.data.attention.warnings as Array<{ key: string }>).map((warning) => warning.key);
  await fail(AREA, "validation_error");
  const acked = await run(["ack", key]);
  assert.equal(acked.code, 0, acked.stdout);
  assert.ok(!(await keys()).includes(key));

  const path = join(dir, "areas/clients.md");
  await writeFile(path, (await readFile(path, "utf8")).replace(/^title: Clients$/m, "title: Client work"));
  await fail(AREA, "object_not_found");
  const status = (await run(["status"])).json.data;
  assert.equal(status.briefs_not_written[0].title, "Client work");
  assert.ok(!status.attention.warnings.some((warning: { key: string }) => warning.key === key), "a renamed page or another code doesn't speak again");

  await fail(PROJECT, "validation_error");
  assert.ok((await keys()).includes(key), "another page speaks again");
});
