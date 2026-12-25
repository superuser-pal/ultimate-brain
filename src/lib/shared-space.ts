import { isRecord } from "./input.ts";
import type { Note } from "./notes.ts";
import { proposedText } from "./passages.ts";
import { nameOf, shownProposal } from "./proposal-read.ts";
import { contextFor, loadSuppressions, withheldSupport } from "./suppressions.ts";
import type { Workspace } from "./workspace.ts";
import { sharedSpaceTexts } from "../text/shared-space.ts";
import { weeklyTexts } from "../text/weekly.ts";

export type SharedReason = "SPACE_SHARED" | "SPACE_SHARING_UNKNOWN";
export interface HeldFact { label: string; reason: SharedReason; question: string }

function sharedReason(config: Readonly<Record<string, unknown>>): SharedReason | undefined {
  const shared = isRecord(config.notion) ? config.notion.shared : undefined;
  if (shared === false) return undefined;
  return shared === undefined ? "SPACE_SHARING_UNKNOWN" : "SPACE_SHARED";
}

export function heldFact(workspace: Workspace, proposal: Note, label: string): HeldFact | undefined {
  const a = proposal.attributes;
  const reason = a.kind === "update_fact" ? sharedReason(workspace.config) : undefined;
  if (reason === undefined) return undefined;
  const exclusions = loadSuppressions(workspace.root);
  if (exclusions.problems.length > 0) return undefined;
  const context = contextFor(workspace.notes, exclusions);
  if (withheldSupport({ source: a.source, passages: a.passages, text: proposedText(a) }, context)) return undefined;
  const shown = shownProposal(proposal, workspace, context).attributes;
  const target = workspace.get(String(a.target));
  const title = target === undefined ? String(a.target) : nameOf(target, context);
  const fact = String(a.field).replace(/^facts\./, "").replaceAll("_", " ");
  const before = Array.isArray(shown.before) ? weeklyTexts().shown.or(shown.before.filter(isRecord).map((entry) => String(entry.value))) : shown.before === undefined ? "" : String(shown.before);
  const say = sharedSpaceTexts();
  return { label, reason, question: before === "" ? say.set(label, title, fact, String(shown.after)) : say.change(label, title, fact, before, String(shown.after)) };
}

export function heldFactsLine(held: readonly HeldFact[], attended: boolean): string {
  if (held.length === 0) return "";
  const say = sharedSpaceTexts();
  const unknown = held[0]!.reason === "SPACE_SHARING_UNKNOWN";
  if (attended) return `${unknown ? say.ask_space : held.map((fact) => fact.question).join("\n")}\n`;
  return `${(unknown ? say.waits.unknown : say.waits.shared)(held.map((fact) => fact.label).join(", "))}\n`;
}
