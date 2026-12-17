import { lstat, readdir, realpath, writeFile } from "node:fs/promises";
import { dirname, isAbsolute, join } from "node:path";

import type { Command, InputSource } from "../lib/command.ts";
import { BrainError } from "../lib/errors.ts";
import { isRecord } from "../lib/input.ts";
import { REPLY_COMMAND } from "../lib/run-folder.ts";

export const REPLY_LIMIT_BYTES = 64 * 1024 * 1024;
const READ_MS = 60_000;
const TRIES = 1000;
const TOOL_PREFIX = "mcp__notion__";
const RUN_NAMES = [/^ultimate-brain-run-[0-9a-z]{8}$/, /^files$/, /^notion$/, /^replies$/];

function notSaved(reason: string): BrainError {
  return new BrainError("REPLY_NOT_SAVED", `This Notion reply was not saved: ${reason}. Save it as brain-sync step 3 says, or stop the pull and say so in the run's report.`);
}

async function runRepliesFolder(into: string | undefined): Promise<string> {
  if (into === undefined || !isAbsolute(into)) throw notSaved("--into is no absolute folder");
  const names = into.split(/[\\/]+/).filter((name) => name !== "").slice(-4);
  if (names.length !== 4 || !names.every((name, index) => RUN_NAMES[index]!.test(name))) throw notSaved(`${into} is no run's replies folder`);
  let real: string;
  try {
    real = await realpath(into);
    if (!(await lstat(real)).isDirectory()) throw notSaved(`${into} is no folder`);
  } catch (error) {
    if (error instanceof BrainError) throw error;
    throw notSaved(`${into} can't be read`);
  }
  if (real !== into) throw notSaved(`a link along ${into} leads to ${real}`);
  return into;
}

function replyText(raw: string): { tool: string; text: string } {
  if (Buffer.byteLength(raw, "utf8") > REPLY_LIMIT_BYTES) throw notSaved("it is larger than 64 MiB");
  let input: unknown;
  try {
    input = JSON.parse(raw);
  } catch {
    throw notSaved("the hook's input is not whole JSON");
  }
  if (!isRecord(input) || input.hook_event_name !== "PostToolUse") throw notSaved("the input is no PostToolUse hook's");
  const tool = input.tool_name;
  if (typeof tool !== "string" || !tool.startsWith(TOOL_PREFIX)) throw notSaved("the tool is not the notion server's");
  const response = input.tool_response;
  const block = Array.isArray(response) && response.length === 1 ? response[0] : undefined;
  if (!isRecord(block) || block.type !== "text" || typeof block.text !== "string") throw notSaved("the reply is not one text block");
  return { tool: tool.slice(TOOL_PREFIX.length), text: block.text };
}

function toolPart(tool: string): string {
  return tool.replace(/[^A-Za-z0-9_-]/g, "-").slice(0, 64) || "reply";
}

function isJson(text: string): boolean {
  try {
    JSON.parse(text);
    return true;
  } catch {
    return false;
  }
}

async function saveNew(folder: string, tool: string, text: string): Promise<string> {
  const extension = isJson(text) ? "json" : "txt";
  let number = (await readdir(folder)).length + 1;
  for (let tries = 0; tries < TRIES; tries++, number++) {
    const path = join(folder, `${String(number).padStart(4, "0")}.${toolPart(tool)}.${extension}`);
    try {
      await writeFile(path, text, { encoding: "utf8", flag: "wx", mode: 0o600 });
      return path;
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== "EEXIST") throw notSaved(`${path} can't be written`);
    }
  }
  throw notSaved(`no free name in ${folder}`);
}

function processInput(): InputSource {
  return {
    isTTY: process.stdin.isTTY === true,
    read(limitBytes, timeoutMs) {
      return new Promise((resolve, reject) => {
        const chunks: Buffer[] = [];
        let size = 0;
        const stream = process.stdin;
        const timer = setTimeout(() => { stream.destroy(); reject(notSaved("the hook's input didn't end in time")); }, timeoutMs);
        stream.on("data", (chunk: Buffer) => {
          chunks.push(chunk);
          size += chunk.length;
          if (size > limitBytes) { clearTimeout(timer); stream.destroy(); resolve(Buffer.concat(chunks).toString("utf8")); }
        });
        stream.once("end", () => { clearTimeout(timer); resolve(Buffer.concat(chunks).toString("utf8")); });
        stream.once("error", () => { clearTimeout(timer); reject(notSaved("the hook's input can't be read")); });
      });
    },
  };
}

export const runReplyCommand: Command = {
  name: REPLY_COMMAND.slice(0, 2).join(" "),
  usage: "brain run-due reply --into <folder>",
  summary: "Save one Notion reply of a scheduled Claude Code run, read from its hook's input, in the run's replies folder. The run's hook runs it; it reads no brain.",
  options: { into: "string" },
  maxPositionals: 0,
  needsBrain: false,
  async run({ args, environment }) {
    const folder = await runRepliesFolder(args.options.into as string | undefined);
    const stdin = environment.stdin ?? processInput();
    if (stdin.isTTY === true) throw notSaved("no hook's input on standard input");
    const { tool, text } = replyText(await stdin.read(REPLY_LIMIT_BYTES, READ_MS));
    const path = await saveNew(folder, tool, text);
    const notion = dirname(folder);
    const additionalContext = `The product saved this reply as ${path}. Copy it to its name with jq -c . ${path} > ${notion}/<name>; don't write it with the file tools.`;
    return { data: { path }, human: `${JSON.stringify({ hookSpecificOutput: { hookEventName: "PostToolUse", additionalContext } })}\n` };
  },
};
