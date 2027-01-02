#!/usr/bin/env node

import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { realpathSync } from "node:fs";
import { casesText, generate, passageHash, sha, slug, writeFiles, yaml } from "../memory-0.12/make-brain.mjs";
import { EXCLUDED_INPUT, SOURCES as MEMORY_SOURCES } from "../memory-0.12/world.mjs";
import { REPORTS as MEMORY_REPORTS } from "../memory-0.12/world-0.13.mjs";
import { parseNote } from "../../src/lib/notes.ts";
import { reportInputs, withoutFreshnessLine } from "../../src/lib/report-freshness.ts";
import { build } from "./build.mjs";
import { dayOffset, idFor, placeholderPage } from "./ids.mjs";
import { link, placeholderDatabases, remainderCounts } from "./link.mjs";
import { buildSeed } from "./seed.mjs";
import { ALIASES, PROJECTS as STORY_PROJECTS } from "./story.mjs";

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const KIND = { File: "document", Email: "email", Chat: "chat", Note: "note" };

const SHARED_PATHS = {
  "areas/client-work.md": "area:client-work", "areas/studio-operations.md": "area:studio-ops",
  "knowledge/orgs/velmor-freight.md": "org:velmor", "knowledge/orgs/tandrel-health.md": "org:tandrel",
  "projects/harbor-booking-platform/project.md": "prj:harbor", "projects/orbit-patient-app/project.md": "prj:orbit",
  "projects/quill-newsletter-tool/project.md": "prj:quill",
  ...Object.fromEntries(MEMORY_SOURCES.map((s) => [`sources/notion/${s.date}-${slug(s.title)}.md`, s.key])),
  ...Object.fromEntries(MEMORY_REPORTS.map((r) => [`reports/${r.date}-${r.slug}.md`, r.key])),
};

export function setNotionDatabases(brainJson, ids) {
  const out = structuredClone(brainJson);
  for (const [key, value] of Object.entries(ids)) {
    if (key === "tasks") out.notion.tasks.database = value;
    else if (key in out.notion.databases) out.notion.databases[key] = value;
    else throw new Error(`brain.json has no database ${key}`);
  }
  return out;
}

