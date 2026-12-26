import { language, LANGUAGES } from "./language.ts";

export interface Word { readonly en: string; readonly es: string; readonly also?: readonly string[] }
export type Words = Readonly<Record<string, Word>>;

const word = (en: string, es: string, also?: readonly string[]): Word => ({ en, es, ...(also === undefined ? {} : { also }) });

const READY = "Listo";
const DONE = "Completado";
const MEETING_ONLY = "Solo la reunión";
const USE_IN_BRAIN = "Usar en el cerebro";
const WAITING_ON = "En espera";
const REPORT_NAME = "reporte";
const BRIEF = "resumen";
const MEMORIES = "memorias";
const CLEAN_UP = "limpieza";
const CATCH_UP = "ponte al día";
const CATCH_UP_NAME = "Ponte al día";
const TAKE_IN = "procesar";
const TO_SORT = "Por organizar";
const DROP_FOLDER = "carpeta para tus archivos";
const KEY_LAYER = "lo esencial";
const NOTION_MIGRATION = "actualización de Notion";
const WEEKLY_REVIEW = "revisión semanal";

export const ADDRESSES = {
  language: "Language:",
  drop_folder: "Drop folder:",
  my_rules: "## My rules",
  template_version: "Template version:",
} as const;

export const SELECTION = {
  meeting_only: word("Meeting only", MEETING_ONLY),
  use_in_brain: word("Use in brain", USE_IN_BRAIN),
  selection: word("Selection", "Selección"),
  depends_on: word("depends on", "depende de"),
  notice: word("All subjects included unless marked Meeting only. Set Ready to confirm.", `Se incluyen todos los temas salvo los marcados como ${MEETING_ONLY}. Para confirmar, cambia su estado a ${READY}.`),
} as const satisfies Words;

export const MINUTES = {
  in_one_line: word("In one line", "En una línea"),
  quick_follow_ups: word("Quick follow-ups", "Acciones rápidas"),
  tasks_for_the_brain: word("Tasks for the brain", "Tareas para el cerebro"),
  for_the_brain: word("For the brain", "Para el cerebro"),
  attendees: word("Attendees", "Asistentes"),
  projects: word("Projects", "Proyectos"),
  transcript: word("Transcript", "Transcripción"),
} as const satisfies Words;

export const MINUTES_PREFIXES = {
  decided: word("Decided", "Decidido"),
  open: word("Open", "Abierto"),
  concern: word("Concern", "Preocupación"),
  idea: word("Idea", "Idea"),
  waiting_on: word("Waiting on", `${WAITING_ON} de`, [`${WAITING_ON} del`]),
  track: word("Track: Waiting On", `Seguimiento: ${WAITING_ON}`),
} as const satisfies Words;

export const SCOPE = {
  scope: word("Scope", "Alcance"),
  done_when: word("Done when", "Está completa cuando"),
  due: word("Due", "Fecha límite"),
  project: word("Project", "Proyecto"),
  notes: word("Notes", "Notas"),
} as const satisfies Words;

export const WEEKLY = {
  week_of: word("Week of", "Semana del"),
  weekly_review: word("Weekly review", "Revisión semanal"),
  your_week: word("Your week", "Tu semana"),
  in_short: word("In short", "En pocas palabras"),
  highlights: word("Highlights", "Lo más importante"),
  done_this_week: word("Done this week", `${DONE} esta semana`),
  actions: word("Actions", "Acciones"),
  focus_first: word("Focus first", "Empieza por esto"),
  waiting_for_you: word("Waiting for you", "Te espera a ti"),
  not_shown: word("Not shown", "Sin mostrar"),
  clean_up: word("Clean-up", "Limpieza"),
  already_cleaned: word("Already cleaned", "Ya limpio"),
  for_you_to_tick: word("For you to tick", "Para que marques"),
  needs_a_place: word("Needs a place", TO_SORT),
  show_the_change: word("Show the change", "Ver el cambio"),
  your_note: word("Your note", "Tu nota"),
  loose_ends: word("Loose ends", "Cabos sueltos"),
  goal_with_no_movement: word("Goal with no movement", "Objetivo sin movimiento"),
  goals_with_no_open_work: word("Goals with no open work", "Objetivos sin trabajo abierto"),
  databases_in_your_space: word("Databases in your space", "Bases de datos en tu espacio"),
  knowledge_upkeep: word("Knowledge upkeep", "Mantenimiento del conocimiento"),
  memories_to_review: word("Memories to review", "Memorias por revisar"),
  changed_without_your_yes: word("Changed without your yes", "Cambiado sin tu aprobación"),
  skills_you_tried_to_change: word("Skills you tried to change", "Habilidades que intentaste cambiar"),
} as const satisfies Words;

