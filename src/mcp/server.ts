import { createInterface } from "node:readline";

import { registryProblem, SEARCHABLE_KINDS, type SearchableKind } from "../lib/searchable.ts";
import { installedProduct } from "../lib/skills.ts";
import { formatTimestamp } from "../lib/time.ts";
import { callTool } from "./calls.ts";
import { answerLine, type Answered, type Server } from "./protocol.ts";
import { refusalFor } from "./refusals.ts";
import { titlesFor } from "./titles.ts";
import type { Tool } from "./tools.ts";

const log = (line: string): void => { process.stderr.write(`${line}\n`); };

export function startServer(brainFolder: string, kinds: readonly Partial<SearchableKind>[] = SEARCHABLE_KINDS): void {
  const problem = registryProblem(kinds);
  if (problem !== null) {
    log(`Ultimate Brain can't start: in the list of searchable kinds, ${problem}.`);
    process.exitCode = 1;
    return;
  }
  const call = async (tool: Tool, args: unknown): Promise<Answered> => {
    const began = Date.now();
    const answered = await callTool(tool, args, brainFolder).then((reply): Answered => ({ reply }), (error: unknown): Answered => ({ refusal: refusalFor(error) }));
    log(`${formatTimestamp(new Date())} ${tool.name} ${"refusal" in answered ? answered.refusal.code : "ok"} ${Date.now() - began} ms`);
    return answered;
  };
  serve({ version: installedProduct().version, titles: () => titlesFor(brainFolder), call });
}

function serve(server: Server): void {
  const cancelled = new Set<unknown>();
  process.stdout.on("error", () => process.exit(0));
  createInterface({ input: process.stdin, crlfDelay: Infinity }).on("line", (line) => {
    if (line.trim() === "") return;
    const asked = cancellationIn(line);
    if (asked !== undefined) cancelled.add(asked);
    void answerLine(line, server).then((answer) => {
      if (answer === null || cancelled.delete(answer.id)) return;
      process.stdout.write(`${JSON.stringify(answer)}\n`);
    });
  });
}

function cancellationIn(line: string): unknown {
  if (!line.includes("notifications/cancelled")) return undefined;
  try {
    const { method, params } = JSON.parse(line) as { method?: unknown; params?: { requestId?: unknown } };
    return method === "notifications/cancelled" ? params?.requestId : undefined;
  } catch {
    return undefined;
  }
}
