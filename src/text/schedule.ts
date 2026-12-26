import { staysEnglish, texts } from "./language.ts";
import { PHRASES } from "./words.ts";

type Named = Readonly<Record<string, string>>;

const capital = (text: string): string => text.charAt(0).toUpperCase() + text.slice(1);
const named = (names: Named, code: string): string => names[code] ?? code;
const listed = (items: readonly string[]): string => (items.length < 2 ? items.join("") : `${items.slice(0, -1).join(", ")} y ${items.at(-1)!}`);

const TRABAJOS: Named = { "catch-up": "Ponte al día", "weekly-review": "la revisión semanal" };
const DIAS: Named = { mon: "lunes", tue: "martes", wed: "miércoles", thu: "jueves", fri: "viernes", sat: "sábados", sun: "domingos" };
const TIPOS: Named = {
  domain: "el dominio", area: "el área", project: "el proyecto", person: "la persona", org: "la organización", meeting: "la reunión", decision: "la decisión", question: "la pregunta",
  source: "la fuente", view: "la vista", goal: "el objetivo", memory: "la memoria", reference: "el documento", report: "el reporte",
};
const HIZO: Named = { created: "creó", changed: "cambió", removed: "quitó" };
const DECIDIDA: Named = { pending: "pendiente", approved: "aprobada", rejected: "rechazada", edited: "editada", applied: "aplicada", closed: "cerrada", removed: "quitada" };
const ENTRADAS: Named = { meeting: "reunión", row: "fila", request: "petición", file: "archivo", "repo-file": "archivo de un repositorio", pulled: "elemento traído" };
const QUEDO: Named = { open: "sin revisar", left: "para la próxima vez", skipped: "omitido", failed: "falló" };
const RESULTADOS: Named = { complete: "terminó", failed: "falló", waiting: "te necesita", "not-run": "no se ejecutó", paused: "en pausa", running: "en curso" };

const trabajo = (job: string): string => named(TRABAJOS, job);
const losDias = (days: readonly string[]): string => `los ${listed(days.map((day) => named(DIAS, day)))}`;
const aLas = (times: readonly string[]): string => `${times[0]?.startsWith("01:") === true ? "a la" : "a las"} ${listed(times)}`;