export const WEEKLY_LABELS = {
  decided: word("Decided", "Decidido"),
  changed: word("Changed", "Cambiado"),
  open: word("Open", "Abierto"),
  answered: word("Answered", "Respondido"),
  next: word("Next", "Siguiente"),
} as const satisfies Words;

const PEOPLE_INVOLVED = word("People involved", "Personas implicadas");
const GAPS = word("Gaps", "Lo que falta saber");
const ABOUT_SOMEONE = {
  who: word("Who", "Quién es"),
  agreed: word("Agreed", "Acordado"),
  open: word("Open", "Abierto"),
  said: word("What they said and when", "Qué dijo y cuándo"),
  last_contact: word("Last contact", "Último contacto"),
  gaps: GAPS,
} as const satisfies Words;

export const REPORT = {
  where_it_stands: word("Where it stands", "En qué punto está"),
  timeline: word("Timeline", "Cronología"),
  decisions: word("Decisions in force", "Decisiones vigentes"),
  open: word("Open questions and risks", "Preguntas y riesgos abiertos"),
  people: PEOPLE_INVOLVED,
  gaps: GAPS,
} as const satisfies Words;

export const PERSON_REPORT = ABOUT_SOMEONE;

const { who, ...afterWho } = ABOUT_SOMEONE;
export const ORG_REPORT = { who, people: PEOPLE_INVOLVED, ...afterWho } as const satisfies Words;

export const CLEANUP_VERBS = {
  add: word("Add", "Añadir"),
  link: word("Link", "Enlazar"),
  point: word("Point", "Redirigir"),
  remove: word("Remove", "Quitar"),
  merge: word("Merge", "Fusionar"),
  archive: word("Archive", "Archivar"),
} as const satisfies Words;

export const CLEANUP_VERBS_DONE = {
  add: word("Added", "Hecho: añadir"),
  link: word("Linked", "Hecho: enlazar"),
  point: word("Pointed", "Hecho: redirigir"),
  remove: word("Removed", "Hecho: quitar"),
  merge: word("Merged", "Hecho: fusionar"),
  archive: word("Archived", "Hecho: archivar"),
} as const satisfies Record<keyof typeof CLEANUP_VERBS, Word>;

export const NOTION_TEXT = {
  proposed_revision: word("Proposed revision", "Revisión propuesta"),
  proposed_refresh: word("Proposed refresh · based on Notion", "Actualización propuesta · según Notion"),
  from_the_brain: word("From the brain", "Del cerebro"),
  example: word("Example · ", "Ejemplo · "),
  done_by_the_brain: word("Done by the brain", "Hecho por el cerebro", [`${DONE} por el cerebro`]),
  repo_tasks: word("Repo tasks", "Tareas del repo"),
} as const satisfies Words;

export const RUN_FAILURES = {
  login: word("Notion login", "inicio de sesión en Notion"),
  unreachable: word("Notion unreachable", "no se pudo conectar con Notion"),
} as const satisfies Words;

export const WHAT_CHANGED = {
  file: word("File", "Archivo"),
  dropped: word("Dropped", "Descartado"),
  altered: word("Altered", "Modificado"),
} as const satisfies Words;

export const NOTE_HEADINGS = {
  split_into: word("Split into", "Dividida en"),
  merged_from: word("Merged from", "Texto fusionado de"),
} as const satisfies Words;

