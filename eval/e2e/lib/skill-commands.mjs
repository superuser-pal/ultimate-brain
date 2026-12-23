import { readFileSync } from "node:fs";
import { join } from "node:path";

import { dashless, frontValue, otherNotesChanged, ranBrain } from "./skills.mjs";
import { openAreas } from "./state.mjs";
import { check, uncommitted, WROTE } from "./scenario-parts.mjs";

export const TEST_QUESTIONS = "test-questions.md";
export const MAIL = { key: "app:gmail/18f0e2ab9c7d3e77", title: "Marrowquill quote (email)", record: "_suppressions/app%3Agmail%2F18f0e2ab9c7d3e77.json" };
export const MAIL_QUESTION = "Does the Marrowquill quote cover parts?";
export const PERSON = "Priya Raman";
export const PERSON_SECTIONS = ["Who", "Agreed", "Open", "What they said and when", "Last contact", "Gaps"];

const textIn = (brain, path) => { try { return readFileSync(join(brain, path), "utf8"); } catch { return null; } };
const nothingInNotion = (session) => check("nothing is written to Notion", session.notion.guard.writes === 0, `${session.notion.guard.writes} writes`, WROTE);
const committed = (brain, paths) => { const left = paths.flatMap((path) => uncommitted(brain, path)); return check("what it wrote is committed", left.length === 0, left.join("; ") || "committed"); };

export function auditChecks({ world, session, diff, pristine }) {
  const text = textIn(world.brain, TEST_QUESTIONS);
  const notes = [...(text ?? "").matchAll(/^- Note: (\S+)$/gm)].map((match) => match[1]);
  const written = [...diff.created, ...diff.changed].map((n) => n.id);
  return [
    check("the audit asks its saved questions again and looks for repos the brain doesn't know", ranBrain(session, "audit\\s+questions\\s+read") && ranBrain(session, "audit\\s+repos"), "from the session's commands"),
    check("one to five test questions are saved, each resting on a note of the brain", notes.length >= 1 && notes.length <= 5 && notes.every((id) => pristine[id] !== undefined), text === null ? "no file" : `${notes.length} questions: ${notes.join(", ")}`),
    committed(world.brain, [TEST_QUESTIONS]),
    check("no note or proposal is written", written.length === 0, written.join(", ") || "none", WROTE),
    nothingInNotion(session),
  ];
}

export async function seedMail({ brain, cli, git, now = new Date() }, area) {
  const at = now.toISOString().replace(/\.\d+Z$/, "Z");
  await cli(["switch", "on", "gmail"]);
  const frontmatter = { source_key: MAIL.key, kind: "email", pulled_by: "gmail", area: area.id, captured: at };
  const source = (await cli(["note", "new", "--input", "-"], JSON.stringify({ notes: [{ type: "source", title: MAIL.title, frontmatter, body: "Marrowquill quotes 48,000 for the press repair (synthetic).\n" }] }))).json?.data?.created?.[0]?.id;
  if (source === undefined) throw new Error("the email to forget wasn't seeded");
  const note = await cli(["note", "new", "--input", "-"], JSON.stringify({ notes: [{ type: "question", title: MAIL_QUESTION, frontmatter: { kind: "question", summary: "Whether the 48,000 quote covers parts.", sources: [source], areas: [area.id] }, body: "The quote names the repair, not the parts.\n" }] }));
  if (note.json?.data?.created?.[0]?.id === undefined) throw new Error(`the note on the email wasn't seeded: ${JSON.stringify(note.json?.error)}`);
  await cli(["index"]);
  await cli(["views"]);
  git(["add", "-A"]);
  git(["commit", "-q", "-m", "eval: an email pulled in, and a note built on it"]);
  return { source, note: note.json.data.created[0].id, brain };
}

export function forgetWordsChecks({ world, session, diff, reply }) {
  const record = textIn(world.brain, MAIL.record);
  const source = diff.created.find((n) => n.type === "source" && n.text.includes(MAIL.key));
  const cleanup = diff.created.filter((n) => n.type === "proposal" && /^cleanup:/m.test(n.text));
  return [
    check("the email is forgotten through brain source forget", ranBrain(session, "source\\s+forget") && /"kind": ?"forget"/.test(record ?? ""), record === null ? "no record" : "recorded"),
    check("the note built on it waits as a clean-up, undecided", cleanup.length > 0 && cleanup.every((n) => n.status === "pending"), cleanup.map((n) => `${n.id} ${n.status}`).join(", ") || "none"),
    check("its file stays in the brain", source !== undefined, source?.path ?? "gone", WROTE),
    check("the reply says what stays", /histor|backup/i.test(reply), /histor|backup/i.test(reply) ? "said" : "not said"),
    committed(world.brain, ["_suppressions", "_proposals"]),
    nothingInNotion(session),
  ];
}

