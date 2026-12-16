import { createHash } from "node:crypto";

import { Refusal } from "./refusals.ts";

export interface Place { at: number; digest: string; question: string | null }

const SPELLED = /^([0-9]{1,9})\.([0-9a-f]{16})(?:\.([A-Za-z0-9_.-]+))?$/;

export function digestOf(value: unknown): string {
  return createHash("sha256").update(JSON.stringify(value)).digest("hex").slice(0, 16);
}

export function spell({ at, digest, question }: Place): string {
  const carried = question === null ? "" : `.${Buffer.from(question, "utf8").toString("base64url").replace(/(.{8})(?=.)/g, "$1.")}`;
  return `${at}.${digest}${carried}`;
}

export function placeIn(continueFrom: string, tool: string, holdsQuestion: boolean): Place {
  const match = SPELLED.exec(continueFrom);
  if (match === null || (match[3] !== undefined) !== holdsQuestion) {
    throw new Refusal("INPUT_INVALID", "continue_from isn't one this tool gave.", `Call ${tool} again without continue_from, or with one that its last answer gave.`);
  }
  return { at: Number(match[1]), digest: match[2]!, question: match[3] === undefined ? null : Buffer.from(match[3].replaceAll(".", ""), "base64url").toString("utf8") };
}

export function requireSame(place: Place | null, digest: string, tool: string): void {
  if (place === null || place.digest === digest) return;
  throw new Refusal("ANSWER_CHANGED", "What this call goes on from has changed in the brain since, so no part of it is given.", `Call ${tool} again without continue_from${tool === "search_brain" ? ", with the question" : ""}, and read from the start.`);
}
