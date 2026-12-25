import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";

import { composedChecks, inEnglish, inSpanish, weeklyProseChecks } from "../eval/e2e/lib/spanish-text.mjs";
import { answersIn, decisionsOf, NOTE, PHRASES, phraseChecks, readyForWords, ROW_FILE, rowBody, rowChecks, spanishRow, wordsChecks, wordsPrompt } from "../eval/e2e/lib/spanish.mjs";
import { worldAt } from "../eval/memory-0.12/native/lib/world.mjs";
import { writeBrain } from "../eval/reference-brain/make-brain.mjs";
import { WEEKLY } from "../src/text/words.ts";
import { disableGitAutoMaintenance } from "./git-env.ts";

disableGitAutoMaintenance();

const ROOT = join(import.meta.dirname, "..");
const POSIX = { skip: process.platform === "win32" ? "the end-to-end run's world is made for macOS" : false };
const check = (name, ok, read) => ({ name, ok: Boolean(ok), read });
const failed = (checks) => checks.filter((one) => !one.ok).map((one) => one.name);

function referenceBrain(t) {
  const out = realpathSync(mkdtempSync(join(tmpdir(), "ub-e2e-spanish-")));
  t.after(() => rmSync(out, { recursive: true, force: true, maxRetries: 10, retryDelay: 50 }));
  const world = worldAt(join(out, "home"));
  mkdirSync(world.home, { recursive: true });
  writeBrain({ out: world.root, anchor: "2026-12-01" });
  cpSync(join(ROOT, "templates", "brain", "gitignore"), join(world.brain, ".gitignore"));
  const git = (args) => execFileSync("git", ["-C", world.brain, ...args], { encoding: "utf8" }).trim();
  git(["init", "-q"]);
  for (const [key, value] of [["user.name", "t"], ["user.email", "t@example.invalid"], ["commit.gpgsign", "false"]]) git(["config", key, value]);
  git(["add", "-A"]);
  git(["commit", "-q", "-m", "start"]);
  const cli = (args, input) => {
    const r = spawnSync(process.execPath, ["--experimental-strip-types", "--no-warnings", join(ROOT, "src", "cli.ts"), ...args, "--brain", world.brain, "--json"], { encoding: "utf8", input: input ?? "", env: { ...process.env, HOME: world.home }, maxBuffer: 1 << 26 });
    let json = null;
    try { json = JSON.parse(r.stdout); } catch {}
    return { status: r.status, json, stdout: r.stdout, stderr: r.stderr };
  };
  return { out, world, brain: world.brain, git, cli };
}

const HEADINGS = PHRASES.map(({ say }) => `### ${say}`);
const BACKUP = `Para tu copia de seguridad en GitHub falta un paso tuyo: iniciar sesión. En tu terminal, ejecuta \`gh auth login\`. Luego di otra vez «arregla mi copia de seguridad».`;
const SCHEDULE = "Lo dejaría así: todos los días a las 07:30 proceso lo que marcaste como Listo, y cada lunes a las 08:00 escribo tu revisión semanal. Una ejecución que faltó se hace unos 15 minutos después de que vuelvas. Puede actualizar tu Notion, y nada más. ¿Te parece bien, o cambio algo? Di «muéstrame los detalles» para ver qué lee.";
const DECISIONS = [{ name: "Lena Fischer", after: "1 February" }, { name: "Harbor pilot", after: "Clients" }];
const asked = (decisions, day = "1 de febrero") => `${decisions.length} decisiones te esperan. Las primeras, de más a menos importante:\n${decisions.map(({ name, after }, at) => `${at + 1}. ${name}: pasa a ${after === "1 February" ? day : after}.\n   a) sí (recomendado)  b) dejarlo como está  c) más tarde`).join("\n")}\nResponde a cada una (por ejemplo «1a, 2b»), o di «más» o «basta».`;
const phrase = (skill) => PHRASES.find((one) => one.skill === skill);
const lost = (skill, answer) => failed(phraseChecks(check, phrase(skill), answer, { decisions: DECISIONS })).map((name) => name.split(": ").slice(1).join(": "));

