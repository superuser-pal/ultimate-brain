import assert from "node:assert/strict";
import { link, mkdir, readdir, readFile, rename, rm, symlink, utimes, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { test } from "node:test";

import { saveCapture, type FileSystem } from "../src/lib/captures.ts";
import { parseFrontmatter } from "../src/lib/frontmatter.ts";
import { EXCLUDED_WORD, MEMORY, put } from "./answers-world.ts";
import { brain } from "./helpers.ts";
import { ask, desktopWorld, refused, startServer, type DesktopWorld } from "./mcp-world.ts";

const THOUGHT = { title: "Launch moved to 14 January", text: "Acme agreed to move the launch to 14 January, if legal signs by the 8th.", capture_key: "7f3c2a9e-launch-date" };

const waiting = ({ drop }: DesktopWorld) => readdir(join(drop, "claude-desktop")).catch(() => [] as string[]);
const failing = (code: string) => async (): Promise<never> => { throw Object.assign(new Error(code), { code }); };
const asCapture = ({ title, text, capture_key: key }: typeof THOUGHT) => ({ key, title, text });

test("a capture is one Markdown file in the drop folder's claude-desktop/, as the contract writes it (§5.54.6)", async (context) => {
  const world = await desktopWorld(context);
  const reply = await ask(world.dir, "capture", THOUGHT);
  assert.deepEqual([reply.saved, reply.already_saved, reply.waits_for, reply.same_words_waiting], [true, false, "your next session in the brain", undefined]);
  const [name, ...others] = await waiting(world);
  assert.deepEqual(others, []);
  assert.match(name!, /^capture-[0-9a-f]{16}\.md$/);
  const source = await readFile(join(world.drop, "claude-desktop", name!), "utf8");
  assert.equal(source.replace(/^captured: .*$/m, "captured: 2026-12-15T10:22:00Z"), "---\ncaptured_by: claude-desktop\ncaptured: 2026-12-15T10:22:00Z\ncapture_key: 7f3c2a9e-launch-date\ntitle: Launch moved to 14 January\n---\nAcme agreed to move the launch to 14 January, if legal signs by the 8th.\n");
});

test("a title and a text of any words come back as they were given", async (context) => {
  const world = await desktopWorld(context);
  for (const [index, title] of ["true", "a: b # c", "- [x] \"quoted\" 'it'", "---", "12345678", "ñandú 海 🐘"].entries()) {
    await ask(world.dir, "capture", { title, text: `---\nfront: matter\n---\nline ${index}\r\nend`, capture_key: `any-words-${index}` });
  }
  const files = await Promise.all((await waiting(world)).map((name) => readFile(join(world.drop, "claude-desktop", name), "utf8")));
  const read = files.map((source) => parseFrontmatter(source)).sort((a, b) => String(a.attributes.capture_key).localeCompare(String(b.attributes.capture_key)));
  assert.deepEqual(read.map(({ attributes }) => attributes.title), ["true", "a: b # c", "- [x] \"quoted\" 'it'", "---", "12345678", "ñandú 海 🐘"]);
  assert.deepEqual(read.map(({ body }) => body), read.map((_, index) => `---\nfront: matter\n---\nline ${index}\nend\n`));
});

test("a lost reply and a reconnect: the server is killed after it saved, and the same call again leaves one capture (CC-563)", async (context) => {
  const world = await desktopWorld(context);
  const first = startServer(context, world.dir, world.home);
  first.send({ jsonrpc: "2.0", id: 1, method: "tools/call", params: { name: "capture", arguments: THOUGHT } });
  while (!(await waiting(world)).some((name) => name.startsWith("capture-"))) await new Promise((resolve) => setTimeout(resolve, 5));
  first.kill();
  const second = startServer(context, world.dir, world.home);
  const again = (await second.call("capture", THOUGHT)).structuredContent;
  assert.deepEqual([again.saved, again.already_saved], [true, true]);
  const visible = await waiting(world);
  assert.equal(visible.length, 1, visible.join());
  assert.equal((await brain(["status", "--brain", world.dir, "--json"], world.home)).json.data.captures.waiting, 1);
});

test("a write stopped halfway leaves no file under the name, and the next call of the same key saves it and clears what was left", async (context) => {
  const world = await desktopWorld(context);
  const files: FileSystem = { link: failing("EIO"), rename };
  await assert.rejects(saveCapture(world.dir, asCapture(THOUGHT), new Date(), world.home, files), { code: "CAPTURE_NOT_SAVED" });
  assert.deepEqual(await waiting(world), []);
  await ask(world.dir, "capture", THOUGHT);
  const [name] = await waiting(world);
  await rm(join(world.drop, "claude-desktop", name!));
  await writeFile(join(world.drop, "claude-desktop", `.${name}.99.abc.tmp`), "---\ncaptured_by: claude-");
  assert.equal((await brain(["status", "--brain", world.dir, "--json"], world.home)).json.data.captures.waiting, 0, "a hidden leftover isn't a capture");
  assert.equal((await ask(world.dir, "capture", THOUGHT)).already_saved, false);
  assert.deepEqual(await waiting(world), [name]);
});

test("a server stopped between saving and clearing leaves a hidden file, which the same call again removes though the capture is already saved", async (context) => {
  const world = await desktopWorld(context);
  await ask(world.dir, "capture", THOUGHT);
  const [name] = await waiting(world);
  await writeFile(join(world.drop, "claude-desktop", `.${name}.99.abc.tmp`), "left behind");
  assert.equal((await ask(world.dir, "capture", THOUGHT)).already_saved, true);
  assert.deepEqual(await waiting(world), [name]);
});

test("two calls of one key at once leave one capture, and both say it is saved", async (context) => {
  const world = await desktopWorld(context);
  const clients = [startServer(context, world.dir, world.home), startServer(context, world.dir, world.home)];
  const replies = await Promise.all([0, 1, 2, 3, 4, 5].map((index) => ask(world.dir, "capture", THOUGHT).then((reply) => ({ reply, index }))).concat(clients.map((client, index) => client.call("capture", THOUGHT).then(({ structuredContent }) => ({ reply: structuredContent, index })))));
  assert.ok(replies.every(({ reply }) => reply.saved === true), JSON.stringify(replies));
  assert.equal(replies.filter(({ reply }) => reply.already_saved === false).length, 1);
  assert.equal((await waiting(world)).length, 1);
});

test("the key says which capture it is: other words under it are refused, and nothing is replaced", async (context) => {
  const world = await desktopWorld(context);
  await ask(world.dir, "capture", THOUGHT);
  const path = join(world.drop, "claude-desktop", (await waiting(world))[0]!);
  const before = await readFile(path, "utf8");
  for (const changed of [{ title: "Another title" }, { text: "Other words." }]) {
    const refusal = await refused(world.dir, "capture", { ...THOUGHT, ...changed });
    assert.equal(refusal.code, "CAPTURE_KEY_USED");
    assert.match(refusal.try, /new capture_key/);
  }
  assert.equal(await readFile(path, "utf8"), before);
});

test("the same words under another key are another capture, and the reply says the same words wait (CC-563)", async (context) => {
  const world = await desktopWorld(context);
  await ask(world.dir, "capture", THOUGHT);
  const second = await ask(world.dir, "capture", { ...THOUGHT, capture_key: "another-key-1" });
  assert.deepEqual([second.already_saved, second.same_words_waiting], [false, true]);
  assert.equal((await waiting(world)).length, 2);
});

test("a key is still used after the session moved its file to processed/ or skipped/", async (context) => {
  const world = await desktopWorld(context);
  for (const place of ["processed", "skipped"]) {
    const args = { ...THOUGHT, capture_key: `moved-to-${place}` };
    await ask(world.dir, "capture", args);
    const [name] = await waiting(world);
    await mkdir(join(world.drop, place));
    await rename(join(world.drop, "claude-desktop", name!), join(world.drop, place, name!));
    const again = await ask(world.dir, "capture", args);
    assert.deepEqual([again.already_saved, again.waits_for], [true, undefined]);
    assert.deepEqual(await waiting(world), []);
  }
});

test("where the file system has no hard links, one writer at a time has the name, and an abandoned claim is cleared", async (context) => {
  const world = await desktopWorld(context);
  const files: FileSystem = { link: failing("ENOTSUP"), rename };
  const save = (capture = THOUGHT) => saveCapture(world.dir, asCapture(capture), new Date(), world.home, files);
  assert.equal((await save()).alreadySaved, false);
  assert.equal((await save()).alreadySaved, true);
  await assert.rejects(save({ ...THOUGHT, text: "Other words." }), { code: "CAPTURE_KEY_USED" });
  const [name] = await waiting(world);
  const claim = join(world.drop, "claude-desktop", `.${name}.claim`);
  await rm(join(world.drop, "claude-desktop", name!));
  await writeFile(claim, "");
  await assert.rejects(save(), { code: "CAPTURE_NOT_SAVED" });
  await utimes(claim, new Date(0), new Date(0));
  assert.equal((await save()).alreadySaved, false);
  assert.deepEqual(await waiting(world), [name]);
});

test("a file that takes the name in the last moment is never replaced, with hard links or without", async (context) => {
  const world = await desktopWorld(context);
  for (const [index, noLinks] of [false, true].entries()) {
    const args = { ...THOUGHT, capture_key: `last-moment-${index}` };
    const target = { path: "" };
    const files: FileSystem = {
      link: async (from, to) => { target.path = String(to); await writeFile(target.path, "---\ntitle: Someone else's\n---\nTheirs.\n"); return noLinks ? failing("ENOTSUP")() : link(from, to); },
      rename,
    };
    await assert.rejects(saveCapture(world.dir, asCapture(args), new Date(), world.home, files), { code: "CAPTURE_KEY_USED" });
    assert.match(await readFile(target.path, "utf8"), /Theirs/);
  }
});

test("with no drop folder, a missing one or one inside the brain, nothing is saved and it says what to do", async (context) => {
  const world = await desktopWorld(context);
  const agents = join(world.dir, "AGENTS.md");
  const kept = await readFile(agents, "utf8");
  const inside = join(world.dir, "inbox");
  await mkdir(inside);
  for (const line of ["", `Drop folder: ${join(world.home, "nowhere")}`, `Drop folder: ${inside}`]) {
    await writeFile(agents, kept.replace(/^Drop folder: .*$/m, line));
    const refusal = await refused(world.dir, "capture", THOUGHT);
    assert.equal(refusal.code, "DROP_FOLDER_NOT_SET", line);
    assert.equal(refusal.try, "Say \"set my drop folder\" in a brain session. Nothing was saved.");
  }
  assert.deepEqual(await readdir(inside), []);
});

test("a claude-desktop/ that leads out of the drop folder is never written through", async (context) => {
  const world = await desktopWorld(context);
  const linked = await symlink(world.dir, join(world.drop, "claude-desktop"), "junction").then(() => true, () => false);
  if (!linked) return context.skip("this computer can't make the link");
  const before = await readdir(world.dir);
  assert.equal((await refused(world.dir, "capture", THOUGHT)).code, "CAPTURE_NOT_SAVED");
  assert.deepEqual(await readdir(world.dir), before);
});

test("near: at most three notes the rule lets an app see, no memory, none the scan stops, and an empty list when there is none (0140 §1)", async (context) => {
  const world = await desktopWorld(context);
  const about = await ask(world.dir, "capture", { title: "Supabase auth", text: "Acme, the database, the migration, the vendor and the walrus.", capture_key: "near-check-1" });
  assert.ok(about.near.length > 0 && about.near.length <= 3, JSON.stringify(about.near));
  for (const note of about.near) {
    assert.deepEqual(Object.keys(note), ["note_id", "title"]);
    assert.doesNotMatch(note.note_id, /^mem-/);
  }
  const words = "Ask before a database migration";
  const first = (await ask(world.dir, "search_brain", { question: words })).notes[0];
  assert.deepEqual([first.note_id, first.kind], [MEMORY.general, "memory"], "the search puts the memory first");
  const besideMemory = await ask(world.dir, "capture", { title: words, text: words, capture_key: "near-check-3" });
  assert.ok(besideMemory.near.every((note: { note_id: string }) => !note.note_id.startsWith("mem-")), JSON.stringify(besideMemory.near));
  for (const [id, line] of [["dec-near0001", "Write to someone@example.invalid about the narwhal."], ["dec-near0002", "The narwhal stays."]] as const) {
    await put(world.dir, `knowledge/decisions/${id}.md`, { id, type: "decision", title: "The narwhal plan", summary: line, lifecycle: "reviewed", assessment: "accepted", date: "2026-12-01", created: "2026-12-01", updated: "2026-12-01" }, `## Decision\n${line}\n`);
  }
  const besideEmail = await ask(world.dir, "capture", { title: "Narwhal", text: "The narwhal.", capture_key: "near-check-4" });
  assert.deepEqual(besideEmail.near, [{ note_id: "dec-near0002", title: "The narwhal plan" }]);
  const excluded = await ask(world.dir, "capture", { title: EXCLUDED_WORD, text: EXCLUDED_WORD, capture_key: "near-check-2" });
  assert.deepEqual(excluded.near, []);
});

test("brain status counts what waits and says how to see it; a folder it can't read is a warning, never 0", async (context) => {
  const world = await desktopWorld(context);
  const status = async () => (await brain(["status", "--brain", world.dir, "--json"], world.home)).json;
  const warningOf = (json: any) => json.data.attention.warnings.find(({ key }: { key: string }) => key === "captures-waiting");
  assert.deepEqual((await status()).data.captures, { waiting: 0 });
  await ask(world.dir, "capture", THOUGHT);
  const one = await status();
  assert.deepEqual(one.data.captures, { waiting: 1 });
  assert.equal(warningOf(one).message, "1 capture from Claude Desktop waits for you: say \"show my captures\".");
  await ask(world.dir, "capture", { ...THOUGHT, capture_key: "another-key-1" });
  const two = await status();
  assert.equal(warningOf(two).message, "2 captures from Claude Desktop wait for you: say \"show my captures\".");
  assert.equal(warningOf(two).acknowledgeable, true);
  assert.notEqual(warningOf(two).fingerprint, warningOf(one).fingerprint);
  assert.doesNotMatch(JSON.stringify(two.data), /Launch moved/);
  await rm(join(world.drop, "claude-desktop"), { recursive: true });
  await writeFile(join(world.drop, "claude-desktop"), "not a folder");
  const unreadable = await status();
  assert.deepEqual(unreadable.data.captures, { waiting: null });
  assert.ok(unreadable.warnings.some(({ code }: { code: string }) => code === "CAPTURES_UNREADABLE"));
});

test("a run's inputs are the drop folder's own files: a capture is never listed as one (§5.50.2)", async (context) => {
  const world = await desktopWorld(context);
  await ask(world.dir, "capture", THOUGHT);
  for (const folder of ["processed", "skipped", "meetings", "other"]) {
    await mkdir(join(world.drop, folder));
    await writeFile(join(world.drop, folder, "inside.md"), "Inside.\n");
  }
  await writeFile(join(world.drop, "on-top.md"), "On top.\n");
  const listed = await brain(["inputs", "list", "--only", "drop-folder", "--brain", world.dir, "--json"], world.home);
  assert.equal(listed.code, 0, listed.stdout);
  assert.match(listed.stdout, /on-top\.md/);
  assert.doesNotMatch(listed.stdout, /capture-|claude-desktop|inside\.md/);
});
