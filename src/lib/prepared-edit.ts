import { isDeepStrictEqual } from "node:util";
import { isRecord } from "./input.ts";
import { databaseId } from "./modules.ts";
import type { Note } from "./notes.ts";
import { decisionFingerprint } from "./proposals.ts";
import type { Workspace } from "./workspace.ts";

export function submissionKey(value: unknown): string | undefined {
  if (typeof value !== "string" || !/^(?:[a-f0-9]{32}|[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12})$/i.test(value)) return undefined;
  return value.toLowerCase().replaceAll("-", "");
}

export function preparedFingerprint(note: Note): string {
  const { receipt_binding: _binding, ...payload } = note.attributes;
  return decisionFingerprint(payload);
}

export function receiptProblem(workspace: Workspace, note: Note, submission: string): string | undefined {
  const a = note.attributes;
  const binding = a.receipt_binding;
  if (!isRecord(binding) || binding.submission !== submission || binding.inbox !== databaseId(workspace.config, "inbox") || binding.fingerprint !== preparedFingerprint(note)) return "BINDING_CHANGED";
  if (a.status !== "pending") return "ALREADY_TERMINAL_OR_DECIDED";
  const target = workspace.get(String(a.target));
  if (note.type !== "proposal" || a.kind !== "update_fact" || target?.type !== "project" || target.attributes.lifecycle === "archived" || target.path.startsWith("archive/") || !isRecord(target.attributes.facts) || typeof a.field !== "string" || !Object.hasOwn(target.attributes.facts, a.field) || !isDeepStrictEqual(target.attributes.facts[a.field], a.before)) return "BASELINE_CHANGED";
  return undefined;
}
