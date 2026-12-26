import { createHash } from "node:crypto";
import { createReadStream } from "node:fs";
import { access, stat } from "node:fs/promises";
import { join, resolve } from "node:path";

import { answerWait } from "./bounded.ts";
import { PULL_APPS } from "./connected.ts";
import type { CurrentSnapshot } from "./current-snapshot.ts";
import { FolderUnread, queuedFiles } from "./drop-folder.ts";
import { BrainError } from "./errors.ts";
import { assertNoProblems, isRecord, readJsonInput, type InputProblem } from "./input.ts";
import { isInputKey, isPlace, type InputKind, type ListedFacts, type PlaceState } from "./inputs-ledger.ts";
import { databaseId } from "./modules.ts";
import type { ReadyRow, SnapshotInputs } from "./ready-inputs.ts";
import { changesToIngest } from "./repo-changes.ts";
import { expandPath, linkedRepos, type LinkedRepo } from "./repos.ts";
import { dropFolder } from "./setup.ts";
import { switchState } from "./switches.ts";
import { formatTimestamp, normalizeTimestamp } from "./time.ts";

export interface FileName { place: string; path: string }

export interface ListedInput {
  key: string;
  kind: InputKind;
  place: string;
  at: string | null;
  facts: ListedFacts;
  files: FileName[];
}

export interface ListedPlace {
  name: string;
  state: PlaceState;
  inputs: ListedInput[];
}

export interface PullPlanData {
  place: string;
  refused: boolean;
  left: number;
  items: Array<{ key: string; changed: string | null; digests: string[] }>;
}

export interface PlacesRequest {
  root: string;
  config: Record<string, unknown>;
  home?: string;
  env: NodeJS.ProcessEnv;
  unattended: boolean;
  only: readonly string[] | null;
  files: readonly string[];
  snapshot: CurrentSnapshot | null;
  notionFailed: "login" | "unreachable" | null;
  pulls: readonly PullPlanData[];
}

const FRESH_MS = 2 * 60_000;
const CAPTIONS = [".vtt", ".srt"];
const HEX_ID = /^[0-9a-f]{32}$/;

export function pageKey(page: string): string {
  const compact = page.replaceAll("-", "").toLowerCase();
  return HEX_ID.test(compact) ? `notion:${compact.replace(/^(.{8})(.{4})(.{4})(.{4})(.{12})$/, "$1-$2-$3-$4-$5")}` : `notion:${page}`;
}

export function textDigest(text: string): string {
  return `sha256:${createHash("sha256").update(text).digest("hex")}`;
}

interface ConnectedDatabase { name: string; app: string; state: string; check?: { state?: unknown } }

const sourceDatabases = (config: Record<string, unknown>): ConnectedDatabase[] =>
  (Array.isArray(config.databases) ? config.databases.filter(isRecord) as unknown as ConnectedDatabase[] : []).filter((entry) => entry.state === "source");

const databasePlace = (entry: ConnectedDatabase): string => `pull:database:${entry.name}`;

function scheduledPulls(config: Record<string, unknown>): string[] {
  return sourceDatabases(config).filter((entry) => entry.app === "notion" && switchState(config, `database:${entry.name}`) === "on").map(databasePlace);
}

function placesOf({ config, unattended, only, files, pulls }: PlacesRequest): string[] {
  const repos = linkedRepos(config).map((repo) => `repo:${repo.name}`);
  const scheduled = scheduledPulls(config);
  const given = pulls.map((plan) => plan.place);
  const fixed = ["notion", "drop-folder", ...repos];
  const allPulls = [...PULL_APPS.map((app) => `pull:${app}`), ...sourceDatabases(config).map(databasePlace)];
  const order = [...fixed, ...allPulls, "named"];
  const usage = (message: string): never => { throw new BrainError("USAGE", message); };
  for (const place of given) if (!allPulls.includes(place)) usage(`--pull gives a plan of ${place}, which this brain doesn't have as a source`);
  let wanted: Set<string>;
  if (only === null && files.length === 0) wanted = new Set([...fixed, ...scheduled, ...(unattended ? [] : given)]);
  else {
    for (const place of only ?? []) if (!order.includes(place)) usage(`--only names no place of this brain: ${[...fixed, ...allPulls].join(", ")}`);
    if (only?.includes("named") && files.length === 0) usage("--only named needs --file");
    wanted = new Set([...(only ?? []), ...(files.length > 0 ? ["named"] : [])]);
    for (const place of wanted) if (place.startsWith("pull:") && !scheduled.includes(place) && !given.includes(place)) usage(`${place} is listed from its plan: give it with --pull`);
  }
  for (const place of given) if (!wanted.has(place)) usage(`This listing doesn't cover ${place}, whose plan --pull gives`);
  return order.filter((place) => wanted.has(place));
}

