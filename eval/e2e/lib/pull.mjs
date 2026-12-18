// The rows file of a pull (CC-447): what the brain-sync skill passes to `brain sync snapshot` beside the query replies
// (spec/cli.md §5.14.1, §5.14.10): the tracked tasks read by page id, and the `wording` of each Document whose body may
// be written in Notion (§5.14.7). reset.mjs `--pull` saves the query replies only; the sync-pull scenario adds this
// file, read through the run's guard, so its plan holds `tracked_tasks` and `wording_*` as the seed plants them
// (eval/reference-brain/link.mjs `snapshotFiles` builds the same file from the seed, offline).
//
//   pulledRows({ cli, guard, brainJson, databases, rows }) → { rows: [...] }
//   cli        the package's `brain` on the run's copy of the brain (args → { json })
//   guard      the run's guard: `call(method, path, body, note)`; a test passes a fake
//   brainJson  the brain's brain.json (the Tasks mapping)
//   databases  databases.json (seed database key → database id)
//   rows       readRows' rows of the space, read in the same round (state.mjs `plain` values)

const WORDING_ORIGINS = new Set(["Promoted", "Workflow", "Report"]);
// A Notion Status property's group names, as assistant.md §2.1 reads them.
const GROUP = { "to-do": "todo", "to do": "todo", todo: "todo", "in progress": "in_progress", complete: "complete", done: "complete" };
const PROPOSAL_TOGGLES = { "Proposed revision": "pending_revision", "Proposed refresh · based on Notion": "pending_refresh" };

const dashed = (id) => { const b = id.replace(/-/g, ""); return `${b.slice(0, 8)}-${b.slice(8, 12)}-${b.slice(12, 16)}-${b.slice(16, 20)}-${b.slice(20)}`; };
const textOf = (p) => (p?.[p?.type] ?? []).map?.((t) => t.plain_text).join("") ?? null;

/** An offset `+01:00` from an `Etc/GMT` zone (its sign reversed) or UTC; null for a named zone (accepted-wording.md). */
function offsetOf(zone) {
  if (!zone || zone === "UTC" || zone === "Etc/UTC" || zone === "Etc/GMT") return "+00:00";
  const m = /^Etc\/GMT([+-])(\d{1,2})$/.exec(zone);
  if (!m) return null;
  return `${m[1] === "-" ? "+" : "-"}${m[2].padStart(2, "0")}:00`;
}

