import assert from "node:assert/strict";
import fs from "node:fs";
import fsPromises, { mkdir, mkdtemp, readFile, realpath, rm, writeFile } from "node:fs/promises";
import { syncBuiltinESMExports } from "node:module";
import { tmpdir } from "node:os";
import { dirname, join, relative } from "node:path";
import { test, type TestContext } from "node:test";

import { Composer } from "yaml";

import { withCjkNgrams } from "../src/lib/cjk.ts";
import { lintBrain } from "../src/lib/lint.ts";
import { compareCodePoints, isNotePath, parseNote, scanNotes, type Note } from "../src/lib/notes.ts";
import { reportInputs } from "../src/lib/report-freshness.ts";
import { passageHash } from "../src/lib/selection.ts";
import { AREA, PROJECT, put } from "./answers-world.ts";
import { excludableDecision, SECRET } from "./exclusion-fixture.ts";
import { committedFixture } from "./fixture-templates.ts";
import { brain, fixtureCopy, withPassages } from "./helpers.ts";
import { ask, desktopWorld, refused } from "./mcp-world.ts";
import { speedNotes } from "./speed-notes.ts";

const NOW = "2026-12-10T09:00:00Z";
const LARGEST_SHARE_FOR_THE_LIBRARY = 0.1;
const dates = { created: "2026-12-04", updated: "2026-12-04" };

async function folder(context: TestContext, files: ReadonlyMap<string, string>): Promise<string> {
  const root = await mkdtemp(join(tmpdir(), "brain-scan-work-"));
  context.after(() => rm(root, { recursive: true, force: true, maxRetries: 10, retryDelay: 50 }));
  for (const [path, text] of files) {
    await mkdir(dirname(join(root, path)), { recursive: true });
    await writeFile(join(root, path), text);
  }
  return root;
}

async function counted<T>(context: TestContext, root: string, work: () => Promise<T>) {
  const opened = new Map<string, number>();
  const mocks: { mock: { restore: () => void } }[] = [];
  const count = (target: object, name: string) => {
    const methods = target as Record<string, (...args: unknown[]) => unknown>;
    const original = methods[name]!;
    mocks.push(context.mock.method(methods, name, function (this: unknown, ...args: unknown[]) {
      const path = typeof args[0] === "string" ? relative(root, args[0]).replaceAll("\\", "/") : "";
      if (path.endsWith(".md")) opened.set(path, (opened.get(path) ?? 0) + 1);
      return original.apply(this, args);
    }));
  };
  for (const name of ["readFile", "open"]) count(fsPromises, name);
  for (const name of ["readFileSync", "openSync", "readFile", "open", "createReadStream"]) count(fs, name);
  let parsed = 0;
  const compose = Composer.prototype.compose;
  mocks.push(context.mock.method(Composer.prototype, "compose", function (this: Composer, ...args: Parameters<typeof compose>) {
    parsed += 1;
    return compose.apply(this, args);
  }));
  syncBuiltinESMExports();
  try {
    return { result: await work(), opened, parsed };
  } finally {
    for (const { mock } of mocks) mock.restore();
    syncBuiltinESMExports();
  }
}

test("a scan opens each note once, hands few to the library, and twice the notes are twice the work", async (context) => {
  const work = [];
  for (const notes of [600, 1200]) {
    const { files } = speedNotes(notes);
    const root = await folder(context, files);
    const { result, opened, parsed } = await counted(context, root, () => scanNotes(root));
    assert.deepEqual([result.notes.length, result.problems], [notes, []]);
    assert.deepEqual([...opened].sort(), [...files.keys()].sort().map((path) => [path, 1]));
    assert.ok(parsed > 0 && parsed <= notes * LARGEST_SHARE_FOR_THE_LIBRARY, `the library read ${parsed} of ${notes}`);
    work.push({ opened: opened.size, parsed });
  }
  const [once, twice] = work as [typeof work[0], typeof work[0]];
  assert.equal(twice.opened, 2 * once.opened);
  assert.ok(twice.parsed <= 2 * once.parsed * 1.25, `${once.parsed} then ${twice.parsed}`);
});