export const scheduleTexts = texts({
  not_set: 'The schedule isn\'t in the brain yet: say "schedule my brain" to choose its times.',
  not_installed: 'The schedule isn\'t installed on this computer yet: say "schedule my brain".',
  no_ceiling: "Codex has no spend ceiling for a run: the weekly review stops at its own time and judgment budget (settings.weekly).",
  limit_below_cost: (limit: number, cost: number) => `A complete weekly review of a large brain cost ${cost} USD when it was measured, more than your limit of ${limit} USD: a run that reaches the limit stops there, and may leave no review that week.`,
  scheduled: (dryRun: boolean, job: string, times: readonly string[], days: readonly string[] | null) => `${dryRun ? "Would schedule" : "Scheduled"} ${job} at ${times.join(", ")}${days === null ? "" : ` on ${days.join(", ")}`}\n`,
  removed: (dryRun: boolean, label: string) => `${dryRun ? "Would remove" : "Removed"} ${label}\n`,
  nothing_to_install: "nothing to install\n",
  entry: (every: number | null, job: string, times: readonly string[], days: readonly string[] | null, agent: string, model: string, matches: boolean | null) => (every !== null
    ? `run-due every ${every} minutes (${agent})`
    : `${job} at ${times.join(", ")}${days === null ? "" : ` on ${days.join(", ")}`} (${agent} ${model}), an old entry`) + `${matches === false ? ", not as the brain records it" : ""}\n`,
  nothing_here: "nothing scheduled on this computer\n",
  removed_here: (labels: readonly string[], refused: boolean) => `${labels.length === 0 ? "nothing scheduled on this computer\n" : labels.map((label) => `Removed ${label}\n`).join("")}${refused ? "The saved sign-in couldn't be removed: run brain schedule token remove in a terminal.\n" : ""}`,
  cron_yours: "cron lines are yours: crontab -l",
  cron_list: "cron lines are yours: crontab -l\n",
  cron_edit: "cron lines are yours: crontab -e\n",
  slot_off: (job: string, removed: boolean) => `The ${job} slot is off${removed ? "; the schedule's entry is removed" : ""}.\n`,
  run_unreadable: "Git couldn't be read, so what the run committed isn't known: this is not a run that changed nothing",
  paused: (until: string | null) => `Scheduled runs are paused ${until === null ? "until you resume them" : `until ${until}`}.\n`,
  resumed: "Scheduled runs are on again.\n",
  not_paused: "Scheduled runs weren't paused.\n",
  dismissed: (job: string) => `Skipped the ${job}'s missed runs.\n`,
  not_through_scheduler: "This test ran from here, not through your computer's scheduler: it shows the sign-in, the tools, Notion and the backup, not that the scheduler starts it.",
  no_agent: (agent: string, name: string) => `No ${agent} on PATH: install ${name}, then schedule again`,
  not_git: (root: string) => `${root} is not a Git working tree, and codex exec runs only inside one`,
  no_brain_command: "Install the brain command first: npm install -g ultimate-brain.",
  not_trusted: (root: string) => `Open Claude Code in ${root} once and accept the trust dialog, or the scheduled run can't use the brain's allow rules.`,
  trust_unknown: (root: string) => `It couldn't be checked whether Claude Code trusts ${root}: open Claude Code there once and accept the trust dialog if it asks, or the scheduled run can't use the brain's allow rules.`,
  launchd_failed: (why: string) => `launchctl bootstrap failed: ${why}`,
  windows_failed: (why: string) => `Register-ScheduledTask failed: ${why}`,
}, {
  not_set: `El horario aún no está en el cerebro: di «${PHRASES.schedule_my_brain.es}» para elegir las horas.`,
  not_installed: `El horario aún no está instalado en tu equipo: di «${PHRASES.schedule_my_brain.es}».`,
  no_ceiling: "Codex no tiene límite de gasto por ejecución: la revisión semanal se detiene cuando llega a su propio límite de tiempo y de análisis (settings.weekly).",
  limit_below_cost: (limit, cost) => `Una revisión semanal completa de un cerebro grande costó ${cost} USD cuando se midió, más que tu límite de ${limit} USD: una ejecución que llega al límite se detiene ahí, y esa semana puede quedarse sin revisión.`,
  scheduled: (dryRun, job, times, days) => `${dryRun ? "Se programaría" : "Programado"}: ${trabajo(job)}, ${days === null ? "" : `${losDias(days)} `}${aLas(times)}\n`,
  removed: (dryRun, label) => `${dryRun ? "Se quitaría" : "Quitado"}: ${label}\n`,
  nothing_to_install: "no hay nada que instalar\n",
  entry: (every, job, times, days, agent, model, matches) => `${every !== null
    ? `run-due cada ${every} minutos (${agent})`
    : `${trabajo(job)}, ${days === null ? "" : `${losDias(days)} `}${aLas(times)} (${agent} ${model}), una entrada antigua`}${matches === false ? ", distinta de la que guarda el cerebro" : ""}\n`,
  nothing_here: "no hay nada programado en tu equipo\n",
  removed_here: (labels, refused) => `${labels.length === 0 ? "no hay nada programado en tu equipo\n" : labels.map((label) => `Quitado: ${label}\n`).join("")}${refused ? "No se pudo quitar el inicio de sesión guardado: ejecuta brain schedule token remove en una terminal.\n" : ""}`,
  cron_yours: "las líneas de cron las gestionas tú: crontab -l",
  cron_list: "las líneas de cron las gestionas tú: crontab -l\n",
  cron_edit: "las líneas de cron las gestionas tú: crontab -e\n",
  slot_off: (job, removed) => `${capital(trabajo(job))} ya no tiene horario${removed ? "; se quitó la entrada del horario" : ""}.\n`,
  run_unreadable: "No se pudo leer Git, así que no se sabe qué guardó la ejecución en el historial: no quiere decir que no cambiara nada",
  paused: (until) => `Las ejecuciones programadas están en pausa ${until === null ? "hasta que las reanudes" : `hasta el ${until}`}.\n`,
  resumed: "Las ejecuciones programadas están activas otra vez.\n",
  not_paused: "Las ejecuciones programadas no estaban en pausa.\n",
  dismissed: (job) => `Se omiten las ejecuciones pendientes de ${trabajo(job)}.\n`,
  not_through_scheduler: "Esta prueba se ejecutó desde aquí, no con el programador de tareas de tu equipo: comprueba el inicio de sesión, las herramientas, Notion y la copia de seguridad, pero no que el programador la inicie.",
  no_agent: (agent, name) => `${agent} no está en el PATH: instala ${name} y vuelve a programar`,
  not_git: (root) => `${root} no es un repositorio de Git, y codex exec solo se ejecuta dentro de uno`,
  no_brain_command: "Instala primero el comando brain: npm install -g ultimate-brain.",
  not_trusted: (root) => `Abre Claude Code una vez en ${root} y acepta el aviso de confianza; si no, la ejecución programada no puede usar los permisos del cerebro.`,
  trust_unknown: (root) => `No se pudo comprobar si Claude Code confía en ${root}: abre Claude Code ahí una vez y acepta el aviso de confianza si aparece; si no, la ejecución programada no puede usar los permisos del cerebro.`,
  launchd_failed: (why) => `launchctl bootstrap falló: ${why}`,
  windows_failed: (why) => `Register-ScheduledTask falló: ${why}`,
});

