import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test, type TestContext } from "node:test";

import { runCli } from "../src/cli.ts";
import { inLanguage } from "../src/text/language.ts";
import * as catalogs from "../src/text/upgrade.ts";
import { brain, initCopy } from "./helpers.ts";

const ROOT = join(import.meta.dirname, "..");
const NOW = "2026-12-24T10:00:00Z";
const SKILL = "brain-query/SKILL.md";
const CONVERTED = [
  "commands/extract", "commands/init", "commands/link", "commands/migration", "commands/repo", "commands/skills", "commands/upgrade",
  "lib/agent-settings", "lib/brain", "lib/brain-path", "lib/fs-safe", "lib/journal", "lib/notion-migrations", "lib/own-skills-write", "lib/restoration",
  "lib/skill-edits", "lib/skills-pin", "lib/tree-files", "lib/upgrade-git", "lib/upgrade-needs", "lib/upgrade-projects", "lib/wrong-brain",
];
const ONLY_FOR_THE_AGENT = ["lib/migration-record", "lib/own-skills"];
const SAYS_A_STATE_IN_SPANISH = ["recoveryTexts.recovered"];
const SAME_IN_BOTH = new Set(["repoTexts.severity.error"]);

const source = (path: string) => readFile(join(ROOT, "src", `${path}.ts`), "utf8");
const git = (cwd: string, ...args: string[]) => execFileSync("git", args, { cwd, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });

async function world(context: TestContext, language?: "es") {
  const home = await mkdtemp(join(tmpdir(), "brain-text-upgrade-"));
  context.after(() => rm(home, { recursive: true, force: true, maxRetries: 10 }));
  const target = join(home, "brain");
  assert.equal((await initCopy(target, { now: NOW })).code, 0);
  const config = async () => JSON.parse(await readFile(join(target, "brain.json"), "utf8"));
  const speak = async (chosen: "es" | undefined) => {
    const { language: _before, ...settings } = (await config()).settings ?? {};
    await writeFile(join(target, "brain.json"), `${JSON.stringify({ ...await config(), settings: { ...settings, ...(chosen === undefined ? {} : { language: chosen }) } }, null, 2)}\n`);
  };
  if (language !== undefined) await speak(language);
  git(target, "init", "-q");
  git(target, "config", "user.name", "Test");
  git(target, "config", "user.email", "test@example.test");
  const commit = () => { git(target, "add", "-A"); git(target, "commit", "-q", "--no-verify", "-m", "mine"); };
  commit();
  const run = (...args: string[]) => brain([...args, "--brain", target, "--now", NOW], home);
  return { home, target, config, speak, commit, run };
}

