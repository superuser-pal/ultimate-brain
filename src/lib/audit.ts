import { existsSync } from "node:fs";
import { readdir } from "node:fs/promises";
import { dirname, join, resolve } from "node:path";

import { BrainError } from "./errors.ts";
import { assertNoProblems, isRecord, type InputProblem } from "./input.ts";
import { compareCodePoints, type Note } from "./notes.ts";
import { expandPath, folderKey, linkedRepos } from "./repos.ts";
import { factoriesOf } from "./factories.ts";
import { KNOWLEDGE_TYPES } from "./schemas.ts";
import type { Context } from "./eligibility.ts";
import { nothingRestricted } from "./suppressions.ts";
import { readPattern, said, TEST_QUESTIONS } from "../text/words.ts";

export const QUESTIONS_PATH = "test-questions.md";
const MAX_QUESTIONS = 5;
const MAX_LINE = 300;
const ANSWERABLE = new Set([...KNOWLEDGE_TYPES].filter((type) => type !== "memory"));

export interface Searched { folder: string; near: string[]; state: "read" | "missing" | "unreadable" }
export interface Unmapped { path: string; near: string[] }

export async function unmappedRepos(config: Record<string, unknown>, brainRoot: string, home?: string): Promise<{ searched: Searched[]; unmapped: Unmapped[] }> {
  const repos = linkedRepos(config);
  const mapped = new Set([folderKey(brainRoot), ...repos.map((repo) => folderKey(repo.path, home)), ...factoriesOf(config).flatMap((entry) => (typeof entry.path === "string" ? [folderKey(entry.path, home)] : []))]);
  const parents = new Map<string, { folder: string; near: string[] }>();
  for (const repo of repos) {
    const folder = dirname(resolve(expandPath(repo.path, home)));
    const key = folderKey(folder);
    const entry = parents.get(key) ?? { folder, near: [] };
    entry.near.push(repo.name);
    parents.set(key, entry);
  }
  const searched: Searched[] = [];
  const found = new Map<string, Unmapped>();
  for (const { folder, near } of parents.values()) {
    let names: string[];
    try {
      names = (await readdir(folder, { withFileTypes: true })).filter((entry) => entry.isDirectory()).map((entry) => entry.name);
    } catch (error) {
      searched.push({ folder, near, state: (error as NodeJS.ErrnoException).code === "ENOENT" || (error as NodeJS.ErrnoException).code === "ENOTDIR" ? "missing" : "unreadable" });
      continue;
    }
    searched.push({ folder, near, state: "read" });
    for (const name of names) {
      const path = join(folder, name);
      if (!existsSync(join(path, ".git")) || mapped.has(folderKey(path))) continue;
      const held = found.get(folderKey(path));
      if (held === undefined) found.set(folderKey(path), { path, near: [...near] });
      else held.near = [...new Set([...held.near, ...near])];
    }
  }
  return { searched, unmapped: [...found.values()].sort((a, b) => compareCodePoints(a.path, b.path)) };
}

export interface TestQuestion { question: string; answer: string; note: string }
export interface QuestionsInput { job: string; questions: TestQuestion[] }

const oneLine = (value: unknown): value is string => typeof value === "string" && value.trim() !== "" && !/[\r\n]/.test(value) && value.length <= MAX_LINE;

export function questionsInput(value: unknown): QuestionsInput {
  const problems: InputProblem[] = [];
  if (!isRecord(value)) assertNoProblems([{ pointer: "", message: "must be an object with job and questions" }]);
  const input = value as Record<string, unknown>;
  for (const key of Object.keys(input)) if (key !== "job" && key !== "questions") problems.push({ pointer: `/${key}`, message: "is not a key of this input" });
  if (!oneLine(input.job)) problems.push({ pointer: "/job", message: `must be one non-empty line of at most ${MAX_LINE} characters` });
  if (!Array.isArray(input.questions) || input.questions.length === 0 || input.questions.length > MAX_QUESTIONS) {
    problems.push({ pointer: "/questions", message: `must hold one to ${MAX_QUESTIONS} questions` });
  } else {
    const seen = new Set<string>();
    input.questions.forEach((entry, index) => {
      const at = `/questions/${index}`;
      if (!isRecord(entry)) { problems.push({ pointer: at, message: "must be an object with question, answer and note" }); return; }
      for (const key of Object.keys(entry)) if (!["question", "answer", "note"].includes(key)) problems.push({ pointer: `${at}/${key}`, message: "is not a key of a question" });
      for (const key of ["question", "answer"]) if (!oneLine(entry[key])) problems.push({ pointer: `${at}/${key}`, message: `must be one non-empty line of at most ${MAX_LINE} characters` });
      if (typeof entry.note !== "string" || !/^[a-z]{2,4}-[0-9a-hjkmnp-tv-z]{8}$/.test(entry.note)) problems.push({ pointer: `${at}/note`, message: "must be a note id" });
      if (typeof entry.question === "string") {
        const key = entry.question.trim().toLowerCase();
        if (seen.has(key)) problems.push({ pointer: `${at}/question`, message: "is asked twice" });
        seen.add(key);
      }
    });
  }
  assertNoProblems(problems);
  return input as unknown as QuestionsInput;
}

