import { homedir } from "node:os";

import { findCandidates } from "../lib/answers.ts";
import type { Brain } from "../lib/brain.ts";
import { saveCapture } from "../lib/captures.ts";
import { SERVER_TYPES } from "../lib/query.ts";
import { foundNote, type Reply } from "./reads.ts";
import { refusalFor } from "./refusals.ts";
import type { Scan } from "./scan.ts";
import type { Arguments } from "./tools.ts";

const MOST_NEAR = 3;
const LOOKED_AT = 50;

export async function capture(brain: Brain, args: Arguments, scan: Scan): Promise<Reply> {
  const title = args.title as string;
  const text = args.text as string;
  const { alreadySaved, waits, sameWordsWaiting } = await saveCapture(brain.root, { key: args.capture_key as string, title, text }, new Date(), homedir());
  return {
    saved: true,
    already_saved: alreadySaved,
    ...(waits ? { waits_for: "your next session in the brain" } : {}),
    ...(sameWordsWaiting ? { same_words_waiting: true } : {}),
    ...await nearIt(brain, `${title} ${text.trim().split(/\s+/).slice(0, 100).join(" ")}`, scan).then((near): Reply => ({ near }), (error: unknown): Reply => ({ near_error: refusalFor(error).code })),
  };
}

async function nearIt(brain: Brain, question: string, scan: Scan): Promise<Reply[]> {
  const { data } = await findCandidates(brain, "the brain itself", { question, types: SERVER_TYPES, limit: LOOKED_AT, toCarry: true });
  const near: Reply[] = [];
  for (const candidate of data.candidates) {
    if (near.length === MOST_NEAR) break;
    if (candidate.type === "memory" || candidate.cite !== undefined || scan(foundNote(candidate).scanned).length > 0) continue;
    near.push({ note_id: candidate.id, title: candidate.title });
  }
  return near;
}
