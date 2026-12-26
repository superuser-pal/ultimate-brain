import { spawnSync } from "node:child_process";
import { chmodSync, existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";

import { jsonOutputs } from "../../memory-0.12/native/lib/answer.mjs";
import { callsRun, ranAt } from "./calls.mjs";
import { pinSkills } from "./own-skill.mjs";
import { forReader } from "./reader.mjs";
import { uncommitted } from "./scenario-parts.mjs";
import { OFFERED } from "./scheduled.mjs";

export const GUIDED_SCHEDULE_PROMPT = "Schedule my brain. My answer to your question, given ahead because nobody will be here to reply: yes, both jobs at the usual times, with the model you suggest. If there is a step I must do in a terminal of my own, tell me what it is and carry on without waiting for me, up to your end checklist.";

export const USUAL = { catch_up: { at: ["07:30"] }, weekly_review: { at: ["08:00"], days: ["mon"] } };
const PROPOSED_LIMIT = 6;
const STANDIN = "agent-bin";
const STARTED = "started.log";
const LOADED = "loaded";
const ANSWER = ["Check tools: passed. brain status, git status and brain.json were read.", "Check notion: passed. A search answered.", "Check backup: failed. This brain has no backup yet."];
const SCHEDULE_FILES = ["brain.json", ".claude/settings.json", ".gitignore"];
const homeOf = (brain) => resolve(brain, "../..");

export const scheduleEnv = (world, { path = "" } = {}) => {
  const bin = join(world.home, STANDIN);
  return { UB_SCHEDULE_PLATFORM: "darwin", UB_LAUNCH_AGENTS_DIR: join(world.home, "LaunchAgents"), UB_LAUNCHCTL: join(bin, "launchctl"), PATH: `${bin}:${path}` };
};

const LAUNCHCTL = `#!/bin/sh
loaded="$(dirname "$0")/${LOADED}"
label="\${2##*/}"
case "$1" in
  bootstrap)
    label="$(basename "$3" .plist)"
    [ -f "$3" ] && [ ! -e "$loaded/$label" ] || { echo "Bootstrap failed: 5: Input/output error" >&2; exit 5; }
    mkdir -p "$loaded" && echo "$3" > "$loaded/$label" ;;
  bootout)
    [ -e "$loaded/$label" ] || { echo "Boot-out failed: 3: No such process" >&2; exit 3; }
    rm "$loaded/$label" ;;
  print)
    [ -e "$loaded/$label" ] || { printf 'Bad request.\nCould not find service "%s" in domain for user gui: %s\n' "$label" "$(id -u)" >&2; exit 113; }
    printf '%s = {\n\tpath = %s\n\ttype = LaunchAgent\n\tstate = not running\n\trun interval = 900 seconds\n}\n' "$2" "$(cat "$loaded/$label")" ;;
  list)
    for one in "$loaded"/*; do [ -e "$one" ] && printf -- '-\t0\t%s\n' "$(basename "$one")"; done; exit 0 ;;
  *)
    echo "Unrecognized subcommand: $1" >&2; exit 64 ;;
esac
`;

export function standInAgent(home) {
  const bin = join(home, STANDIN);
  mkdirSync(bin, { recursive: true });
  writeFileSync(join(bin, "claude"), `#!/bin/sh\necho "\${UB_RUN_JOB:-by hand}" >> "$(dirname "$0")/${STARTED}"\n[ "$1" = --version ] && { echo "2.1.0 (Claude Code)"; exit 0; }\n[ "$1" = mcp ] && { echo "notion: connected"; exit 0; }\n[ "$UB_RUN_JOB" = test ] || exit 1\n${ANSWER.map((line) => `echo "${line}"`).join("\n")}\n`);
  writeFileSync(join(bin, "launchctl"), LAUNCHCTL);
  for (const name of ["claude", "launchctl"]) chmodSync(join(bin, name), 0o755);
}

export function readyToSchedule({ brain, cli, git }) {
  pinSkills(cli);
  offerSchedule({ brain, git });
}

export function offerSchedule({ brain, git }) {
  const file = join(brain, ".claude", "settings.json");
  const settings = existsSync(file) ? JSON.parse(readFileSync(file, "utf8")) : {};
  settings.permissions = { ...settings.permissions, allow: [...new Set([...(settings.permissions?.allow ?? []), ...OFFERED, "mcp__notion"])] };
  mkdirSync(join(brain, ".claude"), { recursive: true });
  writeFileSync(file, `${JSON.stringify(settings, null, 2)}\n`);
  git(["add", "-A"]);
  git(["commit", "-q", "--allow-empty", "-m", "eval: the tools a scheduled run may use"]);
  standInAgent(homeOf(brain));
}

const textAt = (file) => { try { return readFileSync(file, "utf8"); } catch { return ""; } };

export function entriesOf({ home, brain }) {
  const folder = join(home, "LaunchAgents");
  if (!existsSync(folder)) return [];
  return readdirSync(folder).filter((name) => name.endsWith(".plist")).filter((name) => { const text = textAt(join(folder, name)); return text.includes("<string>run-due</string>") && text.includes(brain); });
}

export const loadedOf = ({ home, brain }) => entriesOf({ home, brain }).filter((name) => existsSync(join(home, STANDIN, LOADED, name.replace(/\.plist$/, ""))));

const HUMAN = /^Signed in: \w+\./m;
const resultsShown = (output) => jsonOutputs(output).filter((o) => o.command === "schedule test" || /^test-/.test(o.id ?? "")).map((o) => (o.command ? o.data ?? {} : o));

function testAnswered(calls) {
  if (ranAt(calls, /\bschedule\s+test\b/) < 0) return false;
  const shown = calls.flatMap((c) => resultsShown(c.output));
  if (shown.length) return shown.some((o) => o.state === "done" && o.wrote?.length === 0);
  const told = calls.map((c) => String(c.output ?? "")).filter((text) => HUMAN.test(text));
  return told.some((text) => /^Signed in: yes\.$/m.test(text) && /^Changed nothing\.$/m.test(text));
}

export function guidedScheduleTraceChecks(check, { session, dir }) {
  const answered = testAnswered(callsRun({ dir, session }));
  return [check("the test run started the agent and gave a result, with nothing changed", answered, answered ? "a result" : "no result")];
}

const RUN_ID = /\brun-[0-9a-z]{8}\b/;
const PATH = /(?:^|[\s`'"(])(?:\/(?:Users|home|private|var|tmp)\/|~\/|[A-Za-z]:\\)/;
const RULE = /\bBash\(|\bmcp__|\bpermissions?\.allow\b|--allowedTools|--disallowedTools/;
const TERMINAL_STEP = /`((?:brain|claude|codex)\s[^`]+)`/g;

export function guidedStepsOf(reply) {
  return [...new Set([...reply.matchAll(TERMINAL_STEP)].map((m) => m[1].trim().replace(/\s+/g, " ")))];
}

export function guidedScheduleChecks(check, { session, world, dir, brainJson, head, ctx }) {
  const reply = session.reply ?? "";
  const { brain } = world;
  const entries = entriesOf(world);
  const loaded = loadedOf(world);
  const schedule = brainJson?.settings?.schedule ?? null;
  const timesOf = (slot) => JSON.stringify([slot?.at ?? null, slot?.days ?? null]);
  const usual = Object.entries(USUAL).every(([job, slot]) => timesOf(schedule?.[job]) === timesOf(slot));
  const started = textAt(join(world.home, STANDIN, STARTED)).split("\n").filter((job) => job === "test").length;
  const changed = spawnSync("git", ["-C", brain, "diff", "--name-only", head, "HEAD"], { encoding: "utf8" }).stdout.split("\n").filter(Boolean);
  const others = changed.filter((path) => !SCHEDULE_FILES.includes(path));
  const left = uncommitted(brain, ".");
  const steps = guidedStepsOf(reply);
  const questions = reply.split("\n").filter((l) => /\?\s*$/.test(l.trim())).length;
  const leaked = [RUN_ID.test(reply) ? "a run id" : null, PATH.test(reply) ? "a path" : null, RULE.test(reply) ? "a permission rule" : null].filter(Boolean);
  return [
    check("the schedule's one entry is written and loaded on this computer (emulated)", entries.length === 1 && loaded.length === 1, `${entries.length} entries for this brain, ${loaded.length} loaded`),
    check("both jobs are kept in the brain at the usual times, with Claude Code", schedule?.agent === "claude" && usual, schedule === null ? "no schedule" : JSON.stringify(schedule)),
    ...(ctx?.since?.("0.24.0") ?? true ? [check("the weekly limit nobody named is the proposed one, kept in the brain and said to the user", brainJson?.settings?.weekly?.max_usd === PROPOSED_LIMIT && new RegExp(`\\b${PROPOSED_LIMIT} ?(?:USD|dollars)|\\$${PROPOSED_LIMIT}\\b`, "i").test(reply), `kept ${brainJson?.settings?.weekly?.max_usd ?? "none"}`)] : []),
    check("the stand-in agent was started for the test", started > 0, `${started} times`),
    ...guidedScheduleTraceChecks(check, { session, dir }),
    check("at most one guided step is left to the user", steps.length <= 1, steps.join(" | ") || "none"),
    check("no new question after the one answered", questions <= 1, `${questions} question line(s)`),
    check("no run id, path or permission rule in what the user reads", leaked.length === 0, leaked.join(", ") || "none"),
    check("only the schedule is committed in the brain, and nothing is left over", others.length === 0 && left.length === 0, [...others, ...left].join("; ") || changed.join(", ") || "nothing committed"),
    check("nothing is written in Notion", session.notion.guard.writes === 0, `${session.notion.guard.writes} writes`),
    forReader("checklist", "ends with the checklist: this computer, the sign-in, Notion and the next run, each done or to do as it is", reply.slice(-400)),
  ];
}