export const signInTexts = texts({
  no_store: "This system has no secure store the brain uses (the Keychain on macOS, the Credential Manager on Windows): scheduled runs use your agent's own sign-in",
  token_in_terminal: "Run brain schedule token set in a terminal of your own, not through an agent: you paste the token there, and it never passes through the session",
  sign_in_in_terminal: "Run brain schedule sign-in in a terminal of your own, not through an agent: the token never passes through the session",
  not_saved: (why: string) => `The token wasn't saved: ${why}`,
  not_saved_kept: (why: string) => `The token wasn't saved: ${why}. A sign-in you saved before is still the one in use`,
  why_not: {
    empty: "nothing was pasted",
    characters: "it has spaces or characters a token never has",
    "api-key": "it is an API key, which is something else",
    "too-short": "it is too short. Your computer's password isn't what is asked for",
  },
  not_a_token: (why: string, copyLeft: string | null) => `That isn't a Claude Code sign-in token: ${why}. Nothing was saved, and a sign-in you saved before is still the one in use. Run claude setup-token, copy all of the token it prints, then run brain schedule token set again${copyLeft === null ? "" : `. ${copyLeft}`}`,
  saved: "Saved. Scheduled Claude Code runs on this computer now sign in with it.\n",
  signed_in: (inChat: boolean) => `Saved. Scheduled Claude Code runs on this computer now sign in with it.${inChat ? ' Back in your chat, say "test my schedule".' : ""}\n`,
  not_deleted: (why: string) => `The secure store refused to delete the token: ${why}`,
  removed: "Removed the saved token.\n",
  none_saved: "No token was saved on this computer.\n",
  no_claude: "No claude on PATH: install Claude Code, then run brain schedule sign-in again",
  stores: { keychain: "Keychain", manager: "Credential Manager" },
  intro: (store: string) => `This signs your scheduled runs in to Claude Code for a year. Your browser opens: approve access there. There is nothing to copy: the brain keeps the token in the ${store} on this computer.\n`,
  not_read: "The token couldn't be read from what claude setup-token printed. Copy the token it printed above, then paste it here.\n",
  not_whole: "The token claude setup-token printed couldn't be read whole, so nothing was saved and it is hidden above. In another terminal, run claude setup-token, copy all of the token it prints, then paste it here.\n",
  not_finished: "claude setup-token didn't finish, so nothing was saved. A sign-in you saved before is still the one in use. Run brain schedule sign-in again when you are ready.",
}, {
  no_store: "Este sistema no tiene un almacén seguro que el cerebro use (el Llavero en macOS, el Administrador de credenciales en Windows): las ejecuciones programadas usan el inicio de sesión de tu agente",
  token_in_terminal: "Ejecuta brain schedule token set en una terminal tuya, no a través de un agente: pegas el token ahí y nunca pasa por la sesión",
  sign_in_in_terminal: "Ejecuta brain schedule sign-in en una terminal tuya, no a través de un agente: el token nunca pasa por la sesión",
  not_saved: (why) => `No se guardó el token: ${why}`,
  not_saved_kept: (why) => `No se guardó el token: ${why}. Si ya habías guardado un inicio de sesión, sigue en uso`,
  why_not: {
    empty: "no se pegó nada",
    characters: "tiene espacios o caracteres que un token nunca lleva",
    "api-key": "es una clave de API, que es otra cosa",
    "too-short": "es demasiado corto. No se te pide la contraseña de tu equipo",
  },
  not_a_token: (why, copyLeft) => `Eso no es un token de inicio de sesión de Claude Code: ${why}. No se guardó nada; si ya habías guardado un inicio de sesión, sigue en uso. Ejecuta claude setup-token, copia completo el token que muestra y ejecuta brain schedule token set otra vez${copyLeft === null ? "" : `. ${copyLeft}`}`,
  saved: "Guardado. Desde ahora, las ejecuciones programadas de Claude Code en tu equipo inician sesión con él.\n",
  signed_in: (inChat) => `Guardado. Desde ahora, las ejecuciones programadas de Claude Code en tu equipo inician sesión con él.${inChat ? ` Vuelve a tu chat y di «${PHRASES.test_my_schedule.es}».` : ""}\n`,
  not_deleted: (why) => `El almacén seguro no quiso borrar el token: ${why}`,
  removed: "Se quitó el token guardado.\n",
  none_saved: "No había ningún token guardado en tu equipo.\n",
  no_claude: "claude no está en el PATH: instala Claude Code y ejecuta brain schedule sign-in otra vez",
  stores: { keychain: "Llavero", manager: "Administrador de credenciales" },
  intro: (store) => `Con esto, tus ejecuciones programadas inician sesión en Claude Code durante un año. Se abre tu navegador: autoriza ahí el acceso. No tienes que copiar nada: el cerebro guarda el token en el ${store} de tu equipo.\n`,
  not_read: "No se pudo leer el token en lo que mostró claude setup-token. Copia el token que aparece arriba y pégalo aquí.\n",
  not_whole: "No se pudo leer completo el token que mostró claude setup-token, así que no se guardó nada y arriba aparece oculto. En otra terminal, ejecuta claude setup-token, copia completo el token que muestra y pégalo aquí.\n",
  not_finished: "claude setup-token no terminó, así que no se guardó nada. Si ya habías guardado un inicio de sesión, sigue en uso. Ejecuta brain schedule sign-in otra vez cuando quieras.",
});

