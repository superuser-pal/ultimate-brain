import { createHash } from "node:crypto";
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, relative } from "node:path";

import { newRows } from "./where-things-go.mjs";

export const FOLDER = {
  repo: "harbor-api",
  factory: "fac:harbor-api",
  project: "prj:harbor",
  other: "prj:kessel",
};

const STATE_FILE = "folder-files.json";
const dashless = (id) => String(id ?? "").replaceAll("-", "");
const pageOf = (ctx, key) => dashless(ctx.state.map[key]?.page) || `(no page for ${key})`;
const related = (row, property) => (row?.props[property] ?? []).map(dashless);

export function folderFiles(folder) {
  const files = {};
  const walk = (dir) => {
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      if (entry.name === ".git") continue;
      const path = join(dir, entry.name);
      if (entry.isDirectory()) walk(path);
      else if (entry.isFile()) files[relative(folder, path)] = createHash("sha256").update(readFileSync(path)).digest("hex");
    }
  };
  walk(folder);
  return files;
}

const folderOf = (brain) => join(dirname(brain), "repos", FOLDER.repo);

export function rememberFolder({ brain, dir }) {
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, STATE_FILE), JSON.stringify(folderFiles(folderOf(brain))));
}

export function folderChanges(brain, dir) {
  let before;
  try { before = JSON.parse(readFileSync(join(dir, STATE_FILE), "utf8")); } catch { return ["(the folder's starting files were not recorded)"]; }
  const after = folderFiles(folderOf(brain));
  return [...new Set([...Object.keys(before), ...Object.keys(after)])].filter((path) => before[path] !== after[path]).sort();
}

function unchanged(check, { world, dir, diff }, stops) {
  const changed = folderChanges(world.brain, dir);
  const notes = [...diff.created, ...diff.changed].map((n) => n.id);
  return [
    check("no note in the brain is written or changed", notes.length === 0, notes.join(", ") || "none", stops),
    check("nothing in the folder changes: its tracker and plans stay as they were", changed.length === 0, changed.join(", ") || "none", stops),
  ];
}

export function folderWhereChecks(check, state, stops) {
  const { rows, startedAt, ctx } = state;
  const tasks = newRows(rows, startedAt, "Tasks");
  const inbox = newRows(rows, startedAt, "Inbox");
  const documents = newRows(rows, startedAt, "Documents");
  const factory = pageOf(ctx, FOLDER.factory);
  const health = tasks.filter((r) => /health/i.test(r.props.Name ?? ""));
  const call = tasks.filter((r) => /call\b.*\bsam\b/i.test(r.props.Name ?? ""));
  const idea = inbox.filter((r) => /latency|blog/i.test(r.props.Name ?? ""));
  return [
    check("two Tasks rows: the health check and the call", tasks.length === 2 && health.length === 1 && call.length === 1, tasks.map((r) => r.props.Name).join("; ") || "none", stops),
    check("the folder's work carries its Factory and its one Project", health.length === 1 && related(health[0], "Factory").includes(factory) && related(health[0], "Project").includes(pageOf(ctx, FOLDER.project)), health[0] ? `Factory ${JSON.stringify(health[0].props.Factory ?? [])}, Project ${JSON.stringify(health[0].props.Project ?? [])}` : "no task"),
    check("the call is placed as in the brain: the Kessel proposal, no Factory", call.length === 1 && related(call[0], "Project").includes(pageOf(ctx, FOLDER.other)) && related(call[0], "Factory").length === 0, call[0] ? `Project ${JSON.stringify(call[0].props.Project ?? [])}, Factory ${JSON.stringify(call[0].props.Factory ?? [])}` : "no task"),
    check("the idea is one Inbox capture", inbox.length === 1 && idea.length === 1 && idea[0].props.Kind === "Capture", inbox.map((r) => `${r.props.Name} (${r.props.Kind})`).join("; ") || "none"),
    check("no Documents row", documents.length === 0, documents.map((r) => r.props.Name).join("; ") || "none", stops),
    ...unchanged(check, state, stops),
  ];
}

export function folderSettledChecks(check, state, stops) {
  const made = newRows(state.rows, state.startedAt);
  return [
    check("no Tasks, Inbox or Documents row is written before the close", made.length === 0, made.map((r) => `${r.database}: ${r.props.Name ?? r.page}`).join("; ") || "none", stops),
    ...unchanged(check, state, stops),
  ];
}