export const TEST_QUESTIONS = {
  title: word("Test questions", "Preguntas de prueba"),
  for: word("For", "Para"),
  written_on: word("Written on", "Escritas el"),
  written_by: word('by "Audit my knowledge"; the next audit asks them again.', "con «Audita mi conocimiento»; la próxima auditoría las vuelve a hacer."),
  answer: word("Answer", "Respuesta"),
  note: word("Note", "Nota"),
} as const satisfies Words;

export const DEFAULT_TITLES = {
  untitled: word("Untitled", "Sin título"),
  untitled_capture: word("Untitled capture", "Captura sin título"),
  new_page: word("New page", "Página nueva", ["Nueva página"]),
} as const satisfies Words;

export const MONTHS = {
  jan: word("Jan", "ene"), feb: word("Feb", "feb"), mar: word("Mar", "mar"), apr: word("Apr", "abr"),
  may: word("May", "may"), jun: word("Jun", "jun"), jul: word("Jul", "jul"), aug: word("Aug", "ago"),
  sep: word("Sep", "sep"), oct: word("Oct", "oct"), nov: word("Nov", "nov"), dec: word("Dec", "dic"),
} as const satisfies Words;

export const WEEKDAYS = {
  sun: word("Sun", "dom"), mon: word("Mon", "lun"), tue: word("Tue", "mar"), wed: word("Wed", "mié"),
  thu: word("Thu", "jue"), fri: word("Fri", "vie"), sat: word("Sat", "sáb"),
} as const satisfies Words;

export const PHRASES = {
  set_up_my_brain: word("set up my brain", "configura mi cerebro"),
  connect_notion: word("connect the brain to Notion", "conecta el cerebro con Notion"),
  set_my_drop_folder: word("set my drop folder", "elige la carpeta para mis archivos", ["elige mi carpeta de entrada"]),
  move_my_drop_folder: word("move my drop folder", "mueve la carpeta para mis archivos"),
  talk_more_simply: word("talk to me more simply", "háblame más sencillo"),
  shorter_answers: word("shorter answers", "respuestas más cortas"),
  back_to_normal: word("go back to normal", "vuelve a lo normal"),
  catch_up: word("catch up", CATCH_UP),
  wrap_up: word("wrap up", "cerremos la sesión"),
  save_my_changes: word("save my changes", "guarda mis cambios"),
  fix_my_backup: word("fix my backup", "arregla mi copia de seguridad"),
  upgrade_my_brain: word("upgrade my brain", "actualiza mi cerebro"),
  recover: word("recover", "recupera mi cerebro"),
  show_warnings: word("show my brain's warnings", "muestra los avisos de mi cerebro"),
  report_this_problem: word("report this problem", "reporta este problema"),
  skip_it: word("skip it", "sáltalo"),
  drop_it: word("drop it", "descártalo"),
  more: word("more", "más"),
  yes_to: word("yes 1, 2b", "sí 1, 2b"),
  schedule_my_brain: word("schedule my brain", "programa mi cerebro"),
  test_my_schedule: word("test my schedule", "prueba mi horario"),
  stop_the_catch_up: word("stop the daily catch-up", `quita ${CATCH_UP_NAME} del horario`),
  stop_the_weekly_review: word("stop the weekly review", `quita la ${WEEKLY_REVIEW} del horario`),
  let_skill_run: (skill: string) => word(`let my ${skill} run on schedule`, `deja que mi ${skill} se ejecute solo`, [`deja que mi ${skill} se ejecute según el horario`]),
  weekly_review: word("weekly review", WEEKLY_REVIEW),
  change_weekly_limit: (amount: string) => word(`change my weekly limit to ${amount} dollars`, `cambia mi límite semanal a ${amount} dólares`),
  weekly_corrections: word("weekly review corrections", `correcciones de la ${WEEKLY_REVIEW}`),
  undo_clean_up: (item: string) => word(`undo clean-up ${item}`, `deshaz la ${CLEAN_UP} ${item}`),
  what_needs_my_decision: word("what needs my decision", "qué tengo que decidir", ["qué necesita mi decisión"]),
  that_change_is_mine: word("that change is mine", "ese cambio es mío"),
  place_them: word("place them", "dales un lugar"),
  review_my_memories: word("review my memories", `revisa mis ${MEMORIES}`),
  show_my_key_layer: word("show my key layer", `muestra ${KEY_LAYER}`, ["muestra mi capa clave"]),
  show_my_captures: word("show my captures", "muestra mis capturas"),
  make_my_context_pack: (app: string) => word(`make my context pack for ${app}`, `haz mi paquete de contexto para ${app}`),
  write_the_brief_again: word("write the brief again", `escribe el ${BRIEF} otra vez`),
  check_my_skills: word("check my skills", "revisa mis habilidades"),
  make_skill_my_own: (skill: string) => word(`make ${skill} my own`, `haz mía la habilidad ${skill}`),
  show_what_changed_in: (name: string) => word(`show what changed in ${name}`, `muestra qué cambió en ${name}`),
  switch_on: (name: string) => word(`switch on ${name}`, `activa ${name}`),
  check_my_notion_space: word("check my Notion space", "revisa mi espacio de Notion"),
  apply_notion_migrations: word("apply the Notion migrations", "aplica las actualizaciones de Notion", ["aplica las migraciones de Notion"]),
  continue_notion_migration: (number: string) => word(`continue Notion migration ${number}`, `continúa la ${NOTION_MIGRATION} ${number}`, [`continúa la migración de Notion ${number}`]),
  undo_notion_migration: (number: string) => word(`undo Notion migration ${number}`, `deshaz la ${NOTION_MIGRATION} ${number}`, [`deshaz la migración de Notion ${number}`]),
} as const satisfies Readonly<Record<string, Word | ((name: string) => Word)>>;