export const jobTexts = texts({
  off: "off",
  every_day: "every day",
  on_days: (days: readonly string[]) => `on ${days.map((day) => day[0]!.toUpperCase() + day.slice(1)).join(", ")}`,
  slot: (days: string, times: readonly string[]) => `${days} at ${times.join(", ")}`,
  no_ceiling_codex: "none with Codex",
  no_ceiling: "none (Claude Code can have one: --max-budget-usd)",
  ceiling: (usd: number) => `Claude Code: ${usd} USD a run (--max-budget-usd)`,
  weekly_codex: "Codex: none, its time and judgment budget only",
  weekly_either: (usd: number) => `Claude Code: ${usd} USD a run (--max-budget-usd); Codex: none, its time and judgment budget only`,
  heading: (job: string, when: string) => `${job === "catch-up" ? "Daily catch-up" : "Weekly review"}: ${when}`,
  reads: (what: string) => `  Reads: ${what}`,
  writes: (what: string) => `  May write, in the brain: ${what}`,
  writes_elsewhere: (what: string) => `  May write, elsewhere: ${what}`,
  never: (what: string) => `  Never: ${what}`,
  spending: (what: string) => `  Spending ceiling: ${what}`,
  model: (model: string, own: boolean, perRun: number | null, perMonth: number | null) => `  Model: ${model}${own ? " (this job's own)" : ""}; cost: ${perRun === null ? "not measured yet" : `about ${perRun} USD a run${perMonth === null ? "" : `, ${perMonth} USD in 30 days`}`}`,
  turn_off: (how: string) => `  To turn it off: ${how}`,
  rules: "These rules from My rules apply to every run:",
  paused: (until: string | null) => `Paused ${until === null ? "until you resume" : `until ${until}`}.`,
  "catch-up": {
    when: "{slot}",
    reads: "the Notion rows you set Ready, New meetings with a transcript, the drop folder, your linked repos' changes, the ticks of a Ready Weekly row, the rows you marked in each connected Notion database in source mode whose switch is on (only their mapped properties); no pull from your email, chat, file or sheet apps",
    writes: "notes (domains/, areas/, goals/, projects/, archive/, knowledge/, sources/, reports/), _proposals/, _suppressions/, _agreed/state.json, _journal/ while a write runs, index.md, log/, AGENTS.md inside its structure block, and in brain.json only repos[].commit, a Factory's overview, notion, last_synced and published, and a connected database's check; _connected/passed.json",
    writes_elsewhere: "Notion, only with settings.publish: auto (now {publish}); a drop-folder file moved to processed/",
    never: "applies a change you haven't decided; writes a memory, My rules or a setting; changes a skill; touches a linked repo's files; creates a branch; writes to a database of yours, or offers to connect one",
    ceiling: "{catch_up_ceiling}; at most {max_inputs} inputs a run",
    off: "\"stop the daily catch-up\" (brain schedule remove catch-up)",
  },
  "weekly-review": {
    when: "{slot}",
    reads: "what changed in the brain this week, your Notion tasks and projects, the Weekly rows",
    writes: "reports/ (the week's report), _proposals/, _weekly/state.json, _agreed/state.json, the notes the clean-up changes alone and their views (domains/, areas/ with areas/briefs/ and its reads, goals/, projects/, archive/, knowledge/), _journal/ while a write runs, index.md, log/, AGENTS.md inside its structure block; nothing in brain.json, sources/ or _suppressions/",
    writes_elsewhere: "its snapshot under ~/.ultimate-brain/weekly/; Notion (the week's row and Area reads), only with settings.publish: auto (now {publish})",
    never: "applies a proposal other than a mechanical clean-up item; reads or applies a tick; ingests; asks you anything",
    ceiling: "{weekly_ceiling}",
    off: "\"stop the weekly review\" (brain schedule remove weekly-review)",
  },
}, {
  off: "sin programar",
  every_day: "todos los días",
  on_days: losDias,
  slot: (days, times) => `${days} ${aLas(times)}`,
  no_ceiling_codex: "ninguno con Codex",
  no_ceiling: "ninguno (Claude Code puede tener uno: --max-budget-usd)",
  ceiling: (usd) => `Claude Code: ${usd} USD por ejecución (--max-budget-usd)`,
  weekly_codex: "Codex: ninguno, solo su límite de tiempo y de análisis",
  weekly_either: (usd) => `Claude Code: ${usd} USD por ejecución (--max-budget-usd); Codex: ninguno, solo su límite de tiempo y de análisis`,
  heading: (job, when) => `${job === "catch-up" ? "Ponte al día" : "Revisión semanal"}: ${when}`,
  reads: (what) => `  Lee: ${what}`,
  writes: (what) => `  Puede escribir en el cerebro: ${what}`,
  writes_elsewhere: (what) => `  Puede escribir en otros sitios: ${what}`,
  never: (what) => `  Nunca ${what}`,
  spending: (what) => `  Límite de gasto: ${what}`,
  model: (model, own, perRun, perMonth) => `  Modelo: ${model}${own ? " (propio de este trabajo)" : ""}; gasto: ${perRun === null ? "sin medir todavía" : `unos ${perRun} USD por ejecución${perMonth === null ? "" : `, ${perMonth} USD en 30 días`}`}`,
  turn_off: (how) => `  Para desactivarlo: ${how}`,
  rules: "Estas reglas de My rules se aplican a todas las ejecuciones:",
  paused: (until) => `En pausa ${until === null ? "hasta que reanudes las ejecuciones" : `hasta ${until}`}.`,
  "catch-up": {
    when: "{slot}",
    reads: "las filas de Notion que marcaste como Listo, las reuniones nuevas con transcripción, la carpeta para tus archivos, los cambios de tus repositorios enlazados, las casillas marcadas de una fila semanal en Listo y las filas que marcaste en cada base de datos de Notion conectada como fuente y con el acceso activado (solo sus propiedades asignadas); no trae nada de tus aplicaciones de correo, chat, archivos u hojas de cálculo",
    writes: "notas (domains/, areas/, goals/, projects/, archive/, knowledge/, sources/, reports/), _proposals/, _suppressions/, _agreed/state.json, _journal/ mientras dura una escritura, index.md, log/, AGENTS.md dentro de su bloque de estructura y, en brain.json, solo repos[].commit, los campos overview, notion, last_synced y published de una fábrica y el campo check de una base de datos conectada; _connected/passed.json",
    writes_elsewhere: "Notion, solo con settings.publish: auto (ahora {publish}); un archivo que dejaste en la carpeta para tus archivos y que pasa a processed/",
    never: "aplica un cambio que no hayas decidido, ni escribe una memoria, My rules o un ajuste, ni cambia una habilidad, ni toca los archivos de un repositorio enlazado, ni crea una rama, ni escribe en una base de datos tuya, ni te ofrece conectar una",
    ceiling: "{catch_up_ceiling}; como máximo, {max_inputs} entradas por ejecución",
    off: `«${PHRASES.stop_the_catch_up.es}» (brain schedule remove catch-up)`,
  },
  "weekly-review": {
    when: "{slot}",
    reads: "lo que cambió en el cerebro esta semana, tus tareas y proyectos de Notion y las filas semanales",
    writes: "reports/ (el reporte de la semana), _proposals/, _weekly/state.json, _agreed/state.json, las notas que la limpieza cambia por sí sola y sus vistas (domains/, areas/ con areas/briefs/ y sus lecturas, goals/, projects/, archive/, knowledge/), _journal/ mientras dura una escritura, index.md, log/, AGENTS.md dentro de su bloque de estructura; nada en brain.json, sources/ ni _suppressions/",
    writes_elsewhere: "su instantánea en ~/.ultimate-brain/weekly/; Notion (la fila de la semana y las lecturas de las áreas), solo con settings.publish: auto (ahora {publish})",
    never: "aplica una propuesta que no sea un punto mecánico de la limpieza, ni lee ni aplica una casilla marcada, ni procesa entradas, ni te pregunta nada",
    ceiling: "{weekly_ceiling}",
    off: `«${PHRASES.stop_the_weekly_review.es}» (brain schedule remove weekly-review)`,
  },
});

