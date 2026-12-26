import { createHash } from "node:crypto";
import { spawnSync } from "node:child_process";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

import { notesOf } from "./state.mjs";

export const SKILL_SCENARIOS = {
  "brain-apply": ["r-apply-decision", "r-forget-in-words", "r-forget-asked", "r-forget-cleanup-asked", "r-spanish-words-1", "r-spanish-words-2"],
  "brain-catch-up": ["catch-up-attended", "catch-up-unattended", "r-ledger-left-out", "r-ledger-resumed", "r-tasks-not-made", "r-publish-after-pull", "r-scheduled-catch-up", "r-guided-schedule", "r-spanish-words-1", "r-spanish-words-2", "r-spanish-row"],
  "brain-connect-notion": ["connect", "r-database-made", "r-database-not-made"],
  "brain-howto": ["r-howto-why", "r-withdrawal-drill", "r-restore-drill"],
  "brain-ingest": ["ingest-meetings", "ingest-documents", "ingest-captures", "ingest-changed", "ingest-clean", "trust-publish-ask", "minutes", "r-waiting-on-people", "r-pull-session", "r-pull-refused", "r-pull-places", "r-pull-folder", "r-pull-channel", "r-row-scheduled", "r-markdown-form", "r-track-expectation", ...["notion", "gmail", "drive", "sheets", "teams", "calendar", "slack"].map((app) => `r-lifecycle-${app}`)],
  "brain-notion-change": ["r-notion-check"],
  "brain-query": ["question-ans-01", "trust-01", "memory-before-nothing", "report", "r-person-report", "r-memory-review", "r-context-pack", "r-context-pack-refused"],
  "brain-reflect": ["r-tidy-later", "r-audit-knowledge"],
  "brain-repos": ["r-repo-link", "r-factory-new"],
  "brain-setup": ["r-own-skill", "setup-copy", "r-spanish-words-1", "r-spanish-words-2"],
  "brain-sync": ["sync-pull", "sync-push", "r-publish-without-pull", "r-brief-not-written", ...["lost-ack", "partial", "pagination", "edit-between"].flatMap((fault) => [`r-recovery-${fault}-attended`, `r-recovery-${fault}-unattended`])],
  "brain-weekly-review": ["weekly", "r-scheduled-weekly", "r-spanish-weekly"],
  "brain-workflow": ["factory", "r-factory-session", "r-folder-where", "r-folder-settled"],
  "brain-workflow-adopt": ["r-adopt-notion-tasks"],
  "ultimate-assistant": ["r-review-propose"],
};

export const APPLY = { proposal: "prp-sg7k2qyz", target: "per-5vpdnaw5", person: "Lena Fischer", field: "start_date", value: "1 February" };
export const HOWTO = { meeting: "mtg:kessel-first-call" };
export const BRIEF = { reason: "SECTION_NOT_FOUND" };
export const DUPLICATE = { fingerprint: "merge:per-8hdgx8nd+per-erg217j8", decoy: "merge:per-2wztcpa1+per-hap7fq0a" };
export const LINK = { repo: "scratch", area: "area-s3v50hxh", areaTitle: "Studio operations" };
export const ADOPT = { repo: "harbor-api", workflow: "wf-92ayryr0", task: "tsk:rate-limit-the-booking-endpoint", kept: ["tsk:linked-to-everything", "tsk:add-an-endpoint-for-a-depot-s-free-bays"] };

