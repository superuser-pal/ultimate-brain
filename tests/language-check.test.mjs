import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { test } from "node:test";
import { pathToFileURL } from "node:url";

import { hardcoded, leftInEnglish, moved, personCodes } from "../scripts/language-check.mjs";
import { READ_BACK, SAID_ANYWAY, WEEKLY_LINES, WORDS_LIST, wordsList } from "../scripts/words-list.mjs";
import { EXIT_CODES } from "../src/lib/errors.ts";
import * as words from "../src/text/words.ts";
import { disableGitAutoMaintenance } from "./git-env.ts";

disableGitAutoMaintenance();

const REPO = join(import.meta.dirname, "..");
const LANGUAGE = readFileSync(join(REPO, "src/text/language.ts"), "utf8");
const BEFORE = [
  'export const line = (n: number, who: string) => `${n} change${n === 1 ? "" : "s"} not backed up by ${who}`;',
  'export const say = () => "Say \\"fix my backup\\" " + "to repair it.";',
  "export const title = () => `**Focus first**`;",
  "",
].join("\n");
const catalog = (line, say) => `import { texts } from ${JSON.stringify("./language.ts")};\nimport { PHRASES } from ${JSON.stringify("./words.ts")};\nexport const backupTexts = texts({ line: (n: number, who: string) => ${line}, say: ${say} }, { line: (n) => \`\${n}\`, say: \`di \${PHRASES.fix_my_backup.es}\` });\n`;
const LINE = '`${n} change${n === 1 ? "" : "s"} not backed up by ${who}`';
const SAY = '`Say "${PHRASES.fix_my_backup.en}" to repair it.`';
const CONVERTED = 'import { backupTexts } from "../text/backup.ts";\nimport { said, WEEKLY } from "../text/words.ts";\nexport const line = (n: number, who: string) => backupTexts().line(n, who);\nexport const say = () => backupTexts().say;\nexport const title = () => `**${said(WEEKLY.focus_first)}**`;\n';