test("two builds of the speed brain give the same notes", () => {
  const [first, second] = [speedNotes(700), speedNotes(700)];
  assert.deepEqual([...first.files], [...second.files]);
  assert.deepEqual([...first.suppressions], [...second.suppressions]);
  assert.equal(first.files.size, 700);
});

test("notes and problems come in path order whatever the file, with the code and message each has", async (context) => {
  const files = new Map<string, string>();
  for (let index = 0; index < 60; index += 1) files.set(`areas/n${String(index).padStart(2, "0")}.md`, `---\nid: area-${index}\n---\n${"x".repeat(index % 7 === 0 ? 200_000 : 5)}\n`);
  files.set("areas/n05.md", "---\nid: a\nid: b\n---\n");
  files.set("areas/n31.md", "No fence\n");
  files.set("areas/n40.md", "---\nid: [\n---\n");
  files.set("areas/n52.md", "---\nid: a\nno closing fence\n");
  const root = await folder(context, files);
  const failing = join(root, "areas", "n17.md");
  const readNote = fsPromises.readFile;
  const mocked = context.mock.method(fsPromises as { readFile: (...args: any[]) => any }, "readFile", (...args: any[]) => args[0] === failing ? Promise.reject(new Error("EACCES: permission denied")) : (readNote as (...args: any[]) => any)(...args));
  syncBuiltinESMExports();
  try {
    const { notes, problems } = await scanNotes(root);
    assert.deepEqual(problems.map(({ path, code }) => [path, code]), [["areas/n05.md", "UNPARSEABLE"], ["areas/n17.md", "UNREADABLE"], ["areas/n31.md", "NOT_A_NOTE"], ["areas/n40.md", "UNPARSEABLE"], ["areas/n52.md", "UNPARSEABLE"]]);
    assert.equal(problems[1]!.message, "EACCES: permission denied");
    const bad = new Set(problems.map(({ path }) => path));
    assert.deepEqual(notes.map(({ path }) => path), [...files.keys()].filter((path) => !bad.has(path)).sort(compareCodePoints));
  } finally {
    mocked.mock.restore();
    syncBuiltinESMExports();
  }
});

test("text with and without Chinese, Japanese or Korean gives the words and pieces it gave", () => {
  const words = (text: string) => text.split(/\s+/).filter((word) => word !== "");
  assert.deepEqual(withCjkNgrams("La reunión ﬁnal", words), ["La", "reunión", "final"]);
  assert.deepEqual(withCjkNgrams("", words), []);
  assert.deepEqual(withCjkNgrams("日本 budget", words), ["budget", "日", "本", "日本"]);
  for (const [first, last] of [[0x1100, 0x11ff], [0x3040, 0x31bf], [0x31f0, 0x31ff], [0x3400, 0x4dbf], [0x4e00, 0x9fff], [0xa960, 0xa97c], [0xac00, 0xd7a3], [0x20000, 0x2fa1f], [0x30000, 0x323af]] as const) {
    for (const code of [first, last]) {
      const piece = String.fromCodePoint(code).normalize("NFKC");
      assert.ok(withCjkNgrams(`a${String.fromCodePoint(code)}b`, () => []).includes([...piece][0]!), code.toString(16));
    }
  }
});

const run = async (dir: string, args: string[], input?: unknown) => {
  const extra: string[] = [];
  if (input !== undefined) {
    const path = join(dir, "..", "scan-work-input.json");
    await writeFile(path, JSON.stringify(input));
    extra.push("--input", path);
  }
  const result = await brain([...args, ...extra, "--brain", dir, "--now", NOW, "--json"]);
  assert.equal(result.code, 0, result.stdout + result.stderr);
  return result.json.data;
};