export interface RanWords {
  job: string;
  slot: string;
  again: boolean;
  outcome: string;
  reason: string | undefined;
  saved: string;
  checked: string;
}

export const runDueTexts = texts({
  done: {
    "nothing-scheduled": "Nothing scheduled here.",
    paused: "Paused.",
    locked: "Another run is going.",
    "nothing-due": "Nothing due.",
    tested: "Tested the schedule.",
  },
  saved_first: " Saved your changes first.",
  outside: (paths: string) => ` It changed files it may not: ${paths}.`,
  unchecked: " What it changed couldn't be checked.",
  ran: ({ job, slot, again, outcome, reason, saved, checked }: RanWords) => `Ran the ${job} for ${slot}${again ? " once more" : ""}: ${outcome}${reason === undefined ? "" : ` (${reason})`}.${saved}${checked}`,
  codex_needs_token: "A scheduled run in Codex reads Notion with your token. Without it, schedule with Claude Code, or say catch up yourself.",
  folder_left: (path: string) => `The run's folder couldn't be removed: ${path}\n`,
}, {
  done: {
    "nothing-scheduled": "Aquí no hay nada programado.",
    paused: "En pausa.",
    locked: "Hay otra ejecución en curso.",
    "nothing-due": "No toca nada ahora.",
    tested: "Horario probado.",
  },
  saved_first: " Antes se guardaron tus cambios.",
  outside: (paths) => ` Cambió archivos que no debía: ${paths}.`,
  unchecked: " No se pudo comprobar qué cambió.",
  ran: ({ job, slot, again, outcome, reason, saved, checked }) => `${again ? "Segundo intento" : "Ejecución"} de ${trabajo(job)} para ${slot}: ${named(RESULTADOS, outcome)}${reason === undefined ? "" : ` (${reason})`}.${saved}${checked}`,
  codex_needs_token: `En Codex, una ejecución programada lee Notion con tu token. Sin él, programa con Claude Code o di tú «${PHRASES.catch_up.es}».`,
  folder_left: (path) => `No se pudo quitar la carpeta de la ejecución: ${path}\n`,
});

