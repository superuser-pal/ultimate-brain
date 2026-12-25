import type { Command, Warning } from "../lib/command.ts";
import { BrainError } from "../lib/errors.ts";
import { serializeNewFile } from "../lib/frontmatter.ts";
import { generateId } from "../lib/ids.ts";
import { assertNoProblems, isRecord, readJsonInput, unknownKeys, type InputProblem } from "../lib/input.ts";
import { compareCodePoints } from "../lib/notes.ts";
import { slugify } from "../lib/paths.ts";
import { localNotes } from "../lib/reach.ts";
import { formatDate, formatTimestamp } from "../lib/time.ts";
import { Workspace } from "../lib/workspace.ts";
import { hasReportShape, reportLinks, reportSections } from "../lib/report-body.ts";
import { reportInputs } from "../lib/report-freshness.ts";
import { contextFor, nothingRestricted, requireSuppressions } from "../lib/suppressions.ts";
import { staysEnglish } from "../text/language.ts";
import { reportTexts } from "../text/written.ts";

function staysLocal(workspace: Workspace, ids: readonly unknown[], body: string): Warning[] {
  const local = localNotes(workspace.notes);
  const count = new Set(ids.filter(local.has)).size;
  if (count === 0 && !local.names(body)) return [];
  const say = reportTexts();
  const rests = count === 0 ? say.namesLocal : say.restsOnLocal(count);
  return [{ code: "REPORT_STAYS_LOCAL", message: say.staysLocal(rests, count) }];
}

