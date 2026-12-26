import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { mkdtemp, readFile, realpath, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test, type TestContext } from "node:test";
import { promisify } from "node:util";

import { runCli } from "../src/cli.ts";
import { fitLine, LINE_CHARS } from "../src/commands/status-line.ts";
import { attentionOf, currentWarnings, fingerprinted, type AttentionInput } from "../src/lib/attention.ts";
import { PUSH_RECORD_PATH, recordFailedPush, saidPushReason } from "../src/lib/backup.ts";
import { briefWarnings } from "../src/lib/brief-failure.ts";
import { failuresOf, leftOutWords, saidFailures } from "../src/lib/inputs-counts.ts";
import type { Ledger } from "../src/lib/inputs-ledger.ts";
import { withoutFreshnessLine } from "../src/lib/report-freshness.ts";
import { savedMessage } from "../src/lib/save-first.ts";
import { setInstalledProductRootForTests } from "../src/lib/skills.ts";
import { inLanguage, LANGUAGES } from "../src/text/language.ts";
import { freshnessTexts, orphanTexts, statusLineTexts, statusTexts, trackedTexts, versionTexts, withEnglish } from "../src/text/status.ts";
import { fixtureCopy, testPackageRoot } from "./helpers.ts";

const exec = promisify(execFile);
const ROOT = join(import.meta.dirname, "..");
const CHECK: string = "../scripts/language-check.mjs";
interface Found { shape: string; kept: boolean }
const { hardcoded, textsOf, usesCatalog } = await import(CHECK) as {
  hardcoded: () => Promise<Array<{ path: string }>>;
  textsOf: (path: string, source: string, rules: { codes: Set<string>; names: Set<string> }) => Found[];
  usesCatalog: (source: string) => boolean;
};
const NOW = "2026-12-24T10:00:00Z";

const FILES = [
  ...["attention", "backup", "branch", "brief-failure", "version-check", "inputs-counts", "scan-warnings", "orphans", "tracked-tasks", "save-first", "repo-health", "notion-settle", "notion-tasks", "skills-competing", "report-freshness", "unreadable"].map((name) => `src/lib/${name}.ts`),
  ...["status", "status-line", "ack"].map((name) => `src/commands/${name}.ts`),
];

const ENGLISH_GONE = [
  "${} not backed up",
  "${} not saved",
  "each page has toggle headings but none named \"Area brain brief\" or \"Project brief\"; name one so, then say \"write the brief again\".",
  "the template's toggles never appeared on the new page; add \"Project brief\" and \"Decision log\" toggle headings, then say \"write the brief again\".",
];

const TODAYS_FINGERPRINTS: Readonly<Record<string, string>> = {
  "notion-token": "a478cd84454cb06befb4de839860b89e9d0cff1583f9379d388a24f7d87ad6c6",
  "backup-ahead": "ddbab99af36f407fd36d9276830a10a01647a5b58ee555b47379f69aab5baaf2",
  "backup-uncommitted": "07e3ea9a3fd75fe526520cbf1c1508ee13af389f0728e5a9f0e170041db7f5d6",
  "run-waiting:catch-up": "6c18ba993061c57e7622312d15870edc67f0543c0756ffd825c3a55a909e1e58",
  "schedule-not-installed:catch-up": "6c17dd7858286a8516a0b67d4e568e05cfcbf8e168302ab32d070b16f72c5195",
  "schedule-mismatch": "edc27c9ac3d09f09827521b0cc3cc6d40bb4f4461fbad4ded99b7992b78e7628",
  "schedule-not-recorded": "c39d9a2d2138960fca1d6d28236ddb510d6331fbacd49abe022fdcd247265618",
  "schedule-offer": "81b6cb2d896b5d320e8f084b09c53fbe5744de2f7602cef58070b8c809a761a3",
  "schedule-old-entries": "a1d14f4a5828a91ec3ca35018d7dacd15d28fb130178d259691daccacff6c338",
  "secret-scan-hook": "acfa1162b34bc20cb0befa53aa33dcc6136593d3d381831a849f57eba04e6a2d",
  "repo-not-found:acme-api": "efa454ea5775ff23962ef72f732327200c7ed54f20d4d04f63245baaec3d9cd2",
  "version-mismatch": "f4af8a5d965c1f57026f0084de79117603e8bb6964c8141acfa569d17dd39f20",
  "skills-drift": "6f5e3fe1f00102925a827e3165f0ed760419a48730954a65eb81677f4993fc3e",
  "skills-competing": "08e3f466ed2f75ffb89ad2cd64eb80e9272dac3da1b99b5a5d0f670211f045cd",
  "backlog": "5258b79fe1c47a37863db21c463dde81d79db4d5d7871224323f3fb8f9da8117",
  "tasks-status": "ef58caae838ce20c5f05cd80ca391c1de7b06f59d975e22ab511e49de62c675f",
  "captures-waiting": "d55f8c2bec8ef54e9b9cd14d6dc814c21cabbf1576c4d3e2727f2838589ca309",
  "tasks-orphaned": "c33b9e5aecb7bfd67710141d0a9190325a0bce744c961dc764c8ab731f0f910a",
  "brief-not-written:write-refused": "6cdcc2e2ade37300e52efce7ae10325c6cdffe4eed1cff51fe8e1fe82ae16df4",
};

