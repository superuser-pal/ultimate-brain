import assert from "node:assert/strict";
import { readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { test } from "node:test";
import { pathToFileURL } from "node:url";

import Ajv2020 from "ajv/dist/2020.js";

import { registryProblem, SEARCHABLE_KINDS } from "../src/lib/searchable.ts";
import { INSTRUCTIONS, listedTool, TOOLS } from "../src/mcp/tools.ts";
import { AREA, MEMORY, PROJECT } from "./answers-world.ts";
import { ask, desktopWorld, refused, startServer } from "./mcp-world.ts";

const META = { "io.modelcontextprotocol/protocolVersion": "2026-07-28", "io.modelcontextprotocol/clientCapabilities": {} };
const contract = () => readFile(join(import.meta.dirname, "..", "spec/cli/mcp.md"), "utf8");

test("the server offers the contract's five tools, with its descriptions and instructions word for word (§5.54.2)", async () => {
  const text = await contract();
  const described = Object.fromEntries([...text.matchAll(/^\| `([a-z_]+)` \| `([^`]+)` \|$/gm)].map((row) => [row[1], row[2]]));
  assert.deepEqual(Object.fromEntries(TOOLS.map(({ name, description }) => [name, description])), described);
  assert.deepEqual(TOOLS.map(({ name }) => name), ["search_brain", "read_note", "list_current_work", "get_current_state", "capture"]);
  assert.ok(text.includes(`\`\`\`text\n${INSTRUCTIONS}\n\`\`\``), "the instructions differ from the contract");
});

test("no tool takes an argument that chooses between jobs, and each takes the contract's arguments only (0140 §1)", () => {
  assert.deepEqual(Object.fromEntries(TOOLS.map((tool) => [tool.name, Object.keys(tool.takes)])), {
    search_brain: ["question", "continue_from"],
    read_note: ["note_id", "historical", "continue_from"],
    list_current_work: ["continue_from"],
    get_current_state: ["note_id"],
    capture: ["title", "text", "capture_key"],
  });
  for (const tool of TOOLS) for (const [name, { type, description }] of Object.entries(tool.takes)) {
    assert.doesNotMatch(name, /action|mode|operation|command|type/, tool.name);
    assert.ok(description.length > 0 && (type === "string" || name === "historical"), `${tool.name} ${name}`);
  }
});

test("the hints: four tools read, Capture adds and destroys nothing, none reaches outside", () => {
  const hints = Object.fromEntries(TOOLS.map((tool) => [tool.name, listedTool(tool, "").annotations as Record<string, unknown>]));
  for (const name of ["search_brain", "read_note", "list_current_work", "get_current_state"]) {
    assert.equal(hints[name]!.readOnlyHint, true, name);
    assert.equal(hints[name]!.openWorldHint, false, name);
  }
  const { title: _title, ...capture } = hints.capture!;
  assert.deepEqual(capture, { readOnlyHint: false, destructiveHint: false, idempotentHint: true, openWorldHint: false });
});

test("every answer fits the output schema its tool declares, and the text block is the same object (§5.54.3)", async (context) => {
  const { dir, home } = await desktopWorld(context);
  const ajv = new Ajv2020.default({ strict: false });
  const client = startServer(context, dir, home);
  const calls: [string, Record<string, unknown>][] = [
    ["search_brain", { question: "auth with Acme" }], ["search_brain", { question: "zzzzqqq" }], ["list_current_work", {}],
    ["get_current_state", { note_id: PROJECT }], ["get_current_state", { note_id: AREA }], ["read_note", { note_id: PROJECT }], ["read_note", { note_id: MEMORY.superseded, historical: true }],
    ["capture", { title: "Acme auth", text: "Acme asked about auth.", capture_key: "schema-check-1" }],
  ];
  for (const [name, args] of calls) {
    const result = await client.call(name, args);
    assert.equal(result.isError, false, JSON.stringify(result));
    assert.deepEqual(JSON.parse(result.content[0].text), result.structuredContent);
    const fits = ajv.compile(TOOLS.find((tool) => tool.name === name)!.gives);
    assert.ok(fits(result.structuredContent), `${name}: ${ajv.errorsText(fits.errors)}`);
  }
});

