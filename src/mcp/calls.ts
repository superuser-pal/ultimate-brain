import { isAbsolute } from "node:path";

import { countDeliveries, guardAnswers, type DeliveredItem } from "../lib/answers.ts";
import { openBrain, type Brain } from "../lib/brain.ts";
import { BrainError } from "../lib/errors.ts";
import { requireSwitch } from "../lib/switches.ts";
import { inLanguage, languageOf } from "../text/language.ts";
import { capture } from "./capture.ts";
import { getCurrentState, listCurrentWork, readNote, searchBrain, type Reply } from "./reads.ts";
import { scanFor, type Scan } from "./scan.ts";
import { checkedArguments, type Arguments, type Tool, type ToolName } from "./tools.ts";

const JOBS: Readonly<Record<ToolName, (brain: Brain, args: Arguments, scan: Scan) => Promise<Reply>>> = {
  search_brain: searchBrain,
  read_note: readNote,
  list_current_work: listCurrentWork,
  get_current_state: getCurrentState,
  capture,
};

export async function callTool(tool: Tool, given: unknown, brainFolder: string): Promise<Reply> {
  const args = checkedArguments(tool, given);
  if (!isAbsolute(brainFolder)) throw new BrainError("BRAIN_NOT_FOUND", "no brain folder was chosen");
  const brain = await openBrain({ brainFlag: brainFolder, env: {} });
  return inLanguage(languageOf(brain.config), async () => {
    requireSwitch(brain.config, "claude-desktop");
    guardAnswers(brain);
    const reply = await JOBS[tool.name](brain, args, scanFor(brain));
    await countDeliveries(brain, "searches", sentNotes(reply), new Date());
    return reply;
  });
}

interface SentNote { note_id?: string; title?: string; summary?: string; text?: string; matches?: readonly string[] }

function sentNotes(reply: Reply): DeliveredItem[] {
  const notes = (Array.isArray(reply.notes) ? reply.notes : [reply]) as SentNote[];
  return notes.flatMap(({ note_id: id, title, summary, text, matches }) => (id === undefined ? [] : [{ id, title, summary, text, snippets: matches }]));
}