function world(context) {
  const root = mkdtempSync(join(tmpdir(), "language-check-"));
  context.after(() => rmSync(root, { recursive: true, force: true, maxRetries: 10 }));
  const put = (path, text) => { mkdirSync(dirname(join(root, path)), { recursive: true }); writeFileSync(join(root, path), text); };
  for (const path of ["spec/language.md", "notion/manifest.json", "src/text/words.ts"]) { mkdirSync(dirname(join(root, path)), { recursive: true }); cpSync(join(REPO, path), join(root, path)); }
  put("src/text/language.ts", LANGUAGE);
  put("package.json", '{ "type": "module" }\n');
  put("src/lib/backup.ts", BEFORE);
  const git = (...args) => execFileSync("git", ["-c", "user.name=Test", "-c", "user.email=test@example.com", ...args], { cwd: root, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
  git("init", "-q");
  git("add", "-A");
  git("commit", "-qm", "before");
  return { root, put };
}

const shapes = (found) => found.map(({ shape }) => shape);

test("a text moved byte for byte passes, a phrase and a word read back included", async (context) => {
  const { root, put } = world(context);
  put("src/lib/backup.ts", CONVERTED);
  put("src/text/backup.ts", catalog(LINE, SAY));
  assert.deepEqual(await moved("HEAD", root), []);
  assert.deepEqual(await hardcoded(root), []);
});

test("a changed letter, a changed plural and a dropped text are each found", async (context) => {
  const { root, put } = world(context);
  put("src/lib/backup.ts", CONVERTED);
  put("src/text/backup.ts", catalog(LINE, SAY.replace("repair it.", "repair it")));
  assert.deepEqual(shapes(await moved("HEAD", root)), ['Say "fix my backup" to repair it.']);
  put("src/text/backup.ts", catalog(LINE.replace('"s"', '"es"'), SAY));
  assert.deepEqual(shapes(await moved("HEAD", root)), ["${} change${|s} not backed up by ${}"]);
  put("src/text/backup.ts", catalog('"x"', SAY));
  assert.deepEqual(await moved("HEAD", root), [{ path: "src/lib/backup.ts", line: 1, shape: "${} change${|s} not backed up by ${}" }]);
});

test("English put on the Spanish side is not kept, and a text the area lists as gone is let through", async (context) => {
  const { root, put } = world(context);
  put("src/lib/backup.ts", CONVERTED);
  put("src/text/backup.ts", catalog(LINE, '"other"').replace("`di ${PHRASES.fix_my_backup.es}`", '"Say \\"fix my backup\\" to repair it."'));
  assert.deepEqual(shapes(await moved("HEAD", root)), ['Say "fix my backup" to repair it.']);
  put("tests/text-backup.test.ts", 'const ENGLISH_GONE = ["Say \\"fix my backup\\" to repair it."];\n');
  assert.deepEqual(await moved("HEAD", root), []);
});

test("a file that uses no catalog may change its texts without a word from moved, and a text moved to another file is kept", async (context) => {
  const { root, put } = world(context);
  put("src/lib/backup.ts", 'export const line = "all new";\n');
  assert.deepEqual(await moved("HEAD", root), []);
  put("src/lib/other.ts", BEFORE);
  put("src/lib/backup.ts", CONVERTED);
  put("src/text/backup.ts", catalog('"x"', '"y"'));
  assert.deepEqual(await moved("HEAD", root), []);
});

test("in a converted file, what spec/language.md §7 keeps in English passes and every other text is named with its line", async (context) => {
  const { root, put } = world(context);
  put("src/text/backup.ts", catalog(LINE, SAY));
  const allowed = [
    'export const command = {\n  name: "backup now",\n  usage: "brain backup now [--json]",\n  summary: "Copy the brain.",\n};',
    'throw new BrainError("USAGE", "brain backup needs a path");',
    'throw new BrainError("INPUT_INVALID", `value ${x} is not valid`);',
    'throw new Error("a state that never happens");',
    'problems.push({ pointer: "/at", message: "must be a date" });',
    'const status = row["Brain Status"] === "Won\'t Do";',
    'run("backup now");',
    'commit(staysEnglish("Save my changes"));',
    'const word = "single";',
  ];
  const named = [
    ['throw new BrainError("SWITCH_OFF", "Slack is off");', "Slack is off"],
    ['throw new BrainError("WRONG_BRAIN", x, y, "another brain");', "another brain"],
    ['const a = `${n} waiting`;', "${} waiting"],
    ['const b = "not saved" + x;', "not saved${}"],
    ['const c = ok ? "is fine" : "is not";', "is fine"],
  ];
  const lines = ['import { backupTexts } from "../text/backup.ts";', ...allowed, ...named.map(([code]) => code)];
  put("src/lib/backup.ts", `${lines.join("\n")}\n`);
  const found = await hardcoded(root);
  assert.deepEqual(shapes(found), [...named.map(([, shape]) => shape), "is not"]);
  assert.equal(found[0].line, lines.slice(0, 1 + allowed.length).join("\n").split("\n").length + 1);
});

test("the errors a person meets are error codes of the program", () => {
  const codes = personCodes(readFileSync(join(REPO, "spec/language.md"), "utf8"));
  assert.ok(codes.size > 40);
  for (const code of codes) assert.ok(Object.hasOwn(EXIT_CODES, code), code);
  for (const code of ["USAGE", "INPUT_INVALID", "UNKNOWN_ID"]) assert.ok(!codes.has(code), code);
});

test("the word list for the agent is what words.ts gives, and brain-query links it", () => {
  assert.equal(readFileSync(join(REPO, WORDS_LIST), "utf8").replaceAll("\r\n", "\n"), wordsList());
  assert.match(readFileSync(join(REPO, "brain/brain-query/SKILL.md"), "utf8"), /\]\(references\/words-es\.md\)/);
});

const WRITTEN_IN_ENGLISH_ONLY = "RUN_FAILURES";

test("the word list keeps every word that is read back and every phrase, but for the log's failures, and leaves out only words the glossary has", () => {
  const list = wordsList();
  const groups = Object.entries(words).filter(([name, group]) => typeof group === "object" && !Array.isArray(group) && !["ADDRESSES", "PHRASES", "MONTHS", "WEEKDAYS", WRITTEN_IN_ENGLISH_ONLY].includes(name));
  assert.ok(groups.length >= 13);
  const read = groups.flatMap(([, group]) => Object.values(group));
  for (const { en, es } of [...read, ...WEEKLY_LINES, ...Object.values(words.PHRASES).map((phrase) => (typeof phrase === "function" ? phrase("…") : phrase))]) assert.ok(list.includes(`${en.trim()} → ${es.trim()}`), en);
  const earlier = list.split("\n").find((line) => line.startsWith("**Understood when the user says it,**"));
  for (const phrase of Object.values(words.PHRASES).map((each) => (typeof each === "function" ? each("…") : each))) for (const spelling of phrase.also ?? []) assert.ok(earlier.includes(`${spelling} = ${phrase.es}`), spelling);
  assert.ok(earlier.includes("qué necesita mi decisión = qué tengo que decidir"));
  assert.equal(new Set(READ_BACK.flatMap(([, group]) => Object.values(group))).size, new Set(read).size);
  for (const en of SAID_ANYWAY) assert.ok(words.GLOSSARY.some((term) => term.en === en), en);
});

test("on a push to main there is nothing to compare, and a commit that isn't here is fetched", (context) => {
  const script = join(REPO, "scripts/language-check.mjs");
  const check = (cwd, base) => execFileSync(process.execPath, ["--no-warnings", "--experimental-strip-types", script, "moved", base], { cwd, encoding: "utf8", env: { ...process.env, UB_ROOT: cwd } });
  const { root, put } = world(context);
  assert.match(check(root, ""), /nothing|no commit to compare/);
  put("src/lib/backup.ts", CONVERTED);
  put("src/text/backup.ts", catalog(LINE, SAY));
  const git = (cwd, ...args) => execFileSync("git", ["-c", "user.name=Test", "-c", "user.email=test@example.com", ...args], { cwd, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] }).trim();
  const base = git(root, "rev-parse", "HEAD");
  git(root, "add", "-A");
  git(root, "commit", "-qm", "after");
  git(root, "config", "uploadpack.allowAnySHA1InWant", "true");
  const shallow = join(root, "shallow");
  git(root, "clone", "-q", "--depth=1", pathToFileURL(root).href, shallow);
  assert.throws(() => git(shallow, "cat-file", "-e", `${base}^{commit}`));
  assert.match(check(shallow, base), /every English text that left a converted file since .* is kept/);
});

