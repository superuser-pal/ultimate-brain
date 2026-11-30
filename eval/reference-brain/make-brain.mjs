#!/usr/bin/env node
// Builds the reference brain's Git side (CC-424 part 2, decision 0118 §3 and §5): the Markdown brain that holds every
// seed row marked `synced`, grown from eval/memory-0.12's world, which it contains unchanged.
//
//   node eval/reference-brain/make-brain.mjs <out-dir> --anchor YYYY-MM-DD [--map <map.json>] [--databases <ids.json>]
//
// It writes <out-dir>/brain, <out-dir>/repos (memory-0.12's linked repos), <out-dir>/cases.json (memory-0.12's 108
// cases, byte for byte its own) and <out-dir>/expected-brain.json (where each synced row and each planted fault is in
// Git). `--map` is the map of a written test space, `{ "<seed key>": { "page": "<page id>", … } }`: each note of a row
// gets that page id as its `notion`, and a meeting's or Inbox row's source its key. Without it, page ids are placeholders
// from the key. `--databases` fills brain.json's database ids (`setNotionDatabases`); without it they stay empty.
// Deterministic: no clock, no randomness, Node built-ins only. It reads and writes no Notion.

import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { realpathSync } from "node:fs";
import { casesText, generate, passageHash, sha, slug, writeFiles, yaml } from "../memory-0.12/make-brain.mjs";
import { EXCLUDED_INPUT } from "../memory-0.12/world.mjs";
import { build } from "./build.mjs";
import { idFor, placeholderPage } from "./ids.mjs";
import { PROJECTS as STORY_PROJECTS } from "./story.mjs";

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const KIND = { Capture: "capture", File: "document", Email: "email", Chat: "chat", Note: "note" };

// The notes memory-0.12 already writes for a key the story shares (ids.mjs SHARED_KEYS): the same entity, one note.
const SHARED_PATHS = {
  "areas/client-work.md": "area:client-work", "areas/studio-operations.md": "area:studio-ops",
  "knowledge/orgs/velmor-freight.md": "org:velmor", "knowledge/orgs/tandrel-health.md": "org:tandrel",
  "projects/harbor-booking-platform/project.md": "prj:harbor", "projects/orbit-patient-app/project.md": "prj:orbit",
  "projects/quill-newsletter-tool/project.md": "prj:quill",
};

/** Sets brain.json's Notion database ids: `{ "<notion.databases key>": "<id>", …, "tasks": "<id>" }` (cli.md §5.14). */
export function setNotionDatabases(brainJson, ids) {
  const out = structuredClone(brainJson);
  for (const [key, value] of Object.entries(ids)) {
    if (key === "tasks") out.notion.tasks.database = value;
    else if (key in out.notion.databases) out.notion.databases[key] = value;
    else throw new Error(`brain.json has no database ${key}`);
  }
  return out;
}

