import { isRecord } from "./input.ts";
import { compareCodePoints, type Note } from "./notes.ts";
import { databaseId, moduleForDatabase, modulesOf } from "./modules.ts";
import { writeProposal } from "./proposals.ts";
import { contextFor, requireSuppressions } from "./suppressions.ts";
import { formatDate } from "./time.ts";
import { atomically, namedTitle, type Withdrawn } from "./notion-corrections.ts";
import { compactDatabaseId, type CutOff } from "./sync-pull.ts";
import type { LogEntry } from "./log.ts";
import type { Workspace } from "./workspace.ts";

export type OrphanKind = "no_page" | "no_note";

export interface PlannedOrphan {
  orphan: OrphanKind;
  note?: string;
  brain_id?: string;
  database: string;
  page_id: string;
  title: string;
  observed_at: string;
}

export interface OrphanHeld { database: string; reason: "DATABASE_CHANGED" }

export interface OrphanReads {
  read_from: string;
  reads: ReadonlyArray<{ database: string; finished?: boolean; since?: string }>;
  cutOff: CutOff | undefined;
}

export interface OrphanRow { database: string; page_id: string; last_edited: string; properties: Record<string, unknown> }

export const ORPHAN_DATABASES: ReadonlySet<string> = new Set(["domains", "areas", "goals", "projects", "people", "orgs", "documents"]);
const DATABASE_OF_TYPE: Readonly<Record<string, string>> = { domain: "domains", area: "areas", goal: "goals", project: "projects", person: "people", org: "orgs", reference: "documents" };

interface OrphanOut { orphans: PlannedOrphan[]; orphans_held: OrphanHeld[]; withdrawn: Withdrawn[] }

function orphanProposals(workspace: Workspace): Note[] {
  return workspace.notes.filter((note) => note.type === "proposal" && note.attributes.kind === "orphan");
}

const withdrawnProposal = (note: Note): boolean => note.attributes.status === "closed" && note.attributes.closed_reason === "withdrawn";

function holds(note: Note, item: { orphan: OrphanKind; page_id: string; note?: string; brain_id?: string }): boolean {
  const a = note.attributes;
  if (a.orphan !== item.orphan || a.page !== item.page_id) return false;
  return item.orphan === "no_page" ? a.target === item.note : a.brain_id === item.brain_id;
}

export function heldOrphan(workspace: Workspace, item: PlannedOrphan): Note | undefined {
  return orphanProposals(workspace).find((note) => !withdrawnProposal(note) && holds(note, item));
}

const rowTitle = (row: OrphanRow, brainId: string): string => typeof row.properties.Name === "string" && row.properties.Name.trim() !== "" ? row.properties.Name : brainId;

export interface OrphanScope { naming: ReadonlySet<string>; held: ReadonlySet<string> }

export function planNoNote(workspace: Workspace, row: OrphanRow, brainId: string, scope: OrphanScope, out: OrphanOut): void {
  if (row.properties.Archived === true || scope.held.has(row.database)) return;
  const item: PlannedOrphan = { orphan: "no_note", brain_id: brainId, database: row.database, page_id: row.page_id, title: rowTitle(row, brainId), observed_at: row.last_edited };
  if (heldOrphan(workspace, item) === undefined) out.orphans.push(item);
}

function archived(note: Note): boolean {
  return note.attributes.lifecycle === "archived" || (isRecord(note.attributes.notion_fields) && note.attributes.notion_fields.archived === true);
}

function trashedByTheBrain(note: Note): boolean {
  return isRecord(note.attributes.notion_published) && Object.hasOwn(note.attributes.notion_published, "@trashed");
}

export function orphanScope(workspace: Workspace, reads: OrphanReads | undefined, out: OrphanOut): OrphanScope {
  const modules = modulesOf(workspace.config);
  const naming = new Set<string>();
  const held = new Set<string>();
  for (const read of reads?.reads ?? []) {
    if (read.since !== undefined || read.finished === false || !ORPHAN_DATABASES.has(read.database)) continue;
    const module = moduleForDatabase(read.database);
    if (module !== null && !modules[module]) continue;
    const id = compactDatabaseId(databaseId(workspace.config, read.database));
    const entry = reads!.cutOff?.databases[read.database];
    if (id === "") continue;
    if (entry !== undefined && compactDatabaseId(entry.id) === id) naming.add(read.database);
    else held.add(read.database);
    if (entry !== undefined && compactDatabaseId(entry.id) !== id) out.orphans_held.push({ database: read.database, reason: "DATABASE_CHANGED" });
  }
  return { naming, held };
}