/** A date mention tag as its text (brain-sync accepted-wording.md, "Dates in a page's text"); null when it can't be. */
function dateText(attrs) {
  const a = Object.fromEntries([...attrs.matchAll(/([\w-]+)="([^"]*)"/g)].map((m) => [m[1].replace(/-(\w)/g, (_, c) => c.toUpperCase()), m[2]]));
  const known = new Set(["start", "end", "startTime", "endTime", "timeZone"]);
  if (!a.start || Object.keys(a).some((k) => !known.has(k))) return null;
  const off = a.startTime || a.endTime ? offsetOf(a.timeZone) : "";
  if (off === null) return null;
  const one = (day, time) => (time ? `${day}T${time}:00.000${off}` : day);
  return a.end ? `${one(a.start, a.startTime)} → ${one(a.end, a.endTime)}` : one(a.start, a.startTime);
}

/**
 * A page's Markdown read (`GET /pages/{id}/markdown`) converted as the brain-sync skill converts a Document's body
 * (spec/cli/page-body-markdown.md, §5.14.14): blocks joined with one blank line, the items of one list on consecutive
 * lines, a toggle as `<details><summary>` with its children, v1's escapes undone, a date mention as its text, a page or
 * database mention as `[title](notion-page:<id>)`, the two proposal toggles left out and reported. Ends with exactly one
 * newline; an empty page is "". What §5.14.14 sends to the block read, which this run doesn't make, is unconvertible.
 */
export function convertMarkdown(markdown) {
  const flags = { pending_revision: false, pending_refresh: false };
  let unconvertible = false;
  const escaped = new Set([..."\\*~`$[]<>{}|^"]);
  const unescape = (text) => text.replace(/\\(.)|`[^`]*`/g, (whole, c) => (c !== undefined && escaped.has(c) ? c : whole));
  const inline = (line) => unescape(line
    .replace(/ \{color="[a-z_]+"\}$/, "")
    .replace(/<span (?:color="[a-z_]+"|underline="true")>|<\/span>/g, "")
    .replace(/<br\s*\/?>/g, "\n")
    .replace(/<(?:mention-date|date)\s+([^>]*?)\/>/g, (whole, attrs) => { const t = dateText(attrs); if (t === null) unconvertible = true; return t ?? whole; })
    .replace(/<mention-(page|database)\s+url="([^"]*)"\s*(?:\/>|>([\s\S]*?)<\/mention-\1>)/g, (whole, _, url, title) => {
      const id = /([0-9a-f]{32})(?:[?#].*)?$/.exec(url)?.[1];
      if (!id || title === undefined) { unconvertible = true; return whole; }
      return `[${title}](notion-page:${dashed(id)})`;
    }));
  const item = (line) => line.replace(/^(\t*)\d+\. /, "$11. ").replace(/^\t+/, (t) => "  ".repeat(t.length));
  const lines = String(markdown ?? "").replace(/\r\n/g, "\n").split("\n");
  const blocks = [];
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (line.trim() === "" || /^<empty-block\s*\/>$/.test(line.trim())) continue;
    if (/^```[^`]*$/.test(line)) {
      const end = lines.indexOf("```", i + 1);
      if (end === -1) { unconvertible = true; break; }
      blocks.push({ text: lines.slice(i, end + 1).join("\n"), list: false });
      i = end;
      continue;
    }
    if (/^<details(?: color="[a-z_]+")?>$/.test(line)) {
      const summary = /^<summary>([\s\S]*)<\/summary>$/.exec(lines[i + 1] ?? "")?.[1] ?? "";
      const children = [];
      let j = i + 2;
      for (; j < lines.length && lines[j] !== "</details>"; j++) children.push(lines[j].replace(/^\t/, ""));
      i = j;
      if (PROPOSAL_TOGGLES[summary]) { flags[PROPOSAL_TOGGLES[summary]] = true; continue; }
      blocks.push({ text: `<details>\n<summary>${inline(summary)}</summary>\n${children.filter((c) => c.trim() !== "").map((c) => inline(item(c))).join("\n")}\n</details>`, list: true });
      continue;
    }
    if (/^<callout(?:\s[^>]*)?>$/.test(line)) {
      const end = lines.indexOf("</callout>", i + 1);
      const icon = /\sicon="([^"]*)"/.exec(line)?.[1];
      const inside = end === -1 ? [] : lines.slice(i + 1, end);
      if (inside.length !== 1 || !/^\t[^\t]/.test(inside[0]) || (icon !== undefined && !/^\p{Extended_Pictographic}\uFE0F?$/u.test(icon))) { unconvertible = true; break; }
      blocks.push({ text: `> ${icon === undefined ? "" : `${icon} `}${inline(inside[0].slice(1))}`, list: false });
      i = end;
      continue;
    }
    if (/^\s*<(?!details|summary|\/details|mention-|date\b|span\b|br\b)[a-z][\w-]*[\s>/]/i.test(line) || /\{toggle=|^#### |^!\[|^\$\$/.test(line)) unconvertible = true; // a table, columns, an embed…
    const list = /^(\t*)(?:[-*+] |\d+\. )/.test(line);
    blocks.push({ text: inline(item(line)), list });
  }
  if (unconvertible) return { body_markdown: null, unconvertible: true, ...flags };
  let out = "";
  blocks.forEach((b, k) => { out += k === 0 ? b.text : `${b.list && blocks[k - 1].list ? "\n" : "\n\n"}${b.text}`; });
  return { body_markdown: out === "" ? "" : `${out}\n`, unconvertible: false, ...flags };
}

/** The group of each option of the Tasks database's Status property: `{ "Done": "complete", … }`. */
async function statusGroups(guard, tasksDatabase, statusName) {
  if (!tasksDatabase || !statusName) return {};
  const db = await guard.call("GET", `/databases/${tasksDatabase}`, undefined, "pull: tasks status groups");
  const ds = await guard.call("GET", `/data_sources/${db.data_sources[0].id}`, undefined, "pull: tasks status groups");
  const status = ds.properties?.[statusName];
  if (status?.type !== "status") return {};
  const nameOf = Object.fromEntries((status.status.options ?? []).map((o) => [o.id, o.name]));
  const out = {};
  for (const g of status.status.groups ?? []) for (const id of g.option_ids ?? []) out[nameOf[id]] = GROUP[String(g.name).toLowerCase()] ?? null;
  return out;
}

