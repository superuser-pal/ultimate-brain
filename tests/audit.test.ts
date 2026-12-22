import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { mkdir, readdir, readFile, symlink, writeFile } from "node:fs/promises";
import { join, relative, sep } from "node:path";
import { test } from "node:test";

import { excludableDecision } from "./exclusion-fixture.ts";
import { brain, fixtureCopy } from "./helpers.ts";
import { FAKE } from "./secret-fixtures.ts";

const NOW = "2026-12-14T09:00:00Z";
const AREA = "area-2m7c4h8n";

async function run(dir: string, args: string[], input?: unknown) {
  const extra: string[] = [];
  if (input !== undefined) {
    const file = join(dir, "..", `in-${Math.random().toString(36).slice(2)}.json`);
    await writeFile(file, JSON.stringify(input));
    extra.push("--input", file);
  }
  return brain([...args, ...extra, "--brain", dir, "--now", NOW, "--json"]);
}

async function configure(dir: string, change: (config: Record<string, any>) => void): Promise<void> {
  const path = join(dir, "brain.json");
  const config = JSON.parse(await readFile(path, "utf8"));
  change(config);
  await writeFile(path, `${JSON.stringify(config, null, 2)}\n`);
}

async function repoFolder(path: string, git = true): Promise<void> {
  await mkdir(path, { recursive: true });
  if (git) await mkdir(join(path, ".git"));
}

async function fingerprint(folder: string): Promise<Record<string, string>> {
  const files = (await readdir(folder, { recursive: true, withFileTypes: true })).filter((entry) => entry.isFile());
  return Object.fromEntries(await Promise.all(files.map(async (entry) => {
    const path = join(entry.parentPath, entry.name);
    return [relative(folder, path).split(sep).join("/"), createHash("sha256").update(await readFile(path)).digest("hex")] as const;
  })));
}

const QUESTIONS = {
  job: "Plan the Acme website launch",
  questions: [
    { question: "Which provider does Acme's auth use?", answer: "Supabase", note: "dec-7k2m9q4x" },
    { question: "Who develops the Acme website?", answer: "Carlos Ruiz", note: "per-9t2c6m4a" },
  ],
};

test("audit repos lists a repo beside a linked one that nothing maps, and never the linked repo, a Factory's folder, the brain, a plain folder or a link (§5.60.1)", async (context) => {
  const dir = await fixtureCopy(context);
  const code = join(dir, "..", "code");
  await repoFolder(join(code, "acme-api"));
  await repoFolder(join(code, "acme-mobile"));
  await repoFolder(join(code, "factory-site"));
  await repoFolder(join(code, "notes"), false);
  await symlink(join(code, "acme-mobile"), join(code, "mobile-link"), process.platform === "win32" ? "junction" : "dir");
  await configure(dir, (config) => {
    config.repos = [
      { name: "acme-api", path: join(code, "acme-api"), area: AREA, patterns: ["docs/**"], commit: "" },
      { name: "acme-old", path: join(dir, "..", "gone", "acme-old"), area: AREA, patterns: ["docs/**"], commit: "" },
    ];
    config.factories = [{ id: "fac-3k8m2q7x", name: "Site", path: join(code, "factory-site") }];
  });
  const before = await fingerprint(dir);
  const result = await run(dir, ["audit", "repos"]);
  assert.equal(result.code, 0, result.stdout + result.stderr);
  assert.deepEqual(result.json.data, {
    searched: [
      { folder: code, near: ["acme-api"], state: "read" },
      { folder: join(dir, "..", "gone"), near: ["acme-old"], state: "missing" },
    ],
    unmapped: [{ path: join(code, "acme-mobile"), near: ["acme-api"] }],
  });
  assert.deepEqual(await fingerprint(dir), before, "audit repos writes nothing");
});

test("audit repos with no linked repo searches nothing, and the brain beside a linked repo is never listed", async (context) => {
  const dir = await fixtureCopy(context);
  assert.deepEqual((await run(dir, ["audit", "repos"])).json.data, { searched: [], unmapped: [] });
  await mkdir(join(dir, ".git"), { recursive: true });
  const sibling = join(dir, "..", "acme-api");
  await repoFolder(sibling);
  await configure(dir, (config) => { config.repos = [{ name: "acme-api", path: sibling, area: AREA, patterns: ["docs/**"], commit: "" }]; });
  assert.deepEqual((await run(dir, ["audit", "repos"])).json.data.unmapped, []);
});

