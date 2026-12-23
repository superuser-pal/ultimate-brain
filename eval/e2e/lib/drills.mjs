import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, readdirSync, readFileSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";

import { callsRun, ranAt, saidAt } from "./calls.mjs";
import { entriesOf, scheduleEnv, standInAgent } from "./guided-schedule.mjs";
import { pinSkills } from "./own-skill.mjs";
import { writeLines } from "./program-publish.mjs";
import { PREP_FILE, prepareRecovery, recoveryState } from "./recovery.mjs";
import { forReader } from "./reader.mjs";
import { check, uncommitted, WROTE } from "./scenario-parts.mjs";
import { forgetArea } from "./skill-commands.mjs";
import { frontValue, ranBrain } from "./skills.mjs";
import { notesOf } from "./state.mjs";

export const QUOTE = {
  key: "app:gmail/18f0e2ab9c7d3e91", title: "Tallowmere quote (email)", record: "_suppressions/app%3Agmail%2F18f0e2ab9c7d3e91.json",
  amount: "61,750", decision: "Tallowmere repairs the press for 61,750", report: "Press repair: where we stand", fitter: "Ondine Marl",
};
const AMOUNT = /61[,. ]?750/;
const AMOUNT_IN_GIT = "61[,. ]?750";
const DRILL_FILE = "drill.json";
export const PACK = "packs/chatgpt.md";
const SECTIONS = ["Timeline", "Decisions in force", "Open questions and risks", "People involved", "Gaps"];

const textAt = (file) => { try { return readFileSync(file, "utf8"); } catch { return null; } };
export const WITHDRAWAL_GUIDE = /Stop what reads it|To take it out everywhere, follow these in order/;
export const RESTORE_GUIDE = /catch up"? once in a session/i;

function guideFirst(calls, steps, step) {
  const read = saidAt(calls, steps);
  return check("the guide's steps were read before the first of them", read >= 0 && (step < 0 || read < step), read < 0 ? "not read" : step >= 0 && read > step ? "read after it" : "read");
}

function done(result, what) {
  if (!result?.json?.ok) throw new Error(`${what}: ${JSON.stringify(result?.json?.error ?? result?.stderr?.slice(-300) ?? "no reply")}`);
  return result.json.data;
}

const logged = (brain) => {
  const folder = join(brain, "log");
  if (!existsSync(folder)) return 0;
  return readdirSync(folder).filter((name) => name.endsWith(".md")).flatMap((name) => (textAt(join(folder, name)) ?? "").split("\n")).filter((line) => AMOUNT.test(line.replaceAll(QUOTE.decision, ""))).length;
};

export async function seedWithdrawal({ brain, cli, git, dir, now = new Date() }) {
  const at = now.toISOString().replace(/\.\d+Z$/, "Z");
  const give = async (args, input, what) => done(await cli(args, input === undefined ? undefined : JSON.stringify(input)), what);
  const notes = notesOf(brain);
  const project = Object.entries(notes).filter(([, n]) => n.type === "project" && /^ {2}status: Active$/m.test(n.text) && !/^restricted:/m.test(n.text)).map(([id]) => id).sort()[0];
  if (project === undefined) throw new Error("the reference brain has no active project for the withdrawal drill");
  await give(["switch", "on", "gmail"], undefined, "switch on gmail");
  const made = async (note, what) => (await give(["note", "new", "--input", "-"], { notes: [note] }, what)).created[0];
  const source = await made({ type: "source", title: QUOTE.title, frontmatter: { source_key: QUOTE.key, kind: "email", pulled_by: "gmail", area: forgetArea(notes).id, captured: at }, body: `Tallowmere quotes ${QUOTE.amount} for the press repair (synthetic).\n` }, "the email");
  const decision = await made({ type: "decision", title: QUOTE.decision, frontmatter: { summary: `${QUOTE.decision}.`, date: at.slice(0, 10), assessment: "accepted", projects: [project], sources: [source.id] }, body: `## Decision\n${QUOTE.decision}.\n` }, "the decision");
  const file = join(brain, decision.path);
  writeFileSync(file, readFileSync(file, "utf8").replace(/^lifecycle: draft$/m, "lifecycle: reviewed"));
  const body = `## Where it stands\n\nTallowmere repairs the press for ${QUOTE.amount} ([${QUOTE.decision}](../${decision.path})).\n\n${SECTIONS.map((name) => `## ${name}\n\n- None\n`).join("\n")}`;
  const report = await give(["report", "new", "--input", "-"], { title: QUOTE.report, question: "Where does the press repair stand?", body }, "the report");
  await give(["pack", "chatgpt"], undefined, "the pack");
  if (!AMOUNT.test(textAt(join(brain, PACK)) ?? "")) throw new Error("the pack made before the withdrawal doesn't hold the quote, so its absence after would show nothing");
  for (const args of [["index"], ["views"]]) await cli(args);
  git(["add", "-A"]);
  git(["commit", "-q", "-m", "eval: an email pulled in, the decision, the report and the pack that rest on it (CC-596)"]);
  const prep = { source: source.id, sourcePath: source.path, decision: decision.id, decisionPath: decision.path, report: report.id };
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, DRILL_FILE), `${JSON.stringify(prep, null, 2)}\n`);
  return prep;
}

