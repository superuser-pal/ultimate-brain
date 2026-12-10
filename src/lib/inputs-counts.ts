import type { Counts, Ledger, LedgerInput, PlaceState } from "./inputs-ledger.ts";

type CountedAs = "inputs" | "failed" | "left" | "skipped" | "open" | null;

function countedAs(input: LedgerInput): CountedAs {
  if (input.outcome === null) return "open";
  if (input.kind === "request") return null;
  if (input.outcome === "taken" || input.outcome === "proposed") return "inputs";
  if (input.outcome === "blocked") return "skipped";
  if (input.outcome !== "deferred") return null;
  if (input.reason === "budget") return "left";
  if (input.reason === "question" || (input.reason === "unreadable" && input.kind === "file")) return "skipped";
  return "failed";
}

export function failedPlaces(ledger: Ledger): string[] {
  return Object.entries(ledger.places).filter(([, place]) => place.state === "failed").map(([name, place]) => (place.reason === undefined ? name : `${name}:${place.reason}`));
}

export function countsOf(ledger: Ledger): Counts {
  const counted = Object.values(ledger.inputs).map(countedAs);
  const number = (as: CountedAs) => counted.filter((value) => value === as).length;
  const beyondPulls = Object.values(ledger.places).reduce((sum, place: PlaceState) => sum + (place.left ?? 0), 0);
  return {
    inputs: number("inputs") + number("failed"),
    left: number("left") + beyondPulls,
    skipped: number("skipped"),
    open: number("open"),
    failed: number("failed") + failedPlaces(ledger).length + ledger.steps_failed.length,
  };
}

export function isComplete(ledger: Ledger): boolean {
  return failedPlaces(ledger).length === 0 && Object.values(ledger.inputs).every((input) => input.outcome !== null);
}

const PLACE_WORDS: ReadonlyArray<readonly [RegExp, string]> = [
  [/^notion:login$/, "Notion login"],
  [/^notion:unreachable$/, "Notion unreachable"],
  [/^notion(:not-listed)?$/, "Notion not listed"],
  [/^drop-folder$/, "drop folder"],
  [/^repo:/, "linked repo"],
  [/^pull:/, "database"],
];

export function placeWords(places: readonly string[]): string[] {
  return PLACE_WORDS.filter(([pattern]) => places.some((place) => pattern.test(place))).map(([, words]) => words);
}

export function failuresOf(ledger: Ledger): string[] {
  const failed = Object.values(ledger.inputs).filter((input) => countedAs(input) === "failed");
  const unread = failed.filter((input) => input.reason === "unreadable").length;
  const notTaken = failed.length - unread;
  return [...placeWords(failedPlaces(ledger)), ...(unread > 0 ? [`${unread} not read`] : []), ...(notTaken > 0 ? [`${notTaken} not taken in`] : []), ...ledger.steps_failed];
}

export function leftOutWords(open: number, places: readonly string[]): string {
  if (places.includes("all")) return "didn't list its inputs";
  const inputs = open === 0 ? [] : [`${open} input${open === 1 ? "" : "s"} left out`];
  return `didn't account for everything: ${[...inputs, ...placeWords(places)].join(", ")}`;
}
