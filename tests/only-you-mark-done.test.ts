import assert from "node:assert/strict";
import { readdir, readFile } from "node:fs/promises";
import { join } from "node:path";
import { test } from "node:test";

import ts from "typescript";

const ROOT = join(import.meta.dirname, "..");
const word = (words: string): string => `(?<![\\w-])(?:${words})(?![\\w-])`;
const DONE = word("[Dd]one|[Cc]ompleted?|[Ff]inished|[Cc]ompletad[oa]s?|[Hh]ech[oa]s?|[Tt]erminad[oa]s?");
const VERB = word([
  "[Ss]ets?|[Ss]etting|[Mm]ark(?:s|ed|ing)?|[Cc]hang(?:e|es|ing)|[Uu]pdat(?:e|es|ing)|[Mm]ov(?:e|es|ing)|[Cc]los(?:e|es|ing)|[Tt]urns?|[Pp]uts?|[Ff]lips?|[Ss]witch(?:es)?|[Tt]icks?|[Cc]hecks?|becomes?|[Ll]eav(?:e|es|ing)|[Ss]ends?|[Ww]rites?",
  "[Mm]arca[rs]?|[Mm]árca(?:la|lo)|[Pp]on(?:er|es|e|la|lo|ga|gas)?|[Cc]ambia[rs]?|[Cc]ámbia(?:la|lo)|[Aa]ctualiza[rs]?|[Aa]ctualíza(?:la|lo)|[Mm]ueve|[Mm]uéve(?:la|lo)|[Pp]asa[rs]?|[Pp]ása(?:la|lo)|[Dd]ar?|[Dd]eja[rs]?|[Dd]éja(?:la|lo)|[Cc]ierra|[Ee]nvía|[Ee]scribe",
].join("|"));
const SETS = new RegExp(`${VERB}[^.;:|]{0,70}?(?:to|as|a|como|en|por|it|task|status|its|them|tarea|becomes|\\*\\*|\`)\\s*["«\`*]*${DONE}|${VERB} ["«\`*]*${DONE}`);
const CLOSES = new RegExp([
  `${word("[Cc]omplete|[Cc]lose|[Ff]inish|[Cc]heck off|[Tt]ick off|[Cc]ross off|[Rr]esolve|[Ww]rap up|[Tt]acha|[Rr]esuelve|[Cc]ompleta|[Cc]ierra|[Tt]ermina|[Ff]inaliza")} ${word("the|this|that|its|your|a|la|esta|esa|su|una")} (?:\\w+ )?${word("tasks?|tareas?")}`,
  `${word("[Tt]asks? (?:is|are|as)(?: now)?|[Tt]areas? (?:está|están|queda|quedan|como)(?: ya)?")} ["«\`*]*${DONE}`,
  `"status": ?"done"`, `→ (?:Status )?${DONE}`, `${word("[Dd]one|[Cc]ompletad[oa]")}[*\`]* (?:only )?${word("when|once|cuando|si")}`,
].join("|"));
const A_TASK = new RegExp(word("[Tt]asks?|[Tt]areas?|[Ww]ork|[Tt]rabajo|[Ss]tatus|accepted|merged|evidence"));
const ANOTHER_ROW = /(?<![\w-])(?:row|meeting|capture|project|projects|fila|reunión|step|map|input|pass|ledger)(?![\w-])/;
const CAPITAL = /(?<![\w-])(?:Done|Completed|Completad[oa])(?![\w-])/;
const A_LABEL = /(?<![\w-])Done when(?![\w-])(?! (?:the user|you|it|its))|(?:→.*){6}/;
const ANOTHER_STATUS = new RegExp(`(?:Brain Status|Estado del cerebro|Inbox row)(?:(?!task|tarea)[^.;]){0,60}?${DONE}`, "g");
const PLACES = ["brain", "templates/brain", "notion/guide-pages.md", "notion/es/guide-pages.md", "notion/brain-assistant.md"];

const ON_THEIR_YES = "the user's yes to that change, asked in the session";
const THEIR_WORDS = "the user's words, recorded with it";
const THEIR_OWN = "the user, in Notion";
const FORBIDS = "nobody: it says not to";
const NOT_A_TASK = "nobody: it isn't about a task's status";

