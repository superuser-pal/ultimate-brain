import type { Refusal } from "./refusals.ts";
import type { Reply } from "./reads.ts";
import type { Titles } from "./titles.ts";
import { INSTRUCTIONS, listedTool, TOOLS, type Tool } from "./tools.ts";

export const PROTOCOL = "2026-07-28";
const HANDSHAKE_PROTOCOLS = ["2025-11-25", "2025-06-18"];
const META = "io.modelcontextprotocol/";
const ONE_HOUR = 3_600_000;

type Id = string | number;
type Message = Readonly<Record<string, unknown>>;
export type Answered = { reply: Reply } | { refusal: Refusal };
export interface Server { version: string; titles: () => Promise<Titles>; call: (tool: Tool, args: unknown) => Promise<Answered> }

class ProtocolError extends Error {
  readonly code: number;
  readonly data: unknown;
  constructor(code: number, message: string, data?: unknown) {
    super(message);
    this.code = code;
    this.data = data;
  }
}

const isObject = (value: unknown): value is Message => typeof value === "object" && value !== null && !Array.isArray(value);
const failure = (id: Id | null, { code, message, data }: ProtocolError): Message => ({ jsonrpc: "2.0", ...(id === null ? {} : { id }), error: { code, message, ...(data === undefined ? {} : { data }) } });

export async function answerLine(line: string, server: Server): Promise<Message | null> {
  let message: unknown;
  try {
    message = JSON.parse(line);
  } catch {
    return failure(null, new ProtocolError(-32700, "Parse error"));
  }
  if (!isObject(message) || message.jsonrpc !== "2.0") return failure(null, new ProtocolError(-32600, "Invalid request"));
  const { id, method, params } = message;
  if (id === undefined || typeof method !== "string") return typeof method === "string" || "result" in message || "error" in message ? null : failure(null, new ProtocolError(-32600, "Invalid request"));
  if (typeof id !== "string" && typeof id !== "number") return failure(null, new ProtocolError(-32600, "Invalid request"));
  try {
    if (params !== undefined && !isObject(params)) throw new ProtocolError(-32602, "Invalid params");
    return { jsonrpc: "2.0", id, result: await resultOf(method, params ?? {}, server) };
  } catch (error) {
    return failure(id, error instanceof ProtocolError ? error : new ProtocolError(-32603, "Internal error"));
  }
}

async function resultOf(method: string, params: Message, server: Server): Promise<Message> {
  const meta = isObject(params._meta) ? params._meta : {};
  const requested = meta[`${META}protocolVersion`];
  const serverInfo = { name: "ultimate-brain", title: "Ultimate Brain", version: server.version };
  if (method === "initialize") {
    const asked = params.protocolVersion;
    return {
      protocolVersion: HANDSHAKE_PROTOCOLS.find((version) => version === asked) ?? HANDSHAKE_PROTOCOLS[0],
      capabilities: { tools: {} }, serverInfo, instructions: INSTRUCTIONS,
    };
  }
  const stateless = requested !== undefined || method === "server/discover";
  if (stateless) {
    if (typeof requested !== "string") throw new ProtocolError(-32602, `Missing _meta ${META}protocolVersion`);
    if (requested !== PROTOCOL) throw new ProtocolError(-32022, "Unsupported protocol version", { supported: [PROTOCOL], requested });
    if (!isObject(meta[`${META}clientCapabilities`])) throw new ProtocolError(-32602, `Missing _meta ${META}clientCapabilities`);
  }
  const complete = (result: Message): Message => (stateless ? { resultType: "complete", ...result, _meta: { [`${META}serverInfo`]: serverInfo } } : result);
  const cacheable = stateless ? { ttlMs: ONE_HOUR, cacheScope: "public" } : {};
  switch (method) {
    case "server/discover": return complete({ supportedVersions: [PROTOCOL], capabilities: { tools: {} }, instructions: INSTRUCTIONS, ...cacheable });
    case "ping": return complete({});
    case "tools/list": {
      const titles = await server.titles();
      return complete({ tools: TOOLS.map((tool) => listedTool(tool, titles[tool.name])), ...cacheable });
    }
    case "tools/call": return complete(toolResult(await server.call(toolNamed(params.name), params.arguments)));
    default: throw new ProtocolError(-32601, "Method not found");
  }
}

function toolNamed(name: unknown): Tool {
  const tool = TOOLS.find((entry) => entry.name === name);
  if (tool === undefined) throw new ProtocolError(-32602, "Unknown tool");
  return tool;
}

function toolResult(answered: Answered): Message {
  if ("refusal" in answered) return { content: [{ type: "text", text: JSON.stringify(answered.refusal.content()) }], isError: true };
  return { content: [{ type: "text", text: JSON.stringify(answered.reply) }], structuredContent: answered.reply, isError: false };
}
