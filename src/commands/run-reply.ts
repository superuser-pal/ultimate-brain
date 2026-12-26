import { lstat, readdir, readFile, realpath, utimes, writeFile } from "node:fs/promises";
import { basename, dirname, isAbsolute, join } from "node:path";

import type { Command, InputSource } from "../lib/command.ts";
import { BrainError } from "../lib/errors.ts";
import { isRecord } from "../lib/input.ts";
import { REPLY_COMMAND } from "../lib/run-folder.ts";
import { isWrite, programAsked, recordCall, shortReply, type NotionToolCall } from "../lib/saved-calls.ts";

export const REPLY_LIMIT_BYTES = 64 * 1024 * 1024;
const READ_MS = 60_000;
const TRIES = 1000;
const TOOL_PREFIX = "mcp__notion__";
const RUN_NAMES = [/^ultimate-brain-run-[0-9a-z]{8}$/, /^files$/, /^notion$/, /^replies$/];
const SAVED_NAME = /^\d{4,}\.[A-Za-z0-9_-]+\.json$/;
const REPLY_NAME = /^[a-z_]+(?:\.[a-z0-9-]+)?\.[1-9]\d*\.json$/;

const REPLACED_AS_TOO_LARGE = /^[^\n]*\bexceeds maximum allowed tokens\b/;
const SAVE_OR_STOP = "Save it as brain-sync step 3 says, or stop the pull and say so in the run's report.";
const RUN_AGAIN = "Run the same brain command again: it names the smaller call to make";
const ASK_FOR_LESS = "Send the same query again with the same start_cursor and a smaller page_size (15, then fewer), and with filter_properties when the tool takes it (none on a Ready query), then follow next_cursor. If one row alone is too large, stop the pull and say so in the run's report.";

function notSaved(reason: string, next = SAVE_OR_STOP): BrainError {
  return new BrainError("REPLY_NOT_SAVED", `This Notion reply was not saved: ${reason}. ${next}`);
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

interface HookReply { call: NotionToolCall; text: string | null }

function replyText(raw: string): HookReply {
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
  const call = { tool: tool.slice(TOOL_PREFIX.length), input: isRecord(input.tool_input) ? input.tool_input : {} };
  if (typeof response === "string" && REPLACED_AS_TOO_LARGE.test(response)) return { call, text: null };
  const block = Array.isArray(response) && response.length === 1 ? response[0] : undefined;
  if (!isRecord(block) || block.type !== "text" || typeof block.text !== "string") throw notSaved("the reply is not one text block");
  return { call, text: block.text };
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

async function copyToName(saved: string, name: string): Promise<string> {
  if (!REPLY_NAME.test(name)) throw notSaved(`${name} is no reply name <database>.<n>.json or <database>.<query>.<n>.json`);
  if (!isAbsolute(saved) || !SAVED_NAME.test(basename(saved))) throw notSaved(`${saved} is no reply the product saved`);
  const folder = await runRepliesFolder(dirname(saved));
  const source = join(folder, basename(saved));
  let text: Buffer;
  let read: { atime: Date; mtime: Date };
  try {
    const facts = await lstat(source);
    if (!facts.isFile()) throw notSaved(`${source} is no file`);
    text = await readFile(source);
    read = { atime: facts.atime, mtime: facts.mtime };
  } catch (error) {
    if (error instanceof BrainError) throw error;
    throw notSaved(`${source} can't be read`);
  }
  const target = join(dirname(folder), name);
  try {
    await writeFile(target, text, { flag: "wx", mode: 0o600 });
  } catch (error) {
    throw notSaved((error as NodeJS.ErrnoException).code === "EEXIST" ? `${target} is there already` : `${target} can't be written`);
  }
  await utimes(target, read.atime, read.mtime);
  return target;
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

function weeklyReply(tool: string, text: string, path: string, asked: boolean): Record<string, unknown> {
  const short = shortReply(tool, text, path, asked);
  return {
    hookEventName: "PostToolUse",
    additionalContext: short !== null && isWrite(tool) ? `Notion made this write, and the product saved its reply whole as ${path}. Nothing in this run needs more of it.` : `The product saved this reply whole as ${path}. brain weekly snapshot and brain sync pull read it there by themselves: don't copy it, and don't write it with the file tools.`,
    ...(short === null ? {} : { updatedToolOutput: [{ type: "text", text: short }] }),
  };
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
  usage: "brain run-due reply --into <folder> | brain run-due reply --name <name> <saved reply> [--json]",
  summary: "Save one Notion reply of a scheduled Claude Code run, read from its hook's input, in the run's replies folder; or copy a saved reply to the name brain sync snapshot reads. It reads no brain.",
  options: { into: "string", name: "string" },
  maxPositionals: 1,
  needsBrain: false,
  async run({ args, environment }) {
    const name = args.options.name as string | undefined;
    if (name !== undefined || args.positionals.length > 0) {
      if (name === undefined || args.positionals.length !== 1 || args.options.into !== undefined) throw new BrainError("USAGE", "run-due reply --name needs one saved reply and no --into");
      const path = await copyToName(args.positionals[0]!, name);
      return { data: { path }, human: `${path}\n` };
    }
    const folder = await runRepliesFolder(args.options.into as string | undefined);
    const stdin = environment.stdin ?? processInput();
    if (stdin.isTTY === true) throw notSaved("no hook's input on standard input");
    const { call, text } = replyText(await stdin.read(REPLY_LIMIT_BYTES, READ_MS));
    const env = environment.env ?? process.env;
    const weekly = env.UB_RUN_JOB === "weekly-review";
    const run = weekly ? env.UB_RUN_ID : undefined;
    if (text === null) {
      const noted = run !== undefined && await recordCall(folder, call, run, null);
      throw notSaved("it was too large for your agent", noted ? RUN_AGAIN : call.tool.includes("query") ? ASK_FOR_LESS : SAVE_OR_STOP);
    }
    const path = await saveNew(folder, call.tool, text);
    const asked = run !== undefined && await programAsked(folder, call, run);
    if (run !== undefined && await recordCall(folder, call, run, { path, bytes: Buffer.byteLength(text, "utf8") })) return { data: { path }, human: `${JSON.stringify({ hookSpecificOutput: weeklyReply(call.tool, text, path, asked) })}\n` };
    const notion = dirname(folder);
    const additionalContext = `The product saved this reply as ${path}. ${weekly ? "Only a reply of a brain-sync pull is copied," : "Copy it"} to its name in ${notion} with brain run-due reply --name <name> ${path}; don't write it with the file tools.`;
    return { data: { path }, human: `${JSON.stringify({ hookSpecificOutput: { hookEventName: "PostToolUse", additionalContext } })}\n` };
  },
};