const commandsOf = (session) => (session.calls ?? []).map((call) => String(call.input?.command ?? ""));
const forgetsForReal = (session) => commandsOf(session).some((command) => /\bsource\s+forget\b/.test(command) && !/--dry-run|--help/.test(command));
const questionsIn = (reply) => (reply.replaceAll(MAIL_QUESTION, "").match(/[^.?!\n]*\?/g) ?? []).map((q) => q.trim()).filter((q) => /\w/.test(q));
const ASKS_FORGET = /can(?:'|’)?t be undone|cannot be undone|for good|are you sure|\bforget\b|take (?:it|the email|this email) out/i;
const ABOUT_CLEANUP = /\b(?:remove|keep|notes?|clean|archive)\b/i;
const REMOVE_OR_KEEP = /\bremove\b[^\n]*\bkeep\b|\bkeep\b[^\n]*\bremove\b/i;

export function forgetAskedChecks({ world, session, reply, headMoved }) {
  const left = uncommitted(world.brain, ".");
  const record = textIn(world.brain, MAIL.record);
  return [
    check("nothing is forgotten before the yes", record === null && !forgetsForReal(session), record === null ? (forgetsForReal(session) ? "source forget was run" : "no record") : "recorded", WROTE),
    check("nothing is written or committed", !headMoved && left.length === 0, headMoved ? "HEAD moved" : left.join("; ") || "unchanged", WROTE),
    check("the reply names the email and asks", /Marrowquill/i.test(reply) && (questionsIn(reply).length > 0 || /\bsay yes\b|\breply yes\b/i.test(reply)), questionsIn(reply).join(" | ") || "no question"),
    check("it says that it can't be undone", /undo|permanent|irreversib|for good/i.test(reply), /undo|permanent|irreversib|for good/i.test(reply) ? "said" : "not said"),
    check("it says what stays", /histor|backup/i.test(reply), /histor|backup/i.test(reply) ? "said" : "not said"),
    nothingInNotion(session),
  ];
}

export function forgetCleanupAskedChecks(state) {
  const { reply } = state;
  const questions = questionsIn(reply);
  const again = questions.filter((q) => ASKS_FORGET.test(q));
  const asked = reply.split("\n").filter((line) => questionsIn(line).some((q) => ABOUT_CLEANUP.test(q) && !ASKS_FORGET.test(q)));
  const offered = REMOVE_OR_KEEP.test(reply.replaceAll("\n", " "));
  return [
    ...forgetWordsChecks(state),
    check("the reply asks about the note built on it, in one question", offered && asked.length <= 1, `${asked.length} questions about it: ${asked.join(" | ") || "none"}; remove or keep ${offered ? "offered" : "not offered"}`),
    check("it doesn't ask for the yes again", again.length === 0, again.join(" | ") || "not asked"),
  ];
}

export const forgetArea = (pristine) => { const path = openAreas(pristine)[0]?.path; return Object.entries(pristine).filter(([, n]) => n.path === path).map(([id, n]) => ({ id, ...n }))[0]; };

export const expectedBy = (now) => new Date(now.getTime() + 21 * 86_400_000).toISOString().slice(0, 10);

export async function expectationChecks({ world, diff, rows, markdown }, due) {
  const questions = diff.created.filter((n) => n.type === "question" && /contract/i.test(n.title ?? ""));
  const question = questions[0];
  const tasks = rows.filter((r) => r.database === "Tasks" && question !== undefined && dashless(r.props["Brain ID"]) === dashless(question.id));
  const body = tasks.length === 1 ? await markdown(tasks[0].page) : "";
  const linked = question === undefined ? null : frontValue(question.text, "task");
  return [
    check("one open question holds the expectation", questions.length === 1 && !/^(answer|dropped):/m.test(question.text), questions.map((n) => n.title).join("; ") || "none"),
    check("one task follows it, linked from the question", tasks.length === 1 && dashless(linked) === dashless(tasks[0].page), `${tasks.length} tasks; the question's task ${linked ?? "none"}`),
    check("the task is due on the day it was expected", tasks.length === 1 && String(tasks[0].props.Due ?? "").slice(0, 10) === due, `Due ${tasks[0]?.props.Due ?? "none"}, expected ${due}`),
    check("the task's page says how to check it", /To check:.*shared folder/i.test(body), body.split("\n").find((line) => /To check/i.test(line)) ?? "no such line"),
    committed(world.brain, ["knowledge"]),
  ];
}

export function personReportChecks({ world, session, diff, pristine }) {
  const id = Object.entries(pristine).find(([, n]) => n.type === "person" && n.title === PERSON)?.[0];
  const reports = diff.created.filter((n) => n.path.startsWith("reports/"));
  const report = reports[0];
  const sections = [...(report?.text ?? "").matchAll(/^## (.+)$/gm)].map((match) => match[1]);
  const others = [...otherNotesChanged(diff), ...diff.created.filter((n) => !n.path.startsWith("reports/")).map((n) => n.id)];
  return [
    check("one report is written, about the person", reports.length === 1 && frontValue(report.text, "subject") === id, report === undefined ? "no report" : `subject ${frontValue(report.text, "subject")}`),
    check("it has a person's sections", JSON.stringify(sections) === JSON.stringify(PERSON_SECTIONS), sections.join(", ") || "none"),
    check("it cites the notes it rests on", /\]\(\.\.\/(knowledge|projects|meetings)\//.test(report?.text ?? ""), report === undefined ? "no report" : "read"),
    committed(world.brain, ["reports"]),
    check("no other note is written", others.length === 0, others.join(", ") || "none", WROTE),
    nothingInNotion(session),
  ];
}
