import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { appendFile, mkdir, readdir, readFile, rename, rm, stat, symlink, utimes, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { test, type TestContext } from "node:test";

import { runCli } from "../src/cli.ts";
import { GOVERNING_COMMANDS, WRITING_COMMANDS } from "../src/lib/command-lists.ts";
import { renameOntoClaim } from "../src/lib/inputs-move.ts";
import { setInstalledProductRootForTests } from "../src/lib/skills.ts";
import { fixtureCopy, testPackageRoot } from "./helpers.ts";

type Json = Record<string, any>;

interface World { dir: string; home: string; drop: string; env: NodeJS.ProcessEnv }

const keyOf = (text: string) => `file:sha256:${createHash("sha256").update(text).digest("hex")}`;
let minutes = 0;

async function cli(world: World, args: string[], input?: unknown): Promise<Json> {
  setInstalledProductRootForTests(await testPackageRoot());
  const extra: string[] = [];
  if (input !== undefined) {
    const file = join(world.home, "input.json");
    await writeFile(file, JSON.stringify(input));
    extra.push("--input", file);
  }
  const out: string[] = [];
  const write = (value: unknown) => out.push(String(value));
  minutes += 1;
  const time = new Date(Date.UTC(2026, 11, 10, 6, minutes)).toISOString();
  await runCli([...args, ...extra, "--brain", world.dir, "--now", time, "--json"], { io: { stdout: { write }, stderr: { write } }, env: world.env, homeDirectory: world.home, hostname: "this-host" });
  return JSON.parse(out.join(""));
}

async function ok(world: World, args: string[], input?: unknown): Promise<Json> {
  const reply = await cli(world, args, input);
  assert.equal(reply.ok, true, JSON.stringify(reply));
  return reply.data;
}

const move = (world: World, file: string, ...options: string[]) => ok(world, ["inputs", "move", file, ...options]);

async function newWorld(context: TestContext, options: { line?: boolean } = {}): Promise<World> {
  const dir = await fixtureCopy(context);
  const home = join(dir, "..", "home");
  const drop = join(home, "drop");
  await mkdir(join(drop, "meetings"), { recursive: true });
  if (options.line !== false) await appendFile(join(dir, "AGENTS.md"), "\nDrop folder: ~/drop\n");
  return { dir, home, drop, env: {} };
}

async function writeSource(world: World, text: string): Promise<string> {
  const data = await ok(world, ["note", "new"], { notes: [{ type: "source", title: "A document", file_date: "2026-12-10", frontmatter: { source_key: keyOf(text), kind: "document", file_name: "a.txt", converter: "markitdown 0.1.8" }, body: `It says ${text}.\n` }] });
  return data.created[0].id;
}

async function filesUnder(folder: string, prefix = ""): Promise<string[]> {
  const found: string[] = [];
  for (const entry of await readdir(folder, { withFileTypes: true })) {
    const name = `${prefix}${entry.name}`;
    if (entry.isDirectory()) found.push(...await filesUnder(join(folder, entry.name), `${name}/`));
    else found.push(entry.isFile() ? `${name}=${await readFile(join(folder, entry.name), "utf8")}` : `${name}@`);
  }
  return found.sort();
}

async function assertRefused(world: World, file: string, code: string, ...options: string[]): Promise<Json> {
  const before = await filesUnder(world.home).then((files) => files.filter((name) => !name.startsWith("input.json")));
  const reply = await cli(world, ["inputs", "move", file, ...options]);
  assert.equal(reply.ok, false, JSON.stringify(reply));
  assert.equal(reply.error.code, code, JSON.stringify(reply));
  assert.deepEqual((await filesUnder(world.home)).filter((name) => !name.startsWith("input.json")), before, `${file}: every file stays where it was`);
  return reply.error;
}

test("a file whose source stays on this computer leaves the queue like any other (eligibility.md §18)", async (context) => {
  const world = await newWorld(context);
  const id = await writeSource(world, "kept here");
  const path = (await readdir(join(world.dir, "sources"), { recursive: true })).find((name) => name.endsWith(`.md`) && name.includes("a-document"))!;
  const file = join(world.dir, "sources", path);
  const text = await readFile(file, "utf8");
  assert.ok(text.includes(`id: ${id}\n`));
  await writeFile(file, text.replace(`id: ${id}\n`, `id: ${id}\nreach: local\n`));
  await writeFile(join(world.drop, "plan.txt"), "kept here");
  assert.deepEqual(await move(world, "plan.txt"), { moved: true, to: "processed/plan.txt" });
});

test("a taken-in file moves to processed/ whole, by its name, its full path or ~, and the brain's files don't change", async (context) => {
  const world = await newWorld(context);
  for (const text of ["one", "two", "three"]) await writeSource(world, text);
  await writeFile(join(world.drop, "invoice.pdf"), "one");
  await writeFile(join(world.drop, "two words.pdf"), "two");
  await writeFile(join(world.drop, "other.pdf"), "three");
  const modified = new Date("2026-11-02T08:00:00Z");
  await utimes(join(world.drop, "invoice.pdf"), modified, modified);
  const brain = await filesUnder(world.dir);

  assert.deepEqual(await move(world, "invoice.pdf"), { moved: true, to: "processed/invoice.pdf" });
  assert.deepEqual(await move(world, join(world.drop, "two words.pdf")), { moved: true, to: "processed/two words.pdf" });
  assert.deepEqual(await move(world, "~/drop/other.pdf"), { moved: true, to: "processed/other.pdf" });
  assert.deepEqual(await filesUnder(world.drop), ["processed/invoice.pdf=one", "processed/other.pdf=three", "processed/two words.pdf=two"]);
  assert.equal((await stat(join(world.drop, "processed", "invoice.pdf"))).mtime.toISOString(), modified.toISOString());
  assert.deepEqual(await filesUnder(world.dir), brain);
});

test("two files of one name are both kept, also when only capitals or the way an accent is written differ", async (context) => {
  const world = await newWorld(context);
  const copies = [["invoice.pdf", "invoice.pdf"], ["invoice.pdf", "invoice-2.pdf"], ["INVOICE.PDF", "INVOICE-3.PDF"], ["café.txt", "café.txt"], ["café.txt", "café-2.txt"], ["README", "README"], ["README", "README-2"]] as const;
  for (const [index, [name, to]] of copies.entries()) {
    await writeSource(world, `copy ${index}`);
    await writeFile(join(world.drop, name), `copy ${index}`);
    assert.deepEqual(await move(world, name), { moved: true, to: `processed/${to}` });
  }
  const kept = await filesUnder(world.drop);
  assert.deepEqual(kept.map((file) => file.split("=")[1]).sort(), copies.map((_, index) => `copy ${index}`));
});

test("a second run on the same file changes nothing, and a name nobody has is an error", async (context) => {
  const world = await newWorld(context);
  await writeSource(world, "one");
  await writeFile(join(world.drop, "invoice.pdf"), "one");
  await move(world, "invoice.pdf");
  const after = await filesUnder(world.drop);
  for (const again of ["invoice.pdf", join(world.drop, "invoice.pdf"), "processed/invoice.pdf"]) assert.deepEqual(await move(world, again), { moved: false, to: "processed/invoice.pdf" });
  assert.deepEqual(await filesUnder(world.drop), after);
  await assertRefused(world, "invioce.pdf", "INPUT_UNREADABLE");
  await assertRefused(world, "processed/none.pdf", "INPUT_UNREADABLE");
});

test("only a file of the queue moves: not one outside, in another subfolder, a folder, or a link", async (context) => {
  const world = await newWorld(context);
  await writeSource(world, "one");
  const outside = join(world.home, "Documents");
  for (const folder of [outside, join(world.drop, "archive"), join(world.drop, "skipped"), join(world.drop, "folder"), join(world.home, "drop-2")]) {
    await mkdir(folder);
    await writeFile(join(folder, "plan.md"), "one");
  }
  await symlink(outside, join(world.drop, "linked"), "junction");
  for (const path of [join(outside, "plan.md"), "../Documents/plan.md", "~/Documents/plan.md", join(world.home, "drop-2", "plan.md"), "linked/plan.md", "linked", "archive/plan.md", "skipped/plan.md", "folder/plan.md", "nowhere/plan.md", ".", "..", world.drop, join(world.dir, "AGENTS.md")]) await assertRefused(world, path, "OUTSIDE_ROOT");
  await assertRefused(world, "folder", "INPUT_INVALID");
  if (await symlink(join(outside, "plan.md"), join(world.drop, "plan.md")).then(() => true, () => false)) await assertRefused(world, "plan.md", "OUTSIDE_ROOT");
});

test("a meetings/ or a processed/ that leads out, or a processed that is a file, stops the move", async (context) => {
  const world = await newWorld(context);
  await writeSource(world, "one");
  const outside = join(world.home, "Documents");
  await mkdir(outside);
  await writeFile(join(outside, "call.vtt"), "one");
  await writeFile(join(world.drop, "invoice.pdf"), "one");
  await symlink(outside, join(world.drop, "processed"), "junction");
  await assertRefused(world, "invoice.pdf", "OUTSIDE_ROOT");
  await assertRefused(world, "processed/call.vtt", "OUTSIDE_ROOT");
  await rm(join(world.drop, "processed"));
  await writeFile(join(world.drop, "processed"), "a file");
  await assertRefused(world, "invoice.pdf", "INPUT_INVALID");
  await rm(join(world.drop, "meetings"), { recursive: true });
  await symlink(outside, join(world.drop, "meetings"), "junction");
  await assertRefused(world, "meetings/call.vtt", "OUTSIDE_ROOT");
});

test("a drop folder reached through a link works, and one that isn't set or isn't there is refused", async (context) => {
  const world = await newWorld(context);
  await writeSource(world, "one");
  await writeFile(join(world.drop, "invoice.pdf"), "one");
  const real = join(world.home, "cloud");
  await rename(world.drop, real);
  await symlink(real, world.drop, "junction");
  assert.deepEqual(await move(world, join(world.drop, "invoice.pdf")), { moved: true, to: "processed/invoice.pdf" });
  assert.deepEqual(await filesUnder(real), ["processed/invoice.pdf=one"]);
  await rm(world.drop);
  await assertRefused(world, "invoice.pdf", "INPUT_UNREADABLE");
  await assertRefused(await newWorld(context, { line: false }), "invoice.pdf", "INPUT_UNREADABLE");
});

test("a file the brain hasn't taken in stays: a new one, or one replaced since the ingest", async (context) => {
  const world = await newWorld(context);
  await writeSource(world, "one");
  await writeFile(join(world.drop, "invoice.pdf"), "another invoice");
  const error = await assertRefused(world, "invoice.pdf", "INPUT_NOT_SETTLED");
  assert.match(error.details.id, /^inp-[0-9a-f]{12}$/);
  assert.equal(JSON.stringify(error).includes("another invoice"), false);
});

test("a listed file moves once its input is closed, never while it is open or set aside, also with its source written", async (context) => {
  const world = await newWorld(context);
  await writeFile(join(world.drop, "invoice.pdf"), "one");
  const { run, open } = await ok(world, ["inputs", "list", "--only", "drop-folder"]);
  const close = (...outcome: string[]) => ok(world, ["inputs", "close", open[0].id, "--run", run, ...outcome]);
  await writeSource(world, "one");
  await assertRefused(world, "invoice.pdf", "INPUT_NOT_SETTLED");
  await close("--deferred", "failed");
  await assertRefused(world, "invoice.pdf", "INPUT_NOT_SETTLED");
  await close("--taken", "--no-notes");
  const ledger = await readFile(join(world.dir, "_runs", "inputs.json"), "utf8");
  assert.deepEqual(await move(world, "invoice.pdf"), { moved: true, to: "processed/invoice.pdf" });
  assert.equal(await readFile(join(world.dir, "_runs", "inputs.json"), "utf8"), ledger);
});

test("a file taken in whose source is gone stays, and one that says the same as a source moves once closed as a duplicate", async (context) => {
  const world = await newWorld(context);
  const known = await writeSource(world, "known");
  await writeFile(join(world.drop, "same words.pdf"), "other bytes");
  await writeFile(join(world.drop, "lost.pdf"), "lost");
  const { run, open } = await ok(world, ["inputs", "list", "--only", "drop-folder"]);
  const idOf = (name: string) => open.find((input: Json) => input.files[0].path === name).id;
  await ok(world, ["inputs", "close", idOf("same words.pdf"), "--run", run, "--duplicate", known]);
  assert.equal((await move(world, "same words.pdf")).moved, true);
  const brain = new Set(await readdir(join(world.dir, "sources", "files")).catch(() => []));
  await writeSource(world, "lost");
  await ok(world, ["inputs", "close", idOf("lost.pdf"), "--run", run, "--taken", "--no-notes"]);
  for (const name of await readdir(join(world.dir, "sources", "files"))) if (!brain.has(name)) await rm(join(world.dir, "sources", "files", name));
  await assertRefused(world, "lost.pdf", "INPUT_NOT_SETTLED");
});

test("a scheduled job moves what the listing found already known and a meeting file made a row, and nothing else", async (context) => {
  const world = await newWorld(context);
  await writeSource(world, "known");
  await writeFile(join(world.drop, "known.pdf"), "known");
  await writeFile(join(world.drop, "unread.pdf"), "unread");
  await writeFile(join(world.drop, "meetings", "call.vtt"), "WEBVTT");
  world.env = { UB_RUN_JOB: "catch-up" };
  await ok(world, ["inputs", "list", "--unattended"]);
  assert.equal((await move(world, "known.pdf")).moved, true);
  await assertRefused(world, "unread.pdf", "INPUT_NOT_SETTLED");
  await assertRefused(world, "meetings/call.vtt", "INPUT_NOT_SETTLED");
  await ok(world, ["log", "meeting-file", "-", "page=c5000000-0000-4000-8000-000000000001", `hash=${keyOf("WEBVTT").slice("file:".length)}`]);
  assert.deepEqual(await move(world, "meetings/call.vtt"), { moved: true, to: "processed/call.vtt" });
  assert.deepEqual(await filesUnder(world.drop), ["processed/call.vtt=WEBVTT", "processed/known.pdf=known", "unread.pdf=unread"]);
  assert.ok(WRITING_COMMANDS.includes("inputs move") && !GOVERNING_COMMANDS.includes("inputs move"));
});

test("two moves at the same moment keep both files, and a move the system refuses leaves the file and no empty one", async (context) => {
  const world = await newWorld(context);
  for (const text of ["one", "two"]) await writeSource(world, text);
  await writeFile(join(world.drop, "call.txt"), "one");
  await writeFile(join(world.drop, "meetings", "call.txt"), "two");
  const moved = await Promise.all([move(world, "call.txt"), move(world, "meetings/call.txt")]);
  assert.deepEqual(moved.map((reply) => reply.to).sort(), ["processed/call-2.txt", "processed/call.txt"]);
  assert.deepEqual((await filesUnder(world.drop)).map((file) => file.split("=")[1]).sort(), ["one", "two"]);

  const [from, claimed] = [join(world.drop, "held.pdf"), join(world.drop, "processed", "held.pdf")];
  await writeFile(from, "held");
  await writeFile(claimed, "");
  await assert.rejects(renameOntoClaim(from, claimed, async () => { throw Object.assign(new Error("held"), { code: "EXDEV" }); }));
  assert.equal(await readFile(from, "utf8"), "held");
  assert.equal((await readdir(join(world.drop, "processed"))).includes("held.pdf"), false);
});

test("a file the brain has from an unnamed Inbox row moves, listed or not, and one such a row only names stays", async (context) => {
  const world = await newWorld(context);
  const unnamed = (number: number, fileName?: string) => ({ type: "source", id: `src-0000000${number}`, title: "Untitled", file_date: "2026-12-10", frontmatter: { source_key: `notion:c5000000-0000-4000-8000-00000000000${number}`, kind: "capture", ...(fileName === undefined ? {} : { file_name: fileName }) }, body: "Untitled\n" });
  const attached = (number: number, text: string) => ({ type: "source", title: "A scan", file_date: "2026-12-10", frontmatter: { source_key: keyOf(text), kind: "document", file_name: "scan.pdf", converter: "markitdown 0.1.8", attached_to: `src-0000000${number}` }, body: `It says ${text}.\n` });
  const written = await ok(world, ["note", "new"], { notes: [unnamed(1), attached(1, "first"), unnamed(2), attached(2, "second"), unnamed(3, "broken.pdf")] });
  assert.equal(written.created.length, 5, JSON.stringify(written));
  await writeFile(join(world.drop, "first.pdf"), "first");
  assert.equal((await move(world, "first.pdf")).moved, true);
  await writeFile(join(world.drop, "second.pdf"), "second");
  await writeFile(join(world.drop, "broken.pdf"), "broken");
  await assertRefused(world, "broken.pdf", "INPUT_NOT_SETTLED");
  const { closed } = await ok(world, ["inputs", "list", "--only", "drop-folder"]);
  assert.deepEqual(closed.map((input: Json) => [input.outcome, input.files[0].path]), [["duplicate", "second.pdf"]]);
  assert.equal((await move(world, "second.pdf")).moved, true);
  await assertRefused(world, "broken.pdf", "INPUT_NOT_SETTLED");
});

const CAPTURE = "capture-0123456789abcdef.md";

async function newCapture(context: TestContext, text: string): Promise<World> {
  const world = await newWorld(context);
  await mkdir(join(world.drop, "claude-desktop"));
  await writeFile(join(world.drop, "claude-desktop", CAPTURE), text);
  return world;
}

test("a capture from Claude Desktop is closed by the same command, taken in or skipped, and keeps its name", async (context) => {
  const taken = await newCapture(context, "launch moved");
  const file = `claude-desktop/${CAPTURE}`;
  await assertRefused(taken, file, "INPUT_NOT_SETTLED");
  const { run, open } = await ok(taken, ["inputs", "list", "--file", join(taken.drop, "claude-desktop", CAPTURE)]);
  await writeSource(taken, "launch moved");
  await ok(taken, ["inputs", "close", open[0].id, "--run", run, "--taken", "--no-notes"]);
  assert.deepEqual(await move(taken, file), { moved: true, to: `processed/${CAPTURE}` });
  assert.deepEqual(await move(taken, file), { moved: false, to: `processed/${CAPTURE}` });
  assert.deepEqual(await filesUnder(taken.drop), [`processed/${CAPTURE}=launch moved`]);

  const skipped = await newCapture(context, "never mind");
  assert.deepEqual(await move(skipped, file, "--skipped"), { moved: true, to: `skipped/${CAPTURE}` });
  assert.deepEqual(await move(skipped, file, "--skipped"), { moved: false, to: `skipped/${CAPTURE}` });
  assert.deepEqual(await filesUnder(skipped.drop), [`skipped/${CAPTURE}=never mind`]);
});

test("a capture never takes another name: a taken one leaves it waiting, and only what a stopped move left is let through", async (context) => {
  const world = await newCapture(context, "launch moved");
  const file = `claude-desktop/${CAPTURE}`;
  const place = join(world.drop, "skipped", CAPTURE);
  await mkdir(join(world.drop, "skipped"));
  await writeFile(place, "an earlier one");
  await assertRefused(world, file, "DESTINATION_TAKEN", "--skipped");
  await writeFile(place, "");
  await assertRefused(world, file, "DESTINATION_TAKEN", "--skipped");
  const before = new Date(Date.now() - 120_000);
  await utimes(place, before, before);
  assert.deepEqual(await move(world, file, "--skipped"), { moved: true, to: `skipped/${CAPTURE}` });
  assert.deepEqual(await filesUnder(world.drop), [`skipped/${CAPTURE}=launch moved`]);
});

test("two commands on one capture at the same moment never lose it", async (context) => {
  const world = await newCapture(context, "launch moved");
  await Promise.all([1, 2, 3].map(() => cli(world, ["inputs", "move", `claude-desktop/${CAPTURE}`, "--skipped"])));
  assert.deepEqual(await filesUnder(world.drop), [`skipped/${CAPTURE}=launch moved`]);
});

test("--skipped moves a file nobody took in, both of one name kept, with the same refusals", async (context) => {
  const world = await newWorld(context);
  for (const to of ["photos.zip", "photos-2.zip"]) {
    await writeFile(join(world.drop, "photos.zip"), to);
    assert.deepEqual(await move(world, "photos.zip", "--skipped"), { moved: true, to: `skipped/${to}` });
  }
  await mkdir(join(world.drop, "processed"));
  await writeFile(join(world.drop, "processed", "done.pdf"), "done");
  await assertRefused(world, "processed/done.pdf", "OUTSIDE_ROOT", "--skipped");
  await assertRefused(world, join(world.dir, "AGENTS.md"), "OUTSIDE_ROOT", "--skipped");
  await assertRefused(world, "meetings", "INPUT_INVALID", "--skipped");
});

test("a scheduled job moves no capture and skips no file, also one the brain has", async (context) => {
  const world = await newCapture(context, "known");
  await writeSource(world, "known");
  await writeFile(join(world.drop, "invoice.pdf"), "known");
  world.env = { UB_RUN_JOB: "catch-up" };
  const error = await assertRefused(world, `claude-desktop/${CAPTURE}`, "NOT_IN_A_JOB");
  assert.deepEqual(error.details, { command: "inputs move", job: "catch-up" });
  await assertRefused(world, `claude-desktop/${CAPTURE}`, "NOT_IN_A_JOB", "--skipped");
  await assertRefused(world, "invoice.pdf", "NOT_IN_A_JOB", "--skipped");
  assert.equal((await move(world, "invoice.pdf")).moved, true);
});

test("brain inputs move takes one file", async (context) => {
  const world = await newWorld(context);
  for (const args of [[], [""], ["a.pdf", "b.pdf"]]) assert.equal((await cli(world, ["inputs", "move", ...args])).error.code, "USAGE");
});