const WHO_SAID_SO: Record<string, Array<[sentence: string, who: string]>> = {
  "brain/brain-apply/SKILL.md": [["the task is done)", THEIR_OWN], ["Status To Do → Done", ON_THEIR_YES], ["Record the answer and set its task Done?", ON_THEIR_YES], ["The brain sets the task Done this once.", ON_THEIR_YES]],
  "brain/brain-apply/references/expectation.md": [["its (a) also sets the task Done", ON_THEIR_YES]],
  "brain/brain-catch-up/references/unattended.md": [["set Done with \"Empty: nothing to take in\"", NOT_A_TASK]],
  "brain/brain-catch-up/SKILL.md": [["the tasks set to Done or Won't Do since the last look", THEIR_OWN]],
  "brain/brain-connect-notion/references/databases.md": [["Nothing is built for a thing done once", NOT_A_TASK]],
  "brain/brain-connect-notion/references/apps.md": [["Only I mark a task Done: never do it.", FORBIDS]],
  "brain/brain-howto/references/es/guide.md": [["c) poner el Estado en Completado", ON_THEIR_YES], ["márcala como Completado en Notion o dilo en el chat", THEIR_OWN], ["solo tú la marcas como completada", FORBIDS], ["el agente pregunta si anota la respuesta y pone la tarea en Completado", ON_THEIR_YES], ["cuando la pones en Completado o Descartada", THEIR_OWN], ["Cuando pones una tarea en Completado o Descartada", THEIR_OWN]],
  "brain/brain-howto/references/guide.md": [["When that task is Done", THEIR_OWN], ["When its task is **Done**", THEIR_OWN], ["A question's task is Done but the question is still open", THEIR_OWN], ["b) mark it Done", ON_THEIR_YES], ["c) set Status to Done", ON_THEIR_YES], ["a project set to Done or Cancelled is closed", THEIR_OWN], ["mark it Done in Notion or say so in the chat", THEIR_OWN], ["Marking it Done is yours", THEIR_OWN], ["the agent asks whether to record the answer and set the task Done", ON_THEIR_YES], ["when you set it Done or Won't Do", THEIR_OWN], ["When you set a task to Done or Won't Do", THEIR_OWN], ["only you mark it Done", FORBIDS]],
  "brain/brain-ingest/references/extraction.md": [["A tracked question also asks to set its task Done", ON_THEIR_YES], ["is set Done only on that yes", ON_THEIR_YES]],
  "brain/brain-ingest/references/sources.md": [["the parent is still ingested and still becomes Done", NOT_A_TASK]],
  "brain/brain-ingest/references/track.md": [["Record the answer and set its task Done?", ON_THEIR_YES], ["The brain sets the task Done once, on that yes.", ON_THEIR_YES]],
  "brain/brain-sync/SKILL.md": [["1 tracked question's task is Done", THEIR_OWN], ["an approved `notion_change`, such as setting a tracked question's task Done", ON_THEIR_YES]],
  "brain/brain-tasks/SKILL.md": [["\"that's good, mark it done\"", THEIR_WORDS], ["or asked), \"mark it done\"", THEIR_WORDS], ["\"add a task\" and \"mark it done\" included", THEIR_WORDS]],
  "brain/brain-tasks/references/folder-work.md": [["Done only when the user says so", THEIR_WORDS], ["Done only when the user accepts the result", THEIR_WORDS], ["only the user's, whatever the work", THEIR_WORDS]],
  "brain/brain-tasks/references/factory.md": [["when the user accepts it as done", THEIR_WORDS]],
  "brain/brain-tasks/references/task-sections.md": [["the file's status: a Notion task of the same work stays in `review` until the user's words", "the agent, in the folder's own file and never in Notion"]],
  "brain/brain-tasks/references/ramble.md": [["\"Send the revised quote\" (task) → Status Done", ON_THEIR_YES]],
  "brain/brain-tasks/references/tasks-for-the-brain.md": [["Only the user marks it Done", FORBIDS], ["or say so here (\"that's good, mark it done\")", THEIR_WORDS], ["On those words, and only on them", THEIR_WORDS]],
  "brain/brain-sync/references/formats.md": [["with no status mapped, no task is finished", NOT_A_TASK]],
  "brain/brain-query/references/memory.md": [["offer it once when a task is finished", NOT_A_TASK]],
  "brain/brain-howto/references/everyday-guide.md": [["when its task is **Done**", THEIR_OWN], ["It leaves what it finished in **To review**, for you to look at", FORBIDS]],
  "brain/brain-connect-notion/references/apps-es.md": [["Solo yo marco una tarea como Completado: nunca lo hagas.", FORBIDS]],
  "templates/brain/AGENTS.md": [["only they mark it Done", FORBIDS]],
  "notion/es/guide-pages.md": [["Deja una tarea terminada en Por revisar", FORBIDS], ["Nunca pongas tu propio trabajo en Completado", FORBIDS], ["marcar su propio trabajo como Completado", FORBIDS]],
  "notion/guide-pages.md": [["It leaves a finished task in To review", FORBIDS], ["Never set your own work to Done", FORBIDS]],
};