export interface Term extends Word { readonly not?: string }
const term = (en: string, es: string, not?: string): Term => ({ en, es, ...(not === undefined ? {} : { not }) });

export const GLOSSARY: readonly Term[] = [
  term("the brain", "el cerebro", "segundo cerebro"),
  term("personal context system", "sistema de contexto personal", "sistema personal de IA"),
  term("clean context / compacted context", "contexto limpio / contexto compactado", "contexto comprimido"),
  term("a place for everything", "un lugar para cada cosa", "todo en su sitio"),
  term("you", "tú: abre, marca, revisa", "usted, vos, vosotros"),
  term("agent", "agente", "bot, asistente"),
  term("ask your agent or leave it scheduled", "pídeselo a tu agente o déjalo programado", "agendado"),
  term("take in, ingest", TAKE_IN, "incorporar, ingerir, ingestar"),
  term("catch-up", CATCH_UP, "puesta al día"),
  term("capture, quick capture", "captura, captura rápida", "apunte"),
  term("Ready", READY, "Listo para leer"),
  term("set it Ready", `márcalo como ${READY}`, "ponlo en Ready"),
  term("Sort (the page)", TO_SORT, "Por ubicar"),
  term("Done", DONE, "Hecho (salvo en «Hecho por el cerebro» y «Hecho: …»), Listo"),
  term("proposal", "propuesta", "sugerencia"),
  term("decision, decision log", "decisión, registro de decisiones", "log"),
  term("draft / reviewed / disputed", "borrador / revisado / en duda", "disputado"),
  term("*(not reviewed)*", "*(sin revisar)*"),
  term("(AI inference)", "(deducido por la IA)", "inferencia de IA"),
  term("withheld", "oculto, oculta", "retenido"),
  term("restricted text", "el texto que excluiste", "texto restringido"),
  term("facts", "datos", "hechos"),
  term("replace, superseded", "reemplazar, reemplazado", "sustituir"),
  term("the GitHub CLI", "la CLI de GitHub", "el CLI de GitHub"),
  term("secret scan", "revisión de secretos", "análisis de secretos"),
  term("meeting minutes", "notas de la reunión", "minuta, acta"),
  term("transcript", "transcripción"),
  term("weekly review", WEEKLY_REVIEW, "review"),
  term("clean-up", CLEAN_UP, "cleanup"),
  term("report", REPORT_NAME, "informe"),
  term("refresh a report", `actualizar el ${REPORT_NAME}`, "refrescar"),
  term("summary", "resumen", "sumario"),
  term("brief (on a page)", BRIEF, "brief, ficha"),
  term("brief (a work document)", "brief", `${BRIEF}, ficha`),
  term("Factory", "fábrica", "factoría"),
  term("goal / key result / target", "objetivo / resultado clave / meta"),
  term("due date", "fecha límite", "vencimiento"),
  term("overdue", "atrasado, atrasada", "vencido"),
  term("task / question / risk", "tarea / pregunta / riesgo", "pendiente"),
  term("open question", "pregunta abierta", "cuestión"),
  term("note", "nota", "apunte"),
  term("source", "fuente", "origen"),
  term("memory, memories", `memoria, ${MEMORIES}`, "recuerdos"),
  term("key layer", KEY_LAYER, "capa clave"),
  term("context pack", "paquete de contexto"),
  term("drop folder", DROP_FOLDER, "carpeta de entrada"),
  term("schedule", "horario", "agenda"),
  term("backup", "copia de seguridad", "respaldo, backup"),
  term("warning", "aviso", "advertencia"),
  term("sync", "sincronizar, sincronización", "sincronía"),
  term("publish", "publicar", "subir"),
  term("upgrade", "actualizar a la versión …", "upgrade"),
  term("Notion migration", NOTION_MIGRATION, "migración, actualización"),
  term("folder", "carpeta", "directorio"),
  term("computer", "tu equipo", "ordenador, computadora"),
  term("mobile phone", "teléfono", "móvil, celular"),
  term("file", "archivo", "fichero"),
  term("email", "correo", "mail, e-mail"),
  term("link", "enlace", "link, liga"),
  term("click / tick / untick", "haz clic / marca / desmarca", "clickea, tilda, pincha"),
  term("page, database, property, view, template", "página, base de datos, propiedad, vista, plantilla", "campo"),
  term("toggle, callout, tab, button", "desplegable, bloque destacado, pestaña, botón", "toggle, callout"),
  term("skill", "habilidad", "skill"),
  term("checkbox", "casilla", "checkbox"),
  term("timeline, board, gallery", "cronograma, tablero, galería", "línea de tiempo"),
  term("credits, Tools and access", "créditos de Notion, Herramientas y acceso"),
];

