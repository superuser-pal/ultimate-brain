import assert from "node:assert/strict";
import { mkdir, mkdtemp, readFile, realpath, rm, symlink, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test, type TestContext } from "node:test";

import { runCli } from "../src/cli.ts";
import { fitLine, LINE_CHARS } from "../src/commands/status-line.ts";
import type { InputSource } from "../src/lib/command.ts";
import { setInstalledProductRootForTests } from "../src/lib/skills.ts";
import { fixtureCopy, testPackageRoot } from "./helpers.ts";

const NOW = "2026-11-21T10:00:00Z";

async function world(context: TestContext) {
  const dir = await realpath(await fixtureCopy(context));
  const home = await realpath(await mkdtemp(join(tmpdir(), "status-line-home-")));
  context.after(() => rm(home, { recursive: true, force: true, maxRetries: 10, retryDelay: 50 }));
  return { dir, home };
}

async function cli(home: string, args: string[], options: { stdin?: InputSource; json?: boolean } = {}) {
  setInstalledProductRootForTests(await testPackageRoot());
  const out: string[] = [];
  const code = await runCli([...args, "--now", NOW, ...(options.json === false ? [] : ["--json"])], {
    io: { stdout: { write: (value) => out.push(String(value)) }, stderr: { write: () => undefined } },
    env: { PATH: "" }, homeDirectory: home, hostname: "this-host",
    stdin: options.stdin ?? { isTTY: true, read: async () => "" },
  });
  const text = out.join("");
  return { code, text, json: options.json === false ? null : JSON.parse(text) };
}

const show = async (dir: string, value: "on" | "off") => {
  const config = JSON.parse(await readFile(join(dir, "brain.json"), "utf8"));
  config.settings = { ...(config.settings ?? {}), status_line: { show: value } };
  await writeFile(join(dir, "brain.json"), `${JSON.stringify(config, null, 2)}\n`);
};

test("fitLine keeps the items in their order within 60 characters and counts what it leaves out", () => {
  assert.deepEqual(fitLine([]), { line: null, items: [], left_out: 0 });
  assert.equal(fitLine(["catch-up missed"]).line, "Brain: catch-up missed");
  const cut = fitLine(["not on its branch", "weekly missed", "3 decisions waiting", "week: 4 to tick"]);
  assert.equal("Brain: not on its branch · weekly missed · 3 decisions waiting · +1".length > LINE_CHARS, true);
  assert.deepEqual([cut.line, cut.left_out], ["Brain: not on its branch · weekly missed · +2", 2]);
  assert.deepEqual(fitLine(["weekly missed", "3 decisions waiting", "week: 4 to tick"]).line, "Brain: weekly missed · 3 decisions waiting · week: 4 to tick");
  const many = fitLine(["recovery needed", "not on its branch", "restricted notes unreadable", "skills broken", "can't sign in"]);
  assert.ok(many.line!.length <= LINE_CHARS, many.line!);
  assert.match(many.line!, /^Brain: recovery needed · not on its branch · \+3$/);
  assert.equal(many.left_out, 3);
});

test("status-line prints nothing while it is off, and the waiting items, trust first, once it is on", async (context) => {
  const { dir, home } = await world(context);
  const off = await cli(home, ["status-line", "--brain", dir], { json: false });
  assert.deepEqual([off.code, off.text], [0, ""]);
  await mkdir(join(dir, "_journal"), { recursive: true });
  await writeFile(join(dir, "_journal", "write-1.json"), "{}\n");
  assert.equal((await cli(home, ["status-line", "--brain", dir], { json: false })).text, "", "still nothing while off");

  await show(dir, "on");
  const started = performance.now();
  const on = await cli(home, ["status-line", "--brain", dir]);
  const took = performance.now() - started;
  assert.equal(on.code, 0);
  assert.equal(on.json.data.items[0], "recovery needed");
  assert.match(on.json.data.line, /^Brain: recovery needed/);
  assert.ok(on.json.data.line.length <= LINE_CHARS);
  assert.ok(took < 1000, `took ${took} ms`);
  const human = await cli(home, ["status-line", "--brain", dir], { json: false });
  assert.equal(human.text, `${on.json.data.line}\n`);
});

test("status-line finds the brain from the session JSON on standard input, and prints nothing without a brain", async (context) => {
  const { dir, home } = await world(context);
  await show(dir, "on");
  await mkdir(join(dir, "_journal"), { recursive: true });
  await writeFile(join(dir, "_journal", "write-1.json"), "{}\n");
  const session = JSON.stringify({ cwd: join(home, "elsewhere"), workspace: { project_dir: dir, current_dir: join(dir, "knowledge") } });
  let asked: [number, number] | null = null;
  const stdin: InputSource = { isTTY: false, read: async (limit, ms) => { asked = [limit, ms]; return session; } };
  const found = await cli(home, ["status-line"], { stdin });
  assert.match(found.json.data.line ?? "", /^Brain: recovery needed/);
  assert.deepEqual(asked, [64 * 1024, 200]);

  const nothing = await cli(home, ["status-line"], { stdin: { isTTY: false, read: async () => "not json" }, json: false });
  assert.deepEqual([nothing.code, nothing.text], [0, ""]);
});

