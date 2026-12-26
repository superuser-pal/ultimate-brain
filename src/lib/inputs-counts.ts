import type { Counts, Ledger, LedgerInput, PlaceState } from "./inputs-ledger.ts";
import { inLanguage } from "../text/language.ts";
import { inputsTexts } from "../text/status.ts";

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

type PlaceWord = keyof typeof inputsTexts.all.en.places;

const PLACE_WORDS: ReadonlyArray<readonly [RegExp, PlaceWord]> = [
  [/^notion:login$/, "login"],
  [/^notion:unreachable$/, "unreachable"],
  [/^notion(:not-listed)?$/, "not_listed"],
  [/^drop-folder$/, "drop_folder"],
  [/^drop-folder:no-answer$/, "drop_folder_no_answer"],
  [/^drop-folder:not-allowed$/, "drop_folder_not_allowed"],
  [/^repo:[^:]+$/, "linked_repo"],
  [/^repo:[^:]+:no-answer$/, "linked_repo_no_answer"],
  [/^pull:/, "database"],
];

export function placeWords(places: readonly string[]): string[] {
  return PLACE_WORDS.filter(([pattern]) => places.some((place) => pattern.test(place))).map(([, word]) => inputsTexts().places[word]);
}

export function failuresOf(ledger: Ledger): string[] {
  const failed = Object.values(ledger.inputs).filter((input) => countedAs(input) === "failed");
  const unread = failed.filter((input) => input.reason === "unreadable").length;
  const notTaken = failed.length - unread;
  return inLanguage("en", () => [...placeWords(failedPlaces(ledger)), ...(unread > 0 ? [inputsTexts().not_read(unread)] : []), ...(notTaken > 0 ? [inputsTexts().not_taken(notTaken)] : []), ...ledger.steps_failed]);
}

export function saidFailures(logged: string): string {
  const { places: written, not_read, not_taken } = inputsTexts.all.en;
  const said = inputsTexts();
  return logged.split("; ").map((failure) => {
    const place = (Object.keys(written) as PlaceWord[]).find((word) => written[word] === failure);
    if (place !== undefined) return said.places[place];
    const count = /^\d+/.exec(failure)?.[0];
    if (count !== undefined && failure === not_read(count)) return said.not_read(count);
    return count !== undefined && failure === not_taken(count) ? said.not_taken(count) : failure;
  }).join("; ");
}

export function leftOutWords(open: number, places: readonly string[]): string {
  const said = inputsTexts();
  if (places.includes("all")) return said.not_listed;
  return said.incomplete([...(open === 0 ? [] : [said.left_out(open)]), ...placeWords(places)].join(", "));
}