function everyWarning(): AttentionInput {
  const slot = "2026-12-07T08:00:00Z";
  return {
    config: { settings: { schedule: "on" }, notion: {} },
    host: "h",
    branchWarning: null,
    backup: { working: "main", uncommitted: 2, upstream: { name: "origin/main", commit: "a".repeat(40) }, ahead: 3, push_failed: null, unreadable: [] },
    setupFinished: true,
    suppressionProblems: 0,
    skills: { state: "drift", drift: ["brain-sync/SKILL.md"], competing: [{ kind: "global", name: "brain-sync", path: "~/.claude/skills/brain-sync" }] },
    skillsMessage: null,
    version: { check: { state: "space_older", running: "0.24.0", recorded: "0.24.0", template: "0030", newest_migration: "0032", open_migration: null, fix: null }, ...withEnglish(() => versionTexts().space_older(2)) },
    schedule: {
      block: {
        agent: "claude", entry: { installed: false, matches: false, old: ["com.old"] }, token: null, paused: null,
        jobs: { "catch-up": { slot: { days: null, at: ["08:00"] }, installed: false, last: { outcome: "waiting", where: "here", slot, says: "Q1" }, missed: [] }, "weekly-review": { slot: null, installed: null, last: null, missed: [] } },
      },
      latestLocal: null, offer: true,
      lineFailures: { "catch-up": null, "weekly-review": null },
    } as unknown as AttentionInput["schedule"],
    weeklyUnfinished: null,
    backlog: true,
    changedHook: { path: ".git/hooks/pre-commit", digest: "d1" },
    repos: [{ name: "acme-api", path: "/gone/acme-api", found: false }],
    tasksStatusNote: statusTexts.all.en.tasks_status("Won't Do", "2026-12-01T12:00:00Z"),
    packs: [],
    captures: ["one.md", "two.md"],
    orphanedTasks: [{ key: "k1", note: "per-3h8w2n6c", title: null, kept: null }],
    briefs: [{ id: "prj-5v8k2m7c", type: "project", title: "Acme website", reason: "WRITE_REFUSED", notion_code: null }],
    modules: {},
    prerequisites: null,
    notionToken: { name: "brain", state: "missing", refused: null } as unknown as AttentionInput["notionToken"],
  };
}

test("the area's files hold no text of their own, and no Spanish", async () => {
  assert.deepEqual((await hardcoded()).filter(({ path }) => FILES.includes(path)), []);
  for (const path of FILES) {
    const source = await readFile(join(ROOT, path), "utf8");
    assert.doesNotMatch(source, /[áéíóúüñ¿¡«»]/i, path);
    if (usesCatalog(source)) continue;
    const own = textsOf(path, source, { codes: new Set(), names: new Set() }).filter(({ kept }) => !kept);
    assert.deepEqual(own.map(({ shape }) => shape), [], path);
  }
});

