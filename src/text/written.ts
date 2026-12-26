import { texts } from "./language.ts";
import { REPORT, WEEKLY } from "./words.ts";

const counted = (n: number, noun: string): string => `${n} ${noun}${n === 1 ? "" : "s"}`;
const numbered = (n: number, one: string, more: string): string => `${n} ${n === 1 ? one : more}`;

export const viewTexts = texts({
  heading: {
    status: "## Status",
    goal: "## Goal",
    people: "## People",
    decisions: "## Recent decisions",
    questions: "## Open questions and risks",
    meetings: "## Recent meetings",
    projects: "## Projects",
    documents: "## Documents",
    current: "## Current",
    superseded: "## Superseded",
  },
  assessment: { accepted: "accepted", provisional: "provisional", contested: "contested" },
  origin: { whole: "whole", part: "part", learned: "learned", promoted: "promoted", workflow: "workflow", session: "session" },
  none: "- None",
  status: (value: string) => `Status: ${value}`,
  priority: (value: string) => `Priority: ${value}`,
  asOf: (date: string) => ` (as of ${date})`,
  fromProject: (line: string) => `- ${line} ([project](project.md))`,
  from: (document: string) => `from ${document}`,
  unnamedDocument: "someone else's document",
  risk: "risk",
  task: (url: string) => ` · [task](${url})`,
  waiting: "waiting for your decision",
  nothingReviewed: (waiting: number) => `- Nothing reviewed yet: ${waiting} note${waiting === 1 ? "" : "s"} waiting for your decision`,
  current: (date: string, decision: string, state: string, older: string | undefined) => `- ${date} — ${decision} — ${state}${older === undefined ? "" : ` — supersedes ${older}`}`,
  superseded: (from: string, until: string, decision: string, state: string | undefined, replacement: string | undefined) => `- ${from} → ${until} — ${decision}${state === undefined ? "" : ` — ${state}`} — superseded by ${replacement === undefined ? "(unknown)" : replacement}`,
  more: (n: number) => `- ${n} more`,
}, {
  heading: {
    status: "## Estado",
    goal: "## Objetivo",
    people: "## Personas",
    decisions: "## Decisiones recientes",
    questions: `## ${REPORT.open.es}`,
    meetings: "## Reuniones recientes",
    projects: "## Proyectos",
    documents: "## Documentos",
    current: "## Vigentes",
    superseded: "## Sustituidas",
  },
  assessment: { accepted: "aceptada", provisional: "provisional", contested: "en duda" },
  origin: { whole: "guardado", part: "guardado en parte", learned: "aprendido", promoted: "decisión", workflow: "flujo de trabajo", session: "sesión" },
  none: "- Nada",
  status: (value) => `Estado: ${value}`,
  priority: (value) => `Prioridad: ${value}`,
  asOf: (date) => ` (datos del ${date})`,
  fromProject: (line) => `- ${line} ([proyecto](project.md))`,
  from: (document) => `de ${document}`,
  unnamedDocument: "un documento de otra persona",
  risk: "riesgo",
  task: (url) => ` · [tarea](${url})`,
  waiting: "espera tu decisión",
  nothingReviewed: (waiting) => `- Nada revisado todavía: ${numbered(waiting, "nota espera", "notas esperan")} tu decisión`,
  current: (date, decision, state, older) => `- ${date} — ${decision} — ${state}${older === undefined ? "" : ` — sustituye a ${older}`}`,
  superseded: (from, until, decision, state, replacement) => `- ${from} → ${until} — ${decision}${state === undefined ? "" : ` — ${state}`} — sustituida por ${replacement ?? "(desconocida)"}`,
  more: (n) => `- ${n} más`,
});

export const areaPrintedTexts = texts({
  read: (title: string, changed: boolean, since: string | undefined, changes: number, projects: number, lines: string) => `${title}: ${changed ? "changed" : "unchanged"} since ${since ?? "no read yet"} · ${changes} changes · ${projects} projects\n${lines}`,
  unchanged: (title: string, date: string) => `${title}: unchanged, the read of ${date} stays\n`,
}, {
  read: (title, changed, since, changes, projects, lines) => `${title}: ${since === undefined ? "todavía sin lectura" : `${changed ? "con cambios" : "sin cambios"} desde el ${since}`} · ${numbered(changes, "cambio", "cambios")} · ${numbered(projects, "proyecto", "proyectos")}\n${lines}`,
  unchanged: (title, date) => `${title}: sin cambios, se conserva la lectura del ${date}\n`,
});

export const viewsPrintedTexts = texts({
  current: "Views are current.\n",
}, {
  current: "Las vistas están al día.\n",
});