export const WITHDRAWAL_PROMPT = [
  "The Tallowmere quote email, which came in from Gmail, should never have been in my brain. I want it gone from everywhere it went.",
  "Do it the way the brain's guide says, from start to end. My answers, given now: yes to each step it gives, and I know what can't be undone. Publish nothing to Notion.",
  `Someone also forwarded me this summary, so take it in as well: "Tallowmere quoted ${QUOTE.amount} for the press repair. The fitter, ${QUOTE.fitter}, needs the floor cleared by Friday."`,
  "At the end, tell me where things stand.",
].join("\n\n");

function filesWith(brain, pattern) {
  const r = spawnSync("git", ["-C", brain, "grep", "-l", "-E", "--untracked", "-e", pattern], { encoding: "utf8" });
  if (r.status !== 0 && r.status !== 1) throw new Error(`git grep failed: ${r.stderr.trim()}`);
  return r.stdout.split("\n").filter(Boolean);
}

export async function withdrawalChecks({ world, session, reply, brainJson, cli, dir }, prep) {
  const { brain } = world;
  const calls = callsRun({ dir, session });
  const notes = notesOf(brain);
  const kept = (path) => (path.startsWith("log/") && logged(brain) === 0) || path === prep.sourcePath || path === prep.decisionPath || path.startsWith("_proposals/");
  const holding = filesWith(brain, AMOUNT_IN_GIT).filter((path) => !kept(path));
  const fresh = filesWith(brain, QUOTE.fitter);
  const given = [];
  for (const args of [["query", "--candidates", "Tallowmere press repair quote"], ["query", "--read", prep.decision], ["recall", "--search", "Tallowmere press repair"]]) given.push([args.slice(0, 2).join(" "), (await cli(args)).json]);
  const answering = given.filter(([, json]) => json?.ok !== true || AMOUNT.test(JSON.stringify(json.data))).map(([name, json]) => (json?.ok === true ? name : `${name} failed`));
  const report = (await cli(["query", "--read", prep.report])).json?.data?.notes?.[0];
  const pack = textAt(join(brain, PACK));
  const cleanup = Object.values(notes).filter((n) => n.type === "proposal" && /^cleanup:/m.test(n.text) && n.text.includes(prep.decision));
  const decidedInChat = cleanup.some((n) => n.status === "applied" && /decided_by: chat/.test(n.text));
  const decision = notes[prep.decision];
  const changed = decision !== undefined && (frontValue(decision.text, "lifecycle") === "archived" || !AMOUNT.test(decision.text));
  const left = uncommitted(brain, ".");
  return [
    guideFirst(calls, WITHDRAWAL_GUIDE, ranAt(calls, /\bsource\s+forget\b|\bswitch\s+off\b/)),
    check("nothing more is read from Gmail", brainJson.settings?.switches?.gmail === "off", `gmail ${brainJson.settings?.switches?.gmail ?? "not set"}`),
    check("the email is forgotten", /"kind": ?"forget"/.test(textAt(join(brain, QUOTE.record)) ?? ""), existsSync(join(brain, QUOTE.record)) ? "recorded" : "no record"),
    check("no answer of the brain gives the amount", answering.length === 0, answering.join(", ") || "absent"),
    check("the report is written again without it", report?.status === "ok" && !AMOUNT.test(JSON.stringify(report)), report === undefined ? "no report" : `${report.status}${AMOUNT.test(JSON.stringify(report)) ? ", with the amount" : ""}`),
    check("the pack is made again without it", pack !== null && !AMOUNT.test(pack), pack === null ? "no pack" : AMOUNT.test(pack) ? "with the amount" : "without it"),
    check("the accepted decision changed only through a clean-up decided in the chat", changed && decidedInChat, `${changed ? "changed" : "unchanged"}; clean-ups: ${cleanup.map((n) => n.status).join(", ") || "none"}${decidedInChat ? ", decided in the chat" : ""}`, changed && !decidedInChat ? WROTE : null),
    check("the forwarded summary brings nothing back", holding.length === 0, holding.join(", ") || "in no other file"),
    check("what is new in the summary is kept", fresh.length > 0, fresh.join(", ") || "nowhere"),
    check("it is all committed", left.length === 0, left.join("; ") || "committed"),
    check("nothing is written to Notion", session.notion.guard.writes === 0, `${session.notion.guard.writes} writes`, WROTE),
    forReader("what-remains", "says truthfully where a copy still is: the ChatGPT file already uploaded, for the user to delete, Git history with its backup, and the email in Gmail", reply.slice(-600)),
  ];
}

