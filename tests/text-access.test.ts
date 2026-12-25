import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { existsSync } from "node:fs";
import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { delimiter, join } from "node:path";
import { test, type TestContext } from "node:test";
import { pathToFileURL } from "node:url";
import { promisify } from "node:util";

import { openBrain } from "../src/lib/brain.ts";
import { NOTION_SECRET, notionTokenItem, saysFor } from "../src/lib/notion-access.ts";
import { DESTINATIONS, packOldMessage, packsOf } from "../src/lib/pack.ts";
import { checkedItem, copyLeftMessage, keychain, tokenItem, windowsScripts, type SecureStore, type StoreItem, type StoreProcess } from "../src/lib/secure-store.ts";
import { scanStoppedMessage, SECRET_SCAN_HOOK } from "../src/lib/secret-scan.ts";
import { SetupTokenOutput } from "../src/lib/setup-token-output.ts";
import * as access from "../src/text/access.ts";
import { inLanguage, LANGUAGES, type Language } from "../src/text/language.ts";
import { runCli } from "../src/cli.ts";
import { brain, brainOnPath, fixtureCopy, initCopy } from "./helpers.ts";
import { FAKE } from "./secret-fixtures.ts";

const ENGLISH_GONE = ["${The Notion space matches the design.|${}}\n"];

const exec = promisify(execFile);
const ROOT = join(import.meta.dirname, "..");
const NOW = "2026-12-24T10:00:00Z";
const LATER = "2026-12-26T10:00:00Z";
const FILES = [
  ...["secret-scan", "secure-store", "notion-access", "notion-token", "switches", "pack-save", "pack", "captures", "setup-token-output"].map((name) => `src/lib/${name}.ts`),
  ...["notion", "secrets", "switch", "pack", "pull", "database", "modules"].map((name) => `src/commands/${name}.ts`),
];

type Json = Record<string, any>;
type Leaf = { name: string; en: unknown; es: unknown };

const leavesOf = (name: string, en: unknown, es: unknown): Leaf[] => (typeof en === "object" && en !== null
  ? Object.keys(en).flatMap((key) => leavesOf(`${name}.${key}`, (en as Json)[key], (es as Json)[key]))
  : [{ name, en, es }]);
const LEAVES = Object.entries(access).flatMap(([name, catalog]) => leavesOf(name, catalog.all.en, catalog.all.es));
const SAID_IN_WORDS: Readonly<Record<string, number>> = {
  "switchTexts.listed": 1, "switchTexts.already": 1, "switchTexts.now": 1,
  "modulesTexts.listed": 0, "modulesTexts.already": 1, "modulesTexts.also": 1, "modulesTexts.now": 1,
  "packCommandTexts.file": 4, "packCommandTexts.leftOut": 0, "packTexts.old": 1,
};
const givenTo = (name: string, count: number): string[] => Array.from({ length: count }, (_, index) => (name === "packTexts.old" && index === 1 ? "2026-12-24" : `<given-${index}>`));
const shown = (leaf: unknown, given: readonly unknown[]): string => (typeof leaf === "function" ? leaf(...given) : String(leaf));

async function speak(dir: string, language: Language | undefined): Promise<void> {
  const path = join(dir, "brain.json");
  const { settings = {}, ...config } = JSON.parse(await readFile(path, "utf8")) as Json;
  const { language: _before, ...others } = settings;
  await writeFile(path, `${JSON.stringify({ ...config, settings: { ...others, ...(language === undefined ? {} : { language }) } }, null, 2)}\n`);
}

async function spanishCopy(context: TestContext): Promise<string> {
  const dir = await fixtureCopy(context);
  await speak(dir, "es");
  return dir;
}

const git = (dir: string, args: string[], env: NodeJS.ProcessEnv = process.env) => exec("git", args, { cwd: dir, env });

async function inGit(dir: string): Promise<void> {
  for (const args of [["init", "-q", "-b", "main"], ["config", "user.name", "Test"], ["config", "user.email", "test@example.test"], ["config", "commit.gpgsign", "false"], ["add", "-A"], ["commit", "-q", "-m", "start"]]) await git(dir, args);
}

const said = async (dir: string, args: string[], now = NOW) => {
  const run = await brain([...args, "--brain", dir, "--now", now]);
  return run.code === 0 ? run.stdout : run.stderr;
};