export const reportNewCommand: Command = {
  name: "report new",
  usage: "brain report new --input <file|-> [--json]",
  summary: "Store a report the query skill wrote, as a dated view in reports/, or rewrite one in place with \"refresh\".",
  options: { input: "string" },
  maxPositionals: 0,
  needsBrain: true,
  async run({ args, brain, now }) {
    const input = await readJsonInput(args.options.input as string | undefined, "report new");
    if (!isRecord(input)) assertNoProblems([{ pointer: "", message: "must be an object" }]);
    const item = input as Record<string, unknown>;
    const problems: InputProblem[] = unknownKeys(item, ["title", "question", "asked_in", "projects", "area", "subject", "body", "refresh"], "");
    const refresh = item.refresh;
    if (refresh !== undefined && typeof refresh !== "string") problems.push({ pointer: "/refresh", message: "must be a report id" });
    for (const key of refresh === undefined ? ["title", "question", "body"] : ["body", ...["title", "question"].filter((key) => item[key] !== undefined)]) if (typeof item[key] !== "string" || (item[key] as string).trim() === "") problems.push({ pointer: `/${key}`, message: "must be a non-empty string" });
    if (item.asked_in !== undefined && (typeof item.asked_in !== "string" || item.asked_in === "")) problems.push({ pointer: "/asked_in", message: "must be the Ask row's page id" });
    if (item.projects !== undefined && (!Array.isArray(item.projects) || item.projects.some((id) => typeof id !== "string"))) problems.push({ pointer: "/projects", message: "must be a list of project ids" });
    if (item.area !== undefined && typeof item.area !== "string") problems.push({ pointer: "/area", message: "must be an area id" });
    if (item.subject !== undefined && (typeof item.subject !== "string" || !/^(per|org)-[0-9a-z]{8}$/.test(item.subject))) problems.push({ pointer: "/subject", message: "must be a person (per-…) or organisation (org-…) id" });
    assertNoProblems(problems);

    const body = `${(item.body as string).replace(/\r\n?/g, "\n").replace(/^\n+/, "").replace(/\n*$/, "")}\n`;
    const workspace = await Workspace.open(brain!);
    const report = typeof refresh === "string" ? workspace.get(refresh) : undefined;
    if (typeof refresh === "string" && (report === undefined || report.type !== "view" || report.attributes.view_kind !== "report")) assertNoProblems([{ pointer: "/refresh", message: `${refresh} is not a report` }]);
    const kept = report?.attributes.subject;
    if (report !== undefined && item.subject !== undefined && item.subject !== kept) assertNoProblems([{ pointer: "/subject", message: `a refresh keeps the report's subject (${typeof kept === "string" ? kept : "none"})` }]);
    const subject = typeof kept === "string" ? kept : report === undefined && typeof item.subject === "string" ? item.subject : undefined;
    if (report === undefined && subject !== undefined) {
      const note = workspace.get(subject);
      if (note === undefined) throw new BrainError("UNKNOWN_ID", `/subject: no note with id ${subject}`, [{ pointer: "/subject", message: "does not exist" }]);
      const type = subject.startsWith("per-") ? "person" : "org";
      if (note.type !== type) assertNoProblems([{ pointer: "/subject", message: `${subject} is a ${note.type}, not a ${type}` }]);
      if (!nothingRestricted(note, contextFor(workspace.notes, requireSuppressions(brain!.root)))) assertNoProblems([{ pointer: "/subject", message: `${subject} is withheld: a report can't be about it until its cleanup` }]);
    }
    const sections = reportSections(subject);
    if (!hasReportShape(body, subject)) {
      assertNoProblems([{ pointer: "/body", message: `must be exactly the ## sections ${sections.join(", ")}, in order, with nothing before the first` }]);
    }
    const known = (pointer: string, id: string, type: string) => {
      const note = workspace.get(id);
      if (note === undefined) throw new BrainError("UNKNOWN_ID", `${pointer}: no note with id ${id}`, [{ pointer, message: "does not exist" }]);
      if (note.type !== type) assertNoProblems([{ pointer, message: `${id} is a ${note.type}, not a ${type}` }]);
    };
    (item.projects as string[] | undefined)?.forEach((id, index) => known(`/projects/${index}`, id, "project"));
    if (typeof item.area === "string") known("/area", item.area, "area");

    const { linked: linkedIds, broken: brokenTargets } = reportLinks(workspace, body);
    const linked = new Set(linkedIds);
    const broken: InputProblem[] = brokenTargets.map((target) => ({ pointer: "/body", message: `link ${target} doesn't resolve to a note` }));
    for (const id of linkedIds) if (workspace.get(id)?.type === "memory") broken.push({ pointer: "/body", message: `link ${id} is a memory: a report cites knowledge notes, never a memory` });
    assertNoProblems(broken);

    const date = formatDate(now);
    if (report !== undefined) {
      const document = workspace.edit(report);
      const a = document.attributes;
      if (item.title !== undefined) a.title = item.title;
      if (item.projects !== undefined) { if ((item.projects as string[]).length === 0) delete a.projects; else a.projects = item.projects; }
      if (item.area !== undefined) a.area = item.area;
      if (item.asked_in !== undefined) {
        const asked = a.asked_in === undefined ? [] : Array.isArray(a.asked_in) ? a.asked_in : [a.asked_in];
        const all = asked.includes(item.asked_in) ? asked : [...asked, item.asked_in];
        a.asked_in = all.length === 1 ? all[0] : all;
      }
      const warnings = staysLocal(workspace, [...linked, ...(Array.isArray(a.projects) ? a.projects : []), a.area], body);
      a.generated_from = [...linked].sort(compareCodePoints);
      a.report_inputs = reportInputs(workspace.notes, body, subject);
      a.generated_at = formatTimestamp(now);
      a.updated = date;
      document.body = `\n${body}`;
      workspace.save(report.path, document);
      const errors = workspace.newErrors();
      if (errors.length > 0) assertNoProblems(errors.map((issue) => ({ pointer: "", message: `${issue.path}: ${issue.rule}: ${issue.message}` })));
      await workspace.commit([{ op: "report-refresh", id: report.id, title: String(a.title) }], now);
      return { data: { id: report.id, path: report.path, generated_from: a.generated_from }, warnings, human: reportTexts().refreshed(report.path) };
    }
    const id = generateId("vw", workspace.ids());
    let path = staysEnglish(`reports/${date}-${slugify(item.title as string)}.md`);
    for (let n = 2; workspace.exists(path); n += 1) path = staysEnglish(`reports/${date}-${slugify(item.title as string)}-${n}.md`);
    const attributes: Record<string, unknown> = {
      id, type: "view", title: item.title, view_kind: "report",
      ...(item.area === undefined ? {} : { area: item.area }),
      ...(item.projects === undefined || (item.projects as string[]).length === 0 ? {} : { projects: item.projects }),
      question: item.question,
      ...(item.asked_in === undefined ? {} : { asked_in: item.asked_in }),
      ...(subject === undefined ? {} : { subject }),
      generated_from: [...linked].sort(compareCodePoints),
      report_inputs: reportInputs(workspace.notes, body, subject),
      generated_at: formatTimestamp(now),
      created: date, updated: date,
    };
    const warnings = staysLocal(workspace, [...linked, ...(Array.isArray(item.projects) ? item.projects : []), item.area], body);
    workspace.write(path, serializeNewFile(attributes, body));
    const errors = workspace.newErrors();
    if (errors.length > 0) assertNoProblems(errors.map((issue) => ({ pointer: "", message: `${issue.path}: ${issue.rule}: ${issue.message}` })));
    await workspace.commit([{ op: "report-new", id, title: item.title as string }], now);
    return { data: { id, path, generated_from: attributes.generated_from }, warnings, human: reportTexts().created(path) };
  },
};