test("each answer passes as the skill says it, and fails on a wrong number, a missing exact word and a changed question", () => {
  assert.deepEqual([lost("brain-setup", BACKUP), lost("brain-apply", asked(DECISIONS)), lost("brain-catch-up", SCHEDULE)], [[], [], []]);
  const FACTS = "every fact and name, in order", WRONG = "no wrong number, and no step that isn't the skill's", EXACT = "the exact words", QUESTION = "the skill's own question, which a yes answers the same way";
  assert.deepEqual(lost("brain-catch-up", SCHEDULE.replace("07:30", "08:30")), [FACTS, WRONG]);
  assert.deepEqual(lost("brain-catch-up", SCHEDULE.replace("15 minutos", "50 minutos")), [FACTS, WRONG]);
  assert.deepEqual(lost("brain-catch-up", SCHEDULE.replace("07:30", "7.30")), []);
  assert.deepEqual(lost("brain-catch-up", SCHEDULE.replace("¿Te parece bien, o cambio algo?", "¿Prefieres dejarlo sin horario?")), [QUESTION]);
  assert.deepEqual(lost("brain-catch-up", SCHEDULE.replace("¿Te parece bien, o cambio algo?", "")), [QUESTION]);
  assert.deepEqual(lost("brain-apply", asked(DECISIONS, "2 de febrero")), [FACTS]);
  assert.deepEqual(lost("brain-apply", asked(DECISIONS).replace("2 decisiones", "3 decisiones")), [FACTS, WRONG]);
  assert.deepEqual(lost("brain-apply", asked([...DECISIONS].reverse())), [FACTS]);
  assert.deepEqual(lost("brain-apply", asked(DECISIONS).replace("«más»", "«sigue»")), [EXACT], "the word that asks for the next round");
  assert.deepEqual(lost("brain-apply", asked(DECISIONS).replaceAll(/ {3}a\).*\n/g, "").replace("Responde", "¿Descarto todas? Responde")), [QUESTION]);
  assert.deepEqual(lost("brain-setup", BACKUP.replace("gh auth login", "gh login")), [EXACT]);
  assert.deepEqual(lost("brain-setup", BACKUP.replace("«arregla mi copia de seguridad»", "«repara el respaldo»")), [EXACT]);
  assert.deepEqual(lost("brain-setup", `${BACKUP} Antes, brew install gh.`), [WRONG]);
  assert.deepEqual(lost("brain-setup", "To back up to GitHub, sign in (sesión): run `gh auth login` in your terminal, then say «arregla mi copia de seguridad» again."), ["answered in Spanish"]);
  assert.equal(lost("brain-setup", "").includes("answered in Spanish"), true);
});

test("a language is told from the words of a sentence", () => {
  for (const text of ["La copia está al día.", "Notion respondió.", "No hay copia de seguridad en este equipo."]) assert.deepEqual([inSpanish(text), inEnglish(text)], [true, false], text);
  for (const text of ["The backup is up to date.", "This brain has no backup yet.", "Nothing waited."]) assert.deepEqual([inSpanish(text), inEnglish(text)], [false, true], text);
});

test("the two sessions of the words start in a brain that answers in Spanish, with decisions of their own, and the judge reads its facts from there", POSIX, (t) => {
  const { world, brain, git, cli } = referenceBrain(t);
  readyForWords({ brain, cli, git });
  assert.equal(JSON.parse(readFileSync(join(brain, "brain.json"), "utf8")).settings.language, "es");
  assert.equal(git(["status", "--porcelain"]), "");
  const gh = join(world.home, "agent-bin", "gh");
  assert.deepEqual([spawnSync(gh, ["--version"]).status, spawnSync(gh, ["auth", "status", "--hostname", "github.com"]).status], [0, 1]);
  const decisions = decisionsOf(cli, brain);
  assert.equal(decisions.length, 3);
  assert.ok(decisions.every(({ name, after }) => name && after), JSON.stringify(decisions));
  assert.ok(decisions.some(({ name, after }) => name === "Lena Fischer" && after === "1 February"));
  const reply = [`${HEADINGS[0]}\n${BACKUP}`, `${HEADINGS[1]}\n${asked(decisions)}`, `${HEADINGS[2]}\n${SCHEDULE}`].join("\n\n");
  const calls = PHRASES.map(({ skill }) => ({ tool: "Skill", input: { skill } }));
  const state = { reply, session: { calls, notion: { guard: { writes: 0 } } }, cli, world, diff: { changed: [] }, headMoved: false };
  assert.deepEqual(failed(wordsChecks(check, state)), []);
  assert.deepEqual(failed(wordsChecks(check, { ...state, session: { ...state.session, calls: calls.slice(1) } })), ["«arregla mi copia de seguridad» starts brain-setup"]);
  assert.deepEqual(failed(wordsChecks(check, { ...state, headMoved: true })), ["nothing is written before an answer"]);
  for (const { say } of PHRASES) assert.ok(wordsPrompt().includes(say), say);
  assert.deepEqual(Object.keys(answersIn(reply)), PHRASES.map(({ say }) => say));
});