test("the English that had to be cut differently reads as before", () => {
  const brief = (reason: "SECTION_NOT_FOUND" | "TEMPLATE_NOT_APPLIED") => briefWarnings([{ id: "prj-5v8k2m7c", type: "project", title: "Acme", reason, notion_code: null }])[0]!.message;
  assert.ok(brief("SECTION_NOT_FOUND").endsWith(ENGLISH_GONE[2]!));
  assert.ok(brief("TEMPLATE_NOT_APPLIED").endsWith(ENGLISH_GONE[3]!));
  const line = statusLineTexts();
  assert.deepEqual([line.ahead(1), line.ahead(3), line.uncommitted(1), line.uncommitted(2)], ["1 change not backed up", "3 changes not backed up", "1 note not saved", "2 notes not saved"]);
});

test("a warning has one fingerprint in both languages, the one it had before Spanish", () => {
  for (const language of LANGUAGES) {
    const found = inLanguage(language, () => fingerprinted(everyWarning()));
    assert.deepEqual(Object.fromEntries(found.map(({ key, fingerprint }) => [key, fingerprint.replace("sha256:", "")])), TODAYS_FINGERPRINTS, language);
  }
});

test("a warning silenced in one language stays silent in the other", () => {
  for (const [silenced, spoken] of [["en", "es"], ["es", "en"]] as const) {
    const acknowledged = Object.fromEntries(inLanguage(silenced, () => fingerprinted(everyWarning())).map(({ key, fingerprint }) => [key, { fingerprint, at: NOW }]));
    const input = inLanguage(spoken, everyWarning);
    const attention = inLanguage(spoken, () => attentionOf({ ...input, config: { ...input.config, acknowledged } }));
    assert.deepEqual(attention.warnings, []);
    assert.equal(attention.acknowledged.length, Object.keys(TODAYS_FINGERPRINTS).length);
  }
});

test("each warning is in Spanish, with the dates and the names it had", () => {
  const messages = inLanguage("es", () => new Map(currentWarnings(everyWarning()).map(({ key, message }) => [key, message])));
  assert.equal(messages.get("backup-ahead"), "3 cambios aún sin copia de seguridad: di «arregla mi copia de seguridad».");
  assert.equal(messages.get("version-mismatch"), "A tu espacio de Notion le faltan 2 actualizaciones: di «aplica las actualizaciones de Notion».");
  assert.equal(messages.get("run-waiting:catch-up"), "Ponte al día te necesita: Q1");
  const english = new Map(currentWarnings(everyWarning()).map(({ key, message }) => [key, message]));
  for (const [key, message] of messages) if (key !== "tasks-status") assert.notEqual(message, english.get(key), key);

  const slot = new Date(2026, 11, 7, 8, 0).toISOString();
  const input = everyWarning();
  const run = (last: unknown, missed: string[], failures: string) => currentWarnings({
    ...input,
    schedule: {
      ...input.schedule,
      block: { ...input.schedule.block, jobs: { ...input.schedule.block.jobs, "weekly-review": { slot: null, installed: null, last, missed } } },
      lineFailures: { "catch-up": null, "weekly-review": { failed: 2, failures } },
    } as unknown as AttentionInput["schedule"],
  }).filter(({ key }) => key.endsWith(":weekly-review")).map(({ message }) => message);
  const complete = { outcome: "complete", where: "here", slot };
  assert.deepEqual(run(complete, [slot, slot], "Notion login; lint error"), [
    "The weekly review at Mon 7 Dec at 08:00 had 2 failures: Notion login; lint error.",
    'The weekly review didn\'t run on Mon 7 Dec at 08:00 (and 1 earlier): say "weekly review" to run it now, or "skip it".',
  ]);
  assert.deepEqual(inLanguage("es", () => run(complete, [slot, slot], "Notion login; lint error")), [
    "La revisión semanal del lun 7 dic a las 08:00 tuvo 2 fallos: inicio de sesión en Notion; lint error.",
    "No se ejecutó la revisión semanal el lun 7 dic a las 08:00 (y otra vez antes): di «revisión semanal» para hacerlo ahora, o «sáltalo».",
  ]);
});