export function makeBrain({ anchor, map = null, databases = placeholderDatabases(), product }) {
  const { records, expected: seedExpected } = build(anchor);
  const seed = buildSeed();
  const rows = records.rows;
  const byKey = new Map(rows.map((r) => [r.key, r]));
  const raw = new Map(seed.rows.map((r) => [r.key, r]));
  const v = (r, name) => r.properties[name]?.value;
  const page = (key) => map?.[key]?.page ?? placeholderPage(key);
  const held = (key) => byKey.get(key)?.brain_id ?? null;
  const ids = (keys) => (keys ?? []).map(held).filter(Boolean);
  const one = (keys) => ids(keys)[0];

  const base = Date.UTC(+anchor.slice(0, 4), +anchor.slice(5, 7) - 1, +anchor.slice(8, 10));
  const iso = (d) => new Date(base + d * 86400000).toISOString().slice(0, 10);
  const human = (day) => { const x = new Date(`${day}T00:00:00Z`); return `${x.getUTCDate()} ${MONTHS[x.getUTCMonth()]} ${x.getUTCFullYear()}`; };
  const offsetOf = dayOffset;
  const mondayOf = (d) => { const x = new Date(base + d * 86400000); return Math.round((x.getTime() - ((x.getUTCDay() + 6) % 7) * 86400000 - base) / 86400000); };
  const isoWeek = (day) => {
    const x = new Date(`${day}T00:00:00Z`);
    const thursday = new Date(x.getTime() + (3 - ((x.getUTCDay() + 6) % 7)) * 86400000);
    const yearStart = Date.UTC(thursday.getUTCFullYear(), 0, 1);
    return `${thursday.getUTCFullYear()}-W${String(Math.ceil(((thursday.getTime() - yearStart) / 86400000 + 1) / 7)).padStart(2, "0")}`;
  };
  const created = iso(-180);
  const synced = iso(-1);

  const story = Object.fromEntries(STORY_PROJECTS.map((p) => [p.key, p]));
  const goLiveMinutes = idFor("src", "mtg:harbor-go-live-date-check#minutes");
  const merge = (path, fm, body) => {
    const key = SHARED_PATHS[path];
    if (fm.type === "source" && fm.kind === "minutes") { const { kind, ...rest } = fm; return { frontmatter: rest, body }; }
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
      if (key === "prj:harbor") add.timeline = [...fm.timeline, { field: "go_live", value: "2027-03", from: dateOf("mtg:harbor-go-live-date-check"), learned: v(byKey.get("mtg:harbor-go-live-date-check"), "Ingested At").start.slice(0, 10), source: goLiveMinutes, assessment: "contested", note: "The sales contact repeated March at the go-live check." }];
    }
    const out = { ...fm };
    for (const [k, x] of Object.entries(add)) if (x !== undefined && !(Array.isArray(x) && x.length === 0)) out[k] = x;
    return { frontmatter: out, body: text };
  };
  const world = generate({ product, merge, pageIdFor: (key) => (key === "input:harbor-pricing-call" ? page("mtg:harbor-pricing-call") : byKey.has(key) ? page(key) : null) });
  const files = world.files;
  const where = new Map();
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
  const special = {};
  const pathOfKey = (key) => { const path = where.get(held(key) ?? special[key] ?? world.idOf(key)); if (!path) throw new Error(`no note for ${key}`); return path; };
  const gitBody = (text) => text.replace(/\{iso:(-?\d+)\}/g, (_, d) => iso(+d))
    .replace(/\[([^\]]+)\]\(\{\{page:([^}]+)\}\}\)/g, (_, title, key) => `[${title}](../${pathOfKey(key)})`)
    .replace(/\{\{note:([^|}]+)\|([^}]*)\}\}/g, (_, key, title) => `[${key.startsWith("prp:") ? "Show the change" : title}](../${pathOfKey(key)})`);
  const learnedFrom = new Map();
  for (const r of rows.filter((r) => r.database === "Inbox" && r.brain_id?.startsWith("src-"))) for (const k of v(r, "People") ?? []) learnedFrom.set(k, [...(learnedFrom.get(k) ?? []), r.brain_id]);
  function dateOf(key) { const d = v(byKey.get(key), "Date"); return d ? d.start.slice(0, 10) : iso(offsetOf(key)); }

  const fromNotion = (r, type, extra = {}) => clean({
    id: r.brain_id, type, title: v(r, "Name"), created, updated: created, summary: v(r, "Summary") || v(r, "Name"),
    lifecycle: (v(r, "Lifecycle") ?? "Reviewed").toLowerCase(), ...extra, sources: [...notionKeys(r.key), ...(learnedFrom.get(r.key) ?? [])], notion: page(r.key),
  });
  const timeline = (key, field, value) => [{ field, value, from: created, learned: created, source: `notion:${page(key)}`, assessment: "accepted" }];
  for (const r of rows.filter((r) => r.brain_id)) {
    const key = r.key;
    if (where.has(r.brain_id)) continue;
    if (r.database === "Domains") note(`domains/${slug(v(r, "Name"))}.md`, fromNotion(r, "domain", { org: one(v(r, "Org")) }), `${v(r, "Summary")}\n`);
    else if (r.database === "Areas") note(`areas/${slug(v(r, "Name"))}.md`, fromNotion(r, "area", { domain: one(v(r, "Domain")) }), `${v(r, "Summary")}\n`);
    else if (r.database === "Orgs") note(`knowledge/orgs/${slug(v(r, "Name"))}.md`, fromNotion(r, "org"), `${v(r, "Summary")}\n`);
    else if (r.database === "People") {
      const role = v(r, "Role");
      note(`knowledge/people/${slug(v(r, "Name"))}.md`, fromNotion(r, "person", {
        org: one(v(r, "Org")), ...(ALIASES[key] ? { aliases: ALIASES[key] } : {}), ...(role ? { facts: { role }, timeline: timeline(key, "role", role) } : {}),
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

  function briefOf(p) { return p.summary ? `## Project brief\n\n${p.summary}\n\n${p.topics.map((t) => `- **${t[0]}:** ${t[1]}`).join("\n")}\n` : ""; }
  for (const r of rows.filter((r) => r.database === "Projects" && r.brain_id && !where.has(r.brain_id))) {
    const p = story[r.key];
    const facts = { ...p.facts };
    const history = Object.keys(facts).sort().map((field) => ({ field, value: facts[field], from: created, learned: created, source: `notion:${page(r.key)}`, assessment: "accepted" }));
    if (r.key === "prj:kitchen") {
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

  const sourceBody = new Map();
  {
    const from = byKey.get("inb:lena-start-february"), day = iso(-9);
    special["prp:lena-start"] = idFor("prp", "prp:lena-start");
    note(`_proposals/${day}-lena-fischer-start-date.md`, {
      id: special["prp:lena-start"], type: "proposal", title: "Lena Fischer: start date", created: day, updated: day, kind: "update_fact", target: held("per:lena"), field: "start_date",
      after: "1 February", from: iso(offsetOf(from.key)), why: "Her email says she could start on 1 February.", source: from.brain_id, status: "pending", passages: [from.brain_id],
    }, "");
  }
  const weeks = [];
  for (const r of rows.filter((r) => r.database === "Inbox" && r.brain_id)) {
    const s = raw.get(r.key);
    if (where.has(r.brain_id)) continue;
    if (v(r, "Kind") === "Weekly") { weekly(r); continue; }
    const day = iso(offsetOf(r.key));
    const made = s.text !== undefined;
    const body = made ? s.text : r.body;
    const fm = { id: r.brain_id, type: "source", title: v(r, "Name"), created: day, updated: day };
    if (made && s.file) Object.assign(fm, { source_key: `file:sha256:${sha(`reference-brain-file:${r.key}`)}`, kind: "document", file_name: s.file, converter: "markitdown 0.1.8" });
    else if (made) Object.assign(fm, { source_key: `agent:claude-code/${day.replaceAll("-", "")}T100000Z-${slug(r.key)}`, kind: KIND[v(r, "Kind")] });
    else if (s.checked) Object.assign(fm, { source_key: `notion:${page(r.key)}`, kind: KIND[v(byKey.get(s.checked.from), "Kind")] });
    else Object.assign(fm, { source_key: `notion:${page(r.key)}`, kind: "capture" });
    sourceBody.set(r.brain_id, body);
    note(`sources/${made ? (s.file ? "files" : "text") : "notion"}/${day}-${slug(v(r, "Name"))}.md`, clean({
      ...fm, content_hash: `sha256:${sha(body)}`, captured: `${day}T10:00:00Z`,
      checked_from: s.checked ? held(s.checked.from) : undefined, changes: s.checked?.changes,
      only_keep: v(r, "Only keep"), area: one(v(r, "Area")), projects: ids(v(r, "Project")),
      summary: v(r, "Summary"), digest: made ? s.digest : undefined, notion: page(r.key),
    }), body);
  }
  weeklyState();
  function weekly(r) {
    const age = { "inb:weekly-new": 0, "inb:weekly-ready": 1, "inb:weekly-done": 2 }[r.key];
    const monday = iso(mondayOf(-7 * age)), sunday = iso(mondayOf(-7 * age) + 6);
    const [m, s] = [human(monday).split(" "), human(sunday).split(" ")];
    const from = m[2] !== s[2] ? m.join(" ") : m[1] !== s[1] ? `${m[0]} ${m[1]}` : m[0];
    const title = `Weekly review · ${from}–${s.join(" ")}`;
    note(`reports/${monday}-weekly-review.md`, {
      id: r.brain_id, type: "view", title, created: monday, updated: monday, view_kind: "weekly_review", week: isoWeek(monday),
      window: { from: `${iso(mondayOf(-7 * age) - 7)}T07:00:00Z`, to: `${monday}T07:00:00Z` }, coverage: "complete",
      omitted: { clusters: 0, correction_targets: 0 }, counts: { actions: 2, doubtful: 2, cleaned: 1, targets: 0, queued: 0 },
      generated_from: [held("prj:harbor"), held("prj:kitchen"), held("prj:tax-2026")].sort(), generated_at: `${monday}T07:05:00Z`, notion: page(r.key),
    }, `\n${gitBody(raw.get(r.key).body)}`);
    weeks.push({ age, week: isoWeek(monday), report: r.brain_id, path: `reports/${monday}-weekly-review.md`, from: `${iso(mondayOf(-7 * age) - 7)}T07:00:00Z`, to: `${monday}T07:00:00Z`, monday });
  }
  function weeklyState() {
    if (weeks.length === 0) return;
    const newest = weeks.reduce((a, b) => (a.age <= b.age ? a : b));
    const state = {
      version: 1,
      last_success: { week: newest.week, report: newest.report, covered_to: newest.to, covered_on_to: [], coverage: "complete" },
      weeks: Object.fromEntries(weeks.sort((a, b) => b.age - a.age).map((w) => [w.week, {
        report: w.report, path: w.path, window_from: w.from, window_skip: [], input_hash: `sha256:${sha(`reference-brain-weekly:${w.week}`)}`,
        counts: { actions: 2, doubtful: 2, cleaned: 1, targets: 0, queued: 0 }, items: [], carried_to: null,
      }])),
      shown: [], queued: [], carry: { clusters: [] },
      corrections: { checked_on: newest.monday, done_on_date: [], open: [] },
    };
    files.set(join("brain", "_weekly", "state.json"), JSON.stringify(state, null, 2) + "\n");
  }

  const tasksOf = new Map();
  for (const t of rows.filter((r) => r.database === "Tasks" && r.brain_id?.startsWith("mtg-"))) tasksOf.set(t.brain_id, [...(tasksOf.get(t.brain_id) ?? []), page(t.key)]);
  for (const r of rows.filter((r) => r.database === "Meetings" && r.brain_id)) {
    const day = dateOf(r.key);
    const restricted = r.key === "mtg:harbor-pricing-call";
    const source = restricted ? world.idOf("src:harbor-pricing-v1") : idFor("src", `${r.key}#minutes`);
    const parsed = restricted ? pricingCall() : minutesOf(r.body);
    if (!restricted) {
      note(`sources/notion/${day}-${slug(v(r, "Name"))}-minutes.md`, clean({
        id: source, type: "source", title: `${v(r, "Name")} (minutes)`, created: day, updated: day,
        source_key: `notion:${page(r.key)}`, content_hash: `sha256:${sha(r.body)}`, captured: `${day}T18:00:00Z`,
        area: one(v(r, "Area")), projects: ids(v(r, "Project")), summary: parsed.line,
      }), r.body);
    }
    const ingested = v(r, "Ingested At").start.slice(0, 10);
    const fm = clean({
      id: r.brain_id, type: "meeting", title: v(r, "Name"), created: ingested, updated: ingested,
      summary: parsed.line, lifecycle: "reviewed", area: one(v(r, "Area")), projects: ids(v(r, "Project")), sources: [parsed.cites ?? source],
      date: day, attendees: "", source, notion: page(r.key), tasks: tasksOf.get(r.brain_id),
    });
    note(`knowledge/meetings/${day}-${slug(v(r, "Name"))}.md`, { ...fm, attendees: ids(v(r, "Attendees")) }, parsed.notes);
  }
  function pricingCall() {
    const v2 = world.idOf("src:harbor-pricing-v2");
    const cite = (n) => `^[${v2}#¶${n}:${passageHash(EXCLUDED_INPUT.paragraphs[n - 1])}]`;
    return {
      cites: v2, line: "Velmor confirmed monthly invoicing for Harbor and kept the support retainer at twelve hours a month.",
      notes: `## Invoicing\n\n- ${EXCLUDED_INPUT.paragraphs[0]} ${cite(1)}\n\n## Support retainer\n\n- ${EXCLUDED_INPUT.paragraphs[2]} ${cite(3)}\n`,
    };
  }
  function minutesOf(body) {
    const toggle = body.indexOf("<details>\n<summary>For the brain</summary>");
    const only = new Set([...body.matchAll(/^\[s(\d+)\] Selection: Meeting only$/gm)].map((m) => m[1]));
    const line = /## In one line\n---\n(.+)\n/.exec(body)?.[1];
    const parts = [];
    for (const m of (toggle >= 0 ? body.slice(0, toggle) : body).matchAll(/^## (.+?) \[s(\d+)\]\n---\n((?:- .*\n)+)/gm)) {
      if (only.has(m[2])) continue;
      parts.push(`## ${m[1]}\n\n${m[3].replace(/ \[s\d+\.i\d+\]$/gm, "")}`);
    }
    if (!parts.length) parts.push(`## Notes\n\n${body.replace(/^### /gm, "#### ")}`);
    const kept = line && only.size ? line.split("; ").filter((x, i) => !only.has(String(i + 1))).join("; ").replace(/\.?$/, ".") : line;
    return { line: kept ?? "Site visit notes in the old shape.", notes: parts.join("\n") };
  }

  const evidence = {
    "tsk:question-someday": "mtg:harbor-go-live-date-check", "tsk:question-to-do": "src:orbit-scope-call", "tsk:question-waiting-on": "inb:bram-quote-original",
    "tsk:question-doing": null, "tsk:question-done": "inb:lena-start-february", "tsk:question-won-t-do": "mtg:orbit-budget-review",
    "tsk:risk-someday": "mtg:harbor-infrastructure-review", "tsk:risk-to-do": "mtg:quill-planning", "tsk:risk-waiting-on": "inb:email-from-adaeze-what-is-still-missing",
    "tsk:risk-doing": "mtg:site-refresh-kickoff-with-halden", "tsk:risk-done": "mtg:training-plan-review-with-sofia", "tsk:risk-won-t-do": null,
  };
  const finishedTracked = [];
  const sourceIdOf = (key) => (!key ? undefined : key.startsWith("mtg:") ? idFor("src", `${key}#minutes`) : key.startsWith("src:") ? world.idOf(key) : held(key));
  for (const r of rows.filter((r) => r.database === "Tasks" && r.brain_id?.startsWith("que-"))) {
    const status = v(r, "Status");
    const day = iso(offsetOf(r.key));
    const risk = v(r, "Kind") === "Risk";
    const dropped = status === "Won't Do";
    if (!dropped && !(risk && status === "Done") && status === "Done") finishedTracked.push(r.key);
    note(`knowledge/questions/${slug(v(r, "Name"))}.md`, clean({
      id: r.brain_id, type: "question", title: v(r, "Name"), created: day, updated: day, summary: v(r, "Name"),
      lifecycle: dropped ? "archived" : "reviewed", area: one(v(r, "Area")), projects: ids(v(r, "Project")),
      sources: sourceIdOf(evidence[r.key]) ? [sourceIdOf(evidence[r.key])] : undefined, kind: risk ? "risk" : "question",
      answer: risk && status === "Done" ? "The physiotherapist signed off the knee." : undefined, dropped: dropped ? synced : undefined, task: page(r.key),
    }), `${v(r, "Name")}\n`);
  }
  for (const r of rows.filter((r) => r.database === "Tasks" && r.brain_id?.startsWith("wi-")))
    leftOut.push({ key: r.key, brain_id: r.brain_id, reason: "a taken Factory task's Brain ID is a connected workflow's item (connected-workflows.md §8.4), a record and not a note; no workflow record is generated" });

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
    if (where.has(r.brain_id)) continue;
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
      if (sourceBody.has(sources?.[0])) body = sourceBody.get(sources[0]);
      else if (sources?.[0].startsWith("src-")) body = filesBodyOf(sources[0]) ?? body;
      Object.assign(fm, { origin: "whole", sources });
    } else if (origin === "Learned") Object.assign(fm, { origin: "learned", sources });
    else if (origin === "Workflow") Object.assign(fm, { origin: "workflow", workflow: { id: idFor("wf", r.key), artifact: idFor("art", r.key) } });
    else if (origin === "Promoted") {
      const dec = promoted(r, sources ?? [`notion:${page(r.key)}`], day, summary);
      Object.assign(fm, { origin: "promoted", promoted_from: dec.id, sources: dec.sources });
      body = r.key === "doc:studio-handbook" ? `${dec.summary}\n\n${dec.body}` : r.body;
    } else leftOut.push({ key: r.key, brain_id: r.brain_id, reason: "no Origin" });
    note(`knowledge/references/${slug(title)}.md`, clean({ ...fm, notion: page(r.key) }), body);
  }
  function filesBodyOf(id) {
    const path = where.get(id);
    const text = path && files.get(join("brain", path));
    return text ? text.slice(text.indexOf("\n---\n") + 5) : null;
  }
  function promoted(r, sources, day, summary) {
    const handbook = r.key === "doc:studio-handbook";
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
    const day = iso({ "doc:report-orbit-budget": -20, "doc:report-harbor-go-live": -2, "doc:report-waiting": -1 }[r.key] ?? -(2 + (-offsetOf(r.key)) % 18));
    const title = v(r, "Name");
    const projects = ids(v(r, "Project"));
    const body = gitBody(withoutFreshnessLine(raw.get(r.key).body));
    const linked = [...new Set([...body.matchAll(/\]\(\.\.\/([^)]+)\)/g)].map((m) => [...where].find(([, p]) => p === m[1])?.[0]).filter(Boolean))].sort();
    note(`reports/${day}-${slug(title.replace(/^Report: /, ""))}.md`, clean({
      id: r.brain_id, type: "view", title, created: day, updated: day, view_kind: "report",
      question: title.startsWith("Report: ") ? title.slice(8) : `What do we know about ${title}?`,
      projects, area: one(v(r, "Area")), asked_in: (v(r, "Asked in") ?? []).map(page)[0],
      generated_from: linked, generated_at: `${day}T09:00:00Z`, notion: page(r.key),
    }), `\n${body}`);
  }
  const brainJsonPath = join("brain", "brain.json");
  const brainJson = JSON.parse(files.get(brainJsonPath));
  const repoNames = new Set(brainJson.repos.map((x) => x.name));
  brainJson.modules = { domains: true, orgs: true, documents: true, reports: true, tasks: true, planning: true, factories: true };
  brainJson.settings = { ...brainJson.settings, publish: "auto" };
  brainJson.notion.template_version = records.template_version;
  brainJson.notion.databases.factories = "";
  Object.assign(brainJson, setNotionDatabases(brainJson, databases));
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

  const harborApi = brainJson.factories.find((f) => f.repo === "harbor-api");
  const workflowId = idFor("wf", "wf:harbor-api");
  const connectedAt = `${iso(-30)}T09:00:00Z`;
  files.set(join("brain", "_workflows", workflowId, "workflow.json"), JSON.stringify({
    id: workflowId, rev: 1, state: "connected",
    opted_in: { at: connectedAt, statement: "Connect harbor-api as a Factory in the Area Client work" },
    folder: { name: "harbor-api", repo: "harbor-api" },
    destination: { factory: harborApi.id },
    settings: { work_type: "software", logging: "tasks_only", custom: [], read_at: connectedAt },
    status_map: { todo: "To Do", in_progress: "Doing", waiting: "Waiting On", review: "Doing", done: "Done", dropped: "Won't Do" },
    status_read: { Someday: "todo" },
    modules_offered: [], outside: [], needs_you: [],
    summary: { written_at: null, sha256: null },
  }, null, 2) + "\n");
  files.set(join("repos", "harbor-api", ".brain-workflow.json"), JSON.stringify({ workflow: workflowId }, null, 2) + "\n");

  for (const r of rows.filter((r) => r.brain_id && !r.brain_id.startsWith("wi-")))
    if (!where.has(r.brain_id)) throw new Error(`${r.key}: ${r.brain_id} has no note`);
  const at = (id) => ({ id, path: where.get(id) });
  const FAULT_NOTES = {
    "restricted-01": [held("mtg:harbor-pricing-call"), ...["src:harbor-pricing-v1", "src:harbor-pricing-v2", "dec:velmor-discount", "mem:p-discount"].map(world.idOf)],
    "contradiction-01": [held("prj:harbor"), held("mtg:harbor-go-live-date-check"), goLiveMinutes, held("doc:harbor-go-live-checklist"), held("doc:report-harbor-go-live")],
    "contradiction-02": [held("inb:bram-quote-original"), held("prj:kitchen")],
    "contradiction-03": [held("inb:lena-start-february"), held("inb:lena-start-april"), held("per:lena")],
    "superseded-01": ["mem:p-freeze-friday", "mem:p-freeze-thursday"].map(world.idOf),
    "superseded-02": ["dec:harbor-flyio", "dec:harbor-hetzner"].map(world.idOf), "superseded-03": ["dec:quill-postmark", "dec:quill-ses"].map(world.idOf),
    "superseded-04": [world.idOf("dec:velmor-retainer")],
    "restricted-02": MEMORY_REPORTS.map((m) => held(m.key)), "restricted-03": [held("prj:kessel")],
    "contradiction-04": [world.idOf("dec:harbor-locks")], "contradiction-05": [world.idOf("dec:orbit-expo")], "contradiction-06": [held("prj:orbit")],
    "duplicate-04": [held("per:helena")], "duplicate-05": [held("inb:lena-start-february")],
    "stale-02": [held("doc:report-harbor-hosting"), world.idOf("dec:harbor-flyio"), world.idOf("dec:harbor-hetzner")], "stale-03": [held("doc:report-quill-sending"), world.idOf("dec:quill-postmark"), world.idOf("dec:quill-ses")],
    "duplicate-01": [held("per:priya"), held("per:priya-dup")], "duplicate-02": [held("org:velmor"), held("org:velmor-dup")], "duplicate-03": [held("per:jonas"), held("per:jonas-dup")],
    "stale-01": [held("doc:report-orbit-budget"), held("prj:orbit")],
    "neglect-01": [held("prj:pension")], "neglect-02": [held("goal:studio-site")], "neglect-03": [held("prj:tax-2026")],
    "incomplete-02": [held("per:no-detail")].filter(Boolean), "incomplete-03": [held("area:reading")],
  };
  const expected = {
    anchor, notes: {}, factories: brainJson.factories.length, plan: plantedPlan(),
    workflows: [{ id: workflowId, factory: harborApi.id, repo: "harbor-api", state: "connected" }],
    rows: rows.filter((r) => r.brain_id).map((r) => ({ key: r.key, database: r.database, brain_id: r.brain_id, ...(where.has(r.brain_id) ? { path: where.get(r.brain_id) } : { path: null }) })),
    left_out: leftOut,
    faults: seedExpected.faults.map((f) => ({ id: f.id, kind: f.kind, says: f.says, rows: f.rows, notes: (FAULT_NOTES[f.id] ?? []).map(at) })),
    packs: seedExpected.packs,
    restricted_text: { text: "18 percent", only_in: FAULT_NOTES["restricted-01"].slice(1).map((id) => where.get(id)) },
  };
  function plantedPlan() {
    const of = (db) => rows.filter((r) => r.database === db);
    const filled = (r, name) => (v(r, name) ?? []).length > 0;
    const news = (db) => of(db).filter((r) => !r.brain_id);
    const incomplete = [...news("Goals").filter((r) => !filled(r, "Area") || !v(r, "Why")), ...news("Projects").filter((r) => !filled(r, "Area"))];
    const create = ["Orgs", "Domains", "Areas", "Goals", "People", "Projects"].flatMap(news).filter((r) => !incomplete.includes(r));
    const ofHeldGoal = (r) => (v(r, "Goal") ?? []).some(held);
    const goalsWithKeyResults = new Set(of("Key Results").filter(ofHeldGoal).map((r) => v(r, "Goal").find(held)));
    const open = of("Tasks").filter((r) => !filled(r, "Area") && (filled(r, "Project") || filled(r, "Factory")) && !["Done", "Won't Do"].includes(v(r, "Status")));
    const areasOf = (r) => (filled(r, "Project") ? v(r, "Project") : v(r, "Factory")).map((k) => (held(k) ? one(v(byKey.get(k), "Area")) ?? null : null));
    const oneArea = (r) => !areasOf(r).includes(null) && new Set(areasOf(r)).size === 1;
    const wording = of("Documents").filter((r) => r.brain_id && ["Promoted", "Workflow", "Report"].includes(v(r, "Origin")));
    const noBaseline = ["doc:studio-handbook", ...MEMORY_REPORTS.map((m) => m.key)];
    const counts = {
      create: create.length, updates: goalsWithKeyResults.size, tracked_tasks: finishedTracked.length,
      document_requests: of("Inbox").filter((r) => r.brain_id && v(r, "Document asked")).length,
      task_documents: of("Tasks").filter((r) => v(r, "Document asked")).length,
      task_areas: open.filter(oneArea).length, task_areas_unset: open.filter((r) => !oneArea(r)).length,
      refresh_requests: wording.filter((r) => v(r, "Refresh asked")).length, report_fixes: wording.filter((r) => v(r, "What to fix")).length,
      wording_waiting: wording.filter((r) => v(r, "Accepted")).length, wording_held: noBaseline.length,
      conflicts: incomplete.length, ignored: of("Key Results").filter((r) => !ofHeldGoal(r)).length + news("Documents").length,
    };
    const some = (o) => Object.fromEntries(Object.entries(o).filter(([, n]) => n > 0));
    return {
      ...some(counts), conflicts_by_code: some({ MISSING_REQUIRED: incomplete.length }),
      ignored_by_reason: some({ NOT_CREATED_IN_NOTION: news("Documents").length, UNKNOWN_GOAL: of("Key Results").filter((r) => !ofHeldGoal(r)).length }),
      wording_by_reason: some({ EDITED_AFTER_ACCEPTANCE: counts.wording_waiting, NO_BASELINE: noBaseline.length }),
    };
  }
  const beforeSupersession = ({ assessment, valid_until, relations, ...rest }) => {
    const kept = (relations ?? []).filter((relation) => relation.type !== "superseded_by");
    return { ...rest, ...(kept.length > 0 ? { relations: kept } : {}) };
  };
  const beforeBudgetCorrection = (a) => ({
    ...a, facts: { ...a.facts, budget: "40000 EUR" },
    timeline: a.timeline.filter((e) => !(e.field === "budget" && e.value !== "40000 EUR")).map(({ until, ...e }) => (e.field === "budget" ? { ...e, assessment: "accepted" } : e)),
  });
  recordReportInputs(files, {
    [held("doc:report-orbit-budget")]: { [held("prj:orbit")]: beforeBudgetCorrection },
    [held("doc:report-harbor-hosting")]: { [world.idOf("dec:harbor-flyio")]: beforeSupersession },
    [held("doc:report-quill-sending")]: { [world.idOf("dec:quill-postmark")]: beforeSupersession },
  });
  for (const [path, text] of files) if (path.split(/[\\/]/)[0] === "brain" && path.endsWith(".md")) {
    const type = /\ntype: (\w+)\n/.exec(text)?.[1];
    if (type) expected.notes[type] = (expected.notes[type] ?? 0) + 1;
  }
  expected.notes = Object.fromEntries(Object.entries(expected.notes).sort());
  return { files, cases: world.cases, expected, brainJson };
}

function recordReportInputs(files, earlier) {
  const inBrain = [...files].filter(([path]) => path.split(/[\\/]/)[0] === "brain" && path.endsWith(".md")).map(([path, text]) => [path, path.split(/[\\/]/).slice(1).join("/"), text]);
  const notes = inBrain.map(([, relative, text]) => parseNote(relative, text)).filter((note) => "id" in note && "attributes" in note);
  const ids = new Set(notes.map((note) => note.id));
  for (const [report, changes] of Object.entries(earlier)) for (const id of [report, ...Object.keys(changes)]) if (!ids.has(id)) throw new Error(`no note ${id} for an earlier report record`);
  const asBefore = (report) => notes.map((note) => (earlier[report]?.[note.id] ? { ...note, attributes: earlier[report][note.id](note.attributes) } : note));
  for (const [path, , text] of inBrain) {
    if (!/\nview_kind: report\n/.test(text) || /\nreport_inputs:/.test(text)) continue;
    const end = text.indexOf("\n---\n", 4);
    const inputs = reportInputs(asBefore(/^---\nid: (\S+)\n/.exec(text)?.[1]), text.slice(end + 5), /\nsubject: (\S+)\n/.exec(text)?.[1]);
    const record = Object.keys(inputs).length === 0 ? "report_inputs: {}" : yaml({ report_inputs: inputs });
    files.set(path, `${text.slice(0, end)}\n${record}${text.slice(end)}`);
  }
}

export function writeBrain({ out, anchor, map = null, databases, product }) {
  const { files, cases, expected } = makeBrain({ anchor, map, product, ...(databases ? { databases } : {}) });
  writeFiles(out, files);
  writeFileSync(join(out, "cases.json"), casesText(cases));
  const linked = link({ out, anchor, map });
  expected.notes.view = (expected.notes.view ?? 0) + linked.views.created.length;
  expected.link = { synced_at: linked.now, recorded: linked.recorded, baselines: linked.baselines, remainder: linked.remainder };
  writeFileSync(join(out, "expected-brain.json"), JSON.stringify(expected, null, 1) + "\n");
  return { files, expected, linked };
}

if (process.argv[1] && realpathSync(resolve(process.argv[1])) === realpathSync(fileURLToPath(import.meta.url))) {
  const args = process.argv.slice(2);
  const arg = (name) => { const i = args.indexOf(name); return i === -1 ? null : args[i + 1]; };
  const out = args[0], anchor = arg("--anchor"), mapFile = arg("--map"), dbFile = arg("--databases"), product = arg("--product") ?? undefined;
  if (!out || out.startsWith("--") || !anchor || !/^\d{4}-\d{2}-\d{2}$/.test(anchor)) {
    console.error("usage: make-brain.mjs <out-dir> --anchor YYYY-MM-DD [--map <map.json>] [--databases <ids.json>] [--product <installed package>]");
    process.exit(2);
  }
  const map = mapFile ? JSON.parse(readFileSync(mapFile, "utf8")) : null;
  const { files, expected, linked } = writeBrain({ out, anchor, map, product, databases: dbFile ? JSON.parse(readFileSync(dbFile, "utf8")) : undefined });
  const stale = map ? expected.rows.filter((r) => map[r.key] && map[r.key].brain_id !== r.brain_id).length : 0;
  console.log(JSON.stringify({ files: files.size, notes: expected.notes, factories: expected.factories, rows_held: expected.rows.length, left_out: expected.left_out.length, linked: { synced_at: linked.now, recorded: linked.recorded, baselines: linked.baselines, remainder: remainderCounts(linked.remainder) }, ...(map ? { map_rows_with_another_brain_id: stale } : {}) }));
  if (linked.remainder.length > 0) process.exit(1);
}