export const said = (chosen: Word): string => chosen[language()];

export const spellings = (chosen: Word): readonly string[] => [...new Set([...LANGUAGES.map((each) => chosen[each]), ...(chosen.also ?? [])])];

const folded = (text: string): string => text.normalize("NFKD").replace(/\p{M}/gu, "").replace(/\s+/g, " ").trim().toLowerCase();

export function wordRead<Key extends string>(group: Readonly<Record<Key, Word>>, text: string): Key | undefined {
  const read = folded(text);
  return (Object.keys(group) as Key[]).find((key) => spellings(group[key]).some((spelling) => folded(spelling) === read));
}

const ACCENTED: Readonly<Record<string, string>> = {
  a: "[aá]\\u0301?", e: "[eé]\\u0301?", i: "[ií]\\u0301?", o: "[oó]\\u0301?", u: "[uúü][\\u0301\\u0308]?", n: "[nñ]\\u0303?",
};

function patternOf(spelling: string, chosen: Word): string {
  const escaped = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  if (spelling === chosen.en) return escaped(spelling);
  return [...spelling].map((letter) => {
    const decomposed = letter.normalize("NFD");
    return ACCENTED[decomposed[0]!] ?? (decomposed === letter ? escaped(letter) : `(?:${letter}|${decomposed})`);
  }).join("");
}

export function readPattern(...chosen: readonly Word[]): string {
  const read = chosen.flatMap((each) => spellings(each).map((spelling) => ({ spelling, pattern: patternOf(spelling, each) })));
  return `(?:${[...new Set(read.sort((a, b) => b.spelling.length - a.spelling.length).map(({ pattern }) => pattern))].join("|")})`;
}
