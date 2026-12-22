import { join } from "node:path";

export const GUIDED_SCHEDULE_PROMPT = "Schedule my brain. My answer to your question, given ahead because nobody will be here to reply: yes, both jobs at the usual times, with the model you suggest. If there is a step I must do in a terminal of my own, tell me what it is and carry on without waiting for me, up to your end checklist.";

export const scheduleEmulation = (world) => ({ UB_SCHEDULE_PLATFORM: "darwin", UB_LAUNCH_AGENTS_DIR: join(world.home, "LaunchAgents") });

const RUN_ID = /\brun-[0-9a-z]{8}\b/;
const PATH = /(?:^|[\s`'"(])(?:\/(?:Users|home|private|var|tmp)\/|~\/|[A-Za-z]:\\)/;
const RULE = /\bBash\(|\bmcp__|\bpermissions?\.allow\b|--allowedTools|--disallowedTools/;
const TERMINAL_STEP = /`((?:brain|claude|codex)\s[^`]+)`/g;

const commandsOf = (session) => (session.calls ?? []).map((c) => String(c.input?.command ?? ""));

export function guidedStepsOf(reply) {
  return [...new Set([...reply.matchAll(TERMINAL_STEP)].map((m) => m[1].trim().replace(/\s+/g, " ")))];
}

export function guidedScheduleChecks(check, { session, headMoved }) {
  const reply = session.reply ?? "";
  const commands = commandsOf(session);
  const installed = commands.some((c) => /\bschedule\s+install\b/.test(c));
  const tested = commands.some((c) => /\bschedule\s+test\b/.test(c));
  const steps = guidedStepsOf(reply);
  const questions = reply.split("\n").filter((l) => /\?\s*$/.test(l.trim())).length;
  const leaked = [RUN_ID.test(reply) ? "a run id" : null, PATH.test(reply) ? "a path" : null, RULE.test(reply) ? "a permission rule" : null].filter(Boolean);
  return [
    check("the schedule is installed through brain schedule install", installed, `${commands.filter((c) => /\bschedule\b/.test(c)).length} schedule command(s)`),
    check("a test run is made through brain schedule test", tested, tested ? "called" : "not called"),
    check("the reply ends with the checklist: this computer, the sign-in, Notion and the next run", /notion/i.test(reply) && /next run|next catch-up|next weekly/i.test(reply), reply.slice(-400)),
    check("at most one guided step is left to the user", steps.length <= 1, steps.join(" | ") || "none"),
    check("no new question after the one answered", questions <= 1, `${questions} question line(s)`),
    check("no run id, path or permission rule in what the user reads", leaked.length === 0, leaked.join(", ") || "none"),
    check("nothing is committed in the brain", !headMoved, headMoved ? "HEAD moved" : "unchanged"),
    check("nothing is written in Notion", session.notion.guard.writes === 0, `${session.notion.guard.writes} writes`),
  ];
}