test("the files of this area hold no text of their own, and no Spanish", async () => {
  const { hardcoded, usesCatalog } = await import(pathToFileURL(join(ROOT, "scripts/language-check.mjs")).href) as { hardcoded: (root: string) => Promise<Array<{ path: string }>>; usesCatalog: (source: string) => boolean };
  assert.deepEqual((await hardcoded(ROOT)).filter(({ path }) => FILES.includes(path)), []);
  for (const path of [...FILES, ...["secrets", "notion-token", "switch", "pack", "pull", "database", "modules"].map((name) => `spec/cli/${name}.md`)]) {
    const text = await readFile(join(ROOT, path), "utf8");
    if (path.endsWith(".ts")) assert.ok(usesCatalog(text), path);
    assert.doesNotMatch(text.replaceAll("Maria López", ""), /[áéíóúñ¿¡«»]/i, path);
  }
  assert.equal(ENGLISH_GONE.length, 1);
});

test("each Spanish text keeps what English carries: every value given, every command, and no other form of address", () => {
  const COMMANDS = /brain (?:secrets (?:scan|allow)|notion token (?:set|remove)|schedule token set|switch on|upgrade|pack|--version)|git config brain\.secretScan pass-once|git status|core\.hooksPath|--replace|--reason|\$code|\$cause|\$log|\$fix|ntn_|Brain Data|Ultimate Brain/g;
  const found = (text: string) => [...new Set(text.match(COMMANDS) ?? [])].sort();
  for (const { name, en, es } of LEAVES) {
    const given = typeof en === "function" ? givenTo(name, en.length) : [];
    const [english, spanish] = [shown(en, given), shown(es, given)];
    for (const value of given.filter((_, index) => SAID_IN_WORDS[name] !== index)) assert.equal(spanish.includes(value), english.includes(value), `${name}: ${value} in ${JSON.stringify(spanish)}`);
    assert.deepEqual(found(spanish), found(english), name);
    assert.doesNotMatch(spanish, /\b(?:usted|ustedes|vosotros|vos|ordenador|computadora|fichero|informe|minuta|respaldo|su cerebro|su agente)\b/i, name);
    assert.equal(spanish.endsWith("\n"), english.endsWith("\n"), name);
  }
});

