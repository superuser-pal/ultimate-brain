export interface PassageRef { extract_of: string; transcript_hash: string; n: number }
export interface Suppression { input: string; version: number; passages: PassageRef[]; status: "active" | "reconciled"; kind?: "forget"; written?: string }

export type Entry = { source: string; passage?: { n: number; hash: string } };

export interface SourceInfo {
  id: string; extract_of?: string; source_key?: string; replaces?: string;
  checked_from?: string;
  passages?: string[]; transcript_hash?: string; extract_version?: number;
  derived?: boolean;
}

export interface Claim { entries: Entry[]; lineage_cleared?: string[]; context_excluded?: boolean; note?: string }

export interface Context {
  sources: Map<string, SourceInfo>;
  suppressions: Suppression[];
  awaitingRestore?: Set<string>;
  restored?: Set<string>;
  withheldPaths?: () => ReadonlySet<string>;
}

const NOTION_KEY = /^notion:(.+)$/;

export function forgottenInputs(suppressions: readonly Suppression[]): Set<string> {
  return new Set(suppressions.filter((entry) => entry.kind === "forget").map((entry) => entry.input));
}

export function lineageOf(id: string, sources: Map<string, SourceInfo>): string | null {
  if (!sources.has(id) && id.includes(":")) return NOTION_KEY.exec(id)?.[1] ?? id;
  const seen = new Set<string>();
  for (let current = sources.get(id); current !== undefined && !seen.has(current.id); current = current.replaces === undefined ? undefined : sources.get(current.replaces)) {
    seen.add(current.id);
    while (current.checked_from !== undefined) {
      const original: SourceInfo | undefined = sources.get(current.checked_from);
      if (original === undefined || seen.has(original.id)) return null;
      seen.add(original.id);
      current = original;
    }
    if (current.extract_of !== undefined) return current.extract_of;
    const key = NOTION_KEY.exec(current.source_key ?? "");
    if (key !== null) return key[1] ?? null;
    if (current.source_key !== undefined && current.replaces === undefined) return current.source_key;
  }
  return null;
}

interface Derived { active: Set<string>; latest: Map<string, SourceInfo>; restricted: Set<string> }
const derivedCache = new WeakMap<Context, Derived>();

function derived(context: Context): Derived {
  const cached = derivedCache.get(context);
  if (cached !== undefined) return cached;
  const active = new Set(context.suppressions.filter((entry) => entry.status === "active").map((entry) => entry.input));
  const real = [...context.sources.values()].filter((info) => info.derived !== true);
  const replaced = new Set(real.flatMap((info) => (info.replaces === undefined ? [] : [info.replaces])));
  const latest = new Map<string, SourceInfo>();
  for (const info of real) {
    if (info.extract_of === undefined || replaced.has(info.id)) continue;
    const held = latest.get(info.extract_of);
    if (held === undefined || (info.extract_version ?? 0) > (held.extract_version ?? 0)) latest.set(info.extract_of, info);
  }
  const forgotten = forgottenInputs(context.suppressions);
  const restricted = new Set<string>();
  for (const info of real) {
    const lineage = lineageOf(info.id, context.sources);
    const head = lineage === null ? undefined : latest.get(lineage);
    if ((head !== undefined && head.id !== info.id) || (lineage !== null && forgotten.has(lineage))) restricted.add(info.id);
  }
  const result = { active, latest, restricted };
  derivedCache.set(context, result);
  return result;
}

export function latestExtracts(context: Context): Map<string, SourceInfo> {
  return derived(context).latest;
}

export function latestOf(input: string, context: Context): SourceInfo | undefined {
  return derived(context).latest.get(input);
}

export function isLive(entry: Entry, claim: Claim, context: Context): boolean {
  const { active } = derived(context);
  const lineage = lineageOf(entry.source, context.sources);
  if (lineage === null) {
    const cleared = new Set(claim.lineage_cleared ?? []);
    return [...active].every((input) => cleared.has(input));
  }
  if (entry.passage !== undefined) {
    const latest = latestOf(lineage, context);
    const source = context.sources.get(entry.source);
    if (latest === undefined || source === undefined || source.transcript_hash !== latest.transcript_hash) return false;
    if (!(latest.passages ?? []).includes(`${entry.passage.n}:${entry.passage.hash}`)) return false;
    const key = `${lineage}|${latest.transcript_hash}|${entry.passage.n}`;
    return !(context.awaitingRestore?.has(key) ?? false) || (claim.note !== undefined && (context.restored?.has(`${key}|${claim.note}`) ?? false));
  }
  if (claim.lineage_cleared?.includes(lineage)) return true;
  return !context.suppressions.some((entry) => entry.input === lineage);
}

export function eligible(claim: Claim, context: Context): boolean {
  return claim.entries.some((entry) => isLive(entry, claim, context));
}

export function noteReleased(note: { lineage_cleared?: string[] }, context: Context, resolved: Set<string> = new Set()): boolean {
  const cleared = new Set([...(note.lineage_cleared ?? []), ...resolved]);
  return [...derived(context).active].every((input) => cleared.has(input));
}

export function restrictedSources(context: Context): Set<string> {
  return derived(context).restricted;
}