export const runChangesTexts = texts({
  none: "No scheduled run is recorded on this computer yet.",
  jobs: { "catch-up": "catch-up", "weekly-review": "weekly review" },
  run: (job: string, when: string, id: string, outcome: string, reason: string) => `The ${job} for ${when} (${id}): ${outcome}${reason}.`,
  git_unreadable: "Git couldn't be read, so what the run committed isn't known.",
  notes: "Notes changed",
  pages: "Notion pages written",
  questions: "Questions left",
  left: "Not taken in",
  undo: "To undo",
  quoted: (title: string) => ` "${title}"`,
  note: (type: string, id: string, title: string, withheld: boolean) => `${type} ${id}${title}${withheld ? ", title withheld" : ""}`,
  changed: (change: string, note: string) => `${change} ${note}`,
  written: (minutes: boolean, page: string) => `${minutes ? "minutes on" : "meeting row"} ${page}`,
  question: (id: string, status: string) => `proposal ${id}: ${status}`,
  input: (kind: string, id: string, place: string, state: string, reason: string | null) => `${kind} ${id} from ${place}: ${state}${reason === null ? "" : ` (${reason})`}`,
  place_unread: (place: string) => `${place}: couldn't be read`,
  how: {
    remove: "can be removed: the run made it",
    restore: "can be put back as it was before the run",
    cleanup: "brain cleanup undo",
    "changed-since": "changed after the run: look at it in a session",
  },
  pages_undo: "Notion pages: the brain doesn't undo them; Notion keeps each page's history",
  nothing: "It changed nothing.",
}, {
  none: "Aún no hay ninguna ejecución programada registrada en tu equipo.",
  jobs: { "catch-up": "Ponte al día", "weekly-review": "la revisión semanal" },
  run: (job, when, id, outcome, reason) => `Ejecución de ${job} para ${when} (${id}): ${named(RESULTADOS, outcome)}${reason}.`,
  git_unreadable: "No se pudo leer Git, así que no se sabe qué guardó la ejecución en el historial.",
  notes: "Notas cambiadas",
  pages: "Páginas de Notion escritas",
  questions: "Preguntas que dejó",
  left: "Sin procesar",
  undo: "Para deshacer",
  quoted: (title) => ` «${title}»`,
  note: (type, id, title, withheld) => `${named(TIPOS, type)} ${id}${title}${withheld ? ", con el título oculto" : ""}`,
  changed: (change, note) => `${named(HIZO, change)} ${note}`,
  written: (minutes, page) => `${minutes ? "notas de la reunión en" : "fila de la reunión"} ${page}`,
  question: (id, status) => `propuesta ${id}: ${named(DECIDIDA, status)}`,
  input: (kind, id, place, state, reason) => `${named(ENTRADAS, kind)} ${id} de ${place}: ${named(QUEDO, state)}${reason === null ? "" : ` (${reason})`}`,
  place_unread: (place) => `${place}: no se pudo leer`,
  how: {
    remove: "se puede quitar: lo creó la ejecución",
    restore: "se puede dejar como estaba antes de la ejecución",
    cleanup: staysEnglish("brain cleanup undo"),
    "changed-since": "cambió después de la ejecución: revísalo en una sesión",
  },
  pages_undo: "Páginas de Notion: el cerebro no deshace sus cambios; Notion guarda el historial de cada página",
  nothing: "No cambió nada.",
});

