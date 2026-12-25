import { readMarker } from "./brain-marker.ts";
import { BrainError } from "./errors.ts";
import { isRecord } from "./input.ts";
import { globMatch, KIT_FILE, kitBytesIfAny, kitProblems, matchesAny, parseKitBytes, type HubContext, type Kit } from "./link-kit.ts";
import { modulesOf } from "./modules.ts";
import { checkIssueInput, parseIssues, parseMarkdownTasks, statusMap, unmappedOf, type IssueInput } from "./repo-tasks.ts";
import { assertAncestor, fileAtHead, filesAtHead, lastTouched, openRepo, projectsOf, repoChanges, resolveCommit, type LinkedRepo } from "./repos.ts";
import { headCommit } from "./upgrade-git.ts";
import { listWorkflows, type WorkflowSummary } from "./workflow-store.ts";
import { repoHealthTexts } from "../text/status.ts";

export interface Check { code: string; severity: "error" | "warning" | "info"; message: string; path?: string }

export interface HealthOptions { issues?: unknown; rollupAsOf?: Date; now: Date }

const isArchived = (note: { attributes: Record<string, unknown> } | undefined): boolean =>
  note !== undefined && (note.attributes.lifecycle === "archived" || (isRecord(note.attributes.notion_fields) && note.attributes.notion_fields.archived === true));