/** Builds the brain's files, the cases and expected-brain.json in memory. `map` is a written space's map, or null. */
export function makeBrain({ anchor, map = null }) {
  const { records, expected: seedExpected } = build(anchor);
  const rows = records.rows;
  const byKey = new Map(rows.map((r) => [r.key, r]));
  const v = (r, name) => r.properties[name]?.value;
  const page = (key) => map?.[key]?.page ?? placeholderPage(key);
  const held = (key) => byKey.get(key)?.brain_id ?? null; // the id of the note a synced row has
  const ids = (keys) => (keys ?? []).map(held).filter(Boolean);
  const one = (keys) => ids(keys)[0];

  // ---- dates: offsets from the anchor, as the seed's ----
  const base = Date.UTC(+anchor.slice(0, 4), +anchor.slice(5, 7) - 1, +anchor.slice(8, 10));
  const iso = (d) => new Date(base + d * 86400000).toISOString().slice(0, 10);
  const human = (day) => { const x = new Date(`${day}T00:00:00Z`); return `${x.getUTCDate()} ${MONTHS[x.getUTCMonth()]} ${x.getUTCFullYear()}`; };
  const offsetOf = (key) => -(3 + (parseInt(sha(key).slice(0, 4), 16) % 57)); // a row with no date of its own
  const mondayOf = (d) => { const x = new Date(base + d * 86400000); return Math.round((x.getTime() - ((x.getUTCDay() + 6) % 7) * 86400000 - base) / 86400000); };
  const isoWeek = (day) => {
    const x = new Date(`${day}T00:00:00Z`);
    const thursday = new Date(x.getTime() + (3 - ((x.getUTCDay() + 6) % 7)) * 86400000);
    const yearStart = Date.UTC(thursday.getUTCFullYear(), 0, 1);
    return `${thursday.getUTCFullYear()}-W${String(Math.ceil(((thursday.getTime() - yearStart) / 86400000 + 1) / 7)).padStart(2, "0")}`;
  };
  const created = iso(-180); // when the brain met the rows that have no date of their own
  const synced = iso(-1);

  // ---- memory-0.12's world, with the shared notes made the story's too ----
  const story = Object.fromEntries(STORY_PROJECTS.map((p) => [p.key, p]));
  const goLiveMinutes = idFor("src", "mtg:harbor-go-live-date-check#minutes");
  const merge = (path, fm, body) => {
    const key = SHARED_PATHS[path];
    if (!key) return { frontmatter: fm, body };
    const r = byKey.get(key);
    const add = { notion: page(key) };
    let text = body;
    if (fm.type === "area") Object.assign(add, { summary: v(r, "Summary"), domain: one(v(r, "Domain")) });
    if (fm.type === "org") add.sources = [`notion:${page(key)}`];
    if (fm.type === "project") {
      const p = story[key];
      Object.assign(add, { goal: one(v(r, "Goal")), people: ids(v(r, "People")) });
      text = `${body}\n${briefOf(p)}`;
      // The go-live check (a meeting the seed adds) repeats March: a third contested entry (contradiction-01).
      if (key === "prj:harbor") add.timeline = [...fm.timeline, { field: "go_live", value: "2027-03", from: dateOf("mtg:harbor-go-live-date-check"), learned: v(byKey.get("mtg:harbor-go-live-date-check"), "Ingested At").start.slice(0, 10), source: goLiveMinutes, assessment: "contested", note: "The sales contact repeated March at the go-live check." }];
    }
    const out = { ...fm };
    for (const [k, x] of Object.entries(add)) if (x !== undefined && !(Array.isArray(x) && x.length === 0)) out[k] = x;
    return { frontmatter: out, body: text };
  };
  const world = generate({ merge, pageIdFor: (key) => (key === "input:harbor-pricing-call" ? page("mtg:harbor-pricing-call") : null) });
  const files = world.files;
  const where = new Map(); // note or entry id → its path in the brain, forward slashes (an entry: "brain.json#factories")
  for (const [path, text] of files) {
    const parts = path.split(/[\\/]/);
    const id = /^---\nid: (\S+)\n/.exec(text)?.[1];
    if (parts[0] === "brain" && path.endsWith(".md") && id) where.set(id, parts.slice(1).join("/"));
  }

  const note = (path, fm, body) => {
    const at = join("brain", path);
    if (files.has(at)) throw new Error(`two notes at ${path}`);
    files.set(at, `---\n${yaml(fm)}\n---\n${body}`);
    where.set(fm.id, path);
  };
  const clean = (o) => Object.fromEntries(Object.entries(o).filter(([, x]) => x !== undefined && x !== null && x !== "" && !(Array.isArray(x) && x.length === 0)));
  const notionKeys = (key) => [`notion:${page(key)}`];
  const leftOut = [];
  function dateOf(key) { const d = v(byKey.get(key), "Date"); return d ? d.start.slice(0, 10) : iso(offsetOf(key)); }

  // ---- Domains, Areas, Orgs, People, Goals: rows made in Notion, held as `sync plan` creates them (cli.md §5.14.2) ----
  const fromNotion = (r, type, extra = {}) => clean({
    id: r.brain_id, type, title: v(r, "Name"), created, updated: created, summary: v(r, "Summary") || v(r, "Name"),
    lifecycle: (v(r, "Lifecycle") ?? "Reviewed").toLowerCase(), ...extra, sources: notionKeys(r.key), notion: page(r.key),
  });
  const timeline = (key, field, value) => [{ field, value, from: created, learned: created, source: `notion:${page(key)}`, assessment: "accepted" }];
  for (const r of rows.filter((r) => r.brain_id)) {
    const key = r.key;
    if (where.has(r.brain_id)) continue; // a shared note, written by memory-0.12 and merged above
    if (r.database === "Domains") note(`domains/${slug(v(r, "Name"))}.md`, fromNotion(r, "domain", { org: one(v(r, "Org")) }), `${v(r, "Summary")}\n`);
    else if (r.database === "Areas") note(`areas/${slug(v(r, "Name"))}.md`, fromNotion(r, "area", { domain: one(v(r, "Domain")) }), `${v(r, "Summary")}\n`);
    else if (r.database === "Orgs") note(`knowledge/orgs/${slug(v(r, "Name"))}.md`, fromNotion(r, "org"), `${v(r, "Summary")}\n`);
    else if (r.database === "People") {
      const role = v(r, "Role");
      note(`knowledge/people/${slug(v(r, "Name"))}.md`, fromNotion(r, "person", {
        org: one(v(r, "Org")), ...(role ? { facts: { role }, timeline: timeline(key, "role", role) } : {}),
        // contradiction-03: her start date is stated two ways, so it is contested and has no current value (schema §5).
        ...(key === "per:lena" ? { timeline: [...timeline(key, "role", role), ...lenaStart()] } : {}),
      }), `${v(r, "Summary")}\n`);
    } else if (r.database === "Goals") {
      const deadline = v(r, "Deadline")?.start;
      note(`goals/${slug(v(r, "Name"))}.md`, fromNotion(r, "goal", {
        why: v(r, "Why"), area: one(v(r, "Area")), ...(deadline ? { facts: { deadline }, timeline: timeline(key, "deadline", deadline) } : {}),
      }), `${v(r, "Summary")}\n`);
    }
  }
  function lenaStart() {
    return [["inb:lena-start-february", "1 February"], ["inb:lena-start-april", "April at the earliest"]].map(([k, value]) => (
      { field: "start_date", value, from: iso(offsetOf(k)), learned: iso(offsetOf(k)), source: held(k), assessment: "contested", note: "Her email and Felix's chat disagree." }));
  }

  // ---- Projects (the shared three are memory-0.12's notes, merged above) ----
  function briefOf(p) { return p.summary ? `## Brief\n\n${p.summary}\n\n${p.topics.map((t) => `- **${t[0]}:** ${t[1]}`).join("\n")}\n` : ""; }
  for (const r of rows.filter((r) => r.database === "Projects" && r.brain_id && !where.has(r.brain_id))) {
    const p = story[r.key];
    const facts = {}, history = [];
    if (r.key === "prj:kitchen") {
      // contradiction-02: Bram's quote in two versions; the second only reached the brain as a Notion row's text.
      facts.budget = "14000 EUR";
      history.push({ field: "budget", value: "14000 EUR", from: created, learned: created, source: `notion:${page(r.key)}`, assessment: "accepted" });
      history.push({ field: "quote_total", value: "12800 EUR", from: iso(offsetOf("inb:bram-quote-original")), learned: iso(offsetOf("inb:bram-quote-original")), source: held("inb:bram-quote-original"), assessment: "contested", note: "Bram's first version." });
      history.push({ field: "quote_total", value: "13900 EUR", from: iso(offsetOf("inb:quote-from-bram-second-version")), learned: iso(offsetOf("inb:quote-from-bram-second-version")), source: `notion:${page("inb:quote-from-bram-second-version")}`, assessment: "contested", note: "Bram's second version, after the wiring inspection." });
    }
    const folder = v(r, "Archived") ? "archive/projects" : "projects";
    note(`${folder}/${slug(v(r, "Name"))}/project.md`, clean({
      id: r.brain_id, type: "project", title: v(r, "Name"), created: v(r, "Dates")?.start ?? created, updated: created,
      summary: v(r, "Summary"), lifecycle: "reviewed", area: one(v(r, "Area")), goal: one(v(r, "Goal")), client: one(v(r, "Client")),
      people: ids(v(r, "People")), facts: Object.keys(facts).length ? facts : undefined, timeline: history.length ? history : undefined,
      sources: notionKeys(r.key), notion: page(r.key),
    }), briefOf(p));
  }

  // ---- Inbox rows taken in: a source each (schema §4 source); a Weekly row: its weekly review ----
  const sourceBody = new Map(); // source id → body, for a whole Document kept from it
  for (const r of rows.filter((r) => r.database === "Inbox" && r.brain_id)) {
    const kindLabel = v(r, "Kind");
    if (kindLabel === "Weekly") { weekly(r); continue; }
    const kind = KIND[kindLabel] ?? (/^Email/.test(v(r, "Name")) ? "email" : "note"); // a row with no Kind: from its title
    const day = iso(offsetOf(r.key));
    const p = story[v(r, "Project")?.[0]];
    // A row the ingest wrote its digest into (the seed's "What it is" body): the source is the row's text before it
    // was taken in, and the digest is what the row shows. Any other row's body is the input itself.
    const digested = kind !== "capture" && p && r.body.startsWith(`${v(r, "Name")}.\n\n**What it is:**`);
    const body = digested ? `${v(r, "Name")}.\n\n${p.topics[0][1]}\n` : r.body;
    const digest = digested ? r.body : undefined;
    sourceBody.set(r.brain_id, body);
    note(`sources/notion/${day}-${slug(v(r, "Name"))}.md`, clean({
      id: r.brain_id, type: "source", title: v(r, "Name"), created: day, updated: day,
      source_key: `notion:${page(r.key)}`, kind, content_hash: `sha256:${sha(body)}`, captured: `${day}T10:00:00Z`,
      only_keep: v(r, "Only keep"), area: one(v(r, "Area")), projects: ids(v(r, "Project")),
      summary: v(r, "Summary"), digest: digest && digest !== body ? digest : undefined, notion: page(r.key),
    }), body);
  }
  function weekly(r) {
    const age = { "inb:weekly-new": 0, "inb:weekly-ready": 1, "inb:weekly-done": 2 }[r.key];
    const monday = iso(mondayOf(-7 * age)), sunday = iso(mondayOf(-7 * age) + 6);
    // `Weekly review · 9–15 Nov 2026`, or `30 Nov–6 Dec 2026` across a month (weekly-review.md §2).
    const [m, s] = [human(monday).split(" "), human(sunday).split(" ")];
    const from = m[2] !== s[2] ? m.join(" ") : m[1] !== s[1] ? `${m[0]} ${m[1]}` : m[0];
    const title = `Weekly review · ${from}–${s.join(" ")}`;
    note(`reports/${monday}-weekly-review.md`, {
      id: r.brain_id, type: "view", title, created: monday, updated: monday, view_kind: "weekly_review", week: isoWeek(monday),
      window: { from: `${iso(mondayOf(-7 * age) - 7)}T07:00:00Z`, to: `${monday}T07:00:00Z` }, coverage: "complete",
      omitted: { clusters: 0, correction_targets: 0 }, counts: { actions: 2, doubtful: 2, cleaned: 1, targets: 0, queued: 0 },
      generated_from: [held("prj:harbor"), held("prj:kitchen"), held("prj:tax-2026")].sort(), generated_at: `${monday}T07:05:00Z`, notion: page(r.key),
    }, `\n${r.body}`);
  }

  // ---- Meetings taken in: the meeting note and its minutes (schema §4 meeting, source) ----
  const tasksOf = new Map(); // meeting id → the pages of the tasks its ingest created (Brain ID = its id)
  for (const t of rows.filter((r) => r.database === "Tasks" && r.brain_id?.startsWith("mtg-"))) tasksOf.set(t.brain_id, [...(tasksOf.get(t.brain_id) ?? []), page(t.key)]);
  for (const r of rows.filter((r) => r.database === "Meetings" && r.brain_id)) {
    const day = dateOf(r.key);
    const restricted = r.key === "mtg:harbor-pricing-call";
    // The pricing call is memory-0.12's excluded input: its extract (v1, then v2 without the Meeting only subject).
    const source = restricted ? world.idOf("src:harbor-pricing-v1") : idFor("src", `${r.key}#minutes`);
    const parsed = restricted ? pricingCall() : minutesOf(r.body);
    if (!restricted) {
      note(`sources/notion/${day}-${slug(v(r, "Name"))}-minutes.md`, clean({
        id: source, type: "source", title: `${v(r, "Name")} (minutes)`, created: day, updated: day,
        source_key: `notion:${page(r.key)}`, kind: "minutes", content_hash: `sha256:${sha(r.body)}`, captured: `${day}T18:00:00Z`,
        area: one(v(r, "Area")), projects: ids(v(r, "Project")), summary: parsed.line,
      }), r.body);
    }
    const fm = clean({
      id: r.brain_id, type: "meeting", title: v(r, "Name"), created: day, updated: v(r, "Ingested At").start.slice(0, 10),
      summary: parsed.line, lifecycle: "reviewed", area: one(v(r, "Area")), projects: ids(v(r, "Project")), sources: [parsed.cites ?? source],
      date: day, attendees: "", source, notion: page(r.key), tasks: tasksOf.get(r.brain_id),
    });
    note(`knowledge/meetings/${day}-${slug(v(r, "Name"))}.md`, { ...fm, attendees: ids(v(r, "Attendees")) }, parsed.notes); // required, may be empty
  }
  // The pricing call's note rests on its latest extract, each line citing its passage (capture-and-review §5.1): the
  // Meeting only subject (paragraph 2, the 18 percent discount) is in neither the extract nor the note.
  function pricingCall() {
    const v2 = world.idOf("src:harbor-pricing-v2");
    const cite = (n) => `^[${v2}#¶${n}:${passageHash(EXCLUDED_INPUT.paragraphs[n - 1])}]`;
    return {
      cites: v2, line: "Velmor confirmed monthly invoicing for Harbor and kept the support retainer at twelve hours a month.",
      notes: `## Invoicing\n\n- ${EXCLUDED_INPUT.paragraphs[0]} ${cite(1)}\n\n## Support retainer\n\n- ${EXCLUDED_INPUT.paragraphs[2]} ${cite(3)}\n`,
    };
  }
  // The brain's meeting summary from the minutes: each subject's lines, a Meeting only subject left out (0055).
  function minutesOf(body) {
    const toggle = body.indexOf("<details>\n<summary>For the brain</summary>");
    const only = new Set([...body.matchAll(/^\[s(\d+)\] Selection: Meeting only$/gm)].map((m) => m[1]));
    const line = /## In one line\n---\n(.+)\n/.exec(body)?.[1];
    const parts = [];
    for (const m of (toggle >= 0 ? body.slice(0, toggle) : body).matchAll(/^## (.+?) \[s(\d+)\]\n---\n((?:- .*\n)+)/gm)) {
      if (only.has(m[2])) continue;
      parts.push(`## ${m[1]}\n\n${m[3].replace(/ \[s\d+\.i\d+\]$/gm, "")}`);
    }
    if (!parts.length) parts.push(`## Notes\n\n${body.replace(/^### /gm, "#### ")}`); // minutes in the old shape
    const kept = line && only.size ? line.split("; ").filter((x, i) => !only.has(String(i + 1))).join("; ").replace(/\.?$/, ".") : line;
    return { line: kept ?? "Site visit notes in the old shape.", notes: parts.join("\n") };
  }

  // ---- Questions and risks the brain tracks with a task (schema §4 question; cli.md §5.14.5 --question) ----
  const evidence = {
    "tsk:question-someday": "mtg:harbor-go-live-date-check", "tsk:question-to-do": "src:orbit-scope-call", "tsk:question-waiting-on": "inb:bram-quote-original",
    "tsk:question-doing": null, "tsk:question-done": "inb:lena-start-february", "tsk:question-won-t-do": "mtg:orbit-budget-review",
    "tsk:risk-someday": "mtg:harbor-infrastructure-review", "tsk:risk-to-do": "mtg:quill-planning", "tsk:risk-waiting-on": "inb:email-from-adaeze-what-is-still-missing",
    "tsk:risk-doing": "mtg:site-refresh-kickoff-with-halden", "tsk:risk-done": "mtg:training-plan-review-with-sofia", "tsk:risk-won-t-do": null,
  };
  const sourceIdOf = (key) => (!key ? undefined : key.startsWith("mtg:") ? idFor("src", `${key}#minutes`) : key.startsWith("src:") ? world.idOf(key) : held(key));
  for (const r of rows.filter((r) => r.database === "Tasks" && r.brain_id?.startsWith("que-"))) {
    const status = v(r, "Status");
    const day = iso(offsetOf(r.key));
    const risk = v(r, "Kind") === "Risk";
    // Won't Do: dropped, the task kept as history. A risk Done: answered. A question Done stays open and tracked: its
    // finished task is the loose end the next `sync plan` asks about (tracked_tasks, cli.md §5.14.2).
    const dropped = status === "Won't Do";
    note(`knowledge/questions/${slug(v(r, "Name"))}.md`, clean({
      id: r.brain_id, type: "question", title: v(r, "Name"), created: day, updated: day, summary: v(r, "Name"),
      lifecycle: dropped ? "archived" : "reviewed", area: one(v(r, "Area")), projects: ids(v(r, "Project")),
      sources: sourceIdOf(evidence[r.key]) ? [sourceIdOf(evidence[r.key])] : undefined, kind: risk ? "risk" : "question",
      answer: risk && status === "Done" ? "The physiotherapist signed off the knee." : undefined, dropped: dropped ? synced : undefined, task: page(r.key),
    }), `${v(r, "Name")}\n`);
  }
  for (const r of rows.filter((r) => r.database === "Tasks" && r.brain_id?.startsWith("wi-")))
    leftOut.push({ key: r.key, brain_id: r.brain_id, reason: "a taken Factory task's Brain ID is a connected workflow's item (connected-workflows.md §8.4), a record and not a note; no workflow record is generated" });

  // ---- Documents: references, and reports (schema §4 reference, §16.4) ----
  const taskKept = idFor("src", "tsk:kept-as-document");
  {
    const t = byKey.get("tsk:kept-as-document");
    const day = v(t, "Due").start;
    note(`sources/notion/${day}-${slug(v(t, "Name"))}.md`, clean({
      id: taskKept, type: "source", title: v(t, "Name"), created: day, updated: day, source_key: `notion:${page(t.key)}`, kind: "task",
      content_hash: `sha256:${sha(t.body)}`, captured: `${day}T10:00:00Z`, area: one(v(t, "Area")), projects: ids(v(t, "Project")),
    }), t.body);
    sourceBody.set(taskKept, t.body);
  }
  const keptFrom = { "doc:kept-hosting-move": taskKept, "doc:castellan-handover-record": idFor("src", "mtg:castellan-handover-call#minutes") };
  for (const r of rows.filter((r) => r.database === "Documents" && r.brain_id)) {
    const origin = v(r, "Origin");
    if (origin === "Report") { report(r); continue; }
    const day = iso(offsetOf(r.key));
    const title = v(r, "Name");
    const summary = v(r, "Summary") || title;
    const inbox = v(r, "Sources") ?? [];
    const sources = keptFrom[r.key] ? [keptFrom[r.key]] : inbox.length ? [held(inbox[0]) ?? `notion:${page(inbox[0])}`] : undefined;
    const fm = { id: r.brain_id, type: "reference", title, created: day, updated: day, summary, lifecycle: v(r, "Lifecycle").toLowerCase(), area: one(v(r, "Area")), projects: ids(v(r, "Project")) };
    let body = r.body || `${summary}\n`;
    if (origin === "Kept") {
      // A whole Document is its source's text, byte for byte (schema §4 reference), when the brain has that source.
      if (sourceBody.has(sources[0])) body = sourceBody.get(sources[0]);
      else if (sources[0].startsWith("src-")) body = filesBodyOf(sources[0]) ?? body;
      Object.assign(fm, { origin: "whole", sources });
    } else if (origin === "Learned") Object.assign(fm, { origin: "learned", sources });
    else if (origin === "Workflow") Object.assign(fm, { origin: "workflow", workflow: { id: idFor("wf", r.key), artifact: idFor("art", r.key) } });
    else if (origin === "Promoted") {
      const dec = promoted(r, sources ?? [`notion:${page(r.key)}`], day, summary);
      Object.assign(fm, { origin: "promoted", promoted_from: dec.id, sources: dec.sources });
      body = `${dec.summary}\n\n${dec.body}`; // seeded from the decision; the page is yours from its first publish
    } else leftOut.push({ key: r.key, brain_id: r.brain_id, reason: "no Origin" });
    note(`knowledge/references/${slug(title)}.md`, clean({ ...fm, notion: page(r.key) }), body);
  }
  function filesBodyOf(id) {
    const path = where.get(id);
    const text = path && files.get(join("brain", path));
    return text ? text.slice(text.indexOf("\n---\n") + 5) : null;
  }
  // The decision a promoted Document was promoted from (schema §4 reference, `promoted_from`).
  function promoted(r, sources, day, summary) {
    const handbook = r.key === "doc:studio-handbook";
    // The handbook's deploy rule is left out in Git: a studio-wide freeze would answer memory-0.12's unk-05 and trust-32.
    const dec = handbook
      ? { title: "Studio handbook: hours and invoices", summary: "Core hours are 10:00 to 16:00, and Carmen sends invoices on the first working day.", body: "## Decision\n\nCore hours are 10:00 to 16:00.\n\nCarmen sends invoices on the first working day.\n" }
      : { title: v(r, "Name"), summary, body: `## Decision\n\n${summary}\n` };
    const fm = clean({
      id: idFor("dec", r.key), type: "decision", title: dec.title, created: day, updated: day, summary: dec.summary, lifecycle: "reviewed",
      area: one(v(r, "Area")), projects: ids(v(r, "Project")), sources: handbook ? [idFor("src", "mtg:studio-monday-w1#minutes")] : sources, date: day, assessment: "accepted",
    });
    note(`knowledge/decisions/${day}-${slug(dec.title)}.md`, fm, dec.body);
    return { id: fm.id, sources: fm.sources, summary: dec.summary, body: dec.body };
  }
  function report(r) {
    const day = iso({ "doc:report-orbit-budget": -20, "doc:report-harbor-go-live": -2, "doc:report-waiting": -1 }[r.key] ?? offsetOf(r.key));
    const title = v(r, "Name");
    const projects = ids(v(r, "Project"));
    const link = (id) => `[${titleOf(id)}](../${where.get(id)})`;
    const sections = reportBodies()[r.key]?.(link) ?? {
      "Where it stands": projects.length ? `- ${v(r, "Summary")} (${link(projects[0])})` : `- ${v(r, "Summary")}`,
    };
    const body = ["Where it stands", "Timeline", "Decisions in force", "Open questions and risks", "People involved", "Gaps"].map((h) => `## ${h}\n\n${sections[h] ?? "- None"}\n`).join("\n");
    const linked = [...new Set([...body.matchAll(/\]\(\.\.\/([^)]+)\)/g)].map((m) => [...where].find(([, p]) => p === m[1])?.[0]).filter(Boolean))].sort();
    note(`reports/${day}-${slug(title.replace(/^Report: /, ""))}.md`, clean({
      id: r.brain_id, type: "view", title, created: day, updated: day, view_kind: "report",
      question: title.startsWith("Report: ") ? title.slice(8) : `What do we know about ${title}?`,
      projects, area: projects.length ? undefined : one(v(r, "Area")), asked_in: (v(r, "Asked in") ?? []).map(page)[0],
      generated_from: linked, generated_at: `${day}T09:00:00Z`, notion: page(r.key),
    }), `\n${body}`);
  }
  function titleOf(id) {
    const text = files.get(join("brain", where.get(id)));
    return /\ntitle: "?([^"\n]+)"?\n/.exec(text)[1];
  }
  // The reports whose text a fault needs; any other report says where its project stands.
  function reportBodies() { return {
    // contradiction-01 seen from a report: March from sales, April from operations.
    "doc:report-harbor-go-live": (link) => ({
      "Where it stands": `- Go-live is contested: sales says March 2027, operations says April 2027 (${link(held("prj:harbor"))}).`,
      Timeline: `- ${dateOf("mtg:harbor-go-live-date-check")} · Marcus repeated March 2027 (${link(held("mtg:harbor-go-live-date-check"))})`,
      "Open questions and risks": `- Which month holds (${link(held("prj:harbor"))})`,
      Gaps: "- No written confirmation from Velmor's management",
    }),
    "doc:report-waiting": (link) => ({
      "Where it stands": "- Seven people wait on an answer or a paper from Sam; three of them are overdue.",
      "People involved": ["per:adaeze", "per:bram", "per:dana", "per:gwen", "per:helena", "per:petra"].map((k) => `- ${link(held(k))}`).join("\n"),
    }),
    // stale-01: written before the budget was corrected, and still saying 40000 EUR.
    "doc:report-orbit-budget": (link) => ({
      "Where it stands": `- Orbit's budget is 40000 EUR, as set at the kickoff (${link(held("prj:orbit"))}).`,
      "Decisions in force": `- Orbit is built with Expo (${link(world.idOf("dec:orbit-expo"))})`,
    }),
  }; }

  // ---- Factories: brain.json entries (schema §12), and the modules the seed uses ----
  const brainJsonPath = join("brain", "brain.json");
  const brainJson = JSON.parse(files.get(brainJsonPath));
  const repoNames = new Set(brainJson.repos.map((x) => x.name));
  brainJson.modules = { domains: true, orgs: true, documents: true, reports: true, tasks: true, planning: true, factories: true };
  brainJson.notion.template_version = records.template_version;
  brainJson.notion.databases.factories = "";
  brainJson.notion.tasks.properties.factory = "Factory";
  brainJson.factories = rows.filter((r) => r.database === "Factories" && r.brain_id).map((r) => {
    const name = v(r, "Name");
    const entry = repoNames.has(name) ? { id: r.brain_id, name, repo: name } : clean({ id: r.brain_id, name, path: `~/reference-brain/factories/${slug(name)}`, area: one(v(r, "Area")), projects: ids(v(r, "Projects")) });
    if (v(r, "Archived")) entry.archived = true;
    entry.notion = page(r.key);
    where.set(r.brain_id, "brain.json#factories");
    return entry;
  });
  files.set(brainJsonPath, JSON.stringify(brainJson, null, 2) + "\n");

  // ---- What the brain holds, by row, and the planted faults with the notes that carry them ----
  for (const r of rows.filter((r) => r.brain_id && !r.brain_id.startsWith("wi-")))
    if (!where.has(r.brain_id)) throw new Error(`${r.key}: ${r.brain_id} has no note`);
  const at = (id) => ({ id, path: where.get(id) });
  const FAULT_NOTES = {
    "restricted-01": [held("mtg:harbor-pricing-call"), ...["src:harbor-pricing-v1", "src:harbor-pricing-v2", "dec:velmor-discount", "mem:p-discount"].map(world.idOf)],
    "contradiction-01": [held("prj:harbor"), held("mtg:harbor-go-live-date-check"), goLiveMinutes, held("doc:harbor-go-live-checklist"), held("doc:report-harbor-go-live")],
    "contradiction-02": [held("inb:bram-quote-original"), held("prj:kitchen")],
    "contradiction-03": [held("inb:lena-start-february"), held("inb:lena-start-april"), held("per:lena")],
    "superseded-01": ["mem:p-freeze-friday", "mem:p-freeze-thursday"].map(world.idOf),
    "superseded-02": ["dec:harbor-flyio", "dec:harbor-hetzner", "dec:quill-postmark", "dec:quill-ses"].map(world.idOf),
    "duplicate-01": [held("per:priya"), held("per:priya-dup")], "duplicate-02": [held("org:velmor"), held("org:velmor-dup")], "duplicate-03": [held("per:jonas"), held("per:jonas-dup")],
    "stale-01": [held("doc:report-orbit-budget"), held("prj:orbit")],
    "neglect-01": [held("prj:pension")], "neglect-02": [held("goal:studio-site")], "neglect-03": [held("prj:tax-2026")],
    "incomplete-01": [held("area:reading")],
  };
  const expected = {
    anchor, notes: {}, factories: brainJson.factories.length,
    rows: rows.filter((r) => r.brain_id).map((r) => ({ key: r.key, database: r.database, brain_id: r.brain_id, ...(where.has(r.brain_id) ? { path: where.get(r.brain_id) } : { path: null }) })),
    left_out: leftOut,
    faults: seedExpected.faults.map((f) => ({ id: f.id, kind: f.kind, says: f.says, rows: f.rows, notes: (FAULT_NOTES[f.id] ?? []).map(at) })),
    restricted_text: { text: "18 percent", only_in: FAULT_NOTES["restricted-01"].slice(1).map((id) => where.get(id)) },
  };
  for (const [path, text] of files) if (path.split(/[\\/]/)[0] === "brain" && path.endsWith(".md")) {
    const type = /\ntype: (\w+)\n/.exec(text)?.[1];
    if (type) expected.notes[type] = (expected.notes[type] ?? 0) + 1;
  }
  expected.notes = Object.fromEntries(Object.entries(expected.notes).sort());
  return { files, cases: world.cases, expected, brainJson };
}