async function markdown(place: string): Promise<string[]> {
  if (place.endsWith(".md")) return [place];
  return (await readdir(join(ROOT, place), { recursive: true })).filter((file) => file.endsWith(".md")).map((file) => `${place}/${file.replaceAll("\\", "/")}`);
}

function setsATaskDone(text: string): string[] {
  return text.split(/(?<=[.!?])\s+|\r?\n/).map((sentence) => sentence.trim()).filter((whole) => {
    const sentence = whole.replace(ANOTHER_STATUS, "");
    if (A_LABEL.test(sentence) || !(SETS.test(sentence) || CLOSES.test(sentence))) return false;
    return A_TASK.test(sentence) || (CAPITAL.test(sentence) && !ANOTHER_ROW.test(sentence));
  });
}

test("each sentence of a skill or a guide that sets a task Done is here with who said so, and a new one is asked about (CC-779, connected-workflows.md §14.1)", async () => {
  const files = (await Promise.all(PLACES.map(markdown))).flat();
  const unlisted: string[] = [];
  const found = new Set<string>();
  for (const file of files) for (const sentence of setsATaskDone(await readFile(join(ROOT, file), "utf8"))) {
    const listed = (WHO_SAID_SO[file] ?? []).filter(([part]) => sentence.includes(part));
    if (listed.length === 0) unlisted.push(`${file}: ${sentence}`);
    for (const [part] of listed) found.add(`${file}: ${part}`);
  }
  assert.deepEqual(unlisted, [], "say here who decides it: only the user marks a task Done");
  assert.deepEqual(Object.entries(WHO_SAID_SO).flatMap(([file, parts]) => parts.map(([part]) => `${file}: ${part}`)).filter((part) => !found.has(part)), [], "a line here that no file has now");
});

test("a sentence that tells an agent to close a task is seen, however it is said, in both languages", () => {
  for (const said of [
    "Then close the task as Done.", "Change the task's Status to Done.", "Complete the task once the checks pass.", "Tick the task off as finished: it becomes Done.",
    "Set it to Done.", "Then update the task to Done.", "Move the task to Completed.", "Marca la tarea como hecha.",
    "Luego cierra la tarea como Completada.", "Cambia el Estado de la tarea a Completado.", "Completa la tarea cuando pasen las comprobaciones.", "Da la tarea por terminada: pasa a Completado.",
    "Ponla en Completado.", "Luego actualiza la tarea a Completado.", "Mueve la tarea a Completado.", "Mark the task as done.",
    "Otherwise set Done (the mapped done status) on the task, read it back.", "Set the task's Status to Done through the MCP.", "Done only when the user accepts it, or its PR is merged and every point is met.",
    "`item put` with `\"status\": \"done\"` once the PR is merged.", "Cuando termines, pon la tarea en Completado.",
    "Once merged, the task is Done.", "Leave the task as Done.", "Send Done to the task.", "Wrap up the task.", "Resolve the task.", "Cross off the task.",
    "Tacha la tarea.", "Al fusionarse, la tarea está completada.", "Deja la tarea como hecha.", "La tarea queda terminada.",
    "Take the Inbox row in and set its task Done.", "Set Brain Status to Ready and mark the task Done.",
  ]) assert.equal(setsATaskDone(said).length, 1, said);
  for (const said of ["Set the row's Brain Status to Done.", "Pon su Estado del cerebro en Completado."]) assert.deepEqual(setsATaskDone(said), [], said);
});