export async function repoHealth(repo: LinkedRepo, hub: HubContext, brainRoot: string, options: HealthOptions): Promise<Check[]> {
  const checks: Check[] = [];
  let path: string;
  let head: string | null;
  try {
    path = await openRepo(repo, hub.home);
    head = await headCommit(path);
  } catch (error) {
    if (!(error instanceof BrainError)) throw error;
    if (error.code !== "REPO_NOT_FOUND") return [unreadable(error)];
    return [{ code: "PATH_MISSING", severity: "error", message: repoHealthTexts().path_missing(repo.path, repo.name) }];
  }

  let kit: Kit | null = null;
  if (repo.kit !== undefined) {
    const bytes = await checked(checks, () => kitBytesIfAny(path));
    if (bytes === null) checks.push({ code: "KIT_MISSING", severity: "error", message: repoHealthTexts().kit_missing(KIT_FILE, repo.name), path: KIT_FILE });
    else if (bytes !== undefined) {
      const read = parseKitBytes(bytes);
      const problems = [...read.problems, ...(read.kit === null ? [] : await kitProblems(read.kit, hub, { entry: repo }))];
      for (const problem of problems) checks.push({ code: "KIT_INVALID", severity: "error", message: `${problem.pointer || "/"} ${problem.message}`, path: KIT_FILE });
      if (problems.length === 0) {
        kit = read.kit as Kit;
        if (read.sha256 !== repo.kit.sha256) checks.push({ code: "KIT_CHANGED", severity: "warning", message: repoHealthTexts().kit_changed(KIT_FILE, repo.name), path: KIT_FILE });
        const committed = await fileAtHead(path, KIT_FILE);
        if (committed === null || !committed.equals(bytes)) checks.push({ code: "KIT_UNCOMMITTED", severity: "info", message: repoHealthTexts().kit_uncommitted(KIT_FILE, repo.name), path: KIT_FILE });
      }
    }
  } else checks.push({ code: "NO_KIT", severity: "info", message: repoHealthTexts().no_kit(repo.name) });

  if (kit !== null) {
    const byId = new Map(hub.notes.map((note) => [note.id, note]));
    for (const id of [kit.placement.area, ...projectsOf(kit.placement)]) {
      if (isArchived(byId.get(id))) checks.push({ code: "PLACEMENT_ARCHIVED", severity: "warning", message: repoHealthTexts().placement_archived(id, repo.name) });
    }
  }

  let commitKnown = true;
  if (repo.commit !== "") {
    try {
      if (head === null) throw new Error("no HEAD");
      await resolveCommit(path, repo.commit);
      await assertAncestor(path, repo.commit, head);
    } catch {
      commitKnown = false;
      checks.push({ code: "COMMIT_UNKNOWN", severity: "error", message: repoHealthTexts().commit_unknown(repo.commit.slice(0, 12), repo.name) });
    }
  }
  if (head !== null && commitKnown) {
    const { files } = await repoChanges(path, repo.patterns, repo.commit, head);
    const waiting = files.filter((file) => file.path !== KIT_FILE && !matchesAny(repo.never_read, file.path)).length;
    if (waiting > 0) checks.push({ code: "CHANGES_WAITING", severity: "info", message: repoHealthTexts().changes_waiting(waiting) });
  }
  const atHead = (await filesAtHead(path)).filter((file) => file !== KIT_FILE);
  for (const pattern of repo.patterns) {
    if (!atHead.some((file) => globMatch(pattern, file))) checks.push({ code: "PATTERN_MATCHES_NOTHING", severity: "warning", message: repoHealthTexts().pattern_matches_nothing(pattern) });
  }
  for (const note of hub.notes) {
    if (note.type !== "source" || note.attributes.repo !== repo.name || typeof note.attributes.repo_path !== "string") continue;
    if (matchesAny(repo.never_read, note.attributes.repo_path)) checks.push({ code: "NEVER_READ_INGESTED", severity: "warning", message: repoHealthTexts().never_read(note.id, note.attributes.repo_path), path: note.attributes.repo_path });
  }

  if (kit !== null) {
    for (const file of kit.methodology.files ?? []) {
      if (await fileAtHead(path, file) === null) checks.push({ code: "METHODOLOGY_FILE_MISSING", severity: "warning", message: repoHealthTexts().file_missing(file), path: file });
    }
    for (const file of kit.plan ?? []) {
      if (await fileAtHead(path, file) === null) checks.push({ code: "PLAN_FILE_MISSING", severity: "warning", message: repoHealthTexts().file_missing(file), path: file });
    }
    const source = kit.tasks?.source;
    let text: Buffer | null = null;
    if (source?.kind === "markdown") {
      text = await fileAtHead(path, source.path);
      if (text === null) checks.push({ code: "TASK_SOURCE_MISSING", severity: "error", message: repoHealthTexts().task_source_missing(source.path), path: source.path });
    }
    if (kit.tasks?.mode === "tracked-in-repo" && source !== undefined) {
      const map = statusMap(kit);
      let items = null;
      if (source.kind === "markdown" && text !== null) items = parseMarkdownTasks(text.toString("utf8"), source, map);
      else if ((source.kind === "github" || source.kind === "gitlab") && options.issues !== undefined) items = parseIssues(checkIssueInput(options.issues, source.kind), source.kind, map);
      for (const group of items === null ? [] : unmappedOf(items)) checks.push({ code: "STATUS_UNMAPPED", severity: "warning", message: repoHealthTexts().status_unmapped(group.raw, group.count, KIT_FILE) });
    }
    const workflows = await checked<WorkflowSummary[]>(checks, () => listWorkflows(brainRoot));
    const open = workflows?.filter((workflow) => workflow.folder?.repo === repo.name && (workflow.state === "connected" || workflow.state === "paused"));
    if (kit.tasks?.mode === "connected" && open?.length === 0) checks.push({ code: "CONNECTED_WITHOUT_WORKFLOW", severity: "warning", message: repoHealthTexts().connected_without_workflow(repo.name) });
    const elsewhere = open?.find((workflow) => workflow.destination.factory === undefined);
    if (kit.tasks?.mode !== "connected" && elsewhere !== undefined) checks.push({ code: "WORKFLOW_WITHOUT_CONNECTED", severity: "warning", message: repoHealthTexts().workflow_without_connected(elsewhere.id, repo.name) });
    const link = await readDotBrain(path);
    if (link !== null && (link.area !== kit.placement.area || projectElsewhere(link.project, projectsOf(kit.placement)))) checks.push({ code: "BRAIN_LINK_STALE", severity: "info", message: repoHealthTexts().link_stale(repo.name), path: ".brain" });
    if (kit.tasks?.mode === "tracked-in-repo" && options.rollupAsOf !== undefined && !modulesOf(hub.config).factories) {
      const asOf = options.rollupAsOf;
      if (source?.kind === "markdown") {
        const touched = await lastTouched(path, source.path);
        if (touched !== null && touched.getTime() > asOf.getTime()) checks.push({ code: "ROLLUP_STALE", severity: "warning", message: repoHealthTexts().rollup_changed(source.path, repo.name), path: source.path });
      } else if (options.now.getTime() - asOf.getTime() > 24 * 3600 * 1000) checks.push({ code: "ROLLUP_STALE", severity: "warning", message: repoHealthTexts().rollup_old(repo.name) });
    }
  }
  return checks;
}

const unreadable = (error: BrainError): Check => ({ code: error.code, severity: "error", message: error.message });

async function checked<T>(checks: Check[], read: () => T | Promise<T>): Promise<T | undefined> {
  try {
    return await read();
  } catch (error) {
    if (!(error instanceof BrainError)) throw error;
    checks.push(unreadable(error));
    return undefined;
  }
}

const projectElsewhere = (project: string | undefined, projects: readonly string[]): boolean =>
  project === undefined ? projects.length === 1 : !projects.includes(project);

async function readDotBrain(path: string): Promise<{ project?: string; area?: string } | null> {
  try {
    const read = await readMarker(path, "INPUT_INVALID", ".brain");
    return read === null ? null : { project: read.value.project, area: read.value.area };
  } catch {
    return null;
  }
}

export function assertIssuesNeedName(name: string | undefined, issues: unknown): void {
  if (issues !== undefined && name === undefined) throw new BrainError("USAGE", "brain repo health --input needs <name>");
}

export type { IssueInput };
