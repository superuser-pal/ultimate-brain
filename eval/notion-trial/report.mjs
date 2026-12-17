#!/usr/bin/env node
import { existsSync, readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";

import { splitExtra } from "./lib/measure.mjs";

const AGENTS = ["claude", "codex"];

export function collect(out) {
  const found = [];
  const walk = (dir) => {
    for (const name of readdirSync(dir)) {
      const p = join(dir, name);
      if (name === "world" || name === "package" || name === "cli") continue;
      if (statSync(p).isDirectory()) walk(p);
      else if (name === "trial.json") {
        const parts = relative(out, dir).split(/[\\/]/);
        const by = parts[0] === "none" ? "program" : AGENTS.includes(parts[0]) ? parts[0] : null;
        if (by) found.push({ ...JSON.parse(readFileSync(p, "utf8")), by, scenario: parts[1], run: parts[2] });
      }
    }
  };
  if (existsSync(out)) walk(out);
  return found.sort((a, b) => `${a.kind}${a.by}${a.run}`.localeCompare(`${b.kind}${b.by}${b.run}`));
}

const n = (v) => (v === null || v === undefined ? "–" : typeof v === "number" ? v.toLocaleString("en-US") : String(v));
const secs = (ms) => (ms == null ? "–" : `${Math.round(ms / 1000)} s`);
const usd = (v) => (v == null ? "not reported" : `$${v.toFixed(2)}`);

function readsLine(m) {
  const model = m.by === "program" ? "0" : `${n(m.notion_replies?.properties.chars)} + ${n(m.notion_replies?.bodies.chars)}`;
  const calls = m.by === "program" ? `${n(m.spent.properties.calls)} + ${n(m.spent.bodies.calls)}` : `${n(m.mcp_calls)}`;
  const tokens = m.usage ? `${n(m.usage.input + (m.usage.cached_input ?? 0))} in, ${n(m.usage.output)} out` : m.by === "program" ? "0" : "–";
  const dup = m.kind === "pull" ? n(m.rows?.duplicates?.length ?? "–") : n(m.plan?.duplicates.length);
  const ms = m.kind === "publish" && m.by === "program" ? (m.pull_ms ?? 0) + (m.ms ?? 0) : m.ms;
  return `| ${m.kind} | ${m.by} | ${m.run} | ${n(m.rows?.missed?.length)} of ${n(m.rows?.expected)} (${n(m.rows?.read)} read) | ${dup} | ${secs(ms)} | ${model} | ${calls} | ${tokens} | ${m.by === "program" ? "$0.00" : usd(m.usage?.cost_usd)} |`;
}

export function programLeft(m) {
  if (Array.isArray(m.undo.left)) return m.undo.left.length;
  return m.undo.left_changed - (m.plan?.your_edit?.kept ? 1 : 0);
}

function undoCell(m) {
  const yours = m.plan?.your_edit?.kept ? "; your edit stays, as undo never touches it" : "";
  return `${m.undo.restored} put back; ${m.undo.limits.length} left (${[...new Set(m.undo.limits.map((l) => l.why))].join("; ")}); ${programLeft(m)} of the program's fields still differ${yours}`;
}

function planLine(m) {
  const p = m.plan;
  const interrupted = m.by === "program" ? (m.interrupted ? `cut after ${m.interrupted.after}; ${m.resumed.settled.length + m.resumed.found.length} settled by reading, ${m.resumed.resent.length} sent again` : "not cut") : "not measured";
  const undo = m.by === "program" ? undoCell(m) : "no before-values kept: Notion's page history only";
  const { linked, outside } = splitExtra([...(p.linked ?? []), ...p.extra]);
  return `| ${m.by} | ${m.run} | ${n(p.as_planned)} of ${n(p.planned_fields)} | ${n(new Set(linked.map((c) => c.page)).size)} rows, ${n(linked.length)} fields | ${n(outside.length + p.unplanned.length)} | ${n(p.duplicates.length)} | ${p.your_edit?.kept ? "kept" : `lost (${p.your_edit?.now})`} | ${interrupted} | ${undo} |`;
}

export function trialTable(measures) {
  const out = ["## Reads and writes, by path", "", "Rows missed is against the rows the brain-sync skill reads at a sync (of Tasks, the tracked ones and those with Document asked); a path that reads more shows it as read. Time is wall time, page bodies included; Notion characters the model read are property replies + page bodies; calls are Notion calls (the program's: properties + bodies).", "",
    "| What | Path | Run | Rows missed | Duplicates | Time | Notion characters the model read | Notion calls | Tokens | Model cost |", "|---|---|---|---|---|---|---|---|---|---|"];
  for (const m of measures) out.push(readsLine(m));
  const writes = measures.filter((m) => m.kind === "publish");
  if (writes.length) {
    out.push("", "## The writes against the approved plan (CC-563)", "", "| Path | Run | Fields as planned | Rows made in Notion, linked by the pull's plan | Outside the plan | Pages made twice | Your edit | An interrupted save | Undo |", "|---|---|---|---|---|---|---|---|---|");
    for (const m of writes) out.push(planLine(m));
  }
  return `${out.join("\n")}\n`;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const out = process.argv[2];
  const to = process.argv.includes("--to") ? process.argv[process.argv.indexOf("--to") + 1] : null;
  if (!out) { console.error("usage: report.mjs <the run's --out folder> [--to <folder for trial-table.md and trial-measures.json>]"); process.exit(2); }
  const measures = collect(resolve(out));
  if (!measures.length) { console.error(`no trial.json under ${out}: run the end-to-end runner with --trial first`); process.exit(1); }
  const table = trialTable(measures);
  if (to) {
    writeFileSync(join(to, "trial-table.md"), table);
    writeFileSync(join(to, "trial-measures.json"), JSON.stringify(measures, null, 2) + "\n");
  }
  console.log(table);
}