export const reportFixCommand: Command = {
  name: "report fix",
  usage: "brain report fix <vw-id> --text <text> --proposals <prp-id>[,<prp-id>…] [--json]",
  summary: "Record a What to fix written on a Report row, with the proposals it became.",
  options: { text: "string", proposals: "string" },
  maxPositionals: 1,
  needsBrain: true,
  async run({ args, brain, now }) {
    const [id] = args.positionals;
    if (id === undefined) throw new BrainError("USAGE", "Name the report: brain report fix <vw-id> --text <text> --proposals <ids>");
    const text = args.options.text as string | undefined;
    const listed = args.options.proposals as string | undefined;
    if (text === undefined || text.trim() === "") throw new BrainError("USAGE", "--text is the What to fix you read on the Report row");
    if (listed === undefined) throw new BrainError("USAGE", "--proposals lists the proposals the fix became (an empty value when none)");
    const workspace = await Workspace.open(brain!);
    const report = workspace.get(id);
    if (report === undefined) throw new BrainError("UNKNOWN_ID", `No note with id ${id}`);
    if (report.type !== "view" || report.attributes.view_kind !== "report") assertNoProblems([{ pointer: "", message: `${id} is not a report` }]);
    const proposals = listed.split(",").map((value) => value.trim()).filter((value) => value !== "");
    for (const proposal of proposals) if (workspace.get(proposal)?.type !== "proposal") throw new BrainError("UNKNOWN_ID", `No proposal with id ${proposal}`);
    const document = workspace.edit(report);
    const fixes = [...(Array.isArray(document.attributes.fixes) ? document.attributes.fixes : []), { text, received: formatTimestamp(now), proposals }];
    document.attributes.fixes = fixes;
    document.attributes.updated = formatDate(now);
    workspace.save(report.path, document);
    const errors = workspace.newErrors();
    if (errors.length > 0) assertNoProblems(errors.map((issue) => ({ pointer: "", message: `${issue.path}: ${issue.rule}: ${issue.message}` })));
    await workspace.commit([{ op: "report-fix", id: report.id, title: String(document.attributes.title) }], now);
    return { data: { id: report.id, fixes: fixes.length }, human: reportTexts().fixed(fixes.length, report.path) };
  },
};
