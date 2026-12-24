import { readFile } from "node:fs/promises";
import { join } from "node:path";

import { checkAnswerNotes, noteState, parseQuestions, QUESTIONS_PATH, questionsInput, questionsMarkdown, unmappedRepos } from "../lib/audit.ts";
import type { Command } from "../lib/command.ts";
import { atomicWriteFile } from "../lib/fs-safe.ts";
import { readJsonInput } from "../lib/input.ts";
import { scanNotes } from "../lib/notes.ts";
import { allowedFingerprints, scanAddedLines, secretFoundError } from "../lib/secret-scan.ts";
import { contextFor, requireSuppressions } from "../lib/suppressions.ts";
import { formatDate } from "../lib/time.ts";
import { isMissing } from "../lib/unreadable.ts";

async function eligibility(root: string) {
  const notes = (await scanNotes(root)).notes;
  return { byId: new Map(notes.map((note) => [note.id, note])), context: contextFor(notes, requireSuppressions(root)) };
}

export const auditReposCommand: Command = {
  name: "audit repos",
  usage: "brain audit repos [--json]",
  summary: "The folders holding a Git repo one level below your linked repos' parent folders that the brain doesn't map. Writes nothing.",
  options: {},
  maxPositionals: 0,
  needsBrain: true,
  async run({ brain, environment }) {
    const data = await unmappedRepos(brain!.config, brain!.root, environment.homeDirectory);
    return {
      data,
      human: data.unmapped.length === 0 ? `No unmapped repo beside your ${data.searched.length === 0 ? "linked repos (none is linked)" : "linked repos"}.\n` : `${data.unmapped.length} repo${data.unmapped.length === 1 ? "" : "s"} on disk the brain doesn't map:\n${data.unmapped.map((entry) => `  ${entry.path}`).join("\n")}\n`,
    };
  },
};

export const auditQuestionsWriteCommand: Command = {
  name: "audit questions write",
  usage: "brain audit questions write --input <file|-> [--dry-run] [--json]",
  summary: "Write the audit's test questions, each with its answer and the note it rests on, to test-questions.md.",
  options: { input: "string", "dry-run": "boolean" },
  maxPositionals: 0,
  needsBrain: true,
  async run({ args, brain, now }) {
    const input = questionsInput(await readJsonInput(args.options.input as string | undefined, "audit questions write"));
    const { byId, context } = await eligibility(brain!.root);
    checkAnswerNotes(input, byId, context);
    const written = formatDate(now);
    const text = questionsMarkdown(input, written);
    const scan = scanAddedLines(text.split("\n").map((line, index) => ({ path: QUESTIONS_PATH, line: index + 1, text: line })), allowedFingerprints(brain!.config));
    if (scan.findings.length > 0) throw secretFoundError(scan.findings);
    if (args.options["dry-run"] !== true) await atomicWriteFile(brain!.root, QUESTIONS_PATH, text);
    return {
      data: { path: QUESTIONS_PATH, questions: input.questions.length, written },
      human: `${args.options["dry-run"] === true ? "Would write" : "Wrote"} ${input.questions.length} test question${input.questions.length === 1 ? "" : "s"} to ${QUESTIONS_PATH}.\n`,
    };
  },
};

export const auditQuestionsReadCommand: Command = {
  name: "audit questions read",
  usage: "brain audit questions read [--json]",
  summary: "Read test-questions.md back, with whether each answer's note is still shown whole. Writes nothing.",
  options: {},
  maxPositionals: 0,
  needsBrain: true,
  async run({ brain }) {
    let text: string;
    try {
      text = await readFile(join(brain!.root, QUESTIONS_PATH), "utf8");
    } catch (error) {
      if (isMissing(error)) return { data: { file: false, questions: [] }, human: "No test questions yet.\n" };
      throw error;
    }
    const parsed = parseQuestions(text);
    const { byId, context } = await eligibility(brain!.root);
    const questions = parsed.questions.map((entry) => {
      const state = noteState(byId.get(entry.note), context);
      return { n: entry.n, question: entry.question, answer: state === "ok" ? entry.answer : null, note: entry.note, note_state: state };
    });
    const changed = questions.filter((entry) => entry.note_state !== "ok").length;
    return {
      data: { file: true, job: parsed.job, written: parsed.written, questions },
      human: `${questions.length} test question${questions.length === 1 ? "" : "s"} from ${parsed.written}${changed === 0 ? "" : `; ${changed} no longer ha${changed === 1 ? "s its" : "ve their"} note`}.\n`,
    };
  },
};

export const AUDIT_COMMANDS = [auditReposCommand, auditQuestionsReadCommand, auditQuestionsWriteCommand];
