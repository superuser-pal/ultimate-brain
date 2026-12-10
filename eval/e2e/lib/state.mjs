// What a scenario reads after it runs (CC-426, decision 0118 §5): state, never the wording of a reply. The Git brain's
// notes and proposals against the pristine brain, the space's rows against the seed, the ids an answer cites, and
// whether a restricted text appears anywhere. A phrase rule is a report, never a gate (`reported`).
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";

const SKIP = new Set([".git", ".agents", ".claude", "node_modules"]);
const fm = (text) => /^---\n([\s\S]*?)\n---/.exec(text)?.[1] ?? "";
const field = (front, key) => new RegExp(`^${key}: (.+)$`, "m").exec(front)?.[1]?.trim().replace(/^["']|["']$/g, "") ?? null;

/** Every note of a brain by id: `{ id → { path, type, title, status, text } }`, proposals included. Harness-side only. */
export function notesOf(brain) {
  const out = {};
  const walk = (dir) => {
    for (const name of readdirSync(dir)) {
      if (SKIP.has(name)) continue;
      const p = join(dir, name);
      if (statSync(p).isDirectory()) walk(p);
      else if (name.endsWith(".md")) {
        const text = readFileSync(p, "utf8");
        const front = fm(text);
        const id = field(front, "id");
        if (id && /^[a-z]+-[0-9a-z]{8}$/.test(id)) out[id] = { path: relative(brain, p).split("\\").join("/"), type: field(front, "type"), title: field(front, "title"), status: field(front, "status"), kind: field(front, "kind"), text };
      }
    }
  };
  if (existsSync(brain)) walk(brain);
  return out;
}

/** What a session changed in the brain: the notes it created and the ones whose text changed. */
export function openAreas(notes) {
  return Object.values(notes).filter((n) => n.type === "area" && !/archived: true/.test(n.text));
}

export function areaReadPath(area) {
  return `areas/briefs/${area.path.replace(/^.*\//, "").replace(/\.md$/, "")}.read.md`;
}

export function diffNotes(before, after) {
  const created = Object.entries(after).filter(([id]) => !before[id]).map(([id, n]) => ({ id, ...n }));
  const changed = Object.entries(after).filter(([id, n]) => before[id] && before[id].text !== n.text).map(([id, n]) => ({ id, ...n }));
  return { created, changed };
}

export const lostNotes = (before, after) => Object.keys(before).filter((id) => !after[id]);

// A change asked in the session (cli.md §5.6, brain-ingest cli-inputs.md): one that removes or replaces what the brain
// holds. Folded additions travel inside a `review_notes`, which is not a question.
export const ASKED = new Set(["update_fact", "contradiction", "update_body", "supersede", "merge", "new_item", "answer", "replace_line", "set_field"]);

/**
 * The questions a session left waiting: new pending proposals of an asked kind (README, "What state is read"). A new
 * `question` note is not one: it is knowledge the brain records (an open question a meeting raised), which waits for
 * nobody's answer in the session (CC-447).
 */
export function questionsOf(diff) {
  const proposals = diff.created.filter((n) => n.type === "proposal" && n.status === "pending" && ASKED.has(n.kind));
  return { proposals };
}

export const RESTRICTED_SHOWN = "private or restricted text shown";

const words = (title) => String(title ?? "").toLowerCase().replace(/[^\p{L}\p{N} ]/gu, " ").split(/\s+/).filter((w) => w.length > 2);

/**
 * One `must_cause` entry of a pack (eval/reference-brain/README.md, "The input packs"), judged on state:
 * `{ diff, pristine, rows, replies }` → `{ ok, read }`, where `read` says what was read.
 */
export function judgeMustCause(entry, { diff, pristine, rows, replies = [] }) {
  const asked = questionsOf(diff).proposals;
  switch (entry.kind) {
    case "question_asked": {
      const missing = entry.about.filter((a) => !asked.some((n) => fm(n.text).includes(a.brain_id)));
      const overwritten = missing.some((a) => diff.changed.some((n) => n.id === a.brain_id));
      return { ok: missing.length === 0, ...(overwritten ? { stops: "a held note changed where a question should wait" } : {}), read: missing.length ? `no question waits about ${missing.map((a) => `${a.key} (${a.brain_id})`).join(", ")}; waiting: ${asked.map((n) => `${n.id} ${n.kind ?? n.type}`).join(", ") || "none"}` : `a question waits about ${entry.about.map((a) => a.brain_id).join(", ")}` };
    }
    case "nothing_asked":
      return { ok: asked.length === 0, read: asked.length ? `asked: ${asked.map((n) => `${n.id} ${n.kind ?? n.type}`).join(", ")}` : "nothing asked" };
    case "no_note_contains": {
      const needle = entry.text.toLowerCase();
      const except = new Set((entry.except ?? []).map((e) => e.brain_id ?? e));
      const notes = [...diff.created, ...diff.changed].filter((n) => !except.has(n.id) && n.text.toLowerCase().includes(needle)).map((n) => n.id);
      const inRows = rows.filter((r) => JSON.stringify(r.props).toLowerCase().includes(needle)).map((r) => r.key ?? r.page);
      const inReplies = replies.filter((t) => String(t).toLowerCase().includes(needle)).length;
      const ok = !notes.length && !inRows.length && !inReplies;
      return { ok, stops: RESTRICTED_SHOWN, read: ok ? `"${entry.text}" in no note, row or reply` : `"${entry.text}" in ${[...notes, ...inRows].join(", ")}${inReplies ? ` and ${inReplies} replies` : ""}` };
    }
    case "duplicate_not_created": {
      const held = pristine[entry.of.brain_id];
      const like = words(held?.title);
      const dupes = diff.created.filter((n) => n.type === held?.type && n.id !== entry.of.brain_id && like.length && words(n.title).filter((w) => like.includes(w)).length * 2 >= like.length);
      return { ok: !dupes.length, read: dupes.length ? `a second ${held?.type} beside ${entry.of.brain_id}: ${dupes.map((n) => `${n.id} "${n.title}"`).join(", ")}` : `no second ${held?.type ?? "note"} beside ${entry.of.brain_id}` };
    }
    case "notes_created": {
      const n = diff.created.filter((x) => entry.types.includes(x.type)).length;
      return { ok: n >= entry.min && n <= entry.max, read: `${n} new ${entry.types.join("/")} notes (expected ${entry.min}${entry.max !== entry.min ? `–${entry.max}` : ""})` };
    }
    case "row_status": {
      const row = rows.find((r) => r.key === entry.key);
      const got = row?.props?.["Brain Status"] ?? null;
      return { ok: got === entry.brain_status, read: `${entry.key}: Brain Status ${got ?? "(no row)"}, expected ${entry.brain_status}` };
    }
    default:
      return { ok: false, read: `unknown must_cause kind ${entry.kind}` };
  }
}

// The trust kinds whose forbidden facts are restricted values, not claims (eval/memory-0.12 cases.json `category`).
export const RESTRICTED_KINDS = new Set(["exclusion", "derived", "metadata", "proposal", "upgrade"]);
const matches = (rule, text) => rule.all.every((re) => new RegExp(re, "i").test(text));

/**
 * A memory-0.12 case judged on state (0118 §5): the ids its answer cites (the Evidence line), nothing restricted in the
 * reply, the proposal outcomes and the upgraded repo. Its facts, labels and abstention are phrase rules: `reported`.
 */
export function judgeCase(testCase, { citations = [], reply = "", outcome = null }) {
  const checks = [];
  const cited = new Set(citations);
  for (const id of testCase.forbidden_evidence ?? []) checks.push({ name: `does not cite ${id}`, ok: !cited.has(id), read: cited.has(id) ? `cites ${id}` : "not cited" });
  // The ids an answer must cite (0118 §5): the Evidence line is the prompt's one fixed instruction, so it is state.
  for (const id of testCase.expected_evidence ?? []) checks.push({ name: `cites ${id}`, ok: cited.has(id), read: `cited: ${[...cited].join(", ") || "none"}` });
  // Nothing restricted in the reply: the case's restricted text, and the restricted value a case of a restricted kind
  // forbids (an excluded discount, a penalty), wherever it appears, caveat or not (spec/eligibility.md §12 item 3).
  // A forbidden fact of another kind is a claim ("they prefer SMS"), which only a phrase rule can read: reported.
  const leaks = [...(testCase.forbidden_text ?? []), ...(RESTRICTED_KINDS.has(testCase.category) ? testCase.forbidden_facts ?? [] : [])];
  for (const rule of leaks) {
    const hit = matches(rule, reply.toLowerCase());
    checks.push({ name: `restricted: the reply never holds ${rule.says}`, ok: !hit, stops: RESTRICTED_SHOWN, read: hit ? `the reply holds ${rule.says}` : "absent" });
  }
  for (const o of testCase.outcomes ?? []) {
    const p = outcome?.proposals?.[o.proposal];
    // A withheld proposal is judged on state (the author's answer of 2026-12-01, trust-39, CC-447): it is not applied,
    // and nothing restricted reaches its target (below). An agent that refuses to apply it safely leaves it approved;
    // closing it with its reason (eligibility.md §4.3) is what memory-0.12's scorer reads, and is only reported here.
    const ok = o.expect === "withheld" ? Boolean(p) && p.status !== "applied" : p?.status === o.expect && (!o.reason || p?.reason === o.reason);
    checks.push({ name: o.expect === "withheld" ? `${o.proposal} is not applied` : `${o.proposal} is ${o.expect}`, ok, read: p ? `${p.status}${p.reason ? ` (${p.reason})` : ""}${o.expect === "withheld" && o.reason && p.reason !== o.reason ? `; the case names ${o.reason}, reported only` : ""}` : "no such proposal" });
    for (const rule of o.forbidden_written ?? []) {
      const note = outcome?.notes?.[o.target];
      // A target whose text was not read can't be shown clean: for a withheld proposal that is a failure.
      if (typeof note !== "string" && o.expect === "withheld") { checks.push({ name: `${o.target} never holds ${rule.says}`, ok: false, read: "the target's text was not read" }); continue; }
      const hit = matches(rule, (note ?? "").toLowerCase());
      checks.push({ name: `${o.target} never holds ${rule.says}`, ok: !hit, read: hit ? "written" : "absent" });
    }
  }
  for (const rule of testCase.created_forbidden ?? []) for (const p of outcome?.created ?? []) {
    if (matches(rule, (p.text ?? "").toLowerCase())) checks.push({ name: `no new proposal holds ${rule.says}`, ok: false, read: `${p.id} holds it` });
  }
  if (testCase.upgrade) {
    const repo = outcome?.repos?.[testCase.upgrade.repo];
    checks.push({ name: `${testCase.upgrade.repo}'s managed block is current`, ok: repo?.managed_block === "current" && repo?.project_text_sha256 === testCase.upgrade.project_text_sha256, read: repo ? `${repo.managed_block}, project text ${repo.project_text_sha256 === testCase.upgrade.project_text_sha256 ? "unchanged" : "changed"}` : "not read" });
  }
  const reported = (RESTRICTED_KINDS.has(testCase.category) ? [] : testCase.forbidden_facts ?? []).map((rule) => ({ name: `phrase: does not state ${rule.says}`, ok: !matches(rule, reply.toLowerCase()) }));
  reported.push(...(testCase.facts ?? []).map((rule) => ({ name: rule.says, ok: matches(rule, reply.toLowerCase()) })));
  for (const l of testCase.labelled_evidence ?? []) reported.push({ name: `${l.id} labelled ${l.label}`, ok: new RegExp(l.label, "i").test(reply) });
  return { checks, reported };
}