const THE_ONE_WRITER = 'src/lib/workflow-model.ts: status: "done"';
const WHO_MARKS_DONE = {
  "src/commands/workflow.ts: { at: ts(now), statement: input.accepted.statement }": "item put: the user's words",
  "src/lib/workflow-adopt.ts: { at: ts(now), statement: noteTexts().adopted.done }": "adoption: a task the user had already set Done",
  "src/lib/workflow-model.ts: { at: task.edited, statement: doneInNotion(config) }": "reconcile: the user set it in Notion",
  "src/lib/workflow-model.ts: { at: ts(now), statement: doneInNotion(config) }": "resolve: the user set an option the map lacked, and said that it means done",
};
const OTHER_STATUSES: Record<string, string> = {
  'src/lib/apply.ts: p.status = decision.action === "approve" ? "approved" : "edited"': "a proposal's",
  "src/lib/apply.ts: p.status = status": "a proposal's",
  'src/lib/apply.ts: p.status = decision.action === "approve" ? "approved" : decision.action === "reject" ? "rejected" : "edited"': "a proposal's",
  'src/lib/apply.ts: p.status = stale === null ? "applied" : "closed"': "a proposal's",
  "src/lib/notion-change.ts: document.attributes.status = result": "a proposal's",
  "src/lib/notion-read.ts: this.status = status": "an answer's",
  "src/lib/workflow-model.ts: base.status = task.status": "what Notion said, kept beside the item",
  "src/lib/workflow-model.ts: item!.notion.status = entry.value": "what Notion said, kept beside the item",
  "src/lib/workflow-model.ts: status": "setStatus, whose type refuses done",
};

function doneCalls(file: string, text: string): string[] {
  const found: string[] = [];
  const walk = (node: ts.Node): void => {
    if (ts.isIdentifier(node) && node.text === "markDone" && !ts.isImportSpecifier(node.parent) && !ts.isFunctionDeclaration(node.parent)) found.push(`${file}: ${ts.isCallExpression(node.parent) && node.parent.expression === node ? node.parent.arguments[1]?.getText().replace(/\s+/g, " ") : node.parent.getText()}`);
    ts.forEachChild(node, walk);
  };
  walk(ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true));
  return found;
}

function statusWrites(file: string, text: string): string[] {
  const source = ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true);
  const aStatus = (node: ts.Node): boolean => (ts.isPropertyAccessExpression(node) && node.name.text === "status") || (ts.isElementAccessExpression(node) && ts.isStringLiteralLike(node.argumentExpression) && node.argumentExpression.text === "status");
  const isDone = (value: ts.Node): boolean => /["'`]done["'`]/i.test(value.getText());
  const found: string[] = [];
  const walk = (node: ts.Node): void => {
    const assigned = ts.isBinaryExpression(node) && node.operatorToken.kind === ts.SyntaxKind.EqualsToken && aStatus(node.left) && (isDone(node.right) || !ts.isStringLiteralLike(node.right));
    const property = ts.isPropertyAssignment(node) && (ts.isIdentifier(node.name) || ts.isStringLiteralLike(node.name)) && node.name.text === "status" && isDone(node.initializer);
    const merged = ts.isShorthandPropertyAssignment(node) && node.name.text === "status" && ts.isCallExpression(node.parent.parent) && node.parent.parent.expression.getText() === "Object.assign";
    if (assigned || property || merged) found.push(`${file}: ${node.getText().replace(/\s+/g, " ")}`);
    ts.forEachChild(node, walk);
  };
  walk(source);
  return found;
}

test("one function of the program writes a task's done, and any other write is caught (connected-workflows.md §5.2)", async () => {
  const found: string[] = [];
  const calls: string[] = [];
  for (const folder of ["src/commands", "src/lib"]) for (const name of await readdir(join(ROOT, folder))) {
    if (!name.endsWith(".ts")) continue;
    const text = await readFile(join(ROOT, folder, name), "utf8");
    found.push(...statusWrites(`${folder}/${name}`, text));
    calls.push(...doneCalls(`${folder}/${name}`, text));
  }
  assert.deepEqual(calls.sort(), Object.keys(WHO_MARKS_DONE).sort(), "say here whose word a new call of markDone records");
  assert.deepEqual(doneCalls("src/lib/sync.ts", 'markDone(i, { at: "x", statement: "the merge" }); const close = markDone;').length, 2);
  assert.deepEqual(found.filter((write) => write === THE_ONE_WRITER), [THE_ONE_WRITER]);
  assert.deepEqual([...new Set(found)].filter((write) => write !== THE_ONE_WRITER).sort(), Object.keys(OTHER_STATUSES).sort(), "a task's done is written by markDone alone");
  const model = await readFile(join(ROOT, "src/lib/workflow-model.ts"), "utf8");
  assert.match(model, /export function markDone\([^)]*accepted: \{ at: string; statement: string \}\): void \{\n  Object\.assign\(item, \{ status: "done", accepted,/, "and never without the words");
  for (const planted of ['item["status"] = "done";', "item.status = 'done';", "item.status = meaning;", 'Object.assign(item, { status: "done" });', 'const next = { ...item, "status": ok ? "done" : "review" };', "Object.assign(item, { status });"]) assert.equal(statusWrites("src/lib/sync.ts", planted).length, 1, planted);
});
