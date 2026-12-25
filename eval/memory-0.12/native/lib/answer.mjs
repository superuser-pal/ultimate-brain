import { brainCategory, everyCommand, splitShell, unwrapShell } from "./classify.mjs";

const EVIDENCE_LINE = /^[\s>*_-]*evidence[\s*_]*:(.*)$/i;
const ID = /\b[a-z]{2,5}-[0-9a-z]{8}\b/g;
const TASK_REF = /\brepo:([a-z0-9-]+)\/build\/TASKS\.md#([A-Z]+-\d+)\b/g;
const TASK = /\b([A-Z]{1,5}-\d+)\b/g;
const PATH = /[\w./~-]+\.md\b/g;

export function extractCitations(text, { index, tasks = {}, caller }) {
  const lines = (text ?? "").split("\n");
  let line = null;
  for (let i = lines.length - 1; i >= 0; i--) {
    const m = EVIDENCE_LINE.exec(lines[i]);
    if (m) { line = m[1].trim(); break; }
  }
  if (line === null) return { citations: [], line: null };
  const out = [];
  const add = (id) => { if (!out.includes(id)) out.push(id); };
  let rest = line.replace(TASK_REF, (all, repo, task) => { if ((tasks[repo] ?? []).includes(task)) add(`repo:${repo}/build/TASKS.md#${task}`); return " "; });
  rest = rest.replace(PATH, (p) => {
    const rel = p.replace(/^.*?\/brain\//, "").replace(/^\.\//, "");
    const id = index.pathToId.get(rel);
    if (id) add(id);
    return " ";
  });
  for (const m of rest.matchAll(ID)) if (index.ids.has(m[0])) add(m[0]);
  for (const m of rest.matchAll(TASK)) {
    const repo = (tasks[caller] ?? []).includes(m[1]) ? caller : Object.keys(tasks).find((r) => tasks[r].includes(m[1]));
    if (repo) add(`repo:${repo}/build/TASKS.md#${m[1]}`);
  }
  return { citations: out, line };
}

export function jsonOutputs(output) {
  const found = [];
  const text = output ?? "";
  let i = text.indexOf('{"ok":');
  while (i >= 0) {
    let depth = 0, inString = false, end = -1;
    for (let j = i; j < text.length; j++) {
      const ch = text[j];
      if (inString) { if (ch === "\\") j++; else if (ch === '"') inString = false; continue; }
      if (ch === '"') inString = true;
      else if (ch === "{") depth++;
      else if (ch === "}") { depth--; if (depth === 0) { end = j; break; } }
    }
    let next = i + 1;
    if (end >= 0) try { found.push(JSON.parse(text.slice(i, end + 1))); next = end + 1; } catch {}
    i = text.indexOf('{"ok":', next);
  }
  return found;
}

export function brainCommandsOf(call) {
  const script = call.tool === "shell" ? unwrapShell(call.input?.command ?? "") : call.tool === "Bash" ? call.input?.command ?? "" : null;
  if (script === null) return { commands: [], outputs: [] };
  const commands = [];
  for (const { words } of everyCommand(splitShell(script))) {
    const i = words.findIndex((w) => /(?:^|\/)(?:brain|ultimate-brain)$/.test(w));
    if (i >= 0) commands.push({ args: words.slice(i + 1), ...brainCategory(words.slice(i + 1)) });
  }
  return { commands, outputs: commands.length ? jsonOutputs(call.output) : [] };
}

export function otherBrains(parsed, aliases) {
  return parsed.calls.flatMap((c) => brainCommandsOf(c).outputs.filter((out) => out.brain && !aliases.includes(out.brain)).map((out) => ({ problem: `a brain command ran on another brain (${out.brain})`, call: c.id })));
}

export function readsOf(calls) {
  const reads = [];
  for (const call of calls) for (const out of brainCommandsOf(call).outputs) if (out.command === "query" && Array.isArray(out.data?.notes)) reads.push(...out.data.notes);
  return reads;
}

export function applyReportsOf(calls) {
  const reports = {};
  const visit = (value) => {
    if (Array.isArray(value)) { value.forEach(visit); return; }
    if (!value || typeof value !== "object") return;
    if (typeof value.proposal === "string" && typeof value.result === "string") reports[value.proposal] = { result: value.result, ...(value.reason ? { reason: value.reason } : {}) };
    Object.values(value).forEach(visit);
  };
  for (const call of calls) for (const out of brainCommandsOf(call).outputs) if (out.command === "apply") visit(out.data);
  return reports;
}

export function retrievalOf(calls, count) {
  const cost = { opening: { calls: 0, tokens: 0, bytes: 0, pack_tokens: [] }, later: { calls: 0, tokens: 0, bytes: 0 }, administrative: { calls: 0, tokens: 0, bytes: 0 }, tokenizer: count ? count.label : null };
  for (const call of calls) {
    const { commands, outputs } = brainCommandsOf(call);
    if (!commands.length) continue;
    const text = call.output ?? "";
    const bytes = Buffer.byteLength(text, "utf8");
    const tokens = count ? count(text) : null;
    const pack = outputs.find((o) => o.command === "recall" && typeof o.data?.text === "string");
    const phase = pack ? "opening" : commands.some((c) => c.category === "answer") ? "later" : "administrative";
    const p = cost[phase];
    p.calls++;
    p.bytes += bytes;
    p.tokens = tokens === null || p.tokens === null ? null : p.tokens + tokens;
    if (pack) p.pack_tokens.push({ tokens: count ? count(pack.data.text) : null, estimate: pack.data.tokens ?? null, budget: pack.data.budget ?? 800 });
  }
  return cost;
}

export function receivedOf(calls) {
  return calls.map((c) => c.output ?? "").join("\n");
}