test("the log's failures stay English whatever the setting, and are translated when shown", () => {
  const ledger = {
    places: { "drop-folder": { state: "failed" }, notion: { state: "failed", reason: "unreachable" } },
    inputs: { one: { kind: "file", outcome: "deferred", reason: "gone" }, two: { kind: "capture", outcome: "deferred", reason: "unreadable" } },
    steps_failed: ["publish"],
  } as unknown as Ledger;
  const logged = ["Notion unreachable", "drop folder", "1 not read", "1 not taken in", "publish"];
  for (const language of LANGUAGES) assert.deepEqual(inLanguage(language, () => failuresOf(ledger)), logged);
  assert.equal(saidFailures(logged.join("; ")), logged.join("; "));
  assert.equal(inLanguage("es", () => saidFailures(logged.join("; "))), "no se pudo conectar con Notion; carpeta para tus archivos; 1 sin leer; 1 sin procesar; publish");
  assert.equal(inLanguage("es", () => leftOutWords(2, ["notion:login"])), "no dio cuenta de todo: 2 entradas sin revisar, inicio de sesión en Notion");
  assert.equal(inLanguage("es", () => savedMessage("catch-up")), "Your changes, saved before the catch-up");
});

test("a failed push is recorded in English and said in either language", async (context) => {
  const dir = await realpath(await mkdtemp(join(tmpdir(), "text-status-push-")));
  context.after(() => rm(dir, { recursive: true, force: true, maxRetries: 10, retryDelay: 50 }));
  await exec("git", ["init", "-q"], { cwd: dir });
  const reason = await inLanguage("es", () => recordFailedPush(dir, new Date(NOW), new Error("rejected")));
  assert.equal(reason, "no backup is set up");
  assert.equal(JSON.parse(await readFile(join(dir, PUSH_RECORD_PATH), "utf8")).reason, reason);
  assert.equal(saidPushReason(reason), reason);
  assert.equal(inLanguage("es", () => saidPushReason(reason)), "no hay ninguna copia de seguridad configurada");
});

test("a report's freshness line is taken off in both languages, whatever the setting", () => {
  const body = "## Where it stands\n\nStale: no. Refresh this report.\n";
  for (const written of LANGUAGES) {
    const { stale, unknown } = freshnessTexts.all[written];
    for (const label of [stale("person per-3h8w2n6c (x)"), unknown]) {
      for (const read of LANGUAGES) assert.equal(inLanguage(read, () => withoutFreshnessLine(`${label}\n\n${body}`)), body, label);
    }
  }
  assert.equal(withoutFreshnessLine(body), body);
});

test("the status line keeps to 60 characters in Spanish, with each item alone and with any others", () => {
  inLanguage("es", () => {
    const said = statusLineTexts();
    const jobs = Object.values(said.jobs);
    const items = [
      said.recovery, ...Object.values(said.trust), ...Object.values(said.backup), said.ahead(1234), said.uncommitted(1234), said.cannot_sign_in,
      ...jobs.flatMap((job) => [said.failed(job), said.missed(job), said.needs_you(job)]), said.decisions(1), said.decisions(1234), said.week(1234),
    ];
    for (const item of items) {
      assert.ok(said.line(item, 99).length <= LINE_CHARS, item);
      for (const other of items) {
        const fitted = fitLine([item, other, ...items]);
        assert.ok(fitted.line!.length <= LINE_CHARS, fitted.line!);
        assert.ok(fitted.line!.startsWith(`Cerebro: ${item}`), fitted.line!);
      }
    }
    assert.equal(fitLine(["fuera de su rama", "falta la revisión semanal"]).line, "Cerebro: fuera de su rama · falta la revisión semanal");
  });
});