test("the handshake of protocol 2025-11-25: initialize, the tools, a call, and an end when the input closes", async (context) => {
  const { dir, home } = await desktopWorld(context);
  const client = startServer(context, dir, home);
  const { result } = await client.request("initialize", { protocolVersion: "2025-11-25", capabilities: {}, clientInfo: { name: "test", version: "1" } });
  assert.equal(result.protocolVersion, "2025-11-25");
  assert.equal(result.instructions, INSTRUCTIONS);
  assert.deepEqual(result.capabilities, { tools: {} });
  client.send({ jsonrpc: "2.0", method: "notifications/initialized" });
  assert.deepEqual((await client.request("ping")).result, {});
  const listed = (await client.request("tools/list")).result;
  assert.deepEqual(Object.keys(listed), ["tools"]);
  assert.deepEqual(listed.tools.map((tool: { name: string }) => tool.name), TOOLS.map(({ name }) => name));
  assert.equal((await client.call("list_current_work")).isError, false);
  assert.equal(await client.stop(), 0);
});

test("an older or unknown handshake version is answered with one the server speaks", async (context) => {
  const { dir, home } = await desktopWorld(context);
  const client = startServer(context, dir, home);
  assert.equal((await client.request("initialize", { protocolVersion: "2025-06-18" })).result.protocolVersion, "2025-06-18");
  assert.equal((await client.request("initialize", { protocolVersion: "1999-01-01" })).result.protocolVersion, "2025-11-25");
});

test("protocol 2026-07-28: discover, tools and a call with no handshake, each request with its own version", async (context) => {
  const { dir, home } = await desktopWorld(context);
  const client = startServer(context, dir, home);
  const discovered = (await client.request("server/discover", { _meta: META })).result;
  assert.deepEqual(discovered.supportedVersions, ["2026-07-28"]);
  assert.equal(discovered.instructions, INSTRUCTIONS);
  assert.equal(discovered.resultType, "complete");
  assert.equal(typeof discovered.ttlMs, "number");
  assert.equal(discovered._meta["io.modelcontextprotocol/serverInfo"].name, "ultimate-brain");
  assert.equal((await client.request("tools/list", { _meta: META })).result.cacheScope, "public");
  const called = (await client.request("tools/call", { _meta: META, name: "list_current_work" })).result;
  assert.equal(called.resultType, "complete");
  assert.equal(called.isError, false);
  const unsupported = await client.request("tools/list", { _meta: { ...META, "io.modelcontextprotocol/protocolVersion": "1900-01-01" } });
  assert.deepEqual(unsupported.error, { code: -32022, message: "Unsupported protocol version", data: { supported: ["2026-07-28"], requested: "1900-01-01" } });
  assert.equal((await client.request("tools/list", { _meta: { "io.modelcontextprotocol/protocolVersion": "2026-07-28" } })).error.code, -32602);
});

test("only a malformed message, an unknown method or an unknown tool is a protocol error, and the server goes on", async (context) => {
  const { dir, home } = await desktopWorld(context);
  const client = startServer(context, dir, home);
  client.send("{not json");
  assert.equal((await client.next()).error.code, -32700);
  client.send([]);
  assert.equal((await client.next()).error.code, -32600);
  assert.equal((await client.request("resources/list")).error.code, -32601);
  const unknown = await client.request("tools/call", { name: "delete_note", arguments: {} });
  assert.equal(unknown.error.code, -32602);
  assert.doesNotMatch(JSON.stringify(unknown), /delete_note/);
  client.send({ jsonrpc: "2.0", method: "notifications/whatever" });
  assert.deepEqual((await client.request("ping")).result, {});
});

test("a cancelled call gets no answer, and the next one does", async (context) => {
  const { dir, home } = await desktopWorld(context);
  const client = startServer(context, dir, home);
  client.send({ jsonrpc: "2.0", id: "late", method: "tools/call", params: { name: "list_current_work" } });
  client.send({ jsonrpc: "2.0", method: "notifications/cancelled", params: { requestId: "late" } });
  await client.call("list_current_work");
  assert.equal(await client.stop(), 0);
  assert.equal(client.lines().some((line) => line.includes("late")), false);
});

test("standard output carries messages only, and standard error one line per call with nothing of the brain (§5.54.1)", async (context) => {
  const { dir, home } = await desktopWorld(context);
  const client = startServer(context, dir, home);
  await client.call("search_brain", { question: "supabase auth" });
  await client.call("read_note", { note_id: "dec-zzzzzzzz" });
  await client.call("read_note", { note_id: PROJECT });
  assert.equal(await client.stop(), 0);
  for (const line of client.lines()) assert.equal(JSON.parse(line).jsonrpc, "2.0");
  const lines = client.errors().trimEnd().split("\n").map((line) => line.replace(/^\d{4}-\d\d-\d\dT[\d:]+Z (.*) \d+ ms$/, "$1"));
  assert.deepEqual(lines, ["search_brain ok", "read_note UNKNOWN_ID", "read_note ok"]);
});

