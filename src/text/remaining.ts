import { texts } from "./language.ts";
import { PHRASES } from "./words.ts";

const count = (n: number, one: string, many = `${one}s`): string => `${n} ${n === 1 ? one : many}`;
const several = (one: string, many: string) => (n: number): string => (n === 1 ? one : many);
const conY = (parts: readonly string[]): string => parts.join(" y ");

const FILE_ACTIONS: Readonly<Record<string, string>> = { created: "creado", updated: "actualizado", unchanged: "sin cambios", removed: "quitado", skipped: "sin tocar" };
const inSpanish = (action: string): string => FILE_ACTIONS[action] ?? action;

const PRIVATE_KINDS: Readonly<Record<string, string>> = { key: "clave", email: "correo", "home-path": "ruta de tu carpeta personal", path: "ruta", id: "id", name: "nombre" };

type HeldWork = "publish" | "pull" | "write";
type NotReadKind = "database" | "page" | "views" | "sections" | "view_tab";

export const noteTexts = texts({
  view: { brief: "brief", decision_log: "decision log" },
  proposal: {
    came_in: (source: string) => `What came in from ${source}`,
    waiting: (source: string) => `Notes from ${source} waiting for your review`,
    add: (title: string, parts: string) => `${title}: add ${parts}`,
    deferred_from: "Deferred from",
    review_document: (title: string) => `Review the Document "${title}"`,
  },
  linked: {
    people: (n: number) => (n === 1 ? "person" : "people"),
    projects: (n: number) => (n === 1 ? "project" : "projects"),
    attendees: (n: number) => (n === 1 ? "attendee" : "attendees"),
    deciders: (n: number) => (n === 1 ? "decider" : "deciders"),
    aliases: (n: number) => (n === 1 ? "alias" : "aliases"),
    tags: (n: number) => (n === 1 ? "tag" : "tags"),
  },
  excluded: {
    no_summary: "No summary: it rested on content you excluded.",
    title: (input: string, items: number) => `Exclusion cleanup: ${input}: ${items} ${items === 1 ? "item" : "items"}`,
    why: "You excluded content from this input. Decide what happens to what already rests on it.",
  },
  adopted: {
    done: "Done before adoption",
    from: (where: string, status: string) => `Adopted from ${where} (${status} there)`,
  },
  status: { todo: "to do", in_progress: "in progress", waiting: "waiting", review: "in review", done: "done", dropped: "dropped" },
}, {
  view: { brief: "resumen", decision_log: "registro de decisiones" },
  proposal: {
    came_in: (source) => `Lo que llegó de ${source}`,
    waiting: (source) => `Notas de ${source} que esperan tu revisión`,
    add: (title, parts) => `${title}: añadir ${parts}`,
    deferred_from: "Aplazado de",
    review_document: (title) => `Revisar el Documento «${title}»`,
  },
  linked: {
    people: several("persona", "personas"),
    projects: several("proyecto", "proyectos"),
    attendees: several("asistente", "asistentes"),
    deciders: several("persona que decide", "personas que deciden"),
    aliases: several("alias", "alias"),
    tags: several("etiqueta", "etiquetas"),
  },
  excluded: {
    no_summary: "Sin resumen: se basaba en contenido que excluiste.",
    title: (input, items) => `Limpieza de lo excluido: ${input}: ${count(items, "elemento")}`,
    why: "Excluiste contenido de esta entrada. Decide qué pasa con lo que ya se basa en ese contenido.",
  },
  adopted: {
    done: "Completada antes de la adopción",
    from: (where, status) => `Adoptada de ${where} (allí: ${status})`,
  },
  status: { todo: "por hacer", in_progress: "en curso", waiting: "en espera", review: "en revisión", done: "completada", dropped: "descartada" },
});

export const documentTexts = texts({
  inferred: " (AI inference)",
  ambiguous: " (ambiguous)",
  no_tables: "> Converted by MarkItDown, which doesn't keep a PDF's tables: a table in the original reads as lines of values here.",
  garbled: (n: number) => (n === 1 ? "1 line the scan couldn't read is left out here; the brain keeps it." : `${n} lines the scan couldn't read are left out here; the brain keeps them.`),
}, {
  inferred: " (deducido por la IA)",
  ambiguous: " (ambiguo)",
  no_tables: "> Convertido con MarkItDown, que no conserva las tablas de un PDF: aquí, una tabla del original se lee como líneas de valores.",
  garbled: (n) => (n === 1 ? "Aquí falta 1 línea que no se pudo leer en el escaneo; el cerebro la conserva." : `Aquí faltan ${n} líneas que no se pudieron leer en el escaneo; el cerebro las conserva.`),
});