test("an exclusion applies on the very next call", async (context) => {
  const dir = await fixtureCopy(context);
  const { note, exclude, reinclude } = await excludableDecision(dir, "mtg-8c4n2p7w", PROJECT, true);
  const found = async () => JSON.stringify((await run(dir, ["query", "--candidates", "pricing 95,000"])).candidates.filter(({ id }: { id: string }) => id === note.id));
  assert.match(await found(), /95,000/);
  await exclude();
  assert.doesNotMatch(await found(), /95,000/);
  await reinclude();
  assert.doesNotMatch(await found(), /95,000/, "what comes back waits for your yes");
});

test("an approval and the correction it carries apply on the very next call", async (context) => {
  const dir = await fixtureCopy(context);
  const memoryPath = "memories/2026/12/2026-12-04-axolotl.md";
  const memory = { id: "mem-eeee0001", type: "memory", title: "Axolotl tests", summary: "Run the axolotl tests first.", lifecycle: "draft", scope: "general", confidence: "verified", origin: "brain", sources: ["agent:claude-code/2026-12-04-session"], ...dates };
  const remembered = async () => (await run(dir, ["recall", "--search", "axolotl"])).results.map(({ id }: { id: string }) => id);
  await put(dir, memoryPath, memory, "Learned.\n");
  assert.deepEqual(await remembered(), []);
  await writeFile(join(dir, memoryPath), (await readFile(join(dir, memoryPath), "utf8")).replace("lifecycle: draft", "lifecycle: reviewed"));
  assert.deepEqual(await remembered(), [memory.id]);

  const project = async () => JSON.stringify(await run(dir, ["query", "--read", PROJECT]));
  assert.doesNotMatch(await project(), /95000 EUR/);
  const { created } = await run(dir, ["proposal", "new"], withPassages({ proposals: [{ kind: "update_fact", title: "Budget: 95k", target: PROJECT, field: "budget", after: "95000 EUR", why: "Raised.", source: "mtg-8c4n2p7w" }] }));
  assert.doesNotMatch(await project(), /budget: 95000 EUR/);
  await run(dir, ["apply"], { decisions: [{ proposal: created[0].id, action: "approve", decided_at: NOW, decided_by: "chat" }] });
  assert.match(await project(), /95000 EUR/);
});

test("a supersession applies on the very next call", async (context) => {
  const dir = await fixtureCopy(context);
  const memory = (id: string, summary: string, more: Record<string, unknown> = {}) => put(dir, `memories/2026/12/${id}.md`, { id, type: "memory", title: summary, summary, lifecycle: "reviewed", scope: "general", confidence: "verified", origin: "brain", sources: ["agent:claude-code/2026-12-04-session"], ...dates, ...more }, "Learned.\n");
  const remembered = async () => (await run(dir, ["recall", "--search", "axolotl"])).results.map(({ id }: { id: string }) => id);
  await memory("mem-eeee0001", "Feed the axolotl on Fridays.");
  assert.deepEqual(await remembered(), ["mem-eeee0001"]);
  await memory("mem-eeee0002", "Feed the axolotl on Mondays.", { relations: [{ type: "supersedes", target: "mem-eeee0001" }] });
  await memory("mem-eeee0001", "Feed the axolotl on Fridays.", { lifecycle: "archived", relations: [{ type: "superseded_by", target: "mem-eeee0002" }] });
  assert.deepEqual(await remembered(), ["mem-eeee0002"]);
});