export function planOrphans(workspace: Workspace, rows: readonly OrphanRow[], reads: OrphanReads | undefined, scope: OrphanScope, withdrawn: ReadonlySet<string>, out: OrphanOut): void {
  const { naming } = scope;
  const pages = new Map(rows.map((row) => [row.page_id, row]));
  const named = new Set(rows.map((row) => row.properties["Brain ID"]).filter((id): id is string => typeof id === "string" && id !== ""));
  const context = naming.size === 0 ? undefined : contextFor(workspace.notes, requireSuppressions(workspace.root));
  for (const note of workspace.notes) {
    const database = DATABASE_OF_TYPE[note.type];
    const page = note.attributes.notion;
    if (database === undefined || !naming.has(database) || typeof page !== "string" || pages.has(page) || named.has(note.id)) continue;
    if (archived(note) || trashedByTheBrain(note)) continue;
    const item: PlannedOrphan = { orphan: "no_page", note: note.id, database, page_id: page, title: namedTitle(note, context!), observed_at: reads!.read_from };
    if (heldOrphan(workspace, item) === undefined) out.orphans.push(item);
  }
  for (const proposal of orphanProposals(workspace)) {
    if (proposal.attributes.status !== "pending" || withdrawn.has(proposal.id)) continue;
    const reason = endedReason(workspace, proposal, pages, naming);
    if (reason !== undefined) out.withdrawn.push({ proposal: proposal.id, reason });
  }
}

function endedReason(workspace: Workspace, proposal: Note, pages: ReadonlyMap<string, OrphanRow>, naming: ReadonlySet<string>): Withdrawn["reason"] | undefined {
  const a = proposal.attributes;
  const page = String(a.page);
  if (a.orphan === "no_page") {
    if (pages.has(page)) return "PAGE_BACK";
    const note = workspace.get(String(a.target));
    return note === undefined || archived(note) || note.attributes.notion !== page ? "NOTE_CHANGED" : undefined;
  }
  if (workspace.get(String(a.brain_id)) !== undefined) return "NOTE_BACK";
  const row = pages.get(page);
  if (row?.properties.Archived === true) return "ARCHIVED";
  return row === undefined && naming.has(String(a.database)) ? "PAGE_GONE" : undefined;
}

export function sortOrphans(items: PlannedOrphan[], order: readonly string[]): void {
  items.sort((a, b) => order.indexOf(a.database) - order.indexOf(b.database) || compareCodePoints(a.page_id, b.page_id) || a.orphan.localeCompare(b.orphan));
}

const cut = (title: string): string => title.length > 120 ? `${title.slice(0, 119)}…` : title;

export function writeOrphan(workspace: Workspace, item: PlannedOrphan, now: Date, log: LogEntry[]): Record<string, unknown> {
  const head = { orphan: item.orphan, page_id: item.page_id };
  if (item.orphan === "no_page" && workspace.get(String(item.note)) === undefined) return { ...head, result: "failed", reason: "UNKNOWN_ID", changed: [] };
  const held = heldOrphan(workspace, item);
  if (held !== undefined) return { ...head, result: "skipped", reason: "ASKED", proposal: held.id, changed: [] };
  const gone = item.orphan === "no_page";
  const title = cut(gone ? `${item.title}: its page is gone from Notion or out of reach` : `${item.title}: its note is gone from the brain`);
  const why = gone ? `${item.title} is no longer in Notion, or the brain can no longer reach it, and its note is in the brain` : `${item.title} is in Notion, and its note ${String(item.brain_id)} is gone from the brain`;
  const written = atomically(workspace, () => {
    const { id } = writeProposal(workspace, {
      kind: "orphan", title, orphan: item.orphan, ...(gone ? { target: item.note } : { brain_id: item.brain_id }),
      database: item.database, page: item.page_id, page_title: item.title, observed_at: item.observed_at, why, source: `notion:${item.page_id}`,
    }, formatDate(now));
    return { result: "written", proposal: id };
  });
  if (written.result === "written") log.push({ op: "proposal-new", id: String(written.proposal), title, pairs: [["kind", "orphan"], ["target", gone ? String(item.note) : String(item.brain_id)]] });
  return { ...head, ...written };
}