export async function readPullPlan(path: string): Promise<PullPlanData> {
  const value = await readJsonInput(path, "inputs list", false);
  const problems: InputProblem[] = [];
  const need = (ok: boolean, pointer: string, message: string) => { if (!ok) problems.push({ pointer, message }); };
  const plan = isRecord(value) ? value : {};
  const place = `pull:${String(plan.rule)}`;
  need(typeof plan.rule === "string" && isPlace(place), "/rule", "is not the rule of a pull plan's data");
  need(typeof plan.refused === "boolean", "/refused", "must be true or false");
  need(Number.isInteger(plan.left) && (plan.left as number) >= 0, "/left", "must be a count");
  need(Array.isArray(plan.batches), "/batches", "must be a list");
  const items: PullPlanData["items"] = [];
  (Array.isArray(plan.batches) ? plan.batches : []).forEach((batch, b) => {
    const list: unknown = isRecord(batch) ? batch.items : undefined;
    need(Array.isArray(list), `/batches/${b}/items`, "must be a list");
    (Array.isArray(list) ? list : []).forEach((value: unknown, i) => {
      const item = isRecord(value) ? value : {};
      const at = `/batches/${b}/items/${i}`;
      const digests = [item.digest, item.never_digest];
      need(isInputKey(item.key), `${at}/key`, "must be a source key");
      need(digests.every((digest) => typeof digest === "string" && /^sha256:[0-9a-f]{64}$/.test(digest)), at, "must have its digest and never_digest");
      need(item.changed === undefined || normalizeTimestamp(item.changed) !== undefined, `${at}/changed`, "must be a UTC timestamp");
      const key = String(item.key);
      items.push({ key: key.startsWith("notion:") ? pageKey(key.slice("notion:".length)) : key, changed: normalizeTimestamp(item.changed) ?? null, digests: digests as string[] });
    });
  });
  assertNoProblems(problems);
  return { place, refused: plan.refused as boolean, left: plan.left as number, items };
}

const place = (name: string, state: PlaceState["state"], inputs: ListedInput[] = [], extra: Omit<PlaceState, "state"> = {}): ListedPlace => ({ name, state: { state, ...extra }, inputs });

function readyInput(row: ReadyRow, readFrom: string): ListedInput {
  const checked = row.changed_from.length > 0;
  const bare = row.database === "inbox" && row.default_name && !row.files && !row.document_asked && !row.only_keep && !checked;
  const fresh = Date.parse(readFrom) - Date.parse(row.last_edited) < FRESH_MS;
  const request = row.database === "inbox" && row.document_asked && row.only_keep && !checked;
  return {
    key: pageKey(row.page_id), kind: row.database === "meetings" ? "meeting" : request ? "request" : "row", place: "notion", at: row.at, files: [],
    facts: { ...(bare ? { bare: true } : {}), ...(fresh ? { fresh: true } : {}), ...(checked ? { original: { pages: row.changed_from, file: row.file === null ? null : textDigest(row.file) } } : {}) },
  };
}

function notionPlace({ config, snapshot, notionFailed }: PlacesRequest): ListedPlace {
  const configured = ["inbox", "meetings"].filter((key) => databaseId(config, key) !== "");
  if (configured.length === 0) return place("notion", "not-set");
  if (notionFailed !== null) return place("notion", "failed", [], { reason: notionFailed });
  const inputs = (snapshot?.bound as { inputs?: SnapshotInputs } | undefined)?.inputs;
  if (snapshot === null || inputs === undefined || !configured.every((key) => inputs.databases.includes(key))) return place("notion", "failed", [], { reason: "not-listed" });
  return place("notion", "listed", inputs.rows.map((row) => readyInput(row, snapshot.bound.read_from)));
}

