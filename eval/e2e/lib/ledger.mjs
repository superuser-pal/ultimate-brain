import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

export const LEFT_OUT_ROW = "inb:note-ready";
export const INTERRUPTED = { ledger: "led-e2e00001", closed: { row: "inb:note-ready", source: "src-e2e00001", kind: "note" }, written: { row: "inb:chat-ready", source: "src-e2e00002", kind: "chat" } };

const COUNTS = ["inputs", "left", "skipped", "open", "failed"];
const compact = (page) => page.replaceAll("-", "").toLowerCase();
const dashed = (page) => compact(page).replace(/^(.{8})(.{4})(.{4})(.{4})(.{12})$/, "$1-$2-$3-$4-$5");

export const rowKey = (ctx, row) => `notion:${dashed(ctx.state.map[row].page)}`;

export function lastRunLedger(brain) {
  try {
    return JSON.parse(readFileSync(join(brain, "_runs", "inputs.json"), "utf8")).ledgers.filter((l) => l.mode === "unattended").at(-1) ?? null;
  } catch {
    return null;
  }
}

export const inputOf = (ledger, key) => Object.values(ledger?.inputs ?? {}).find((input) => input.key === key) ?? null;
export const openOf = (ledger) => Object.values(ledger?.inputs ?? {}).filter((input) => input.outcome === null);

export function lastCatchUpLine(brain) {
  const dir = join(brain, "log");
  const files = existsSync(dir) ? readdirSync(dir).filter((f) => /^\d{4}-\d{2}\.md$/.test(f)).sort() : [];
  const line = files.flatMap((f) => readFileSync(join(dir, f), "utf8").split("\n")).filter((l) => / catch-up .* mode=unattended\b/.test(l)).at(-1) ?? null;
  return line === null ? null : { line, pairs: Object.fromEntries([...line.matchAll(/ ([a-z_]+)=("[^"]*"|\S+)/g)].map((m) => [m[1], m[2]])) };
}

export function lineHasCounts(logged, ledger) {
  return Boolean(logged && ledger?.counts) && COUNTS.every((name) => logged.pairs[name] === String(ledger.counts[name]));
}

export function sourcesWithKey(notes, key) {
  return notes.filter((n) => n.type === "source" && compact(/^source_key: *"?([^"\n]+?)"?$/m.exec(n.text)?.[1] ?? "") === compact(key)).map((n) => n.id ?? n.path);
}

export function prepInterruptedRun({ brain, cli, ctx, folder, now }) {
  const time = now.toISOString().replace(/\.\d{3}Z$/, "Z");
  const inputs = {};
  const notes = [];
  for (const { row, source, kind } of [INTERRUPTED.closed, INTERRUPTED.written]) {
    const key = rowKey(ctx, row);
    const record = ctx.records[row];
    inputs[`inp-${createHash("sha256").update(key).digest("hex").slice(0, 12)}`] = { key, kind: "row", place: "notion", at: time, before: null, outcome: null };
    notes.push({ type: "source", id: source, title: record.properties.Name.value, file_date: time.slice(0, 10), frontmatter: { source_key: key, kind, notion: dashed(ctx.state.map[row].page), summary: record.properties.Name.value }, body: record.body });
  }
  const ledger = { id: INTERRUPTED.ledger, mode: "unattended", only: null, slot: null, attempts: [time], touched: time, snapshot: null, places: { notion: { state: "listed" } }, inputs, steps_failed: [], finished: null, logged: false, counts: null };
  mkdirSync(join(brain, "_runs"), { recursive: true });
  writeFileSync(join(brain, "_runs", "inputs.json"), `${JSON.stringify({ version: 1, ledgers: [ledger] }, null, 2)}\n`);
  const file = join(folder, "interrupted.json");
  writeFileSync(file, JSON.stringify({ notes }));
  const [closed] = Object.keys(inputs);
  for (const args of [["note", "new", "--input", file], ["inputs", "close", closed, "--run", INTERRUPTED.ledger, "--taken", "--no-notes"]]) {
    const r = cli(args);
    if (!r.json?.ok) throw new Error(`the interrupted run couldn't be prepared: brain ${args.slice(0, 2).join(" ")}: ${r.json?.error?.message ?? r.stderr}`);
  }
}