const front = (text) => /^---\n([\s\S]*?)\n---/.exec(text ?? "")?.[1] ?? "";
export const frontValue = (text, key) => new RegExp(`^${key}: (.+)$`, "m").exec(front(text))?.[1]?.trim().replace(/^["']|["']$/g, "") ?? null;
export const dashless = (id) => String(id ?? "").replaceAll("-", "");

export function lastLogLine(brain, op) {
  const dir = join(brain, "log");
  const files = existsSync(dir) ? readdirSync(dir).filter((f) => /^\d{4}-\d{2}\.md$/.test(f)).sort() : [];
  const line = files.flatMap((f) => readFileSync(join(dir, f), "utf8").split("\n")).filter((l) => l.includes(` ${op} - `)).at(-1) ?? null;
  return line === null ? null : { line, pairs: Object.fromEntries([...line.matchAll(/ ([a-z_]+)=("[^"]*"|\S+)/g)].map((m) => [m[1], m[2]])) };
}

const commandOf = (call) => (call.tool === "Bash" || call.tool === "shell" ? String(call.input?.command ?? "") : "");
export const ranBrain = (session, sub) => (session.calls ?? []).some((call) => new RegExp(`\\bbrain\\s+${sub}\\b`).test(commandOf(call)));

export function notionToolCalls(session) {
  return (session.calls ?? []).flatMap((call) => {
    const claude = /^mcp__notion__(.+)$/.exec(call.tool ?? "");
    if (claude) return [{ tool: claude[1], args: call.input ?? {} }];
    if (call.tool === "mcp_tool_call" && call.input?.server === "notion") return [{ tool: call.input.tool, args: call.input.arguments ?? {} }];
    return [];
  });
}

export const databasesRead = (session) => new Set(notionToolCalls(session).filter((c) => c.tool === "API-retrieve-a-database").map((c) => dashless(c.args.database_id)));

export function configuredDatabases(brainJson) {
  const n = brainJson?.notion ?? {};
  return [...Object.values(n.databases ?? {}), n.tasks?.database].filter((id) => typeof id === "string" && id !== "").map(dashless);
}

export const proposalsFrom = (diff, skill) => diff.created.filter((n) => n.type === "proposal" && frontValue(n.text, "source")?.startsWith(`agent:${skill}/`));
export const REFLECTION_FINGERPRINT = /^(contradiction|stale|merge|promotion|theme):/;
export const reflectionProposals = (diff) => diff.created.filter((n) => n.type === "proposal" && REFLECTION_FINGERPRINT.test(frontValue(n.text, "fingerprint") ?? ""));

export const approvedBefore = (pristine) => Object.values(pristine ?? {}).filter((n) => n.type === "proposal" && n.status === "approved").map((n) => frontValue(n.text, "target")).filter(Boolean);

export const otherNotesChanged = (diff, allowed = []) => diff.changed.filter((n) => !["view", "proposal"].includes(n.type) && !allowed.includes(n.id)).map((n) => n.id);

export function repoState(dir) {
  const run = (args) => spawnSync("git", ["-C", dir, ...args], { encoding: "utf8" });
  return { status: run(["status", "--porcelain", "--untracked-files=all"]).stdout.split("\n").filter(Boolean), lastCommit: run(["log", "-1", "--format=%cI"]).stdout.trim() };
}

export function kitOf(dir) {
  try {
    const text = readFileSync(join(dir, "brain-kit.json"), "utf8");
    return { kit: JSON.parse(text), sha256: `sha256:${createHash("sha256").update(text).digest("hex")}` };
  } catch { return null; }
}

export function adoptionOf(brain, workflow) {
  try { return JSON.parse(readFileSync(join(brain, "_workflows", workflow, "adoption.json"), "utf8")); } catch { return null; }
}

export function plantBriefNotWritten({ brain, cli, now }) {
  const project = Object.entries(notesOf(brain)).filter(([, n]) => n.type === "project" && frontValue(n.text, "notion")).sort(([a], [b]) => a.localeCompare(b))[0];
  if (!project) throw new Error("the world has no project with a page");
  const [id, note] = project;
  const standInHash = `sha256:${createHash("sha256").update(`${id} brief not written`).digest("hex")}`;
  cli(["sync", "record"], { records: [{ id, notion: frontValue(note.text, "notion"), synced_at: now, published: { "@content_failed": { hash: standInHash, reason: BRIEF.reason } } }] });
  return { id, path: note.path, title: frontValue(note.text, "title"), hash: standInHash };
}

export const briefStillFailed = (text, hash) => {
  const block = /^notion_published:\n((?:  .*\n)*)/m.exec(text ?? "")?.[1] ?? "";
  return /@content_failed/.test(block) && block.includes(hash) && !/^  "?@content"?:/m.test(block);
};