test("status-line on and off write the brain's own Claude Code setting and put back what was there", async (context) => {
  const { dir, home } = await world(context);
  const settings = join(dir, ".claude", "settings.json");
  const before = JSON.parse(await readFile(settings, "utf8").catch(() => "{}"));
  const earlier = { type: "command", command: "my-line" };
  await writeFile(settings, `${JSON.stringify({ ...before, statusLine: earlier }, null, 2)}\n`);

  const usage = await cli(home, ["status-line", "on", "--brain", dir]);
  assert.equal(usage.json.error.code, "USAGE");

  const on = await cli(home, ["status-line", "on", "--agent", "claude", "--brain", dir]);
  assert.equal(on.code, 0, JSON.stringify(on.json));
  assert.deepEqual(on.json.data, { show: "on", agent: "claude", settings_written: true, replaced: earlier });
  const written = JSON.parse(await readFile(settings, "utf8"));
  assert.deepEqual(written.statusLine, { type: "command", command: "brain status-line" });
  for (const key of Object.keys(before)) assert.deepEqual(written[key], before[key], `keeps ${key}`);
  assert.deepEqual(JSON.parse(await readFile(join(dir, "brain.json"), "utf8")).settings.status_line, { show: "on", replaced: earlier });

  const again = await cli(home, ["status-line", "on", "--agent", "claude", "--brain", dir]);
  assert.equal(again.json.data.settings_written, false);
  assert.deepEqual(JSON.parse(await readFile(join(dir, "brain.json"), "utf8")).settings.status_line, { show: "on", replaced: earlier });

  const off = await cli(home, ["status-line", "off", "--brain", dir]);
  assert.deepEqual(off.json.data, { show: "off", settings_written: true });
  assert.deepEqual(JSON.parse(await readFile(settings, "utf8")).statusLine, earlier);
  assert.deepEqual(JSON.parse(await readFile(join(dir, "brain.json"), "utf8")).settings.status_line, { show: "off" });

  const codex = await cli(home, ["status-line", "on", "--agent", "codex", "--brain", dir]);
  assert.deepEqual(codex.json.data, { show: "on", agent: "codex", settings_written: false, replaced: null });
  assert.deepEqual(JSON.parse(await readFile(settings, "utf8")).statusLine, earlier, "Codex writes no agent setting");
});

test("status-line off leaves a status line the user changed, with a warning, and removes ours when nothing was there", async (context) => {
  const { dir, home } = await world(context);
  const settings = join(dir, ".claude", "settings.json");
  await mkdir(join(dir, ".claude"), { recursive: true });
  await writeFile(settings, "{}\n");
  await cli(home, ["status-line", "on", "--agent", "claude", "--brain", dir]);
  const off = await cli(home, ["status-line", "off", "--brain", dir]);
  assert.equal("statusLine" in JSON.parse(await readFile(settings, "utf8")), false);
  assert.deepEqual(off.json.warnings, []);

  await cli(home, ["status-line", "on", "--agent", "claude", "--brain", dir]);
  const theirs = { type: "command", command: "their-line" };
  await writeFile(settings, `${JSON.stringify({ statusLine: theirs }, null, 2)}\n`);
  const changed = await cli(home, ["status-line", "off", "--brain", dir]);
  assert.equal(changed.json.warnings[0].code, "STATUS_LINE_CHANGED");
  assert.deepEqual(JSON.parse(await readFile(settings, "utf8")).statusLine, theirs);
});

test("status-line on refuses a settings file that isn't a JSON object or is a link, and writes nothing", async (context) => {
  const { dir, home } = await world(context);
  const settings = join(dir, ".claude", "settings.json");
  await mkdir(join(dir, ".claude"), { recursive: true });
  await writeFile(settings, "[1]\n");
  const config = await readFile(join(dir, "brain.json"), "utf8");
  const invalid = await cli(home, ["status-line", "on", "--agent", "claude", "--brain", dir]);
  assert.equal(invalid.json.error.code, "INPUT_INVALID");
  assert.equal(await readFile(settings, "utf8"), "[1]\n");
  assert.equal(await readFile(join(dir, "brain.json"), "utf8"), config);

  await rm(settings);
  const target = join(home, "elsewhere.json");
  await writeFile(target, "{}\n");
  try {
    await symlink(target, settings);
  } catch {
    return;
  }
  const linked = await cli(home, ["status-line", "on", "--agent", "claude", "--brain", dir]);
  assert.equal(linked.json.error.code, "OUTSIDE_ROOT");
  assert.equal(await readFile(target, "utf8"), "{}\n");
});