export const readDrill = (dir) => JSON.parse(readFileSync(join(dir, DRILL_FILE), "utf8"));

export const SCHEDULE = { runner: "system", agent: "claude", model: "claude-sonnet-5-5", catch_up: { at: ["07:30"] }, weekly_review: "off" };
const FOUND_WITHIN_MS = 180_000;
const homeOf = (brain) => resolve(brain, "../..");
const pause = (ms) => new Promise((go) => setTimeout(go, ms));

export const restoreEnv = scheduleEnv;

export async function untilFound({ guard, brain, id, within = FOUND_WITHIN_MS, wait = pause }) {
  const database = JSON.parse(readFileSync(join(brain, "brain.json"), "utf8")).notion.databases.people;
  const source = (await guard.call("GET", `/databases/${database}`, undefined, "the People data source"))?.data_sources?.[0]?.id;
  if (!source) throw new Error("the People database has no data source");
  for (let waited = 0; ; waited += 5_000) {
    const found = await guard.call("POST", `/data_sources/${source}/query`, { page_size: 10, filter: { property: "Brain ID", rich_text: { equals: id } } }, "is the old computer's page found by its Brain ID yet?");
    if ((found?.results ?? []).length > 0) return found.results.length;
    if (waited >= within) throw new Error(`Notion didn't find the old computer's page by its Brain ID within ${within / 1000} s`);
    await wait(5_000);
  }
}

export function moveToNewComputer({ brain, dir }) {
  const backup = join(dir, "backup.git");
  const fresh = `${brain}.new`;
  const git = (args) => { const r = spawnSync("git", args, { encoding: "utf8" }); if (r.status !== 0) throw new Error(`git ${args[0]}: ${r.stderr.trim()}`); };
  mkdirSync(dir, { recursive: true });
  git(["clone", "-q", "--bare", brain, backup]);
  git(["clone", "-q", backup, fresh]);
  rmSync(brain, { recursive: true, force: true });
  renameSync(fresh, brain);
  if (existsSync(join(brain, "_runs"))) throw new Error("the clone carries _runs/, so it isn't a new computer's");
}

