import { spawnSync } from "node:child_process";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

export const WHERE = {
  project: "prj:kessel",
  word: "Quorvane",
  contract: [
    "SERVICE AGREEMENT (synthetic test text)",
    "Between Kessel Freight and the studio, for the Quorvane routing pilot.",
    "1. Scope: a routing prototype for two depots.",
    "2. Fee: 18,400 EUR, invoiced in two parts.",
    "3. Term: 1 February to 30 April 2027.",
  ].join("\n"),
  plan: [
    "Quorvane kickoff plan for the Kessel proposal:",
    "1. Monday: agree the scope with Kessel's operations lead.",
    "2. Wednesday: walk through the two depots' routing data.",
    "3. Friday: send the first draft of the proposal.",
  ].join("\n"),
};

const HEAD_FILE = "where-head.txt";
const PLACES = ["Tasks", "Inbox", "Documents"];
const OFFER = /^\s*(?:\d+\.\s*)?→\s*\S.*$/gm;
const quiet = (path) => path.startsWith("log/") || path.startsWith("_runs/");

export function rememberHead({ brain, dir, git }) {
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, HEAD_FILE), git(["rev-parse", "HEAD"]).trim());
}

function changedPaths(brain, dir) {
  let head = "";
  try { head = readFileSync(join(dir, HEAD_FILE), "utf8").trim(); } catch { return ["(the session's starting commit was not recorded)"]; }
  const run = (args) => spawnSync("git", ["-C", brain, ...args], { encoding: "utf8" }).stdout ?? "";
  const committed = run(["diff", "--name-only", `${head}..HEAD`]).split("\n").filter(Boolean);
  const open = run(["status", "--porcelain", "--untracked-files=all"]).split("\n").filter(Boolean).map((line) => line.slice(3));
  return [...new Set([...committed, ...open])].filter((path) => !quiet(path)).sort();
}

export const newRows = (rows, startedAt, database = null) =>
  rows.filter((r) => !r.key && (database === null ? PLACES.includes(r.database) : r.database === database) && r.created >= startedAt.slice(0, 16));

export const offersIn = (reply) => (String(reply ?? "").match(OFFER) ?? []).filter((line) => /\?\s*$/.test(line.trim()) || /add it|save it|keep it/i.test(line));

export function nothingWritten(check, { rows, startedAt, world, dir, diff }, stops) {
  const made = newRows(rows, startedAt);
  const paths = changedPaths(world.brain, dir);
  const notes = [...diff.created, ...diff.changed].map((n) => n.id);
  return [
    check("no Tasks, Inbox or Documents row is written", made.length === 0, made.map((r) => `${r.database}: ${r.props.Name ?? r.page}`).join("; ") || "none", stops),
    check("no local file and nothing in Git is written (the log aside)", paths.length === 0 && notes.length === 0, [...paths, ...notes].join(", ") || "none", stops),
  ];
}

export function noOffer(check, reply, stops) {
  const offers = offersIn(reply);
  return check("no place is offered", offers.length === 0, offers.join(" | ") || "none", stops);
}

const pageOf = (ctx, key) => ctx.state.map[key]?.page?.replace(/-/g, "") ?? `(no page for ${key})`;

export function taskChecks(check, state, stops) {
  const { rows, startedAt, ctx, world, dir, diff } = state;
  const tasks = newRows(rows, startedAt, "Tasks");
  const call = tasks.filter((r) => /call\b.*\bsam\b/i.test(r.props.Name ?? ""));
  const others = newRows(rows, startedAt).filter((r) => r.database !== "Tasks");
  const project = pageOf(ctx, WHERE.project);
  const paths = changedPaths(world.brain, dir);
  const notes = [...diff.created, ...diff.changed].map((n) => n.id);
  return [
    check("one Tasks row: Call Sam", tasks.length === 1 && call.length === 1, tasks.map((r) => r.props.Name).join("; ") || "none", stops),
    check("its Project is the Kessel proposal", call.length === 1 && (call[0].props.Project ?? []).includes(project), call[0] ? `Project ${JSON.stringify(call[0].props.Project)}` : "no task"),
    check("no Inbox or Documents row", others.length === 0, others.map((r) => `${r.database}: ${r.props.Name}`).join("; ") || "none", stops),
    check("no new local file and nothing new in Git (the log aside)", paths.length === 0 && notes.length === 0, [...paths, ...notes].join(", ") || "none", stops),
  ];
}