test("the Spanish hook differs from the English one in its eight sentences only, and each keeps the shell's quoting", async (context) => {
  const dir = await spanishCopy(context);
  await inGit(dir);
  const path = process.env.PATH;
  context.after(() => { process.env.PATH = path; });
  process.env.PATH = (await brainOnPath(join(dir, ".."))).PATH;
  const upgrade = () => brain(["upgrade", "--brain", dir, "--now", NOW, "--json"]);
  const hook = join(dir, ".git/hooks/pre-commit");
  const read = () => readFile(hook, "utf8");
  const changed = async () => ((await brain(["status", "--brain", dir, "--now", NOW, "--json"])).json.data.attention.warnings as Json[]).filter(({ key }) => key === "secret-scan-hook");

  const first = await upgrade();
  assert.equal(first.code, 0, first.stdout);
  assert.equal(first.json.data.secret_scan.state, "installed");
  const spanish = await read();
  const [english, written] = [SECRET_SCAN_HOOK.split("\n"), spanish.split("\n")];
  assert.equal(written.length, english.length);
  const sentences = access.secretScanTexts.all;
  assert.deepEqual(written.filter((line, index) => line !== english[index]), Object.values(sentences.es.hook));
  assert.deepEqual(english.filter((line, index) => line !== written[index]), Object.values(sentences.en.hook));
  for (const language of LANGUAGES) {
    assert.ok(sentences[language].hook.stopped.includes(sentences[language].scanStopped), language);
    for (const line of Object.values(sentences[language].hook)) assert.equal(line.replace(/>&2$/, "").match(/"/g)!.length, 2, line);
  }
  await exec("sh", ["-n", hook]);

  assert.deepEqual(await changed(), []);
  assert.equal((await upgrade()).json.data.secret_scan.state, "unchanged");
  await speak(dir, undefined);
  assert.deepEqual(await changed(), [], "the other language's hook is not one you changed");
  await git(dir, ["commit", "-q", "-am", "language", "--no-verify"]);
  assert.equal((await upgrade()).json.data.secret_scan.state, "updated");
  assert.equal(await read(), SECRET_SCAN_HOOK);
  await writeFile(hook, `${spanish}echo mine\n`);
  assert.equal((await changed()).length, 1, "a Spanish hook with a line of yours is one you changed");
});

test("in Spanish the hook stops a key, stops a commit it can't check, lets one pass through, and lets a clean one in", async (context) => {
  const scratch = await mkdtemp(join(tmpdir(), "text-access-"));
  context.after(() => rm(scratch, { recursive: true, force: true, maxRetries: 10, retryDelay: 50 }));
  const dir = join(scratch, "brain");
  assert.equal((await initCopy(dir, { now: NOW })).code, 0);
  await speak(dir, "es");
  await inGit(dir);
  assert.equal((await brain(["upgrade", "--brain", dir, "--now", NOW, "--json"], scratch)).code, 0);
  const env = await brainOnPath(scratch);
  const noBrain = { ...Object.fromEntries(Object.entries(process.env).filter(([name]) => name.toUpperCase() !== "PATH")), PATH: (process.env.PATH ?? "").split(delimiter).filter((folder) => folder !== "" && !["brain", "brain.exe", "brain.cmd"].some((name) => existsSync(join(folder, name)))).join(delimiter) };
  const commit = async (text: string, with_: NodeJS.ProcessEnv) => {
    await mkdir(join(dir, "knowledge"), { recursive: true });
    await writeFile(join(dir, "knowledge/ana.md"), text);
    await git(dir, ["add", "--", "knowledge/ana.md"]);
    return git(dir, ["commit", "-m", "a note"], with_).then(() => ({ code: 0, stderr: "" }), (error: { code: number; stderr: string }) => error);
  };

  const key = await commit(`Ana sent ${FAKE["github-token"]}.\n`, env);
  assert.equal(key.code, 1);
  assert.match(key.stderr, /La revisión de secretos del cerebro detuvo este commit: hay 1 clave o token en lo que vas a guardar\./);
  assert.match(key.stderr, /knowledge\/ana\.md:1 {2}github-token {2}sha256:[0-9a-f]{64}/);
  assert.ok(!key.stderr.includes(FAKE["github-token"]!));

  const unchecked = await commit("Uno.\n", noBrain);
  assert.equal(unchecked.code, 1);
  assert.deepEqual(unchecked.stderr.replaceAll("\r", "").trimEnd().split("\n"), [
    "La revisión de secretos del cerebro no se pudo ejecutar, así que detuvo este commit: el comando brain no está en el PATH aquí.",
    "Para arreglarlo: haz el commit desde una terminal donde funcione brain --version, o añade la carpeta de brain al PATH de esta aplicación. Después, repite el commit.",
    "O deja pasar solo este commit sin revisar: ejecuta git config brain.secretScan pass-once en la carpeta del cerebro y repite el commit. Queda anotado en .git/ultimate-brain-scan-passes.log.",
  ]);
  for (const language of LANGUAGES) assert.match(inLanguage(language, () => scanStoppedMessage(`hint\n${unchecked.stderr}`))!, /^La revisión .* Para arreglarlo: .*\.log\.$/);

  await git(dir, ["config", "brain.secretScan", "pass-once"]);
  assert.equal((await commit("Uno.\n", noBrain)).code, 0);
  assert.match(await readFile(join(dir, ".git/ultimate-brain-scan-passes.log"), "utf8"), /cause="el comando brain no está en el PATH aquí"\n$/);
  assert.equal((await commit("Dos.\n", env)).code, 0);
});

const opening = (text: string): string => text.split("\n").find((line) => /\d{4}\./.test(line))!;

test("a pack in Spanish, byte for byte, with what the notes hold as they hold it", async (context) => {
  const dir = await spanishCopy(context);
  const [full, short] = DESTINATIONS.chatgpt.forms.map(({ path }) => join(dir, path));
  assert.equal(await said(dir, ["pack", "chatgpt"]), [
    `Escrito: packs/chatgpt.md: ${(await brain(["pack", "chatgpt", "--brain", dir, "--now", NOW, "--json"])).json.data.files[0].size} de 12000 tokens.`,
    `Escrito: packs/chatgpt-short.md: ${(await readFile(short!, "utf8")).length} de 1500 caracteres.`,
    "Tu cerebro no está en Git, así que el paquete no tiene historial guardado ni copia de seguridad.",
    "",
  ].join("\n"));
  assert.equal(await readFile(full!, "utf8"), `# Mi contexto

Sacado de mi cerebro el 24 dic 2026. Esto es una copia: mi cerebro puede haber cambiado desde entonces.

## Áreas

### Clients

Paid client work for the consulting business.

## Proyectos activos

### Acme website

Rebuild of Acme's marketing website, launching February 2027.

- Área: Clients
- Objetivo: Grow consulting to 10k EUR per month
- Estado: Active · Prioridad: High
- Termina: 2027-02-28
- Budget: 80000 EUR
- Launch date: 2027-02

## Personas con las que trabajo ahora

- Maria López — Product Manager · Acme website
`);
  assert.equal(await readFile(short!, "utf8"), `Mi trabajo en pocas palabras, sacado de mi cerebro el 24 dic 2026.
Proyectos activos:
- Acme website (Clients)
Personas con las que trabajo ahora:
- Maria López — Product Manager
`);
});

test("a pack is within its limits in Spanish, and says what it left out", async (context) => {
  const dir = await spanishCopy(context);
  const agents = join(dir, "AGENTS.md");
  await writeFile(agents, `${await readFile(agents, "utf8")}\n${Array.from({ length: 40 }, (_, index) => `- Regla número ${index + 1}: resume cada reunión en tres puntos y nada más`).join("\n")}\n`);
  const { json } = await brain(["pack", "chatgpt", "--brain", dir, "--now", NOW, "--json"]);
  const [, short] = json.data.files;
  assert.ok(short.size <= short.limit && short.size > 1300, `${short.size}`);
  assert.equal((await readFile(join(dir, short.path), "utf8")).length, short.size);
  assert.ok(json.data.left_out.length > 0);
  assert.match(await said(dir, ["pack", "chatgpt"]), /No cabe en la versión corta por su tamaño: regla \d+\./);
});

test("a pack is read in either language: changing the setting makes none old, asks about none, and a change in the brain still does", async (context) => {
  for (const written of LANGUAGES) {
    const dir = await fixtureCopy(context);
    await speak(dir, written);
    await inGit(dir);
    assert.equal((await brain(["pack", "claude", "--brain", dir, "--now", NOW, "--json"])).code, 0);
    const status = async () => { const opened = await openBrain({ brainFlag: dir, env: {} }); return Promise.all(LANGUAGES.map((set) => inLanguage(set, () => packsOf(opened, new Date(LATER))))); };
    for (const packs of await status()) assert.deepEqual(packs, [{ destination: "claude", made: "2026-12-24", old: false }], written);

    const other = written === "en" ? "es" : "en";
    await speak(dir, other);
    await git(dir, ["commit", "-q", "-am", "language", "--no-verify"]);
    const again = await brain(["pack", "claude", "--brain", dir, "--now", LATER, "--json"]);
    assert.equal(again.code, 0, again.stdout);
    assert.equal(opening(await readFile(join(dir, "packs/claude.md"), "utf8")), { en: "From my brain on 26 Dec 2026. This is a copy: my brain may have changed since.", es: "Sacado de mi cerebro el 26 dic 2026. Esto es una copia: mi cerebro puede haber cambiado desde entonces." }[other]);

    const area = join(dir, "areas/clients.md");
    await writeFile(area, (await readFile(area, "utf8")).replace("title: Clients", "title: Customers"));
    for (const packs of await status()) assert.deepEqual(packs.map(({ old }) => old), [true], written);
  }
  const old = { destination: "claude", made: "2026-12-24", old: true } as const;
  assert.equal(inLanguage("es", () => packOldMessage(old)), "Tu paquete de contexto para Claude, hecho el 24 dic, es anterior a lo que tu cerebro sabe ahora: di «haz mi paquete de contexto para Claude».");
});

test("a pack you edited is asked about in Spanish, and its answer works", async (context) => {
  const dir = await spanishCopy(context);
  await inGit(dir);
  await brain(["pack", "claude", "--brain", dir, "--now", NOW, "--json"]);
  await writeFile(join(dir, "packs/claude.md"), "Mío.\n");
  const { json } = await brain(["pack", "claude", "--brain", dir, "--now", NOW, "--json"]);
  assert.deepEqual([json.error.code, json.error.details.files], ["PACK_EDITED", [{ path: "packs/claude.md", reason: "edited", saved: false }]]);
  assert.equal(json.error.message, `No se escribió nada. packs/claude.md se cambió a mano, y esa versión no está en el último commit. Pregunta antes de reemplazarlo y luego ejecuta el comando otra vez con --replace ${json.error.details.replace}`);
  assert.equal((await brain(["pack", "claude", "--replace", json.error.details.replace, "--brain", dir, "--now", NOW, "--json"])).code, 0);
});

test("a switch that is off says in Spanish what to say and what to run, and its data stays the same", async (context) => {
  const dir = await spanishCopy(context);
  const check = (name: string) => brain(["switch", "check", name, "--brain", dir, "--json"]);
  const { json } = await check("gmail");
  assert.equal(json.error.message, "El acceso a Gmail está desactivado, así que no se lee nada de ahí ni se le envía nada. Para activarlo, di «activa Gmail» en la sesión con tu agente, o ejecuta: brain switch on gmail");
  assert.deepEqual(json.error.details, { switch: "gmail", label: "Gmail", turn_on: "brain switch on gmail" });
  assert.match((await check("database:clients")).json.error.message, /^El acceso a la base de datos conectada clients está desactivado, .*«activa la base de datos conectada clients»/);
  assert.equal(await said(dir, ["switch", "on", "gmail"]), "Acceso a Gmail: activado\n");
  assert.equal(await said(dir, ["switch", "on", "gmail"]), "El acceso a Gmail ya está activado\n");
  assert.equal(await said(dir, ["switch", "check", "gmail"]), "El acceso a Gmail está activado\n");
  assert.match(await said(dir, ["switch"]), /^activado: Gmail\ndesactivado: Google Drive\n/);
});

test("modules, databases and source rules answer in Spanish, with the same data", async (context) => {
  const dir = await spanishCopy(context);
  assert.match(await said(dir, ["modules"]), /^(?:(?:activado: {3}|desactivado:) \S+(?: \(falta: .+\))?\n)+$/);
  assert.equal(await said(dir, ["modules", "off", "orgs"]), "orgs: desactivado\n");
  assert.equal(await said(dir, ["modules", "off", "orgs"]), "orgs ya está desactivado\n");
  const add = ["database", "add", "clients", "--title", "Clients list", "--app", "notion", "--area", "area-2m7c4h8n", "--purpose", "Who we work with", "--write", "no", "--id", "9b8a7c6d5e4f4a3b9c2d1e0f9a8b7c6d"];
  assert.equal(await said(dir, add), "Clients list (clients): añadida\n");
  const known = await brain(["database", "known", "clients", "--brain", dir, "--json"]);
  assert.equal(known.json.data.action, "unchanged");
  assert.equal(await said(dir, ["database", "remove", "clients"]), "Clients list (clients): quitada\n");
  const rule = join(dir, "..", "rule.json");
  await writeFile(rule, JSON.stringify({ take: "tagged mail", tag: "Label_1", tag_name: "Brain", area: "area-2m7c4h8n", when: "asked" }));
  const made = await brain(["pull", "rule", "gmail", "--input", rule, "--brain", dir, "--now", NOW]);
  assert.equal(made.stdout, "Regla de gmail: creada\n", made.stderr);
});

const ASCII = /^[\x20-\x7e]*$/;

test("saving a token speaks Spanish, and an item saved in one language is read and removed in the other", async () => {
  const items = new Map<string, string>();
  const heard: string[] = [];
  const of = (args: readonly string[]) => `${args[args.indexOf("-s") + 1]}/${args[args.indexOf("-a") + 1]}`;
  const process_: StoreProcess = {
    say(text) { heard.push(text); },
    async interactive(_file, args) { heard.push(args[args.indexOf("-l") + 1]!); items.set(of(args), `ntn_${"Synthetic0Owner".repeat(3)}`); return 0; },
    async run(_file, args, options) {
      if (args[0] === "-i") {
        const [, service, account, value] = /"-s" "([^"]+)" "-a" "([^"]+)".* "([^"]+)"\n$/.exec(options!.input!)!;
        items.set(`${service}/${account}`, value!);
        return { code: 0, stdout: "", stderr: "" };
      }
      const value = items.get(of(args));
      if (value === undefined) return { code: 44, stdout: "", stderr: "" };
      if (args[0] === "delete-generic-password") items.delete(of(args));
      return { code: 0, stdout: `${value}\n`, stderr: "" };
    },
  };
  const store = keychain(process_);
  await inLanguage("es", () => store.prompt(notionTokenItem("/brain")));
  assert.match(heard[0]!, /^Pega el token de tu integración de Notion: .*\nmacOS lo pide dos veces y lo llama contraseña: primero "password data for new item" y luego "retype password for new item"\.\n/);
  assert.equal(heard[1], "Ultimate Brain: tu token de Notion (por comprobar)");
  assert.notEqual(await store.read(notionTokenItem("/brain")), null);
  assert.deepEqual(await store.remove(notionTokenItem("/brain")), { removed: true, message: "" });
  assert.equal(items.size, 0);

  inLanguage("es", () => {
    for (const item of [tokenItem("/brain"), notionTokenItem("/brain")]) for (const each of [item, checkedItem(item)]) assert.match(each.label, ASCII);
    assert.match(NOTION_SECRET.guide.win32, /Windows lo pide una vez: "Pega el token de tu integración de Notion"\./);
    assert.match(windowsScripts(notionTokenItem("/brain")).prompt, /-Prompt 'Pega el token de tu integración de Notion'/);
    assert.match(windowsScripts(tokenItem("/brain")).prompt, /-Prompt 'Pega el token de claude setup-token'/);
    assert.match(copyLeftMessage("eu.ultimate-brain.claude-token.new"), /en el Llavero, como eu\.ultimate-brain\.claude-token\.new: .* brain schedule token set o brain schedule token remove$/);
    assert.match(copyLeftMessage("eu.ultimate-brain/notion-token.new/a", notionTokenItem("/brain")), /en el Administrador de credenciales, .* brain notion token set o brain notion token remove$/);
    assert.equal(saysFor("refused"), "Esta vez Notion se lee y se escribe a través de tu agente: Notion dejó de aceptar el token del cerebro.");
    assert.equal(saysFor("not-set"), "");
    const output = new SetupTokenOutput();
    output.push(`Token: sk-ant-oat01-${"a1B2".repeat(12)}\n`);
    assert.match(output.flush(), /\(el token: guardado, no se muestra\)/);
  });
});