test("a text planted in a file that uses no catalog is found, unless the list names the file with its reason", async (context) => {
  const { root, put } = world(context);
  put("src/lib/backup.ts", 'export const line = "all new";\n');
  assert.deepEqual(await hardcoded(root), [{ path: "src/lib/backup.ts", line: 1, shape: "all new" }]);
  const list = (...entries) => put("scripts/language-english.json", JSON.stringify(entries));
  for (const entry of [{ why: "only the agent reads it" }, { waits_for: "CC-712" }]) {
    list({ file: "src/lib/backup.ts", ...entry });
    assert.deepEqual(leftInEnglish(root), { files: new Set(["src/lib/backup.ts"]), problems: [] });
    assert.deepEqual(await hardcoded(root), []);
  }
  put("src/lib/backup.ts", 'import { backupTexts } from "../text/backup.ts";\nexport const line = "all new";\n');
  assert.deepEqual(shapes(await hardcoded(root)), ["all new"], "a listed file that takes a text from a catalog is read all the same");
});

test("an entry of the list with no reason, two reasons, a row that is no row's id, no file or a second time is a problem, and its file is read", async (context) => {
  const { root, put } = world(context);
  put("src/lib/backup.ts", 'export const line = "all new";\n');
  const file = "src/lib/backup.ts";
  const reasons = [[{ file }], [{ file, why: "  " }], [{ file, why: "x", waits_for: "CC-712" }], [{ file, waits_for: "soon" }]];
  for (const entries of reasons) {
    put("scripts/language-english.json", JSON.stringify(entries));
    assert.equal(leftInEnglish(root).problems.length, 1, JSON.stringify(entries));
    assert.deepEqual(shapes(await hardcoded(root)), ["all new"], JSON.stringify(entries));
  }
  put("scripts/language-english.json", JSON.stringify([{ file, why: "x" }, { file, why: "y" }, { file: "src/lib/gone.ts", why: "x" }]));
  assert.deepEqual(leftInEnglish(root).problems, ["src/lib/backup.ts: is listed twice", "src/lib/gone.ts: is no file"]);
});

test("a problem made through a helper of the file, and an error with a code only the agent reads, stay English; a helper that makes something else doesn't", async (context) => {
  const { root, put } = world(context);
  put("src/lib/backup.ts", [
    'const at = (key: string, message: string) => problems.push({ pointer: `/${key}`, message });',
    'at("notes", "must be a list");',
    'throw new SkipError("NOTE_GONE_BAD", "the note is gone");',
    'const tell = (message: string) => print(message);',
    'tell("all is well");',
    "",
  ].join("\n"));
  assert.deepEqual(shapes(await hardcoded(root)), ["all is well"]);
});

test("every file of this repo takes its texts from a catalog or stands on the list with its reason", async () => {
  assert.deepEqual(leftInEnglish(REPO).problems, []);
  assert.deepEqual(await hardcoded(REPO), []);
});

test("the command fails, and names the file, for a planted text and for an entry with no reason", (context) => {
  const { root, put } = world(context);
  const check = () => execFileSync(process.execPath, ["--no-warnings", "--experimental-strip-types", join(REPO, "scripts/language-check.mjs"), "hardcoded"], { cwd: root, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, UB_ROOT: root } });
  put("src/lib/backup.ts", 'export const line = "single";\n');
  assert.match(check(), /^language OK/);
  put("src/lib/backup.ts", 'export const line = "all new";\n');
  assert.throws(check, (error) => error.status === 1 && error.stderr.includes('src/lib/backup.ts:1  "all new"'));
  put("scripts/language-english.json", '[{ "file": "src/lib/backup.ts" }]');
  assert.throws(check, (error) => error.status === 1 && error.stderr.includes("src/lib/backup.ts: needs one of why"));
});
