import { isAbsolute } from "node:path";

import { guardAnswers } from "../lib/answers.ts";
import { openBrain, type Brain } from "../lib/brain.ts";
import { BrainError } from "../lib/errors.ts";
import { requireSwitch } from "../lib/switches.ts";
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
  requireSwitch(brain.config, "claude-desktop");
  guardAnswers(brain);
  return JOBS[tool.name](brain, args, scanFor(brain));
}
