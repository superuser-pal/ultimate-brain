import { DATABASES } from "../../reference-brain/schema.mjs";
import { bodyOf, databaseKey, pageObject } from "../../reference-brain/link.mjs";
import { placeholderPage } from "../../reference-brain/ids.mjs";

const bare = (id) => String(id ?? "").replace(/-/g, "").toLowerCase();
const textOf = (p) => (p?.[p.type] ?? []).map?.((t) => t.plain_text ?? t.text?.content ?? "").join("") ?? "";

function stored(value, type) {
  if (type === "title" || type === "rich_text") return { type, [type]: (value[type] ?? []).map((t) => ({ plain_text: t.text?.content ?? t.plain_text ?? "" })) };
  if (type === "relation") return { type, relation: (value.relation ?? []).map((r) => ({ id: r.id })), has_more: false };
  return { type, [type]: value[type] ?? null };
}

const GROUP = { Someday: "To-do", "To Do": "To-do", "Waiting On": "In progress", Doing: "In progress", Done: "Complete", "Won't Do": "Complete" };

function schemaOf(prop, p) {
  const type = p.type.split(":")[0] === "text" ? "rich_text" : p.type.split(":")[0];
  const out = { id: `id-${prop.replace(/\W/g, "")}`, name: prop, type };
  if (type === "select") out.select = { options: (p.options ?? []).map((o, i) => ({ id: `o${i}`, name: o })) };
  if (type === "status") {
    const options = (p.options ?? []).map((o, i) => ({ id: `o${i}`, name: o }));
    out.status = { options, groups: ["To-do", "In progress", "Complete"].map((g) => ({ name: g, option_ids: options.filter((o) => (GROUP[o.name] ?? "To-do") === g).map((o) => o.id) })) };
  }
  return out;
}

export function madeUpNotion({ records, databases, edited, root = placeholderPage("root"), dropReplyOnce = null, added = {} }) {
  const objects = new Map();
  const put = (id, o) => objects.set(bare(id), o);
  put(root, { object: "page", id: root, parent: { type: "workspace", workspace: true }, properties: {} });
  const sourceOf = {};
  for (const name of Object.keys(DATABASES)) {
    const key = databaseKey(name);
    const database = databases[key];
    if (!database) continue;
    const source = placeholderPage(`source:${key}`);
    sourceOf[key] = source;
    put(database, { object: "database", id: database, parent: { type: "page_id", page_id: root }, data_sources: [{ id: source, name }], title: [{ plain_text: name }] });
    const properties = Object.fromEntries(Object.entries({ ...DATABASES[name].properties, ...added[key] }).map(([prop, p]) => [prop, schemaOf(prop, p)]));
    put(source, { object: "data_source", id: source, parent: { type: "database_id", database_id: database }, properties, database: key });
  }
  let tick = 0;
  const stamp = () => new Date(Date.parse(edited) + 60_000 * ++tick).toISOString();
  const order = [];
  for (const r of records.rows) {
    const key = databaseKey(r.database);
    if (!sourceOf[key]) continue;
    const page = pageObject(r, placeholderPage, databases, edited);
    page.parent = { type: "data_source_id", data_source_id: sourceOf[key], database_id: databases[key] };
    page.body = bodyOf(r, placeholderPage);
    put(page.id, page);
    order.push(bare(page.id));
  }
  const sent = [];
  let dropped = false;
  const reply = (status, body) => ({ ok: status < 300, status, json: async () => body, text: async () => JSON.stringify(body), headers: new Map() });
  const matches = (page, filter) => {
    if (!filter) return true;
    const p = page.properties?.[filter.property];
    if (filter.rich_text?.is_not_empty) return textOf(p) !== "";
    if (filter.rich_text && "equals" in filter.rich_text) return textOf(p) === filter.rich_text.equals;
    if (filter.checkbox && "equals" in filter.checkbox) return (p?.checkbox === true) === filter.checkbox.equals;
    throw new Error(`the made-up Notion takes no filter ${JSON.stringify(filter)}`);
  };
  const shown = (page, only = null) => {
    const { body, ...rest } = page;
    if (!only) return rest;
    return { ...rest, properties: Object.fromEntries(Object.entries(page.properties).filter(([name]) => only.includes(`id-${name.replace(/\W/g, "")}`))) };
  };
  const fetchImpl = async (url, { method, body }) => {
    const u = new URL(url);
    const path = u.pathname.replace(/^\/v1/, "");
    const [, kind, id, tail] = path.split("/");
    sent.push(`${method} ${path}`);
    const input = body ? JSON.parse(body) : null;
    if (method === "POST" && kind === "pages" && !id) {
      const source = objects.get(bare(input.parent.data_source_id));
      if (!source) return reply(404, { code: "object_not_found" });
      const made = placeholderPage(`made:${sent.length}`);
      const properties = Object.fromEntries(Object.entries(input.properties).map(([name, v]) => [name, stored(v, source.properties[name]?.type ?? Object.keys(v)[0])]));
      const now = stamp();
      const page = { object: "page", id: made, created_time: now, last_edited_time: now, parent: { type: "data_source_id", data_source_id: source.id, database_id: source.parent.database_id }, properties, body: "" };
      put(made, page);
      order.push(bare(made));
      if (dropReplyOnce === "create" && !dropped) { dropped = true; throw Object.assign(new Error("socket hang up"), { code: "ECONNRESET" }); }
      return reply(200, shown(page));
    }
    const o = objects.get(bare(id));
    if (!o) return reply(404, { code: "object_not_found", message: "not found" });
    if (kind === "pages" && tail === "markdown") return reply(200, { object: "page_markdown", id: o.id, markdown: o.body ?? "", truncated: false, unknown_block_ids: [] });
    if (kind === "pages" && method === "PATCH") {
      for (const [name, v] of Object.entries(input.properties ?? {})) o.properties[name] = stored(v, o.properties[name]?.type ?? Object.keys(v)[0]);
      o.last_edited_time = stamp();
      if (dropReplyOnce === "update" && !dropped) { dropped = true; throw Object.assign(new Error("socket hang up"), { code: "ECONNRESET" }); }
      return reply(200, shown(o));
    }
    if (kind === "data_sources" && tail === "query") {
      const only = u.searchParams.getAll("filter_properties");
      const all = order.map((p) => objects.get(p)).filter((p) => bare(p.parent.data_source_id) === bare(id) && matches(p, input?.filter));
      const start = Number(input?.start_cursor ?? 0);
      const size = input?.page_size ?? 100;
      const results = all.slice(start, start + size).map((p) => shown(p, only.length ? only : null));
      const more = start + size < all.length;
      return reply(200, { object: "list", results, has_more: more, next_cursor: more ? String(start + size) : null });
    }
    if (method !== "GET") return reply(400, { code: "validation_error" });
    return reply(200, shown(o));
  };
  const rows = (key) => order.map((p) => objects.get(p)).filter((p) => bare(p.parent.data_source_id) === bare(sourceOf[key]));
  const edit = (page, name, value) => { const o = objects.get(bare(page)); o.properties[name] = { type: "rich_text", rich_text: [{ plain_text: value }] }; o.last_edited_time = stamp(); };
  return { fetchImpl, root: bare(root), sent, rows, edit, page: (id) => objects.get(bare(id)), sourceOf };
}