export const warningTexts = texts({
  orphan: (title: string, note: string, key: string) => `The task "${title}" waits for its note ${note}, which was never saved: in a session, say "${PHRASES.drop_it.en}" (brain sync sends --drop ${key}).`,
  scope_waits: (note: string, write: string) => `${note}: the Scope of a task made in Notion waits to be written in a session (brain sync sends --body-written ${write} once it is)`,
  records_busy: (record: string) => `Another brain command is writing ${record}: run the command again`,
  publish_busy: "Another brain sync publish is writing to Notion: run the command again once it ends",
  log_line: (path: string, line: number) => `${path} line ${line} can't be read as a log line and was left out`,
  relation_cut: (page: string, property: string) => `Page ${page}: Notion returned only part of ${property}; it is left out and not compared. Read the property in full to compare it.`,
}, {
  orphan: (title, note, key) => `La tarea «${title}» espera su nota ${note}, que nunca se guardó: en una sesión, di «${PHRASES.drop_it.es}» (brain sync sends --drop ${key}).`,
  scope_waits: (note, write) => `${note}: falta escribir en una sesión el Alcance de una tarea creada en Notion (después, brain sync sends --body-written ${write})`,
  records_busy: (record) => `Otro comando del cerebro está escribiendo ${record}: ejecuta el comando otra vez`,
  publish_busy: "Otro brain sync publish está escribiendo en Notion: ejecuta el comando otra vez cuando termine",
  log_line: (path, line) => `La línea ${line} de ${path} no se puede leer como una línea del registro y se dejó fuera`,
  relation_cut: (page, property) => `Página ${page}: Notion devolvió solo una parte de ${property}; se deja fuera y no se compara. Lee la propiedad completa para compararla.`,
});

export const linkWriteTexts = texts({
  what: "The link",
  next: (again: string) => `Nothing is left in this folder to recover from. Fix the cause, copy out what you want to keep from a file named as changed, then run ${again}: it writes its own files afresh and keeps the rest of AGENTS.md and CLAUDE.md`,
}, {
  what: "El enlace",
  next: (again) => `En esta carpeta no queda nada con lo que recuperar los archivos. Corrige la causa, copia aparte lo que quieras conservar de cada archivo que aparece como cambiado y ejecuta ${again}: vuelve a escribir sus propios archivos y conserva el resto de AGENTS.md y CLAUDE.md`,
});

export const settingsTexts = texts({
  agents_missing: "AGENTS.md is missing; brain.json was written. Run brain upgrade to restore it.",
  agents_markers: "AGENTS.md's rules or style markers are missing, out of order or duplicated; brain.json was written, AGENTS.md left unchanged.",
  set: (path: string, before: string, after: string, action: string | undefined) => `${path}: ${before} → ${after}\n${action === undefined ? "" : `AGENTS.md: ${action}\n`}`,
  absent: (path: string) => `${path}: already absent\n`,
  removed: (path: string, before: string, action: string | undefined) => `${path}: ${before} → removed\n${action === undefined ? "" : `AGENTS.md: ${action}\n`}`,
}, {
  agents_missing: "Falta AGENTS.md; brain.json sí se escribió. Ejecuta brain upgrade para recuperarlo.",
  agents_markers: "En AGENTS.md, las marcas de las reglas o del estilo faltan, están desordenadas o se repiten; brain.json se escribió y AGENTS.md se dejó sin cambios.",
  set: (path, before, after, action) => `${path}: ${before} → ${after}\n${action === undefined ? "" : `AGENTS.md: ${inSpanish(action)}\n`}`,
  absent: (path) => `${path}: ya no estaba\n`,
  removed: (path, before, action) => `${path}: ${before} → quitado\n${action === undefined ? "" : `AGENTS.md: ${inSpanish(action)}\n`}`,
});

export const indexTexts = texts({
  duplicate: (id: string, path: string, kept: string) => `${id} in ${path} is also in ${kept}; kept ${kept}`,
  agents_markers: "AGENTS.md is missing, a symbolic link, or its rules, style or structure markers are missing, out of order or duplicated; the structure block was not written. Run brain upgrade to restore it.",
  stale: "index.md is out of date (run brain index)\n",
  current: "index.md is current\n",
  updated: (notes: number) => `index.md updated (${notes} notes)\n`,
  already: "index.md already current\n",
  structure_stale: "AGENTS.md structure block is out of date (run brain index)\n",
  structure: (action: string) => `AGENTS.md structure block ${action}\n`,
}, {
  duplicate: (id, path, kept) => `${id} está en ${path} y también en ${kept}; se conserva ${kept}`,
  agents_markers: "AGENTS.md falta o es un enlace simbólico, o sus marcas de reglas, estilo o estructura faltan, están desordenadas o se repiten; el bloque de estructura no se escribió. Ejecuta brain upgrade para recuperarlo.",
  stale: "index.md no está al día (ejecuta brain index)\n",
  current: "index.md está al día\n",
  updated: (notes) => `index.md actualizado (${count(notes, "nota")})\n`,
  already: "index.md ya estaba al día\n",
  structure_stale: "El bloque de estructura de AGENTS.md no está al día (ejecuta brain index)\n",
  structure: (action) => `Bloque de estructura de AGENTS.md: ${inSpanish(action)}\n`,
});

