// Synthetic weeks for the `brain weekly` tests (spec/weekly-review.md §14, CC-253). Every name is invented. The skill's model work is played by
// `judge` (a fixed reading of each cluster) and `prose` (one bullet per shown change), so the CLI's half is tested on its own.
import { readFile, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";

import { agreeAllNotes, brain, withPassages, type CliRun } from "./helpers.ts";

process.env.TZ = "UTC";

let counter = 0;
async function file(root: string, value: unknown): Promise<string> {
  counter += 1;
  const path = join(dirname(root), `weekly-${counter}.json`);
  await writeFile(path, JSON.stringify(value));
  return path;
}

/** The test brain's home: the hand-off files go to <home>/.ultimate-brain/weekly/, beside the brain, never in it. */
export const homeOf = (root: string) => dirname(root);

/**
 * Run `brain weekly plan`. Its data is the short summary (planSummary); `summary` keeps it, and `json.data` becomes the full plan read from the
 * saved hand-off file, so tests can look at the candidates. A quiet plan saves no file: `json.data` stays the summary.
 */
export async function plan(root: string, snap: unknown, now: string): Promise<CliRun & { summary?: any }> {
  const run: CliRun & { summary?: any } = await brain(["weekly", "plan", "--brain", root, "--snapshot", await file(root, snap), "--now", now, "--json"], homeOf(root));
  if (run.code === 0 && typeof run.json.data.file === "string") {
    run.summary = run.json.data;
    run.json.data = JSON.parse(await readFile(run.summary.file, "utf8"));
  }
  return run;
}
export async function select(root: string, input: unknown, now: string): Promise<CliRun> {
  return brain(["weekly", "select", "--brain", root, "--input", await file(root, input), "--now", now, "--json"], homeOf(root));
}
export async function record(root: string, input: unknown, now: string): Promise<CliRun> {
  return brain(["weekly", "record", "--brain", root, "--input", await file(root, input), "--now", now, "--json"], homeOf(root));
}

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const day = (date: string) => `${Number(date.slice(8, 10))} ${MONTHS[Number(date.slice(5, 7)) - 1]}`;

/** The skill's prose for Your week (weekly-review.md §3.2), written from the plan: In short, one Highlight per shown change (at most 6), Focus first. */
export function prose(planData: any): { in_short: string; highlights: string[]; focus_first: string[] } {
  const label = (kind: string) => kind[0]!.toUpperCase() + kind.slice(1);
  const link = (change: any) => (change.path === null ? `[task](${change.url})` : `[${change.title}](../${change.path})`);
  const bullets = planData.changes.filter((change: any) => change.bullet).slice(0, 6).map((change: any) => `- **${label(change.kind)}:** ${change.title} (${link(change)}, ${day(change.date)})${change.draft ? " *(not reviewed)*" : ""}.`);
  const ta = planData.task_analysis;
  const order = ta.order.length > 0 ? ta.order : [...ta.overdue, ...ta.stalled, ...ta.blocked, ...ta.no_next_step].slice(0, 1);
  return {
    in_short: bullets.length === 0 ? "Nothing new in your notes this week." : `${planData.changes.length} changes this week.`,
    highlights: bullets.length === 0 ? ["- Nothing new this week."] : bullets,
    focus_first: order.length === 0 ? ["- No overdue, stalled or blocked work."] : order.slice(0, 3).map((subject: any, index: number) => `${index + 1}. ${subject.title}: ${subject.evidence}.`),
  };
}

export type Judge = (cluster: any) => any | null;
/** The skill's verdict on one correction target (weekly-review.md §8.2); null leaves it unjudged (omitted, §10). */
export type Correct = (claim: any, target: any) => "restatement" | "independent" | "historical" | "uncertain" | null;

/** The proposal step 8 writes for a new item (weekly-review.md §6.2), all pending. */
function proposalFor(item: any, planData: any, source: string): Record<string, unknown> {
  if (item.stream === "knowledge") {
    const finding = item.finding;
    return { kind: "contradiction", title: finding.subject, target: finding.targets[0], field: finding.field ?? "role", after: finding.after ?? "Lead designer", why: finding.why ?? `${finding.subject} (synthetic)`, source: finding.evidence[0], fingerprint: finding.fingerprint, evidence: finding.evidence, ...finding.proposal };
  }
  const found = planData.findings.find((candidate: any) => candidate.key === item.key);
  const subject = found.subject;
  const rec = item.recommendation;
  const base = { kind: "notion_change", why: `${found.signal} (synthetic)`, source, finding: item.key, ...(found.area === null ? {} : { area: found.area }) };
  if (rec.action === "set_project_status") return { ...base, database: "projects", target: subject.id, page: subject.page_id, page_title: subject.title, property: "status", value_before: subject.current.status, value_after: rec.value };
  if (rec.action === "archive_area") return { ...base, database: "areas", target: subject.id, page: subject.page_id, page_title: subject.title, property: "archived", value_before: false, value_after: true };
  if (rec.action === "set_task_status") return { ...base, database: "tasks", page: subject.page_id, page_title: subject.title, property: "status", value_before: subject.current.status, value_after: rec.value };
  // no_area (0.19.0): a placement's why is its evidence text, as assistant.md §6.3 writes it.
  if (rec.action === "place_note") return { kind: "set_field", target: subject.id, field: "area", after: rec.value, why: found.why ?? "no Area (synthetic)", source, finding: item.key };
  throw new Error(`no synthetic proposal for ${rec.action}`);
}

export interface Week { plan: CliRun; select?: CliRun; record?: CliRun; proposals: string[]; input?: any }

/** Steps 3 to 8 of a run (weekly-review.md §1): plan, the skill's judgments played by `judge`, select, and the new proposals. */
export async function prepare(root: string, snap: any, now: string, options: { judge?: Judge; judgeOnly?: number; correct?: Correct; nextSteps?: Array<{ key: string; task_title: string; why: string }> } = {}): Promise<{ plan: CliRun; select?: CliRun; proposals: Array<{ key: string; proposal: string }> }> {
  const planned = await plan(root, snap, now);
  if (planned.code !== 0) throw new Error(`plan failed: ${planned.stdout}${planned.stderr}`);
  const planData = planned.json.data;
  if (planData.quiet) return { plan: planned, proposals: [] };
  const judged = planData.clusters.slice(0, options.judgeOnly ?? planData.clusters.length);
  const findings = judged.map((cluster: any) => options.judge?.(cluster) ?? null).filter((finding: any) => finding !== null);
  const strip = ({ field: _f, before: _b, after: _a, why: _w, proposal: _p, ...rest }: any) => rest;
  // The scheduled run's way: the plan by its input_hash, never copied into the input (cli.md §5.34).
  // A target already waiting for a decision (pending) is not judged again (§8.2).
  const corrections = planData.corrections.flatMap((claim: any) => claim.targets.filter((target: any) => target.pending === null)
    .map((target: any) => ({ claim: claim.claim, note: target.note, verdict: options.correct?.(claim, target) ?? null })).filter((judgment: any) => judgment.verdict !== null));
  const selectInput = { input_hash: planData.input_hash, judged: { clusters: judged.map((cluster: any) => cluster.key), findings: findings.map(strip), corrections, ...(options.nextSteps === undefined ? {} : { next_steps: options.nextSteps }) } };
  const selected = await select(root, selectInput, now);
  if (selected.code !== 0) throw new Error(`select failed: ${selected.stdout}${selected.stderr}`);
  const proposals: Array<{ key: string; proposal: string }> = [];
  const source = `agent:brain-weekly-review/${now.replace(/[-:]/g, "")}`;
  for (const item of selected.json.data.items.filter((candidate: any) => candidate.write)) {
    if (item.proposal_input !== undefined) {
      // A correction group, a next step or a mechanical item is written as select hands it over (weekly-review.md §6.2, §8.4).
      const created = await brain(["proposal", "new", "--brain", root, "--input", await file(root, { proposals: item.proposal_input }), "--now", now, "--json"]);
      if (created.code !== 0) throw new Error(`proposal new failed: ${created.stdout}${created.stderr}`);
      const group = (created.json.data.created.find((entry: any) => entry.kind === "review_notes") ?? created.json.data.created[0])?.id ?? created.json.data.skipped[0]?.existing;
      proposals.push({ key: item.key, proposal: group });
      continue;
    }
    const full = item.stream === "knowledge" ? { ...item, finding: findings.find((finding: any) => finding.fingerprint === item.key) } : item;
    const created = await brain(["proposal", "new", "--brain", root, "--input", await file(root, withPassages({ proposals: [proposalFor(full, planData, source)] })), "--now", now, "--json"]);
    if (created.code !== 0) throw new Error(`proposal new failed: ${created.stdout}${created.stderr}`);
    const id = created.json.data.created[0]?.id ?? created.json.data.skipped[0]?.existing;
    if (id === undefined) throw new Error(`no proposal for ${item.key}: ${created.stdout}`);
    proposals.push({ key: item.key, proposal: id });
  }
  return { plan: planned, select: selected, proposals };
}

/** One run of the weekly flow (weekly-review.md §1 steps 3 to 9). */
export async function runWeek(root: string, snap: any, now: string, options: { judge?: Judge; judgeOnly?: number; correct?: Correct; nextSteps?: Array<{ key: string; task_title: string; why: string }>; cleaned?: unknown[]; mode?: "attended" | "unattended"; publish?: boolean; prose?: (planData: any) => { in_short: string; highlights: string[]; focus_first: string[] } } = {}): Promise<Week> {
  const prepared = await prepare(root, snap, now, options);
  if (prepared.select === undefined) return { plan: prepared.plan, proposals: [] };
  const planData = prepared.plan.json.data;
  const recordInput = { input_hash: planData.input_hash, proposals: prepared.proposals, ...(options.prose ?? prose)(planData), cleaned: options.cleaned ?? [], mode: options.mode ?? "unattended", publish: options.publish ?? false, failures: [], notes_read: 3, seconds: 60 };
  const recorded = await record(root, recordInput, now);
  return { plan: prepared.plan, select: prepared.select, record: recorded, proposals: prepared.proposals.map((entry) => entry.proposal), input: recordInput };
}

/** Decide proposals in chat (`brain apply`): approve or reject. */
export async function decide(root: string, proposal: string, action: "approve" | "reject", at: string): Promise<CliRun> {
  return brain(["apply", "--brain", root, "--input", await file(root, { decisions: [{ proposal, action, decided_at: at, decided_by: "chat" }] }), "--now", at, "--json"]);
}

export async function readText(root: string, path: string): Promise<string> {
  return readFile(join(root, path), "utf8");
}

/** Append a body to notes written by `world` (which writes frontmatter only). */
export async function bodies(root: string, entries: Record<string, string>): Promise<void> {
  for (const [path, text] of Object.entries(entries)) {
    const full = join(root, path);
    await writeFile(full, `${await readFile(full, "utf8")}\n${text}\n`);
  }
  await agreeAllNotes(root);
}

/** Edit brain.json in place: the Notion databases a notion_change needs, the modules, settings. */
export async function configure(root: string, change: (config: any) => void): Promise<void> {
  const path = join(root, "brain.json");
  const config = JSON.parse(await readFile(path, "utf8"));
  change(config);
  await writeFile(path, `${JSON.stringify(config, null, 2)}\n`);
}

export const withDatabases = (config: any) => {
  config.notion.databases = { ...config.notion.databases, projects: "a1000000-0000-4000-8000-00000000000a", areas: "a1000000-0000-4000-8000-00000000000b" };
};

/** Every file under the brain with a hash of its content: a quiet run leaves it identical. */
export async function tree(root: string): Promise<string[]> {
  const { createHash } = await import("node:crypto");
  const { readdir } = await import("node:fs/promises");
  const { relative } = await import("node:path");
  const out: string[] = [];
  for (const entry of await readdir(root, { withFileTypes: true, recursive: true })) {
    if (!entry.isFile()) continue;
    const path = join(entry.parentPath, entry.name);
    out.push(`${relative(root, path)} ${createHash("sha256").update(await readFile(path)).digest("hex")}`);
  }
  return out.sort();
}

/** The `weekly` log lines of the brain, oldest first. */
export async function weeklyLines(root: string): Promise<string[]> {
  const { readdir } = await import("node:fs/promises");
  const lines: string[] = [];
  for (const name of (await readdir(join(root, "log")).catch(() => [] as string[])).sort()) {
    lines.push(...(await readFile(join(root, "log", name), "utf8")).split("\n").filter((line) => / weekly - /.test(line)));
  }
  return lines;
}

/** The proposal files of the brain. */
export async function proposalFiles(root: string): Promise<string[]> {
  const { readdir } = await import("node:fs/promises");
  return (await readdir(join(root, "_proposals")).catch(() => [] as string[])).filter((name) => name.endsWith(".md")).sort();
}