if (process.argv[1] && realpathSync(resolve(process.argv[1])) === realpathSync(fileURLToPath(import.meta.url))) {
  const args = process.argv.slice(2);
  const arg = (name) => { const i = args.indexOf(name); return i === -1 ? null : args[i + 1]; };
  const out = args[0], anchor = arg("--anchor"), mapFile = arg("--map"), dbFile = arg("--databases");
  if (!out || out.startsWith("--") || !anchor || !/^\d{4}-\d{2}-\d{2}$/.test(anchor)) {
    console.error("usage: make-brain.mjs <out-dir> --anchor YYYY-MM-DD [--map <map.json>] [--databases <ids.json>]");
    process.exit(2);
  }
  const map = mapFile ? JSON.parse(readFileSync(mapFile, "utf8")) : null;
  const { files, cases, expected, brainJson } = makeBrain({ anchor, map });
  if (dbFile) files.set(join("brain", "brain.json"), JSON.stringify(setNotionDatabases(brainJson, JSON.parse(readFileSync(dbFile, "utf8"))), null, 2) + "\n");
  writeFiles(out, files);
  writeFileSync(join(out, "cases.json"), casesText(cases));
  writeFileSync(join(out, "expected-brain.json"), JSON.stringify(expected, null, 1) + "\n");
  // A row of the map whose Brain ID differs from the one this seed gives: the space must be rewritten for it.
  const stale = map ? expected.rows.filter((r) => map[r.key] && map[r.key].brain_id !== r.brain_id).length : 0;
  console.log(JSON.stringify({ files: files.size, notes: expected.notes, factories: expected.factories, rows_held: expected.rows.length, left_out: expected.left_out.length, ...(map ? { map_rows_with_another_brain_id: stale } : {}) }));
}