test("arguments that are missing, unknown or out of bounds are refused before the brain is opened, and never repeated back", async (context) => {
  const { dir } = await desktopWorld(context);
  const wrong: [string, Record<string, unknown>][] = [
    ["search_brain", {}], ["search_brain", { question: "a", continue_from: "b" }], ["search_brain", { question: "" }], ["search_brain", { question: "x".repeat(1_001) }],
    ["search_brain", { question: 7 }], ["search_brain", { question: "a", zebra: true }], ["search_brain", { continue_from: "zebra" }],
    ["read_note", {}], ["read_note", { note_id: "zebra" }], ["read_note", { note_id: PROJECT, historical: "yes" }], ["read_note", { note_id: PROJECT, continue_from: "zebra" }],
    ["get_current_state", { note_id: "../zebra.md" }], ["list_current_work", { note_id: PROJECT }],
    ["capture", { title: "zebra\nzebra", text: "a", capture_key: "12345678" }], ["capture", { title: "zebra", text: "  ", capture_key: "12345678" }],
    ["capture", { title: "zebra", text: "a", capture_key: "short" }], ["capture", { title: "zebra", text: "a", capture_key: "../../zebra" }],
    ["capture", { title: "z".repeat(201), text: "a", capture_key: "12345678" }], ["capture", { title: "zebra", text: "a".repeat(50_001), capture_key: "12345678" }],
  ];
  for (const [name, args] of wrong) {
    const refusal = await refused(args.continue_from === "zebra" ? dir : join(dir, "nowhere"), name, args);
    assert.equal(refusal.code, "INPUT_INVALID", `${name} ${JSON.stringify(args).slice(0, 80)}`);
    assert.ok(refusal.message.length > 0 && refusal.try.length > 0);
    assert.doesNotMatch(JSON.stringify(refusal), /zebra/);
  }
});

test("the registry: each kind once with its check, as retrieval.md §10 lists them; one registered twice or with no check is named", async () => {
  assert.equal(registryProblem(SEARCHABLE_KINDS), null);
  assert.equal(registryProblem([...SEARCHABLE_KINDS, { kind: "memory", check: "exclusion", query: "never", server: true }]), "the kind memory is registered twice");
  assert.equal(registryProblem([...SEARCHABLE_KINDS, { kind: "recipe", query: "by-default", server: true }]), "the kind recipe has no check");
  const rows = (await readFile(join(import.meta.dirname, "..", "spec/retrieval.md"), "utf8")).split("## 10.")[1]!.split("\n").filter((line) => line.startsWith("| `"));
  const listed = Object.fromEntries(rows.flatMap((row) => {
    const [, kinds, , query, server] = row.split("|");
    return [...kinds!.matchAll(/`([a-z]+)`/g)].map((kind) => [kind[1], [query!.trim().split(/[ ,]/)[0], server!.trim().slice(0, 2)]]);
  }));
  const words = { "by-default": "by", "when-named": "only", never: "never" };
  assert.deepEqual(Object.fromEntries(SEARCHABLE_KINDS.map(({ kind, query, server }) => [kind, [words[query], server ? "ye" : "no"]])), Object.fromEntries(Object.entries(listed).map(([kind, [query, server]]) => [kind, [query, server]])));
});

test("a search reads every kind the server offers, and no view or proposal", async (context) => {
  const { dir } = await desktopWorld(context);
  const kinds = new Set<string>();
  let reply = await ask(dir, "search_brain", { question: "acme auth database vendor project decision plan sam launch" });
  for (;;) {
    for (const { kind } of reply.notes) kinds.add(kind);
    if (reply.next === undefined) break;
    reply = await ask(dir, "search_brain", reply.next.arguments);
  }
  assert.ok(kinds.has("memory") && kinds.has("decision") && kinds.has("source"), [...kinds].join());
  assert.equal(kinds.has("view") || kinds.has("proposal"), false);
});

test("a registry with a kind that has no check stops the start: one line names it, and nothing is answered", async (context) => {
  const { dir, home } = await desktopWorld(context);
  const entry = join(home, "broken.ts");
  const server = pathToFileURL(join(import.meta.dirname, "..", "src/mcp/server.ts")).href;
  await writeFile(entry, `import { startServer } from ${JSON.stringify(server)};\nstartServer(process.argv[2]!, [{ kind: "recipe", query: "by-default", server: true }]);\n`);
  const client = startServer(context, dir, home, { entry });
  assert.equal(await client.stop(), 1);
  assert.deepEqual(client.lines(), []);
  assert.equal(client.errors(), "Ultimate Brain can't start: in the list of searchable kinds, the kind recipe has no check.\n");
});