export const reportCheckTexts = texts({
  hit: (line: number, kind: string) => `line ${line} (${kind})`,
  not_safe: (hits: string, more: number) => `The text still holds something private, so nothing is offered for sending: ${hits}${more > 0 ? ` and ${more} more` : ""}`,
  nothing_private: "Nothing private found.\n",
}, {
  hit: (line, kind) => `línea ${line} (${PRIVATE_KINDS[kind] ?? kind})`,
  not_safe: (hits, more) => `El texto todavía contiene algo privado, así que no se ofrece enviarlo: ${hits}${more > 0 ? ` y ${more} más` : ""}`,
  nothing_private: "No se encontró nada privado.\n",
});

const HELD_ES: Readonly<Record<HeldWork, string>> = { publish: "la publicación", pull: "la lectura", write: "la escritura" };
const HELD_EN: Readonly<Record<HeldWork, string>> = { publish: "publishing", pull: "pulling", write: "writing" };
const heldEs = (work: readonly HeldWork[], name: string): string => `${conY(work.map((each) => HELD_ES[each]))} de ${name}`;

export const checkTexts = texts({
  work: (work: readonly HeldWork[], name: string) => `${work.map((each) => HELD_EN[each]).join(" and ")} ${name}`,
  held: (work: readonly HeldWork[], name: string) => (work.length === 0 ? "nothing is held" : `${work.map((each) => HELD_EN[each]).join(" and ")} ${name} ${work.length === 1 ? "is" : "are"} held`),
  missing: (where: string, name: string, key: string, held: string) => `${where}: ${name} (key ${key}) is missing: ${held}`,
  ambiguous: (where: string, name: string, key: string, names: string, held: string) => `${where}: ${name} (key ${key}) is ambiguous (${names}): ${held}`,
  changed_type: (where: string, name: string, key: string, type: string, held: string) => `${where}: ${name} (key ${key}) is a ${type}, not what the design has: ${held}`,
  missing_option: (where: string, property: string, option: string, key: string, held: string) => `${where}: ${property} has no option ${option} (key ${key}): ${held}`,
  missing_view: (where: string, name: string, key: string) => `${where}: the view ${name} (key ${key}) is missing`,
  missing_section: (where: string, name: string, key: string, held: string) => `${where}: the section ${name} (key ${key}) is missing: ${held}`,
  database: "database",
  yours: (n: number, names: string) => `${n} of yours: ${names}`,
  not_checked: (names: string) => `Not checked: ${names}`,
  part: (kind: NotReadKind, name: string) => (kind === "database" ? `the database ${name}` : kind === "page" ? `the page ${name}` : kind === "view_tab" ? `the tab of ${name}` : `the ${kind} of ${name}`),
  removing_views: (target: string, n: number, views: string) => `Removing ${target}: ask first, it holds your view${n === 1 ? "" : "s"} ${views}`,
  removing_unread: (target: string) => `Removing ${target}: ask first, what it holds couldn't be read`,
  removing_nothing: (target: string) => `Removing ${target}: nothing of yours`,
}, {
  work: heldEs,
  held: (work, name) => (work.length === 0 ? "nada queda en pausa" : `${work.length === 1 ? "queda" : "quedan"} en pausa ${heldEs(work, name)}`),
  missing: (where, name, key, held) => `${where}: falta ${name} (clave ${key}): ${held}`,
  ambiguous: (where, name, key, names, held) => `${where}: no está claro cuál es ${name} (clave ${key}), porque hay más de una posible (${names}): ${held}`,
  changed_type: (where, name, key, type, held) => `${where}: ${name} (clave ${key}) es de tipo ${type}, distinto del que tiene en el diseño: ${held}`,
  missing_option: (where, property, option, key, held) => `${where}: en ${property} falta la opción ${option} (clave ${key}): ${held}`,
  missing_view: (where, name, key) => `${where}: falta la vista ${name} (clave ${key})`,
  missing_section: (where, name, key, held) => `${where}: falta la sección ${name} (clave ${key}): ${held}`,
  database: "base de datos",
  yours: (n, names) => `${n === 1 ? "1 elemento tuyo" : `${n} elementos tuyos`}: ${names}`,
  not_checked: (names) => `Sin comprobar: ${names}`,
  part: (kind, name) => (kind === "database" ? `la base de datos ${name}` : kind === "page" ? `la página ${name}` : kind === "view_tab" ? `la pestaña de ${name}` : `${kind === "views" ? "las vistas" : "las secciones"} de ${name}`),
  removing_views: (target, n, views) => `Quitar ${target}: antes hay que preguntarte, porque contiene ${n === 1 ? "esta vista tuya" : "estas vistas tuyas"}: ${views}`,
  removing_unread: (target) => `Quitar ${target}: antes hay que preguntarte, porque no se pudo leer lo que contiene`,
  removing_nothing: (target) => `Quitar ${target}: no contiene nada tuyo`,
});