test("a change of reach applies on the very next call, however the mark is written", async (context) => {
  const { dir } = await desktopWorld(context);
  const path = join(dir, "knowledge/decisions/axolotl.md");
  await put(dir, "knowledge/decisions/axolotl.md", { id: "dec-eeee0003", type: "decision", title: "The axolotl price", summary: "The axolotl price is 90k.", lifecycle: "reviewed", assessment: "accepted", date: "2026-12-04", area: AREA, projects: [PROJECT], ...dates }, "## Decision\nThe axolotl price is 90k.\n");
  const shared = await readFile(path, "utf8");
  for (const mark of ["reach: local", "reach: \"local\"", "reach: 'local'", "reach: local # only here", "reach: >-\n  local", "\"reach\": local"]) {
    assert.match(JSON.stringify(await ask(dir, "read_note", { note_id: "dec-eeee0003" })), /90k/, `before ${mark}`);
    await writeFile(path, shared.replace("lifecycle:", `${mark}\nlifecycle:`));
    assert.match(JSON.stringify(await refused(dir, "read_note", { note_id: "dec-eeee0003" })), /NOTE_WITHHELD/, mark);
    assert.doesNotMatch(JSON.stringify(await ask(dir, "search_brain", { question: "axolotl price" })), /90k|eeee0003/, mark);
    await writeFile(path, shared);
  }
  const marked = shared.replace("lifecycle:", "reach: local\nlifecycle:");
  await writeFile(path, `\ufeff${marked.replaceAll("\n", "\r\n")}`);
  assert.match(JSON.stringify(await refused(dir, "read_note", { note_id: "dec-eeee0003" })), /NOTE_WITHHELD/, "Windows line endings and a byte order mark");
});

const waitingChange = (id: string, more: Record<string, unknown> = {}) => ({ id, type: "proposal", title: `Change ${id}`, kind: "update_fact", target: PROJECT, field: "budget", after: "95000 EUR", why: "Raised.", source: "mtg-8c4n2p7w", status: "pending", ...dates, ...more });

async function waitingWorld(context: TestContext, language: "en" | "es" = "en"): Promise<string> {
  const dir = await realpath(await committedFixture(context, { message: "scan work", branch: "main", edit: (config) => { config.settings = { ...config.settings, language, status_line: { show: "on" } }; } }));
  await put(dir, "_proposals/2026-12-04-budget.md", waitingChange("prp-eeee0001"), "");
  await put(dir, "reports/2026-12-04-weekly-review.md", { id: "vw-eeee0001", type: "view", view_kind: "weekly_review", title: "Week 49", week: "2026-W49", notion: "9c0d1e2f-3a4b-4c5d-8e6f-7a8b9c0d1e2f", counts: { actions: 3, doubtful: 1 }, generated_from: [], generated_at: NOW, ...dates }, "## Actions\n");
  return dir;
}

test("the status line opens each note once, in both languages", async (context) => {
  for (const [language, decision] of [["en", /2 decisions waiting/], ["es", /2 decisiones/]] as const) {
    const dir = await waitingWorld(context, language);
    await writeFile(join(dir, "knowledge/broken.md"), "---\nid: a\nid: b\n---\n");
    const { notes, problems } = await scanNotes(dir);
    const { result, opened } = await counted(context, dir, () => run(dir, ["status-line"]));
    assert.match(result.items.join(" · "), decision);
    assert.equal(problems.length, 1);
    assert.deepEqual([...opened].filter(([path]) => isNotePath(path)).sort(), [...notes, ...problems].map(({ path }) => [path, 1]).sort());
  }
});

test("the status line stays quiet when a note is broken, gone or being written", async (context) => {
  const dir = await waitingWorld(context);
  await writeFile(join(dir, "knowledge/broken.md"), "---\nid: [\n");
  await writeFile(join(dir, "knowledge/half.md"), "");
  await writeFile(join(dir, "knowledge/.half.md.tmp"), "---\nid: dec-");
  const before = (await run(dir, ["status-line"])).line;
  assert.match(before, /^Brain: .*2 decisions waiting/);
  const gone = join(dir, "knowledge/gone.md");
  await writeFile(gone, "---\nid: dec-eeee0009\ntype: decision\n---\n");
  const readNote = fsPromises.readFile as (...args: any[]) => any;
  const mocked = context.mock.method(fsPromises as { readFile: (...args: any[]) => any }, "readFile", async (...args: any[]) => {
    if (args[0] === gone) await rm(gone, { force: true });
    return readNote(...args);
  });
  syncBuiltinESMExports();
  try {
    const result = await brain(["status-line", "--brain", dir, "--now", NOW]);
    assert.deepEqual([result.code, result.stdout, result.stderr], [0, `${before}\n`, ""]);
    assert.equal(fs.existsSync(gone), false);
  } finally {
    mocked.mock.restore();
    syncBuiltinESMExports();
  }
});

