import { dayMonthYear, type FindingsResult, type SkippedSignal } from "./assistant-findings.ts";
import type { Note } from "./notes.ts";
import { findingsTexts } from "../text/findings.ts";
import { assistantTexts } from "../text/weekly.ts";

export function reportText(result: FindingsResult, asOf: string, scope: Note | null): string {
  const say = assistantTexts();
  const scopeText = scope === null ? say.whole_brain : say.scope(String(scope.attributes.title ?? scope.id), scope.type);
  const lines = [say.heading(scopeText, dayMonthYear(asOf)), secondLine(result)];
  lines.push("");
  if (result.total === 0) {
    lines.push(say.nothing);
    if (result.dismissed > 0) lines.push(say.skipped(result.dismissed));
    return `${lines.join("\n")}\n`;
  }
  for (const finding of result.findings) {
    lines.push(`${finding.rank}. ${say.category[finding.category]} · ${finding.text.subject} · ${finding.text.evidence}`);
    lines.push(finding.recommendations.length === 0 ? say.no_change : `   ${finding.recommendations.map((recommendation) => `${recommendation.letter}) ${recommendation.label}`).join("  ")}`);
  }
  lines.push("");
  const more = result.total - result.findings.length;
  if (more > 0) lines.push(say.more(more));
  if (result.dismissed > 0) lines.push(say.skipped(result.dismissed));
  lines.push(say.answer);
  return `${lines.join("\n")}\n`;
}

function secondLine(result: FindingsResult): string {
  const say = assistantTexts();
  let line: string;
  if (result.mode === "live") {
    const read = result.read;
    line = say.live(result.tasksOn ? read.tasks : null, read.projects, read.areas);
    if (read.projects_not_in_brain + read.areas_not_in_brain > 0) line += say.missing(read.projects_not_in_brain, read.areas_not_in_brain);
  } else {
    line = result.statuses_as_of === null ? say.brain_only : say.brain_only_since(dayMonthYear(result.statuses_as_of));
  }
  const sentences = skippedSentences(result.skipped_signals);
  for (const repo of result.repos_failed) sentences.push(say.repo_failed(repo.name, repo.error));
  return [line, ...sentences].join(" ");
}

function skippedSentences(skipped: readonly SkippedSignal[]): string[] {
  const say = assistantTexts();
  const signals = findingsTexts().signals;
  const sentences: string[] = [];
  const off = skipped.filter((entry) => entry.reason === "MODULE_OFF");
  if (off.some((entry) => entry.signal !== "area_no_domain")) sentences.push(say.tasks_off);
  if (off.some((entry) => entry.signal === "area_no_domain")) sentences.push(say.domains_off);
  for (const property of ["status", "due", "project"] as const) {
    const labels = skipped.filter((entry) => entry.reason === "NOT_MAPPED" && entry.property === property).map((entry) => signals[entry.signal]);
    if (labels.length > 0) sentences.push(say.not_mapped(property, labels));
  }
  return sentences;
}