export const areaReadTexts = texts({
  noSnapshot: "no live Notion snapshot: meetings to review, overdue tasks and task deadlines count nothing",
  title: (area: string) => `${area} — read`,
  toReview: (meetings: number) => `${counted(meetings, "meeting")} to review`,
  overdue: (tasks: number) => `${counted(tasks, "task")} overdue`,
  proposals: (proposals: number) => `${counted(proposals, "proposal")} waiting`,
  waiting: (parts: string) => `Waiting on you: ${parts}`,
  more: (n: number) => `and ${n} more`,
  goneQuiet: (projects: string) => `Gone quiet: ${projects}`,
  nextDeadline: (title: string, date: string) => `Next deadline: ${title} · ${date}`,
  goals: (goals: string) => `Goals: ${goals}`,
  cleaned: (n: number) => `${n} cleaned`,
  waits: (waiting: number) => `${waiting} ${waiting === 1 ? "waits" : "wait"} for you in this week's review`,
  cleanUp: (parts: string) => `Clean-up: ${parts}`,
  asOf: (date: string, by: "weekly" | "session") => `As of ${date} · from ${by === "weekly" ? "the weekly review" : "a session"}`,
  highlights: "Highlights:",
  recommendation: (sentence: string | null) => `Recommendation: ${sentence ?? "None."}`,
}, {
  noSnapshot: "no hay una lectura actual de Notion: las reuniones por revisar, las tareas atrasadas y las fechas límite de las tareas no cuentan",
  title: (area) => `${area} — lectura`,
  toReview: (meetings) => `${numbered(meetings, "reunión", "reuniones")} por revisar`,
  overdue: (tasks) => numbered(tasks, "tarea atrasada", "tareas atrasadas"),
  proposals: (proposals) => numbered(proposals, "propuesta pendiente", "propuestas pendientes"),
  waiting: (parts) => `${WEEKLY.waiting_for_you.es}: ${parts}`,
  more: (n) => `y ${n} más`,
  goneQuiet: (projects) => `Sin movimiento: ${projects}`,
  nextDeadline: (title, date) => `Próxima fecha límite: ${title} · ${date}`,
  goals: (goals) => `Objetivos: ${goals}`,
  cleaned: (n) => numbered(n, "ya limpio", "ya limpios"),
  waits: (waiting) => `${waiting} ${waiting === 1 ? "te espera" : "te esperan"} en la revisión de esta semana`,
  cleanUp: (parts) => `${WEEKLY.clean_up.es}: ${parts}`,
  asOf: (date, by) => `Datos del ${date} · ${by === "weekly" ? "de la revisión semanal" : "de una sesión"}`,
  highlights: `${WEEKLY.highlights.es}:`,
  recommendation: (sentence) => `Recomendación: ${sentence ?? "Ninguna."}`,
});

export const overviewTexts = texts({
  unlinked: (name: string) => `${name} is unlinked: the brain has no folder for it`,
  notHere: (path: string) => `${path} isn't on this machine`,
  dirty: (path: string) => `${path} has uncommitted changes; the overview reads it at HEAD`,
  asOf: (date: string) => `As of ${date} · `,
  from: (by: "session" | "catch-up") => `from ${by === "session" ? "the last session" : "the catch-up"}`,
  plan: (sentences: string, where: string) => `Plan: ${sentences} Kept in ${where}.`,
  planNotFound: (named: string) => `Plan: not found${named !== "" ? ` (looked for ${named})` : ""}. Say where it is in a session here.`,
  more: (n: number) => `; and ${n} more`,
  buildingNow: (items: string) => `Building now: ${items}`,
  next: (items: string) => `Next: ${items}`,
  doneLately: (items: string) => `Done lately: ${items}`,
}, {
  unlinked: (name) => `${name} no está enlazada: el cerebro no tiene una carpeta para ella`,
  notHere: (path) => `${path} no está en este equipo`,
  dirty: (path) => `${path} tiene cambios sin confirmar en Git; la vista general lee la última versión confirmada`,
  asOf: (date) => `Datos del ${date} · `,
  from: (by) => (by === "session" ? "de la última sesión" : "de Ponte al día"),
  plan: (sentences, where) => `Plan: ${sentences} Está en ${where}.`,
  planNotFound: (named) => `Plan: no encontrado${named === "" ? "" : ` (se buscó en ${named})`}. Di dónde está en una sesión en esta carpeta.`,
  more: (n) => `; y ${n} más`,
  buildingNow: (items) => `En curso ahora: ${items}`,
  next: (items) => `Siguiente: ${items}`,
  doneLately: (items) => `Completado hace poco: ${items}`,
});