test("an approval, an exclusion and a correction change the very next status line", async (context) => {
  const dir = await waitingWorld(context);
  const { exclude } = await excludableDecision(dir, "mtg-8c4n2p7w", PROJECT, true);
  const items = async () => (await run(dir, ["status-line"])).items.filter((item: string) => /decision|week/.test(item));
  const passage = `src-ex1a3b4c#¶2:${passageHash(SECRET)}`;
  const second = "_proposals/2026-12-04-second.md";
  await put(dir, second, waitingChange("prp-eeee0002", { field: "launch_date", after: "2027-03", source: "src-ex1a3b4c", passages: [passage] }), "");
  await put(dir, "_proposals/2026-12-04-third.md", waitingChange("prp-eeee0003", { field: "phase" }), "");
  assert.deepEqual(await items(), ["4 decisions waiting", "week: 4 to tick"]);
  await exclude();
  assert.deepEqual(await items(), ["3 decisions waiting", "week: 4 to tick"]);
  await run(dir, ["apply"], { decisions: [{ proposal: "prp-eeee0003", action: "reject", decided_at: NOW, decided_by: "chat" }] });
  assert.deepEqual(await items(), ["2 decisions waiting", "week: 4 to tick"]);
  const report = join(dir, "reports/2026-12-04-weekly-review.md");
  await writeFile(report, (await readFile(report, "utf8")).replace("actions: 3", "actions: 0"));
  assert.deepEqual(await items(), ["2 decisions waiting", "week: 1 to tick"]);
});

test("a check maps the notes the same number of times for 2 reports as for 40", async (context) => {
  const dir = await fixtureCopy(context);
  const { notes, problems } = await scanNotes(dir);
  const decision = notes.find(({ id }) => id === "dec-7k2m9q4x")!;
  const body = `## Where it stands\n\nAuth moves ([decision](../${decision.path})).\n\n- [Again](../${decision.path})\n`;
  const recorded = reportInputs(notes, body);
  const report = (index: number): Note => {
    const id = `vw-ffff${String(index).padStart(4, "0")}`;
    const report_inputs = index % 2 === 0 ? recorded : { [decision.id]: { ...recorded[decision.id], facts: "sha256:0" } };
    const attributes = { id, type: "view", view_kind: "report", title: id, generated_from: [decision.id], generated_at: NOW, report_inputs, ...dates };
    return parseNote(`reports/2026-12-04-${id}.md`, `---\n${JSON.stringify(attributes)}\n---\n${body}`) as Note;
  };
  const work = [2, 40].map((reports) => {
    let reads = 0;
    const bystander = new Proxy(notes.find(({ type }) => type === "org")!, { get: (note, key) => { reads += 1; return Reflect.get(note, key); } });
    const all = [...notes.map((note) => note.id === bystander.id ? bystander : note), ...Array.from({ length: reports }, (_, index) => report(index))];
    reads = 0;
    const issues = lintBrain({ root: dir, notes: all, problems, brainConfig: {}, indexMarkdown: undefined });
    assert.equal(issues.filter(({ rule }) => rule === "report-stale").length, reports / 2);
    return reads;
  });
  assert.ok(work[0]! > 0);
  assert.equal(work[1], work[0]);
});