export async function hashFile(path: string): Promise<string> {
  const hash = createHash("sha256");
  for await (const chunk of createReadStream(path)) hash.update(chunk as Buffer);
  return hash.digest("hex");
}

async function fileInput(path: string, name: FileName): Promise<ListedInput | null> {
  const info = await stat(path);
  if (!info.isFile()) return null;
  return { key: `file:sha256:${await hashFile(path)}`, kind: "file", place: name.place, at: formatTimestamp(info.mtime), facts: {}, files: [name] };
}

async function dropFolderPlace({ root, home, env, unattended }: PlacesRequest): Promise<ListedPlace> {
  const folder = await dropFolder(root, home);
  if (folder === null) return place("drop-folder", "not-set");
  try {
    const files = await queuedFiles(folder, CAPTIONS, answerWait(env, unattended), env);
    return place("drop-folder", "listed", files.map(({ name, hash, modified }) => ({
      key: `file:sha256:${hash}`, kind: "file", place: "drop-folder", at: formatTimestamp(new Date(modified)), facts: {}, files: [{ place: "drop-folder", path: name }],
    })));
  } catch (error) {
    const why = error instanceof FolderUnread ? error.why : "unreadable";
    return place("drop-folder", "failed", [], why === "no-answer" || why === "not-allowed" ? { reason: why } : {});
  }
}

async function isOnThisComputer(repo: LinkedRepo, home?: string): Promise<boolean> {
  try {
    await access(join(expandPath(repo.path, home), ".git"));
    return true;
  } catch (error) {
    return !["ENOENT", "ENOTDIR"].includes(String((error as NodeJS.ErrnoException).code));
  }
}

async function repoPlace(name: string, { config, home }: PlacesRequest): Promise<ListedPlace> {
  const repo = linkedRepos(config).find((entry) => `repo:${entry.name}` === name)!;
  try {
    const { files } = await changesToIngest(repo, home);
    return place(name, "listed", files.map((file) => ({ key: `file:sha256:${file.sha256}`, kind: "repo-file", place: name, at: file.committed_at, facts: {}, files: [{ place: name, path: file.path }] })));
  } catch (error) {
    if (error instanceof BrainError && error.code === "FOLDER_NO_ANSWER") return place(name, "failed", [], { reason: "no-answer" });
    return place(name, await isOnThisComputer(repo, home) ? "failed" : "not-set");
  }
}

function pullPlace(name: string, { config, pulls }: PlacesRequest): ListedPlace {
  const plan = pulls.find((entry) => entry.place === name);
  const rule = sourceDatabases(config).find((entry) => databasePlace(entry) === name);
  if (plan?.refused === true || (plan === undefined && rule?.check?.state === "refused")) return place(name, "refused");
  if (plan === undefined) return place(name, "failed");
  return place(name, "listed", plan.items.map((item) => ({ key: item.key, kind: "pulled", place: name, at: item.changed, facts: { digests: item.digests }, files: [] })), { left: plan.left });
}

async function namedPlace({ files }: PlacesRequest): Promise<ListedPlace> {
  const inputs: ListedInput[] = [];
  for (const path of files) {
    const input = await fileInput(resolve(path), { place: "named", path }).catch(() => null);
    if (input === null) throw new BrainError("INPUT_UNREADABLE", `Cannot read the file ${path}`);
    inputs.push(input);
  }
  return place("named", "listed", inputs);
}

export async function listPlaces(request: PlacesRequest): Promise<ListedPlace[]> {
  const listed: ListedPlace[] = [];
  for (const name of placesOf(request)) {
    if (name === "notion") listed.push(notionPlace(request));
    else if (name === "drop-folder") listed.push(await dropFolderPlace(request));
    else if (name === "named") listed.push(await namedPlace(request));
    else listed.push(name.startsWith("repo:") ? await repoPlace(name, request) : pullPlace(name, request));
  }
  return listed;
}