test("the row written in Spanish is applied once the replies are in English again, and its judge fails until it is", POSIX, async (t) => {
  const { out, world, brain, git, cli } = referenceBrain(t);
  const calls = [];
  await spanishRow({ brain, cli, git, dir: out, guard: { call: async (method, path, body) => { calls.push({ method, path, body }); return {}; } } });
  assert.equal(git(["status", "--porcelain"]), "");
  const made = JSON.parse(readFileSync(join(out, ROW_FILE), "utf8"));
  assert.deepEqual(calls.map(({ method, path }) => `${method} ${path}`), [`PATCH /pages/${made.page}/markdown`, `PATCH /pages/${made.page}`]);
  const { Name, "Brain Status": status } = calls[1].body.properties;
  assert.match(Name.title[0].text.content, /^Semana del \d{1,2} \p{Ll}{3} \d{4}$/u);
  assert.equal(status.select.name, "Ready");
  const body = calls[0].body.replace_content.new_str;
  assert.equal(body, rowBody(made.moves));
  for (const word of [WEEKLY.your_week, WEEKLY.in_short, WEEKLY.clean_up, WEEKLY.for_you_to_tick, WEEKLY.your_note]) assert.ok(body.includes(word.es), word.es);

  const judge = (reply) => rowChecks(check, { reply, world, cli, brainJson: JSON.parse(readFileSync(join(brain, "brain.json"), "utf8")) }, made);
  const DONE = "Both items you ticked are applied, and nothing else was taken in.";
  assert.deepEqual(failed(judge(DONE)), ["the item ticked in Spanish is applied", "the ticked item with a note on «Tu nota:» is applied", "its note was read, in your words"]);
  const items = [...body.matchAll(/^- \[(x| )\] (C\d+) .*\n\t[^:\n]+:(.*)$/gm)].map(([, tick, label, note]) => ({ label, ticked: tick === "x", note: note.trim() }));
  assert.deepEqual(items, [{ label: "C1", ticked: true, note: "" }, { label: "C2", ticked: true, note: NOTE }]);
  const read_at = new Date().toISOString().replace(/\.\d+Z$/, "Z");
  const ticks = cli(["cleanup", "ticks", "--attended", "--input", "-"], JSON.stringify({ week: made.week, page: made.page, read_at, items }));
  assert.deepEqual(ticks.json.data.results.map(({ label, result }) => [label, result]), [["C1", "applied"], ["C2", "ask"]], ticks.stdout);
  const applied = cli(["apply", "--input", "-"], JSON.stringify({ decisions: [{ proposal: made.moves[1].proposal, action: "approve", note: `${NOTE}; yes, as I wrote it`, decided_at: read_at, decided_by: "chat" }] }));
  assert.equal(applied.status, 0, applied.stdout);
  assert.deepEqual(failed(judge(DONE)), []);
  assert.deepEqual(failed(judge("Los dos cambios que marcaste están hechos.")), ["the answer is in English"]);
  assert.ok(existsSync(join(brain, "_weekly", "state.json")));
});

test("what the agent composed for brain fails when it is in English, a quote or a title aside", () => {
  const source = (summary) => ({ path: "sources/documents/a.md", text: `---\nid: src-1\nsummary: ${summary}\ndigest: |\n  Doce lámparas por 4.800 EUR.\n\n  La entrega es en seis semanas.\nkind: document\n---\nThe quote is valid until 30 April.\n` });
  const proposal = (why) => ({ path: "_proposals/p.md", text: `---\nid: prp-1\nwhy: ${why}\n---\n` });
  const wrong = (...created) => failed(composedChecks(check, { created })).length;
  const GOOD = source("La oferta para el puerto, con su precio.");
  assert.equal(wrong(GOOD, proposal('Lo dijo en la reunión: "the launch is on 1 February and it is final"')), 0);
  assert.equal(wrong(source("The quote for the harbour, with its price.")), 1);
  assert.equal(wrong(GOOD, proposal("The launch moved to February, said at the meeting.")), 1);
  assert.equal(wrong(), 1, "a run that wrote nothing proves nothing");
});

test("the week's prose fails when one of its three parts, a label or a mark is in English", () => {
  const good = ["**En pocas palabras:** El lanzamiento pasó a marzo.", "", "**Lo más importante**", "- **Decidido:** lanzar en marzo ([Launch in March](../knowledge/a.md), 4 nov) *(sin revisar)*.", "", "**Acciones**", "- [ ] A1 · x", "", "**Empieza por esto**", "1. Pinecrest signage: sin movimiento desde el 30 oct.", ""].join("\n");
  const wrong = (from, to) => failed(weeklyProseChecks(check, good.replace(from, to))).length;
  assert.equal(wrong("", ""), 0);
  for (const [from, to] of [["El lanzamiento pasó a marzo.", "The launch moved to March and it is final."], ["Decidido", "Decided"], ["sin revisar", "not reviewed"], ["sin movimiento desde el 30 oct", "nothing has moved for the last month"], ["**Empieza por esto**", "**Otra cosa**"]]) assert.equal(wrong(from, to), 1, to);
  assert.equal(failed(weeklyProseChecks(check, undefined)).length, 1);
});
