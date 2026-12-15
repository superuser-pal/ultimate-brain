export type SearchCheck = "exclusion" | "approval-and-reach" | "what-it-rests-on" | "never";

export interface SearchableKind {
  readonly kind: string;
  readonly check: SearchCheck;
  readonly query: "by-default" | "when-named" | "never";
  readonly server: boolean;
}

export const SEARCHABLE_KINDS = [
  { kind: "area", check: "exclusion", query: "by-default", server: true },
  { kind: "goal", check: "exclusion", query: "by-default", server: true },
  { kind: "project", check: "exclusion", query: "by-default", server: true },
  { kind: "person", check: "exclusion", query: "by-default", server: true },
  { kind: "org", check: "exclusion", query: "by-default", server: true },
  { kind: "meeting", check: "exclusion", query: "by-default", server: true },
  { kind: "decision", check: "exclusion", query: "by-default", server: true },
  { kind: "question", check: "exclusion", query: "by-default", server: true },
  { kind: "concept", check: "exclusion", query: "by-default", server: true },
  { kind: "reference", check: "exclusion", query: "by-default", server: true },
  { kind: "source", check: "exclusion", query: "by-default", server: true },
  { kind: "view", check: "what-it-rests-on", query: "when-named", server: false },
  { kind: "memory", check: "approval-and-reach", query: "when-named", server: true },
  { kind: "proposal", check: "never", query: "never", server: false },
  { kind: "domain", check: "exclusion", query: "never", server: false },
] as const satisfies readonly SearchableKind[];

const CHECKS: ReadonlySet<unknown> = new Set<SearchCheck>(["exclusion", "approval-and-reach", "what-it-rests-on", "never"]);

export function registryProblem(kinds: readonly Partial<SearchableKind>[]): string | null {
  const seen = new Set<unknown>();
  for (const { kind, check } of kinds) {
    if (seen.has(kind)) return `the kind ${kind} is registered twice`;
    seen.add(kind);
    if (!CHECKS.has(check)) return `the kind ${kind} has no check`;
  }
  return null;
}

const checkByKind = new Map<string, SearchCheck>(SEARCHABLE_KINDS.map(({ kind, check }) => [kind, check]));

export const checkOf = (kind: string): SearchCheck => checkByKind.get(kind) ?? "exclusion";