export function noteState(note: Note | undefined, context: Context): "ok" | "withheld" | "gone" {
  if (note === undefined) return "gone";
  return ANSWERABLE.has(note.type) && nothingRestricted(note, context) ? "ok" : "withheld";
}

export function checkAnswerNotes(input: QuestionsInput, byId: ReadonlyMap<string, Note>, context: Context): void {
  const unknown = input.questions.flatMap((entry, index) => (byId.has(entry.note) ? [] : [{ pointer: `/questions/${index}/note`, message: `no note has the id ${entry.note}` }]));
  if (unknown.length > 0) throw new BrainError("UNKNOWN_ID", `${unknown[0]!.pointer}: ${unknown[0]!.message}`, unknown);
  assertNoProblems(input.questions.flatMap((entry, index) => (noteState(byId.get(entry.note), context) === "ok" ? [] : [{ pointer: `/questions/${index}/note`, message: `${entry.note} isn't a knowledge note the brain shows whole, so no answer can rest on it` }])));
}

export function questionsMarkdown(input: QuestionsInput, written: string): string {
  const { title, for: purpose, written_on, written_by, answer, note } = TEST_QUESTIONS;
  const lines = [`# ${said(title)}`, "", `${said(purpose)}: ${input.job.trim()}. ${said(written_on)} ${written} ${said(written_by)}`];
  input.questions.forEach((entry, index) => lines.push("", `## ${index + 1}. ${entry.question.trim()}`, "", `- ${said(answer)}: ${entry.answer.trim()}`, `- ${said(note)}: ${entry.note}`));
  return `${lines.join("\n")}\n`;
}

const TITLE = new RegExp(`^# ${readPattern(TEST_QUESTIONS.title)}$`);
const HEAD = new RegExp(`^${readPattern(TEST_QUESTIONS.for)}: (.+)\\. ${readPattern(TEST_QUESTIONS.written_on)} (\\d{4}-\\d{2}-\\d{2}) ${readPattern(TEST_QUESTIONS.written_by)}$`);
const ANSWER = new RegExp(`^- ${readPattern(TEST_QUESTIONS.answer)}: (.+)$`);
const NOTE = new RegExp(`^- ${readPattern(TEST_QUESTIONS.note)}: ([a-z]{2,4}-[0-9a-hjkmnp-tv-z]{8})$`);

export function parseQuestions(text: string): { job: string; written: string; questions: Array<TestQuestion & { n: number }> } {
  const lines = text.replace(/\r\n/g, "\n").replace(/\n$/, "").split("\n");
  const fail = (line: number): never => { throw new BrainError("TEST_QUESTIONS_UNREADABLE", `${QUESTIONS_PATH} isn't of the form brain audit questions write writes (line ${line}); write it again with that command`, { line }); };
  if (!TITLE.test(lines[0] ?? "") || lines[1] !== "") fail(1);
  const head = HEAD.exec(lines[2] ?? "") ?? fail(3);
  const questions: Array<TestQuestion & { n: number }> = [];
  for (let at = 3; at < lines.length; at += 5) {
    const n = questions.length + 1;
    const title = new RegExp(`^## ${n}\\. (.+)$`).exec(lines[at + 1] ?? "");
    const answer = ANSWER.exec(lines[at + 3] ?? "");
    const note = NOTE.exec(lines[at + 4] ?? "");
    if (lines[at] !== "" || title === null || lines[at + 2] !== "" || answer === null || note === null || n > MAX_QUESTIONS) fail(at + 1);
    questions.push({ n, question: title![1]!, answer: answer![1]!, note: note![1]! });
  }
  if (questions.length === 0) fail(lines.length);
  return { job: head[1]!, written: head[2]!, questions };
}