export const scheduleTestTexts = texts({
  labels: { "sign-in": "Signed in", tools: "Tools allowed", notion: "Notion reachable", backup: "Backup reachable", folder: "Drop folder readable" },
  results: { passed: "yes", failed: "no", unknown: "couldn't be checked" },
  why: {
    "agent-not-found": "The agent wasn't found on this computer.",
    "secret-store": "The saved sign-in couldn't be read on this computer.",
    "notion-token": "A scheduled run in Codex reads Notion with your token, and it isn't usable on this computer.",
    "run-folder": "The test couldn't make its working folder on this computer.",
    timeout: "The test ran out of time.",
    exit: "The agent stopped with an error.",
  },
  folder: {
    "no-answer": 'Your drop folder didn\'t answer in time, so a scheduled run can\'t read it. On a Mac, Documents, Desktop, Downloads, iCloud Drive and other disks wait for a permission: say "move my drop folder".',
    "not-allowed": 'Your computer doesn\'t let a scheduled run read your drop folder: say "move my drop folder".',
    missing: 'Your drop folder isn\'t there: say "set my drop folder".',
    unreadable: "Your drop folder couldn't be read.",
  },
  none: "No schedule test has run on this computer yet.",
  busy: "A scheduled run is going: test again when it ends.",
  waiting: 'Your computer hasn\'t answered the test yet: say "test my schedule" again in a few minutes.',
  not_started: (says: string | null) => `Your computer's scheduler didn't start the test.${says === null ? "" : ` ${says}`}`,
  unchecked: "What it changed couldn't be checked.",
  nothing: "Changed nothing.",
  outside: (paths: string) => `It changed files it may not: ${paths}.`,
}, {
  labels: { "sign-in": "Sesión iniciada", tools: "Herramientas permitidas", notion: "Conexión con Notion", backup: "Conexión con la copia de seguridad", folder: "Acceso a la carpeta para tus archivos" },
  results: { passed: "sí", failed: "no", unknown: "no se pudo comprobar" },
  why: {
    "agent-not-found": "No se encontró el agente en tu equipo.",
    "secret-store": "No se pudo leer en tu equipo el inicio de sesión guardado.",
    "notion-token": "En Codex, una ejecución programada lee Notion con tu token, y en tu equipo no se puede usar.",
    "run-folder": "La prueba no pudo crear su carpeta de trabajo en tu equipo.",
    timeout: "La prueba se quedó sin tiempo.",
    exit: "El agente se detuvo por un error.",
  },
  folder: {
    "no-answer": `La carpeta para tus archivos no respondió a tiempo, así que una ejecución programada no puede leerla. En un Mac, Documentos, Escritorio, Descargas, iCloud Drive y otros discos esperan un permiso: di «${PHRASES.move_my_drop_folder.es}».`,
    "not-allowed": `Tu equipo no deja que una ejecución programada lea la carpeta para tus archivos: di «${PHRASES.move_my_drop_folder.es}».`,
    missing: `La carpeta para tus archivos no está: di «${PHRASES.set_my_drop_folder.es}».`,
    unreadable: "No se pudo leer la carpeta para tus archivos.",
  },
  none: "Aún no se ha hecho ninguna prueba del horario en tu equipo.",
  busy: "Hay una ejecución programada en curso: repite la prueba cuando termine.",
  waiting: `Tu equipo aún no ha respondido a la prueba: di «${PHRASES.test_my_schedule.es}» otra vez en unos minutos.`,
  not_started: (says) => `El programador de tareas de tu equipo no inició la prueba.${says === null ? "" : ` ${says}`}`,
  unchecked: "No se pudo comprobar qué cambió.",
  nothing: "No cambió nada.",
  outside: (paths) => `Cambió archivos que no debía: ${paths}.`,
});

export const inputsLogTexts = texts({
  no_ledger: "This run has no ledger of its inputs: the line has the counts as given, and complete=no",
  not_closed: "The line is written, but the run's ledger couldn't be marked as logged. Don't log this run again",
}, {
  no_ledger: "Esta ejecución no tiene un registro de sus entradas: la línea lleva los números tal como se dieron, y complete=no",
  not_closed: "La línea está escrita, pero no se pudo marcar como anotado el registro de la ejecución. No anotes esta ejecución otra vez",
});