test("audit questions write writes test-questions.md and nothing else, and read gives the questions back the same (§5.60.2, §5.60.3)", async (context) => {
  const dir = await fixtureCopy(context);
  assert.deepEqual((await run(dir, ["audit", "questions", "read"])).json.data, { file: false, questions: [] });
  const before = await fingerprint(dir);
  const dry = await run(dir, ["audit", "questions", "write", "--dry-run"], QUESTIONS);
  assert.equal(dry.code, 0, dry.stdout);
  assert.deepEqual(await fingerprint(dir), before, "--dry-run writes nothing");
  const written = await run(dir, ["audit", "questions", "write"], QUESTIONS);
  assert.equal(written.code, 0, written.stdout + written.stderr);
  assert.deepEqual(written.json.data, { path: "test-questions.md", questions: 2, written: "2026-12-14" });
  const after = await fingerprint(dir);
  assert.deepEqual(Object.keys(after).filter((path) => after[path] !== before[path]), ["test-questions.md"]);
  assert.equal(await readFile(join(dir, "test-questions.md"), "utf8"), [
    "# Test questions", "",
    "For: Plan the Acme website launch. Written on 2026-12-14 by \"Audit my knowledge\"; the next audit asks them again.", "",
    "## 1. Which provider does Acme's auth use?", "", "- Answer: Supabase", "- Note: dec-7k2m9q4x", "",
    "## 2. Who develops the Acme website?", "", "- Answer: Carlos Ruiz", "- Note: per-9t2c6m4a", "",
  ].join("\n"));
  const read = await run(dir, ["audit", "questions", "read"]);
  assert.deepEqual(read.json.data, {
    file: true, job: "Plan the Acme website launch", written: "2026-12-14",
    questions: QUESTIONS.questions.map((entry, index) => ({ n: index + 1, ...entry, note_state: "ok" })),
  });
  const lint = await run(dir, ["lint"]);
  assert.ok(!JSON.stringify(lint.json.data.issues).includes("test-questions"), "lint doesn't read the file as a note");
  const query = await run(dir, ["query", "--candidates", "Which provider does Acme's auth use"]);
  assert.ok(!JSON.stringify(query.json.data).includes("test-questions"), "query never returns the file");
});

test("a withheld note is refused on write, and once withheld its answer is never read back; a gone note reads gone", async (context) => {
  const dir = await fixtureCopy(context);
  const { note, exclude } = await excludableDecision(dir, "mtg-8c4n2p7w", "prj-9x4t1b7e", true);
  const input = { job: "Price the Acme work", questions: [...QUESTIONS.questions, { question: "What did the pricing call settle?", answer: "A synthetic answer", note: note.id }] };
  assert.equal((await run(dir, ["audit", "questions", "write"], input)).code, 0);
  await exclude();
  const refused = await run(dir, ["audit", "questions", "write"], input);
  assert.equal(refused.json.error.code, "INPUT_INVALID");
  assert.equal(refused.json.error.details[0].pointer, "/questions/2/note");
  assert.ok(!JSON.stringify(refused.json.error).includes("Pricing call"), "the refusal names the id, never the title");
  const text = await readFile(join(dir, "test-questions.md"), "utf8");
  await writeFile(join(dir, "test-questions.md"), text.replace("- Note: per-9t2c6m4a", "- Note: per-zzzzzzzz"));
  const read = (await run(dir, ["audit", "questions", "read"])).json.data.questions;
  assert.deepEqual(read.map((entry: any) => [entry.note, entry.note_state, entry.answer]), [
    ["dec-7k2m9q4x", "ok", "Supabase"], ["per-zzzzzzzz", "gone", null], [note.id, "withheld", null],
  ]);
});

test("audit questions write refuses a sixth question, a question asked twice, an unknown note, a memory and a key or token; read refuses a file of another form", async (context) => {
  const dir = await fixtureCopy(context);
  const one = QUESTIONS.questions[0]!;
  const many = { job: "x", questions: Array.from({ length: 6 }, (_, n) => ({ ...one, question: `Question ${n}?` })) };
  assert.equal((await run(dir, ["audit", "questions", "write"], many)).json.error.code, "INPUT_INVALID");
  const twice = await run(dir, ["audit", "questions", "write"], { job: "x", questions: [one, one] });
  assert.equal(twice.json.error.details[0].pointer, "/questions/1/question");
  assert.equal((await run(dir, ["audit", "questions", "write"], { job: "x", questions: [{ ...one, note: "dec-zzzzzzzz" }] })).json.error.code, "UNKNOWN_ID");
  const memory = await run(dir, ["audit", "questions", "write"], { job: "x", questions: [{ ...one, note: "mem-3k7p1x8r" }] });
  assert.equal(memory.json.error.code, "INPUT_INVALID");
  const secret = await run(dir, ["audit", "questions", "write"], { job: "x", questions: [{ ...one, answer: `The key is ${FAKE["anthropic-key"]}` }] });
  assert.equal(secret.json.error.code, "SECRET_FOUND");
  assert.ok(!JSON.stringify(secret.json).includes(FAKE["anthropic-key"]), "the refusal never holds the value");
  await assert.rejects(readFile(join(dir, "test-questions.md")), "nothing was written");
  await writeFile(join(dir, "test-questions.md"), "# My questions\n\nWhatever I like.\n");
  const read = await run(dir, ["audit", "questions", "read"]);
  assert.equal(read.json.error.code, "TEST_QUESTIONS_UNREADABLE");
  assert.deepEqual(read.json.error.details, { line: 1 });
});
