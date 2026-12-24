import assert from "node:assert/strict";
import { execFileSync, spawn } from "node:child_process";
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { basename, dirname, join } from "node:path";
import { createInterface } from "node:readline";
import { fileURLToPath, pathToFileURL } from "node:url";

import { buildExtension } from "./build-extension.mjs";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const product = JSON.parse(readFileSync(join(root, "package.json"), "utf8"));
const temp = mkdtempSync(join(tmpdir(), "ultimate-brain-extension-"));
const home = join(temp, "home");
const brain = join(home, "my brain");
const PINNED = JSON.parse(readFileSync(join(root, ".agents", "skills", "snapshot.json"), "utf8")).cli;
const PAGE = `https://github.com/superuser-pal/ultimate-brain/releases/tag/v${product.version}`;

function unpacked(file, folder) {
  mkdirSync(folder, { recursive: true });
  if (process.platform === "win32") execFileSync(join(process.env.SystemRoot, "System32", "tar.exe"), ["-xf", file, "-C", folder]);
  else execFileSync("unzip", ["-q", file, "-d", folder]);
  return folder;
}

function startedByTheApp(extension, brainFolder) {
  const { server, user_config: settings } = JSON.parse(readFileSync(join(extension, "manifest.json"), "utf8"));
  assert.deepEqual(Object.keys(settings), ["brain"]);
  const { command, args } = server.mcp_config;
  assert.equal(command, "node");
  const filled = args.map((arg) => arg.replace("${__dirname}", extension).replace("${user_config.brain}", brainFolder));
  const env = { PATH: "", HOME: home, USERPROFILE: home, ...(process.env.SystemRoot === undefined ? {} : { SystemRoot: process.env.SystemRoot }) };
  const child = spawn(process.execPath, filled, { cwd: temp, env, stdio: ["pipe", "pipe", "inherit"] });
  const closed = new Promise((resolve) => child.on("close", resolve));
  const waiting = [];
  createInterface({ input: child.stdout }).on("line", (line) => waiting.shift()(JSON.parse(line)));
  let id = 0;
  const request = (method, params) => new Promise((resolve, reject) => {
    const late = setTimeout(() => reject(new Error(`no answer to ${method}`)), 30_000);
    waiting.push((answer) => { clearTimeout(late); resolve(answer.result); });
    child.stdin.write(`${JSON.stringify({ jsonrpc: "2.0", id: (id += 1), method, params })}\n`);
  });
  return { request, call: (name, args) => request("tools/call", { name, arguments: args }), stop: () => { child.stdin.end(); return closed; } };
}

const errorIn = ({ content }) => JSON.parse(content[0].text);

async function handshake(server) {
  const { serverInfo } = await server.request("initialize", { protocolVersion: "2025-11-25", capabilities: {}, clientInfo: { name: "test", version: "1" } });
  return serverInfo.version;
}

