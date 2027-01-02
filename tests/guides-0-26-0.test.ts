import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { test } from "node:test";

const root = join(import.meta.dirname, "..");
const read = async (path: string) => (await readFile(join(root, path), "utf8")).replaceAll("\r\n", "\n");
const GUIDES = [
  "brain/brain-howto/references/guide.md", "brain/brain-howto/references/es/guide.md", "brain/brain-howto/references/everyday-guide.md", "brain/brain-howto/references/es/everyday-guide.md",
  "docs/setup.md", "docs/es/setup.md", "README.md", "docs/es/README.md", "docs/chatgpt.md", "docs/meetings-from-other-tools.md", "PRIVACY.md",
];
const LEFT = /Notion Brain Assistant|[Cc]ontext pack|[Pp]aquetes? de contexto|Claude Desktop|`packs\/`|brain (?:pack|mcp)\b|Fix this\b|\bAccepted at\b/;
const SAYS_IT_LEFT = /0\.26\.0|no longer|ya no (?:son|forman|es)|earlier version|versiones anteriores|[Ii]f you made a|[Ss]i (?:creaste|hiciste) (?:un|tu)|uploaded|subiste|subido|makes no new|no crea|no hace (?:más|paquetes)/;

function leftAndNotSaid(text: string): string[] {
  let heading = "";
  return text.split("\n").filter((line) => {
    if (/^#+ /.test(line)) heading = line;
    return LEFT.test(line) && !SAYS_IT_LEFT.test(line) && !SAYS_IT_LEFT.test(heading);
  });
}

test("no guide names what left in 0.26.0 as something there is, in either language (0194, 0195)", async () => {
  for (const path of GUIDES) {
    const text = await read(path);
    assert.deepEqual(leftAndNotSaid(text), [], path);
  }
  for (const planted of ["Click the button of your Notion Brain Assistant.", "Say \"make a context pack\" for ChatGPT.", "Pide un paquete de contexto."]) assert.equal(leftAndNotSaid(`## The daily phrases\n${planted}`).length, 1, planted);
});

const WITHOUT: Array<[path: string, heading: string, says: RegExp[]]> = [
  ["brain/brain-howto/references/guide.md", "## Your Notion token", [/\*\*Without it, on Notion's hosted connection\*\*/, /what you write in Notion doesn't come in/, /adds the tasks a catch-up makes/]],
  ["brain/brain-howto/references/es/guide.md", "## Tu token de Notion", [/\*\*Sin él, con la conexión alojada de Notion\*\*/, /lo que escribes en Notion no entra/, /añade a tu Notion las tareas que salen de un Ponte al día/]],
  ["docs/setup.md", "## Your Notion token", [/On Notion's hosted connection the brain can't catch up/, /A scheduled run doesn't read Notion/]],
  ["docs/es/setup.md", "## Tu token de Notion", [/Con la conexión alojada de Notion, el cerebro no puede ponerse al día/, /Una ejecución programada no lee Notion/]],
];
const DOES_IT_ANYWAY = /reads and writes Notion (?:for the brain |itself )?through your agent|your agent keeps doing (?:this|the work) as before|lee y escribe en Notion (?:para el cerebro |a través de tu agente)|tu agente lo sigue haciendo como antes/;

test("each guide says what a brain with no token can't do on the hosted connection, and none says the agent does it all the same (0199)", async () => {
  for (const [path, heading, says] of WITHOUT) {
    const text = await read(path);
    const part = text.slice(text.indexOf(`\n${heading}\n`) + 1).split(/\n## /)[0]!;
    for (const words of says) assert.match(part, words, path);
  }
  for (const path of GUIDES) assert.doesNotMatch(await read(path), DOES_IT_ANYWAY, path);
});

test("only a private copy on GitHub is called a backup, and going on without it is offered (0199)", async () => {
  for (const [path, counts, without] of [
    ["brain/brain-howto/references/guide.md", "Only a private copy on GitHub counts as your backup", "go on without it"],
    ["brain/brain-howto/references/es/guide.md", "Solo una copia privada en GitHub cuenta como copia de seguridad", "sigue sin ella"],
    ["docs/setup.md", "It is the only copy that counts as a backup", "go on without it"],
    ["docs/es/setup.md", "Es la única copia que cuenta como copia de seguridad", "sigue sin ella"],
  ] as const) {
    const text = await read(path);
    assert.ok(text.includes(counts) && text.includes(without), path);
  }
});

test("no guide says that a folder's plan or issues become Notion tasks, and both say what a yes to a link does in two parts (0203)", async () => {
  for (const path of GUIDES) {
    assert.doesNotMatch(await read(path), /plan can become (?:separate )?tasks|plan acordado puede convertirse|"1, 2"|“1, 2”|«1, 2»/, path);
  }
});

const PROMISE_EN = /next (?:\*\*)?[“"]?catch[- ]up|next (?:publish|sync)\b|catch-up (?:then )?(?:takes|took|applies|writes|fills|reads|offers|asks)|[Ss]ync with Notion|weekly review (?:writes|is written)|what you(?:'ve| have) marked ready|[“"*]Catch up/i;
const PROMISE_ES = /pr[óo]xim[oa] (?:«)?(?:ponte al día|sincronización|vez que se publi)|ponte al día (?:lo |la |las |los |te )?(?:procesa|aplica|escribe|lee|rellena|ofrece|toma|pregunta)|sincroniza con Notion|«Ponte al día»|publica (?:tu|el) cerebro|lo que marcaste como Listo/i;
const TOKEN_CONDITION = /needs (?:\[)?(?:your|a) Notion token|hace falta (?:\[)?tu token de Notion|necesita un token de Notion/;
const SAID_ONCE = /Notion token(?:\]\([^)]*\))? wherever this (?:guide|page) says that a catch-up|token de Notion(?:\]\([^)]*\))? donde esta (?:guía|página) dice que un Ponte al día/;
const NOT_ABOUT_READING_NOTION: Record<string, RegExp> = {
  "brain/brain-howto/references/guide.md": /^#+ (?:Setting up your brain|Mail you label in Gmail|Your brain on another computer|Updating, and uninstalling)$/,
  "brain/brain-howto/references/es/guide.md": /^#+ (?:Configurar tu cerebro|Correo que etiquetas en Gmail|Tu cerebro en otro equipo|Actualizar y desinstalar)$/,
  "brain/brain-howto/references/everyday-guide.md": /^$/,
  "brain/brain-howto/references/es/everyday-guide.md": /^#+ Los nombres de las skills/,
  "docs/setup.md": /^#+ (?:Your brain is in a folder your Mac protects|What a scheduled run may not change|A missed run|Mail you label in Gmail|The Free plan's limit|What each version changed|Going back to an earlier version)/,
  "docs/es/setup.md": /^#+ (?:Tu cerebro está en una carpeta que tu Mac protege|Qué no puede cambiar una ejecución|Una ejecución que faltó|Correo que etiquetas en Gmail|El límite del plan gratuito|Qué cambió en cada versión|Volver a una versión anterior)/,
  "docs/chatgpt.md": /^$/,
  "docs/meetings-from-other-tools.md": /^$/,
  "notion/pasting-the-minutes-prompt.md": /^$/,
};

function promisesWithNoCondition(text: string, promise: RegExp, exempt: RegExp): string[] {
  if (SAID_ONCE.test(text.split("\n").slice(0, 32).join("\n"))) return [];
  const parts: Array<{ heading: string; lines: string[] }> = [{ heading: "", lines: [] }];
  let fenced = false;
  for (const line of text.split("\n")) {
    if (/^\s*```/.test(line)) fenced = !fenced;
    if (!fenced && /^#+ /.test(line)) parts.push({ heading: line, lines: [] });
    else parts.at(-1)!.lines.push(line);
  }
  return parts.filter(({ heading, lines }) => !exempt.test(heading) && !TOKEN_CONDITION.test(lines.join("\n")) && lines.some((line) => promise.test(line))).map(({ heading }) => heading);
}

test("each part of a guide that says what a catch-up reads in Notion, or what is published, says that it needs the token (0199)", async () => {
  for (const [path, exempt] of Object.entries(NOT_ABOUT_READING_NOTION)) {
    assert.deepEqual(promisesWithNoCondition(await read(path), path.includes("/es/") ? PROMISE_ES : PROMISE_EN, exempt), [], path);
  }
  assert.deepEqual(promisesWithNoCondition("## Your review\nThen set it Ready. The next catch-up takes it in.", PROMISE_EN, /^$/), ["## Your review"]);
  assert.deepEqual(promisesWithNoCondition(`${"\n".repeat(40)}Your brain needs your Notion token wherever this page says that a catch-up reads Notion.\n## Your review\nThe next catch-up takes it in.`, PROMISE_EN, /^$/), ["## Your review"]);
  assert.deepEqual(promisesWithNoCondition("## Tu revisión\nEl próximo Ponte al día la procesa.", PROMISE_ES, /^$/), ["## Tu revisión"]);
});

test("the lines on the schedule and on sharing a note again each say it themselves", async () => {
  for (const [path, lines] of [["docs/setup.md", [/^12\. \*\*The schedule\./, /^    - \*\*What runs\./, /^- \*\*To share it again:/]], ["docs/es/setup.md", [/^12\. \*\*El horario\./, /^    - \*\*Qué se ejecuta\./, /^- \*\*Para compartirla otra vez:/]], ["docs/meetings-from-other-tools.md", [/^Open the meeting, read the minutes/]]] as const) {
    const all = (await read(path)).split("\n");
    for (const start of lines) assert.match(all.find((line) => start.test(line)) ?? "", TOKEN_CONDITION, `${path}: ${start}`);
  }
});

test("every computer moves with 0.25.0 first, and leaves it out only for a brain that needs 0.26.0 or later", async () => {
  assert.match(await read("docs/setup.md"), /Leave `@0\.25\.0` out of the second line only when a message says that this brain's skills need 0\.26\.0 or later/);
  assert.match(await read("docs/es/setup.md"), /Quita `@0\.25\.0` de la segunda línea solo cuando un mensaje dice que las skills de este cerebro necesitan la 0\.26\.0 o una versión posterior/);
});

test("the guides say once, near the top, that reading and publishing need the token, and not where it works without one (0199)", async () => {
  for (const [path, withoutIt] of [
    ["brain/brain-howto/references/guide.md", ["## Adding things", "## A note that stays on your computer"]],
    ["brain/brain-howto/references/everyday-guide.md", ["## What to say each day"]],
    ["docs/setup.md", []],
  ] as const) {
    const english = await read(path);
    const spanish = await read(path.startsWith("docs/") ? path.replace("docs/", "docs/es/") : path.replace("references/", "references/es/"));
    for (const text of [english, spanish]) {
      assert.match(text.split("\n").slice(0, 32).join("\n"), SAID_ONCE, path);
      assert.equal(text.match(new RegExp(SAID_ONCE, "g"))?.length, 1, path);
    }
    for (const heading of withoutIt) {
      assert.ok(english.includes(`\n${heading}\n`), `${path}: ${heading}`);
      assert.doesNotMatch(english.split(`\n${heading}\n`)[1]!.split(/\n##+ /)[0]!, /hosted connection/, `${path}: ${heading}`);
    }
  }
});

test("with the brain on more than one computer, each one pulls before its upgrade, the first too, and before the step back", async () => {
  for (const [path, heading, skip, steps, stop, error, move, back, pointer] of [
    ["docs/setup.md", "### The same brain on more than one computer", /^Skip this if your brain is on one computer\./m, [/^1\. \*\*On the computer you last worked on,\*\* say "fix my backup"/m, /^2\. \*\*On the computer you upgrade first,\*\* run this line/m, /git pull --ff-only/, /^3\. \*\*On each of the others,\*\* run the same line first/m], /ends with "Not backed up".*stop before the other computers/, /^\*\*If Git shows an error,\*\* don't upgrade that computer yet/m, /On each one, the first too, run `git pull --ff-only`/, /^4\. \*\*On each of your other computers,\*\*.*run `git pull --ff-only` in your brain's folder first/m, /## Updating later\n\n\*\*Is your brain on more than one computer\?\*\*/],
    ["docs/es/setup.md", "### El mismo cerebro en más de un equipo", /^Sáltate esto si tu cerebro está en un solo equipo\./m, [/^1\. \*\*En el equipo donde trabajaste por última vez,\*\* di «arregla mi copia de seguridad»/m, /^2\. \*\*En el equipo que actualizas primero,\*\* ejecuta esta línea/m, /git pull --ff-only/, /^3\. \*\*En cada uno de los demás,\*\* ejecuta antes la misma línea/m], /termina con «Sin copia de seguridad».*para antes de seguir con los demás/, /^\*\*Si Git muestra un error,\*\* no actualices todavía ese equipo/m, /En cada uno, también en el primero, ejecuta `git pull --ff-only`/, /^4\. \*\*En cada uno de tus otros equipos,\*\*.*ejecuta antes `git pull --ff-only` en la carpeta/m, /## Actualizar más adelante\n\n\*\*¿Tu cerebro está en más de un equipo\?\*\*/],
  ] as const) {
    const text = await read(path);
    const part = (text.split(`\n${heading}\n`)[1] ?? "").split("\n### ")[0]!;
    assert.match(part, skip, path);
    const places = steps.map((step) => part.search(step));
    assert.ok(places.every((place, at) => place > (places[at - 1] ?? -1)), `${path}: ${places}`);
    for (const words of [stop, error]) assert.match(part, words, path);
    assert.doesNotMatch(part.slice(part.search(error)), /fix my backup|arregla mi copia/, path);
    for (const words of [move, back, pointer]) assert.match(text, words, path);
  }
  for (const [path, anchor] of [["guide.md", "setup.md#the-same-brain-on-more-than-one-computer"], ["es/guide.md", "es/setup.md#el-mismo-cerebro-en-más-de-un-equipo"]] as const) assert.ok((await read(`brain/brain-howto/references/${path}`)).includes(`/docs/${anchor})`), path);
});

test("the guides say that the owner's words go in at once, and that a tool's different value is asked about in one question (0196 §2)", async () => {
  for (const [path, words, copied, asked] of [
    ["brain/brain-howto/references/guide.md", "**What you tell it yourself goes in at once,** as Reviewed", "stays Draft until you confirm it", "your agent asks first, with several in one question"],
    ["brain/brain-howto/references/es/guide.md", "**Lo que le dices tú entra enseguida,** como Revisado", "se queda en Borrador hasta que lo confirmas", "tu agente pregunta antes, y junta varios en una sola pregunta"],
  ] as const) {
    const text = await read(path);
    for (const said of [words, copied, asked]) assert.ok(text.includes(said), `${path}: ${said}`);
  }
});