test("the Spanish end of a proposal's title leaves most of its 120 characters to the name", () => {
  const { es } = orphanTexts.all;
  const tracked = trackedTexts.all.es;
  const states = [tracked.gone.title, tracked.unreadable.title, tracked.status.title("In progress")];
  for (const tail of [es.no_page.title(""), es.no_note.title(""), ...states.map((state) => tracked.title("", state))]) assert.ok(tail.length <= 60, tail);
});

async function world(context: TestContext) {
  const dir = await realpath(await fixtureCopy(context));
  const home = await realpath(await mkdtemp(join(tmpdir(), "text-status-home-")));
  context.after(() => rm(home, { recursive: true, force: true, maxRetries: 10, retryDelay: 50 }));
  await exec("git", ["init", "-q"], { cwd: dir });
  setInstalledProductRootForTests(await testPackageRoot());
  const config = JSON.parse(await readFile(join(dir, "brain.json"), "utf8"));
  const schema = join(home, "tasks-schema.json");
  await writeFile(schema, JSON.stringify({ database: config.notion.tasks.database, property: config.notion.tasks.properties.status, as_of: "2026-12-01T12:00:00Z", options: ["Done"] }));
  const cli = async (...args: string[]) => {
    const out: string[] = [];
    await runCli([...args, "--brain", dir, "--now", NOW], {
      io: { stdout: { write: (value) => out.push(String(value)) }, stderr: { write: () => undefined } },
      env: { PATH: process.env.PATH }, homeDirectory: home, hostname: "this-host",
    });
    return out.join("");
  };
  return { schema, cli, json: async (...args: string[]) => JSON.parse(await cli(...args, "--json")) };
}

test("ack in English, then Spanish: the warning stays quiet, and status speaks Spanish", async (context) => {
  const { schema, cli, json } = await world(context);
  const status = () => json("status", "--tasks-schema", schema);
  const shown = async () => (await status()).data.attention.warnings as Array<{ key: string; message: string }>;
  const english = (await shown()).find(({ key }) => key === "tasks-status")!.message;
  assert.equal((await status()).data.tasks_status_note, english);
  assert.equal((await json("config", "set", "settings.language", '"es"')).ok, true);
  const spanish = (await shown()).find(({ key }) => key === "tasks-status")!.message;
  assert.equal(spanish, statusTexts.all.es.tasks_status("Won't Do", "2026-12-01T12:00:00Z"));
  assert.equal((await status()).data.tasks_status_note, spanish);
  assert.equal(await cli("ack", "tasks-status", "--tasks-schema", schema), "Anotado: el aviso tasks-status no se muestra hasta que cambie algo.\n");
  assert.ok(!(await shown()).some(({ key }) => key === "tasks-status"));
  assert.match(await cli("status"), /^Cerebro de: .+\nNotas: \d+$/m);
  const refused = await json("ack", "run-missed:catch-up");
  assert.equal(refused.error.code, "NOT_ACKNOWLEDGEABLE");
  assert.match(refused.error.message, /«sáltalo»/);
  await json("config", "unset", "settings.language");
  assert.ok(!(await shown()).some(({ key }) => key === "tasks-status"), "silenced in Spanish, quiet in English");
});

test("the branch warning prints only its own two fields", async (context) => {
  const { json } = await world(context);
  await json("config", "set", "settings.language", '"es"');
  const dir = (await json("status")).brain as string;
  const git = (...args: string[]) => exec("git", ["-c", "user.name=Test", "-c", "user.email=test@example.com", ...args], { cwd: dir });
  await git("checkout", "-q", "-B", "main");
  await git("commit", "-q", "--no-verify", "--allow-empty", "-m", "one");
  await git("checkout", "-q", "-b", "add-notes");
  const { warnings } = await json("status");
  assert.deepEqual(warnings.find(({ code }: { code: string }) => code === "BRAIN_OFF_WORKING_BRANCH"), {
    code: "BRAIN_OFF_WORKING_BRANCH", message: "El cerebro está en la rama add-notes, no en su rama de trabajo main. Di «arregla mi copia de seguridad».",
  });
});