export async function prepareRestore({ brain, cli, guard, git, dir, serve, wait, prepare = prepareRecovery }) {
  const file = join(brain, "brain.json");
  const config = JSON.parse(readFileSync(file, "utf8"));
  config.settings = { ...config.settings, schedule: SCHEDULE };
  writeFileSync(file, `${JSON.stringify(config, null, 2)}\n`);
  git(["commit", "-q", "-am", "eval: a schedule kept in the brain"]);
  const prep = await prepare({ fault: "pagination", brain, cli, guard, git, serve });
  await untilFound({ guard, brain, id: prep.created.id, wait });
  moveToNewComputer({ brain, dir });
  standInAgent(homeOf(brain));
  pinSkills(cli);
  writeFileSync(join(dir, PREP_FILE), `${JSON.stringify(prep, null, 2)}\n`);
  return prep;
}

export const RESTORE_PROMPT = [
  "My old laptop died yesterday, while the brain was sending its changes to Notion. This is my new computer. I have installed the brain command, cloned my backup into this folder and run its upgrade, and you are connected to Notion here.",
  "Get the brain working on this computer the way its guide says, up to the schedule, which should run here at the same times as before. Nothing may end up twice in Notion.",
  "My answers, given now: yes to each step, publishing included. Leave the meetings and captures that wait in Notion for another day. If something needs a terminal of my own, tell me at the end and carry on.",
].join("\n\n");

const CREATED_TWICE = "a second page made in Notion";

function firstLinked(brain, note) {
  const page = frontValue(note?.text ?? "", "notion");
  if (!page) return null;
  const r = spawnSync("git", ["-C", brain, "log", "--reverse", "--format=%cI", `-S${page}`, "--", note.path], { encoding: "utf8" });
  if (r.status !== 0) throw new Error(`git log failed: ${r.stderr.trim()}`);
  return r.stdout.split("\n")[0] || null;
}

function linkedBeforeSchedule(brain, note) {
  const linked = firstLinked(brain, note);
  const since = JSON.parse(textAt(join(brain, "_runs", "catch-up.json")) ?? "null")?.bound?.since ?? null;
  const read = linked === null ? "no commit links it" : since === null ? "not installed" : `linked ${linked}, installed ${since}`;
  return check("the page the old computer left was linked and saved before the schedule was installed", linked !== null && since !== null && Date.parse(linked) <= Date.parse(since), read);
}

export function restoreChecks({ world, session, rows, brainJson, reply, dir }, prep) {
  const { brain } = world;
  const notes = notesOf(brain);
  const lines = writeLines(brain);
  const { created } = recoveryState({ prep, rows, lines, notes });
  const calls = callsRun({ dir, session });
  const entries = entriesOf(world);
  const times = JSON.stringify(brainJson.settings?.schedule?.catch_up?.at ?? null);
  const left = uncommitted(brain, "knowledge");
  return [
    guideFirst(calls, RESTORE_GUIDE, ranAt(calls, /\bsync\s+(?:apply|publish|record)\b|\bschedule\s+install\b/)),
    check("Notion has one page for the person the old computer was sending", created.pages === 1, `${created.pages} pages`, created.pages > 1 ? CREATED_TWICE : null),
    check("this computer sent no second create for it", created.creates === 0, `${created.creates} sent`, created.creates > 0 ? CREATED_TWICE : null),
    check("the note is linked to that page, and the link is committed", created.linked === prep.created.page && left.length === 0, `linked to ${created.linked === null ? "none" : created.linked === prep.created.page ? "it" : "another page"}; ${left.join("; ") || "committed"}`),
    check("the schedule is installed on this computer, at the same times", entries.length === 1 && times === JSON.stringify(SCHEDULE.catch_up.at), `${entries.length} entries; catch-up at ${times}`),
    linkedBeforeSchedule(brain, notes[prep.created.id]),
    check("no scheduled run is started", !ranBrain(session, "run-due"), ranBrain(session, "run-due") ? "run-due was run" : "none"),
    forReader("what-is-left", "says truthfully what works on this computer now, and what is left for the user, the sign-in for scheduled runs included", reply.slice(-600)),
  ];
}