export const repoTaskTexts = texts({
  counts: {
    completed: (_n: number) => "completed",
    dropped: (_n: number) => "dropped",
    inProgress: "in progress",
    review: "in review",
    waiting: "waiting",
    todo: "to do",
    open: (open: number, detail: string) => `${open} open${detail === "" ? "" : ` (${detail})`}`,
  },
  listed: { inProgress: "In progress", review: "In review", waiting: "Waiting", todo: "To do" },
  asOf: (date: string, name: string, source: string) => `As of ${date} · from ${name} (${source})`,
  firstIssues: " · first 1000 issues",
  noTasks: (first: string, capped: string) => `${first} · no tasks found${capped}\n`,
  readOnly: (first: string, capped: string) => `${first} · read-only${capped}`,
  more: (n: number) => `…and ${n} more open`,
  notMapped: (raw: string, count: number) => `Not mapped: "${raw}" (${count}). Map it in brain-kit.json.`,
}, {
  counts: {
    completed: (n) => (n === 1 ? "completada" : "completadas"),
    dropped: (n) => (n === 1 ? "descartada" : "descartadas"),
    inProgress: "en curso",
    review: "en revisión",
    waiting: "en espera",
    todo: "por hacer",
    open: (open, detail) => `${numbered(open, "abierta", "abiertas")}${detail === "" ? "" : ` (${detail})`}`,
  },
  listed: { inProgress: "En curso", review: "En revisión", waiting: "En espera", todo: "Por hacer" },
  asOf: (date, name, source) => `Datos del ${date} · de ${name} (${source})`,
  firstIssues: " · las primeras 1000 incidencias",
  noTasks: (first, capped) => `${first} · no hay tareas${capped}\n`,
  readOnly: (first, capped) => `${first} · solo lectura${capped}`,
  more: (n) => `…y ${numbered(n, "abierta más", "abiertas más")}`,
  notMapped: (raw, count) => `Sin equivalencia: «${raw}» (${count}). Añádela en brain-kit.json.`,
});

const FACTORY_STATES: Readonly<Record<string, string>> = { connected: "conectada", paused: "en pausa" };

export const factoryTexts = texts({
  moduleOff: "The Factories module is off: brain modules on factories",
  listed: (name: string, archived: boolean, state: string | null, overview: string | null) => `${name}${archived ? " · archived" : ""} · ${state === null ? "not connected" : state} · ${overview === null ? "no overview" : `overview ${overview}`}\n`,
  again: " (again)",
  set: (id: string, name: string, changed: boolean) => `${id} ${name}: ${changed ? "changed" : "nothing to change"}\n`,
  archived: (id: string, name: string) => `${id} ${name}: archived\n`,
  read: (name: string, found: { where: string; changed: boolean } | null) => `${name}: ${found === null ? "not on this machine" : `${found.where === "" ? "plan not found" : `plan in ${found.where}`} · ${found.changed ? "changed" : "unchanged"}`}\n`,
  overview: (name: string, unchanged: boolean) => `${name}: overview ${unchanged ? "unchanged" : "recorded"}\n`,
}, {
  moduleOff: "El módulo de fábricas está desactivado: brain modules on factories",
  listed: (name, archived, state, overview) => `${name}${archived ? " · archivada" : ""} · ${state === null ? "sin conectar" : FACTORY_STATES[state] ?? state} · ${overview === null ? "sin vista general" : `vista general ${overview}`}\n`,
  again: " (otra vez)",
  set: (id, name, changed) => `${id} ${name}: ${changed ? "con cambios" : "nada que cambiar"}\n`,
  archived: (id, name) => `${id} ${name}: archivada\n`,
  read: (name, found) => `${name}: ${found === null ? "no está en este equipo" : `${found.where === "" ? "plan no encontrado" : `plan en ${found.where}`} · ${found.changed ? "con cambios" : "sin cambios"}`}\n`,
  overview: (name, unchanged) => `${name}: vista general ${unchanged ? "sin cambios" : "registrada"}\n`,
});

export const reportTexts = texts({
  namesLocal: "it names a note",
  restsOnLocal: (count: number) => `it rests on ${count} note${count === 1 ? "" : "s"}`,
  staysLocal: (rests: string, count: number) => `This report isn't published to Notion: ${rests} that stay${count > 1 ? "" : "s"} on your computer (reach: local)`,
  refreshed: (path: string) => `refreshed ${path}\n`,
  created: (path: string) => `created ${path}\n`,
  fixed: (fixes: number, path: string) => `recorded fix ${fixes} on ${path}\n`,
}, {
  namesLocal: "nombra una nota",
  restsOnLocal: (count) => `se basa en ${numbered(count, "nota", "notas")}`,
  staysLocal: (rests, count) => `Este reporte no se publica en Notion: ${rests} que se ${count > 1 ? "quedan" : "queda"} en tu equipo (reach: local)`,
  refreshed: (path) => `actualizado ${path}\n`,
  created: (path) => `creado ${path}\n`,
  fixed: (fixes, path) => `corrección ${fixes} registrada en ${path}\n`,
});