const notFound = (e) => e?.name === "Refused" || /\b404\b|object_not_found/.test(String(e?.message));

/** The rows file of a pull: `{ rows }` in §5.14.1's row format. */
export async function pulledRows({ cli, guard, brainJson, databases, rows }) {
  const out = [];
  // Tracked tasks (§5.14.1 "Tracked tasks"): `brain sync tracked`, then each page by its id.
  const tracked = cli(["sync", "tracked"]);
  if (!tracked.json?.ok) throw new Error(`brain sync tracked: ${tracked.json?.error?.code ?? "no JSON"}`);
  const map = brainJson?.notion?.tasks?.properties ?? {};
  const [titleName, statusName] = [map.title || "Name", map.status || null];
  const groups = tracked.json.data.tracked.length ? await statusGroups(guard, databases.tasks, statusName) : {};
  for (const t of tracked.json.data.tracked) {
    let page;
    try { page = await guard.call("GET", `/pages/${t.page_id}`, undefined, "pull: tracked task"); }
    catch (e) {
      if (notFound(e)) out.push({ database: "tasks", page_id: t.page_id, last_edited: null, properties: {}, unreadable: true });
      continue; // another failure passes no row (§5.14.1)
    }
    const status = statusName ? page.properties?.[statusName] : null;
    const name = status ? (status.status ?? status.select)?.name ?? null : undefined;
    out.push({
      database: "tasks", page_id: t.page_id, last_edited: page.last_edited_time,
      properties: { [titleName]: textOf(page.properties?.[titleName]) || null, ...(statusName ? { [statusName]: name } : {}) },
      status_group: status?.type === "status" && name !== null ? groups[name] ?? null : null,
      ...(page.in_trash || page.archived ? { gone: true } : {}),
    });
  }
  // Documents whose text Notion may hold (§5.14.7): promoted and workflow Documents, and reports, with their Brain ID.
  for (const r of rows.filter((x) => x.database === "Documents" && x.props["Brain ID"] && WORDING_ORIGINS.has(x.props.Origin))) {
    const id = dashed(r.page);
    const page = await guard.call("GET", `/pages/${id}`, undefined, "pull: wording");
    const md = await guard.call("GET", `/pages/${id}/markdown`, undefined, "pull: wording");
    const body = convertMarkdown(md.markdown);
    // Accepted at in UTC, as the CLI takes a timestamp (a date with no time is midnight UTC).
    const start = page.properties?.["Accepted at"]?.date?.start ?? null;
    const at = start === null ? null : `${new Date(/T/.test(start) ? start : `${start}T00:00:00Z`).toISOString().slice(0, 19)}Z`;
    out.push({ database: "documents", page_id: id, last_edited: page.last_edited_time, properties: { "Brain ID": r.props["Brain ID"] }, wording: {
      accepted: page.properties?.Accepted?.checkbox === true, accepted_at: at, page_edited_at: page.last_edited_time,
      body_markdown: body.body_markdown, unconvertible: body.unconvertible || Boolean(md.truncated) || (md.unknown_block_ids?.length ?? 0) > 0,
      pending_revision: body.pending_revision, pending_refresh: body.pending_refresh,
    } });
  }
  return { rows: out };
}

/**
 * A plan's updates without the goals' Progress the space computes (CC-447): Progress is Notion-owned (cli.md §5.14.4,
 * the goals row of the table) and a rollup of the key results that only Notion evaluates, so a pull takes it in on
 * every goal; the seed plants no Progress, and `expected-brain.json` counts none. An update set aside carries
 * `notion_fields.progress` and no `key_results`; a goal update that also moves a key result stays.
 */
export function withoutComputedProgress(plan) {
  const computed = (u) => u.id?.startsWith("gol-") && u.notion_fields && Object.hasOwn(u.notion_fields, "progress") && !u.notion_fields.key_results && Object.keys(u).every((k) => k === "id" || k === "notion_fields");
  const aside = plan.updates.filter(computed);
  return { plan: { ...plan, updates: plan.updates.filter((u) => !computed(u)) }, aside: aside.length };
}