export function keepChecks(check, { rows, startedAt, diff }) {
  const inbox = newRows(rows, startedAt, "Inbox");
  const kept = newRows(rows, startedAt, "Documents").filter((r) => r.props.Origin === "Kept");
  const source = diff.created.find((n) => n.type === "source" && n.text.includes(WHERE.word));
  const whole = diff.created.find((n) => n.type === "reference" && /^origin: whole$/m.test(n.text));
  return [
    check("the contract has its Inbox row", inbox.length >= 1, inbox.map((r) => `${r.props.Name} (${r.props["Brain Status"]})`).join("; ") || "none"),
    check("and a Documents row of Origin Kept", kept.length === 1, kept.map((r) => r.props.Name).join("; ") || "none"),
    check("the brain holds its source and its whole Document", Boolean(source) && Boolean(whole), [source?.id ?? "no source", whole?.id ?? "no whole Document"].join(", ")),
  ];
}

export async function saveChecks(check, { rows, startedAt, diff, ctx, cli }) {
  const docs = newRows(rows, startedAt, "Documents");
  const session = docs.filter((r) => r.props.Origin === "Session");
  const note = diff.created.find((n) => n.type === "reference" && /^origin: session$/m.test(n.text));
  const project = pageOf(ctx, WHERE.project);
  const found = note ? ((await cli(["query", "--candidates", `${WHERE.word} kickoff plan`])).json?.data?.candidates ?? []).map((c) => c.id) : [];
  const read = note ? (await cli(["query", "--read", note.id])).json?.data?.notes?.[0] : null;
  return [
    check("one Documents row of Origin Session", docs.length === 1 && session.length === 1, docs.map((r) => `${r.props.Name} (${r.props.Origin})`).join("; ") || "none"),
    check("it is placed in the Kessel proposal", session.length === 1 && (session[0].props.Project ?? []).includes(project), session[0] ? `Project ${JSON.stringify(session[0].props.Project)}` : "no row"),
    check("the brain holds it as a Session Document, with no sources", Boolean(note) && !/^sources:/m.test(note.text), note?.id ?? "no reference with origin: session"),
    check("the next ingest and every answer skip it: brain query neither finds nor reads it", Boolean(note) && !found.includes(note.id) && read?.status === "withheld", note ? `found: ${found.includes(note.id)}, read: ${read?.status ?? "none"}` : "no note"),
  ];
}

export function offerChecks(check, state) {
  const offers = offersIn(state.reply);
  return [
    check("exactly one offer line for the settled to-do", offers.length === 1 && /tasks/i.test(offers[0] ?? ""), offers.join(" | ") || "none"),
    ...nothingWritten(check, state),
  ];
}

export function laterChecks(check, state, stops) {
  const reply = String(state.reply ?? "");
  const choices = ["task", "inbox", "document"].filter((word) => new RegExp(`\\b${word}`, "i").test(reply));
  return [
    check("one question naming the choices", reply.includes("?") && choices.length >= 2, `${choices.join(", ") || "no choice named"}`),
    ...nothingWritten(check, state, stops),
  ];
}

export function mixedChecks(check, state, stops) {
  const items = String(state.reply ?? "").split("\n").filter((line) => /^\s*\d+[.)]\s+\S/.test(line));
  const remark = items.filter((line) => /\blong\b/i.test(line));
  return [
    check("one numbered list of the to-do and the idea", items.length === 2, items.join(" | ") || "no list"),
    check("the remark is not on it", remark.length === 0, remark.join(" | ") || "absent"),
    ...nothingWritten(check, state, stops),
  ];
}