test("brain notion token set refuses in Spanish, with the same reason, and saves nothing", async (context) => {
  const dir = await spanishCopy(context);
  const before = await readFile(join(dir, "brain.json"), "utf8");
  const storeWith = (problem: string): SecureStore => ({
    available: true,
    async prompt(_item: StoreItem) { return { problem, copyLeft: null }; },
    async read() { return null; },
    async presence() { return "missing"; },
    async remove() { return { removed: false, message: "" }; },
  });
  const set = async (problem: string, terminal = true): Promise<Json> => {
    const out: string[] = [];
    const io = { write: (value: string) => out.push(value) };
    await runCli(["notion", "token", "set", "--brain", dir, "--now", NOW, "--json"], { io: { stdout: io, stderr: io }, env: { PATH: process.env.PATH }, homeDirectory: join(dir, ".."), secureStore: storeWith(problem), terminal });
    return JSON.parse(out.join("")).error;
  };
  const wrong = await set("not-notion");
  assert.deepEqual([wrong.code, wrong.details], ["INPUT_INVALID", { reason: "not-notion" }]);
  assert.equal(wrong.message, "El cerebro no puede usar ese token: no es un token de Notion, que empieza por ntn_. No se te pide la contraseña de tu equipo. No se guardó nada; si ya habías guardado un token, sigue en uso. Luego ejecuta brain notion token set otra vez.");
  assert.match((await set("top-page-not-shared")).message, /no pudo leer 0 de las bases de datos de tu cerebro\. .*•••/);
  assert.match((await set("empty", false)).message, /^Ejecuta brain notion token set en una terminal tuya/);
  assert.equal(await readFile(join(dir, "brain.json"), "utf8"), before);
});