try {
  const file = await buildExtension(join(temp, "out"));
  assert.equal(basename(file), `ultimate-brain-${product.version}.mcpb`);
  const again = await buildExtension(join(temp, "again"));
  assert.ok(readFileSync(file).equals(readFileSync(again)), "two builds of one commit are the same file");

  const extension = unpacked(file, join(temp, "Claude Extensions", "ultimate brain"));
  const manifest = JSON.parse(readFileSync(join(extension, "manifest.json"), "utf8"));
  assert.equal(manifest.version, product.version);
  assert.deepEqual(manifest.compatibility, { platforms: ["darwin", "win32"] });
  assert.equal(manifest.tools_generated, undefined);
  assert.equal(manifest.user_config.brain.type, "directory");
  assert.equal(manifest.user_config.brain.required, true);
  assert.equal(manifest.user_config.brain.title, "Your brain folder");
  assert.deepEqual(readdirSync(extension).sort(), ["LICENSE", "dist", "manifest.json", "mcpb-resources", "node_modules", "package.json", "spec"]);

  const { desktopTexts, TOOLS_FOR_A_SPANISH_READER } = await import(pathToFileURL(join(extension, "dist", "text", "desktop.js")).href);
  assert.equal(manifest.description, desktopTexts.all.en.extension);
  assert.deepEqual(manifest.localization, { resources: "mcpb-resources/${locale}.json", default_locale: "en-US" });
  assert.deepEqual(readdirSync(join(extension, "mcpb-resources")).sort(), ["es-419.json", "es-ES.json"]);
  for (const locale of ["es-419", "es-ES"]) {
    const spanish = JSON.parse(readFileSync(join(extension, manifest.localization.resources.replace("${locale}", locale)), "utf8"));
    assert.deepEqual(spanish, {
      display_name: "Ultimate Brain",
      description: desktopTexts.all.es.extension,
      tools: manifest.tools.map(({ name }) => ({ name, description: TOOLS_FOR_A_SPANISH_READER[name] })),
    });
    assert.ok(spanish.tools.every(({ description }) => description.length > 0), locale);
  }

  mkdirSync(home);
  const drop = join(home, "drop");
  mkdirSync(drop);
  const cli = (...args) => execFileSync(process.execPath, [join(root, "bin", "brain.js"), ...args], { cwd: home, encoding: "utf8", env: { ...process.env, HOME: home, USERPROFILE: home } });
  cli("init", brain, "--no-git", "--json");
  writeFileSync(join(brain, "AGENTS.md"), `${readFileSync(join(brain, "AGENTS.md"), "utf8")}\nDrop folder: ${drop}\n`);

  const off = startedByTheApp(extension, brain);
  assert.equal(await handshake(off), product.version);
  const { tools } = await off.request("tools/list", {});
  assert.deepEqual(tools.map(({ name, description }) => ({ name, description })), manifest.tools);
  assert.deepEqual(tools.map(({ title }) => title), Object.values(desktopTexts.all.en.titles));
  const refused = await off.call("list_current_work", {});
  assert.equal(refused.isError, true);
  assert.equal(errorIn(refused).code, "SWITCH_OFF");
  assert.equal(await off.stop(), 0);

  const config = JSON.parse(readFileSync(join(brain, "brain.json"), "utf8"));
  config.settings = { ...config.settings, switches: { "claude-desktop": "on" }, language: "es" };
  writeFileSync(join(brain, "brain.json"), `${JSON.stringify(config, null, 2)}\n`);

  const on = startedByTheApp(extension, brain);
  await handshake(on);
  const inSpanish = (await on.request("tools/list", {})).tools;
  assert.deepEqual(inSpanish.map(({ title }) => title), Object.values(desktopTexts.all.es.titles));
  assert.deepEqual(inSpanish.map(({ description }) => description), manifest.tools.map(({ description }) => description));
  const work = await on.call("list_current_work", {});
  assert.notEqual(work.isError, true, JSON.stringify(work));
  const saved = await on.call("capture", { capture_key: "extension-check-1", title: "A thought", text: "The bakery could open on Mondays." });
  assert.notEqual(saved.isError, true, JSON.stringify(saved));
  assert.equal(readdirSync(join(drop, "claude-desktop")).length, 1);
  assert.equal(await on.stop(), 0);

  for (const [version, says] of [
    ["99.0.0", `This brain needs Ultimate Brain ${PINNED}; this Claude Desktop extension is 99.0.0. Say "upgrade my brain" in your agent session, or install the extension of version ${product.version}: ${PAGE}`],
    ["0.1.0", `This brain needs Ultimate Brain ${PINNED}; this Claude Desktop extension is 0.1.0. Install the extension of version ${product.version}: ${PAGE}`],
  ]) {
    const other = unpacked(file, join(temp, version));
    const packed = JSON.parse(readFileSync(join(other, "package.json"), "utf8"));
    writeFileSync(join(other, "package.json"), JSON.stringify({ ...packed, version }));
    const server = startedByTheApp(other, brain);
    await handshake(server);
    const answer = await server.call("list_current_work", {});
    assert.equal(answer.isError, true, version);
    assert.equal(errorIn(answer).code, "SKILLS_INCOMPATIBLE");
    assert.equal(errorIn(answer).message, says);
    assert.equal(await server.stop(), 0);
  }
  process.stdout.write("The Claude Desktop extension holds English and Spanish, installs, starts with no brain on PATH, answers, captures and refuses a version outside the range.\n");
} finally {
  rmSync(temp, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 });
}