test("each file of the area that says something to a person takes it from the catalog", async () => {
  for (const path of CONVERTED) assert.match(await source(path), /from "\.\.\/text\/upgrade\.ts"/, path);
  for (const path of ONLY_FOR_THE_AGENT) assert.doesNotMatch(await source(path), /\/text\//, path);
});

test("no Spanish is written outside src/text", async () => {
  for (const path of [...CONVERTED, ...ONLY_FOR_THE_AGENT]) assert.doesNotMatch(await source(path), /[áéíóúñü¿¡«»]/i, path);
});

function said(entry: unknown): string {
  if (typeof entry !== "function") return String(entry);
  return String(entry(...Array.from({ length: entry.length }, (_, index) => Object.assign([`<${index}>`], { id: `<${index}>`, state: "" }))));
}

function pairs(en: unknown, es: unknown, path: string): Array<{ path: string; en: string; es: string }> {
  if (typeof en !== "object" || en === null) return [{ path, en: said(en), es: said(es) }];
  return Object.keys(en).flatMap((key) => pairs((en as Record<string, unknown>)[key], (es as Record<string, unknown>)[key], `${path}.${key}`));
}

test("every text is translated and says each value its English says", () => {
  const all = Object.entries(catalogs).flatMap(([name, { all }]) => pairs(all.en, all.es, name));
  assert.ok(all.length > 200, String(all.length));
  const values = (text: string) => [...new Set(text.match(/<\d>/g) ?? [])].sort();
  assert.deepEqual(all.filter(({ en, es }) => values(es).join() !== values(en).join()).map(({ path }) => path), SAYS_A_STATE_IN_SPANISH);
  for (const { path, en, es } of all) {
    if (/\p{L}{2,}/u.test(en.replace(/<\d>/g, "")) && !SAME_IN_BOTH.has(path)) assert.notEqual(es, en, path);
    assert.equal(/\n$/.test(es), /\n$/.test(en), path);
  }
});

test("counts agree in Spanish", () => {
  assert.equal(catalogs.recoveryTexts.all.es.recovered("op-0000aaaa", "restored"), "RECUPERADO op-0000aaaa (como estaba antes)");
  const { es } = catalogs.upgradeTexts.all;
  assert.equal(es.files(1, false, 3), "1 archivo cambiado, 3 sin cambios");
  assert.equal(es.files(2, true, 0), "2 archivos cambiarían, 0 sin cambios");
  assert.equal(catalogs.needsTexts.all.es.count(1), "1 cosa necesita tu respuesta");
  assert.equal(catalogs.gitTexts.all.es.left(2), "Se dejaron como estaban 2 archivos sin commit que no tienen que ver con la actualización (no están en su commit).");
});

test("upgrade speaks Spanish, adds no language key, and its commit and log stay English", async (context) => {
  for (const language of [undefined, "es"] as const) {
    const w = await world(context, language);
    await rm(join(w.target, ".agents/skills", SKILL));
    w.commit();
    const result = await w.run("upgrade");
    assert.equal(result.code, 0, result.stdout + result.stderr);
    assert.match(result.stdout, language === undefined ? /files changed, \d+ unchanged\n[^]*Projects: 0 upgraded/ : /cambiados?, \d+ sin cambios\n[^]*Proyectos: 0 actualizados/);
    assert.match(result.stderr, language === undefined ? /Git branch has no upstream/ : /La rama de Git no tiene una rama remota/);
    assert.equal((await w.config()).settings.language, language);
    assert.equal(Object.hasOwn((await w.config()).notion, "language"), false);
    assert.match(git(w.target, "log", "-1", "--format=%s"), /^upgrade: ultimate brain \d/);
    assert.match(await readFile(join(w.target, "log/2026-12.md"), "utf8"), / upgrade /);
  }
});

test("a skill you changed stops the upgrade in Spanish, and keeping it as yours is told in Spanish", async (context) => {
  const w = await world(context, "es");
  for (const tree of [".agents/skills", ".claude/skills"]) await writeFile(join(w.target, tree, SKILL), `${await readFile(join(w.target, tree, SKILL), "utf8")}Mine.\n`);
  git(w.target, "add", "-A");
  const refused = await w.run("skills", "check");
  assert.match(refused.stderr, /El cerebro detuvo este commit: cambia una habilidad[^]*brain skills own brain-query[^]*di «reporta este problema»/);
  w.commit();
  const stopped = await w.run("upgrade");
  assert.equal(stopped.code, 5);
  assert.match(stopped.stderr, /La actualización se detuvo antes de escribir nada: 1 cosa necesita tu respuesta\.\n {2}Cambiaste brain-query \(/);
  const own = await w.run("skills", "own", "brain-query");
  assert.match(own.stdout, /^brain-query ya es tu propia versión[^]*todavía no la usan/);
  const looked = await w.run("skills", "changes", "brain-query");
  assert.match(looked.stdout, /La brain-query del producto no ha cambiado/);
});

test("recovery, the skills pin and your migrations speak Spanish; the data for the agent doesn't change", async (context) => {
  const w = await world(context, "es");
  assert.equal((await w.run("recover")).stdout, "no hay nada que recuperar\n");
  assert.equal((await w.run("migration", "show")).stdout, "Ninguna actualización de Notion tiene registro.\n");
  await mkdir(join(w.target, "_journal"));
  await writeFile(join(w.target, "_journal/op-0000aaaa.json"), "{");
  assert.match((await w.run("index")).stderr, /Una operación interrumpida dejó un registro/);
  const unreadable = await w.run("recover", "--json");
  assert.match(unreadable.json.error.message, /no se sabe qué deshacer/);
  assert.deepEqual(unreadable.json.error.details, { op: null, outcome: "unknown", paths: [{ path: "_journal/op-0000aaaa.json", reason: "unreadable" }] });
  await rm(join(w.target, "_journal"), { recursive: true });
  await writeFile(join(w.target, "skills.lock.json"), "{");
  const pin = (await w.run("index", "--json")).json.error;
  assert.equal(pin.message, "skills.lock.json no es válido (no es JSON). Ejecuta brain upgrade para volver a escribirlo.");
  assert.equal(pin.details.reason, "not JSON");
});

test("linking a folder and the wrong brain are told in Spanish", async (context) => {
  const w = await world(context, "es");
  const repo = join(w.home, "acme-api");
  await mkdir(repo);
  git(repo, "init", "-q");
  assert.match((await w.run("link", repo)).stdout, /está enlazado con el cerebro\.\n/);
  const other = join(w.home, "other");
  await mkdir(other);
  await writeFile(join(other, "brain.json"), "{}");
  await mkdir(join(w.home, ".config/ultimate-brain"), { recursive: true });
  await writeFile(join(w.home, ".config/ultimate-brain/config.json"), JSON.stringify({ brain: w.target }));
  const stderr: string[] = [];
  await runCli(["config", "get"], { io: { stdout: { write: () => true }, stderr: { write: (text) => stderr.push(text) } }, env: {}, homeDirectory: w.home, currentFolder: other });
  assert.match(stderr.join(""), /^nota: esto es sobre el cerebro de /);
});

test("an error before the brain is open is English", async (context) => {
  const w = await world(context, "es");
  await rm(join(w.target, "brain.json"));
  assert.match((await w.run("upgrade")).stderr, /Not a brain: /);
});

test("a problem report is the same in both languages", async (context) => {
  const w = await world(context);
  const report = () => w.run("problem-report", "--agent", "claude", "--failed", "brain upgrade", "--code", "UPGRADE_NEEDS_YOU", "--json");
  const status = async () => (await w.run("status")).stdout;
  const [english, inEnglish] = [await report(), await status()];
  assert.equal(english.json.ok, true, english.stdout);
  await w.speak("es");
  w.commit();
  assert.notEqual(await status(), inEnglish);
  assert.deepEqual((await report()).json.data, english.json.data);
});

test("a language chosen for one text ends with it", () => {
  assert.equal(inLanguage("es", () => catalogs.recoveryTexts().what.write), "La escritura");
  assert.equal(catalogs.recoveryTexts().what.write, "The write");
});
