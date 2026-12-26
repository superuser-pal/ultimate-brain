import { inLanguage, texts } from "./language.ts";
import { PHRASES, RUN_FAILURES } from "./words.ts";

export interface InBoth { message: string; english: string }

export const withEnglish = (make: () => string): InBoth => ({ message: make(), english: inLanguage("en", make) });

const counted = (count: number, one: string, many: string): string => `${count} ${count === 1 ? one : many}`;

export const attentionTexts = texts({
  jobs: { "catch-up": "catch-up", "weekly-review": "weekly review" },
  daily_jobs: { "catch-up": "Daily catch-up", "weekly-review": "Weekly review" },
  modules: { orgs: "Orgs", documents: "Documents", reports: "Reports", tasks: "Tasks", planning: "Planning", domains: "Domains", factories: "Factories" },
  problems: {
    timeout: "ran out of time",
    exit: "stopped with an error",
    "no-outcome": "stopped with an error",
    died: "was stopped before it finished",
    "git-unreadable": "couldn't be checked for what it changed, because Git couldn't be read; check the brain in a session",
    "skill-missing": "didn't find its skill: say \"upgrade my brain\"",
    "run-folder": "couldn't make its working folders on this computer, or ~/.ultimate-brain/weekly holds a .claude folder",
    "recovery-needed": "didn't run: a write was interrupted; say \"recover\"",
    "off-working-branch": "didn't run: the brain isn't on its working branch; say \"fix my backup\"",
    "notion-token": "didn't start: a scheduled run in Codex reads Notion with your token. Without it, schedule with Claude Code, or say catch up yourself",
    "state-unreadable": "didn't start: it couldn't read the brain's state; check the brain in a session",
  },
  not_saved: {
    conflicts: "they have unresolved conflicts",
    secret: "the secret scan found a key or token",
    broken: "a note or brain.json in them can't be read",
    commit: "Git refused the commit",
    hook: "the brain's secret scan hook couldn't run: the brain command isn't on its PATH",
  },
  skill_states: { invalid: "invalid", incompatible: "incompatible", missing: "missing" },
  its_skill: "its skill",
  skill: "skill",
  alike: "alike",
  outside: (paths: string) => `changed files it may not: ${paths}; check them in a session, then undo them or say "skip it"`,
  unchecked: "couldn't be checked for what it changed, because Git couldn't be read; the next run checks it first",
  wrote_outside: (paths: string) => `changed files it may not: ${paths}; check them in a session`,
  spending_limit: (job: string, reached: string | undefined, more: string) => {
    const done: Readonly<Record<string, string>> = {
      nothing: "before it wrote its report, so there is no review from it",
      report: "after it wrote its report in your brain and before the week's row was in Notion",
      published: "after the week's row was in Notion; only its last steps are missing",
    };
    const again = job === "weekly-review" ? `; say "${PHRASES.change_weekly_limit(more).en}" for more, or "${PHRASES.weekly_review.en}" to do it now` : '; say "catch up" to go on now';
    return `reached the spending limit you set and stopped${reached === undefined ? "" : ` ${done[reached] ?? ""}`}${again}`;
  },
  not_published: (reached: string | undefined) => reached === "report"
    ? `wrote this week's report in your brain, but the week's row isn't in Notion; the next catch-up publishes it, or say "${PHRASES.catch_up.en}" to do it now`
    : `ended without this week's ${reached === "nothing" ? "report" : "row in Notion"}; say "${PHRASES.weekly_review.en}" to do it now`,
  agent_not_found: (agent: string) => `didn't find ${agent}: say "schedule my brain"`,
  skill_not_allowed: (skill: string, named: string) => `didn't run: your version of ${skill} isn't allowed in scheduled runs yet; say "let my ${named} run on schedule"`,
  skill_duplicate: (skill: string) => `didn't run: two skills are named ${skill}; say "check my skills"`,
  git_busy: (operation: string) => `Git is in the middle of a ${operation}`,
  changes_not_saved: (why: string, paths: string) => `didn't start: your changes couldn't be saved safely, because ${why}: ${paths}; save or fix them in a session`,
  review_needed: (paths: string) => `didn't start: files a run changed and may not still wait for you: ${paths}; check them in a session, then undo them, commit them or say "skip it"`,
  did_not_run: "didn't run",
  and_also: (words: string, checked: string) => `${words}, and ${checked}`,
  had_failures: (failed: number, failures: string) => `had ${failed} failure${failed === 1 ? "" : "s"}${failures === "" ? "" : `: ${failures}`}`,
  codex_sign_in: "Scheduled runs can't sign in to Codex: run codex login.",
  claude_sign_in: "Scheduled runs can't sign in to Claude Code: in a terminal, in your brain's folder, run brain schedule sign-in.",
  saved_sign_in: "Scheduled runs can't read their saved sign-in on this computer: in a terminal, run brain schedule token set.",
  token_refused: "Notion stopped accepting the brain's token, so the brain reads and writes Notion through your agent until it is fixed: in Notion, make a new secret for your integration, then in a terminal run brain notion token set.",
  token_missing: "Your Notion token isn't saved on this computer, so the brain reads and writes Notion through your agent here: in a terminal, run brain notion token set.",
  push_failed: (reason: string) => `Not backed up: ${reason}. Say "fix my backup".`,
  backup_unreadable: 'Can\'t tell whether your brain is backed up: its history couldn\'t be read. Say "fix my backup".',
  no_backup: 'Your brain has no backup on this computer: say "fix my backup".',
  ahead: (ahead: number) => `${ahead} change${ahead === 1 ? "" : "s"} not backed up yet: say "fix my backup".`,
  uncommitted: (uncommitted: number) => `${uncommitted} changed note${uncommitted === 1 ? "" : "s"} not saved in your brain's history yet, so no backup has ${uncommitted === 1 ? "it" : "them"}: say "save my changes".`,
  run_problem: (job: string, when: string, words: string) => `The ${job} at ${when} ${words}.`,
  run_review: (job: string, when: string, paths: string) => `The ${job} at ${when} changed files it may not: ${paths}; check them in a session, then undo them or say "skip it".`,
  earlier: (more: number) => ` (and ${more} earlier)`,
  run_missed: (job: string, when: string, more: string, say: string) => `The ${job} didn't run on ${when}${more}: say "${say}" to run it now, or "skip it".`,
  say: { "catch-up": "catch up", "weekly-review": "weekly review" },
  run_waiting: (job: string, says: string) => `The ${job} needs you: ${says}`,
  suppressions: (count: number) => `${count} suppression records can't be read, so restricted text stays hidden until they are fixed: brain lint names them.`,
  skills_invalid: (state: string) => `The brain's skills are ${state}: run brain upgrade.`,
  not_installed: 'Your schedule isn\'t installed on this computer: say "schedule my brain".',
  mismatch: 'Your schedule on this computer doesn\'t match the brain\'s: say "schedule my brain".',
  not_recorded: 'Your schedule isn\'t in the brain yet: say "schedule my brain".',
  offer: 'Your brain can run its catch-up and weekly review on its own: say "schedule my brain", or "no schedule".',
  drop_folder_protected: (place: string) => `Your drop folder is in ${place}, which macOS protects, so a scheduled run may not be able to read it: say "move my drop folder".`,
  protected_places: { documents: "Documents", desktop: "Desktop", downloads: "Downloads", icloud: "iCloud Drive", "cloud-storage": "a cloud app's folder", "other-disk": "another disk" },
  old_entries: 'Your schedule still uses its old entries on this computer: say "schedule my brain" to update them.',
  changed_hook: (path: string) => `The brain's secret scan hook was changed in this clone, so brain upgrade leaves it as it is: ${path}.`,
  repo_not_found: (name: string) => `The linked repo ${name} isn't at its path on this computer.`,
  skills_drift: (count: number) => `${count} skill file${count === 1 ? " differs" : "s differ"} from the pinned snapshot: run brain upgrade to restore ${count === 1 ? "it" : "them"}.`,
  skills_competing: (count: number) => `${count} competing skill copies; see data.skills.competing and remove them.`,
  backlog: "Backlog growing: run more often or raise the budget.",
  captures: (waiting: number) => `${waiting} capture${waiting === 1 ? "" : "s"} from Claude Desktop ${waiting === 1 ? "waits" : "wait"} for you: say "show my captures".`,
  no_title: "(no title)",
  quoted: (title: string) => `"${title}"`,
  and_more: (more: number) => ` and ${more} more`,
  orphaned: (count: number, titles: string) => `${count} task${count === 1 ? "" : "s"} the brain kept for Notion ${count === 1 ? "waits" : "wait"} for a note that was never saved (${titles}): in a session, say "drop it" to let ${count === 1 ? "it" : "them"} go.`,
  off: (name: string) => `${name}: off by your choice.`,
  until_resumed: "until you resume them",
  until_day: (day: string) => `until ${day}`,
  paused: (until: string) => `Scheduled runs: paused by you ${until}.`,
  github_cli: "The GitHub CLI: off by your choice.",
  markitdown: "MarkItDown: off by your choice.",
  no_credits: "Notion Brain Assistant: not set up (no Notion credits).",
  no_minutes_prompt: "The minutes prompt: not set up (your meetings don't use Notion AI).",
}, {
  jobs: { "catch-up": "Ponte al día", "weekly-review": "La revisión semanal" },
  daily_jobs: { "catch-up": "Ponte al día", "weekly-review": "Revisión semanal" },
  modules: { orgs: "Organizaciones", documents: "Documentos", reports: "Reportes", tasks: "Tareas", planning: "Planificación", domains: "Dominios", factories: "Fábricas" },
  problems: {
    timeout: "se quedó sin tiempo",
    exit: "se detuvo por un error",
    "no-outcome": "se detuvo por un error",
    died: "se interrumpió antes de terminar",
    "git-unreadable": "no se pudo comprobar qué cambió, porque no se pudo leer Git; revisa el cerebro en una sesión",
    "skill-missing": `no encontró su habilidad: di «${PHRASES.upgrade_my_brain.es}»`,
    "run-folder": "no pudo crear sus carpetas de trabajo en tu equipo, o ~/.ultimate-brain/weekly contiene una carpeta .claude",
    "recovery-needed": `no se ejecutó: se interrumpió una escritura; di «${PHRASES.recover.es}»`,
    "off-working-branch": `no se ejecutó: el cerebro no está en su rama de trabajo; di «${PHRASES.fix_my_backup.es}»`,
    "notion-token": `no empezó: en Codex, una ejecución programada lee Notion con tu token. Sin él, programa con Claude Code o di tú «${PHRASES.catch_up.es}»`,
    "state-unreadable": "no empezó: no pudo leer el estado interno del cerebro; revisa el cerebro en una sesión",
  },
  not_saved: {
    conflicts: "tienen conflictos sin resolver",
    secret: "la revisión de secretos encontró una clave o un token",
    broken: "hay una nota o un brain.json que no se puede leer",
    commit: "Git rechazó el commit",
    hook: "el hook de la revisión de secretos no se pudo ejecutar: el comando brain no está en su PATH",
  },
  skill_states: { invalid: "no son válidas", incompatible: "no son compatibles", missing: "no están" },
  its_skill: "su habilidad",
  skill: "habilidad",
  alike: "igual",
  outside: (paths) => `cambió archivos que no debía: ${paths}; revísalos en una sesión y después deshaz los cambios o di «${PHRASES.skip_it.es}»`,
  unchecked: "no se pudo comprobar qué cambió, porque no se pudo leer Git; la próxima ejecución lo comprueba primero",
  wrote_outside: (paths) => `cambió archivos que no debía: ${paths}; revísalos en una sesión`,
  spending_limit: (job, reached, more) => {
    const hecho: Readonly<Record<string, string>> = {
      nothing: "antes de escribir su reporte, así que no dejó revisión",
      report: "después de escribir el reporte en tu cerebro y antes de que la fila de la semana estuviera en Notion",
      published: "después de poner la fila de la semana en Notion; solo faltan sus últimos pasos",
    };
    const otraVez = job === "weekly-review" ? `; di «${PHRASES.change_weekly_limit(more).es}» para darle más, o «${PHRASES.weekly_review.es}» para hacerla ahora` : `; di «${PHRASES.catch_up.es}» para seguir ahora`;
    return `llegó al límite de gasto que pusiste y se detuvo${reached === undefined ? "" : ` ${hecho[reached] ?? ""}`}${otraVez}`;
  },
  not_published: (reached) => reached === "report"
    ? `escribió el reporte de esta semana en tu cerebro, pero la fila de la semana no está en Notion; se publica la próxima vez que Ponte al día se ejecute, o di «${PHRASES.catch_up.es}» para hacerlo ahora`
    : `terminó sin ${reached === "nothing" ? "el reporte de esta semana" : "la fila de esta semana en Notion"}; di «${PHRASES.weekly_review.es}» para hacerla ahora`,
  agent_not_found: (agent) => `no encontró ${agent}: di «${PHRASES.schedule_my_brain.es}»`,
  skill_not_allowed: (skill, named) => `no se ejecutó: tu versión de ${skill} aún no tiene permiso en las ejecuciones programadas; di «${PHRASES.let_skill_run(named).es}»`,
  skill_duplicate: (skill) => `no se ejecutó: hay dos habilidades que se llaman ${skill}; di «${PHRASES.check_my_skills.es}»`,
  git_busy: (operation) => `Git tiene una operación a medias (${operation})`,
  changes_not_saved: (why, paths) => `no empezó: tus cambios no se pudieron guardar de forma segura, porque ${why}: ${paths}; guárdalos o corrígelos en una sesión`,
  review_needed: (paths) => `no empezó: aún te esperan archivos que una ejecución cambió sin permiso: ${paths}; revísalos en una sesión y después deshaz los cambios, haz commit o di «${PHRASES.skip_it.es}»`,
  did_not_run: "no se ejecutó",
  and_also: (words, checked) => `${words}; además, ${checked}`,
  had_failures: (failed, failures) => `tuvo ${counted(failed, "fallo", "fallos")}${failures === "" ? "" : `: ${failures}`}`,
  codex_sign_in: "Las ejecuciones programadas no pueden iniciar sesión en Codex: ejecuta codex login.",
  claude_sign_in: "Las ejecuciones programadas no pueden iniciar sesión en Claude Code: en una terminal, en la carpeta de tu cerebro, ejecuta brain schedule sign-in.",
  saved_sign_in: "Las ejecuciones programadas no pueden leer en tu equipo el inicio de sesión guardado: en una terminal, ejecuta brain schedule token set.",
  token_refused: "Notion ya no acepta el token del cerebro, así que el cerebro lee y escribe en Notion a través de tu agente hasta que se arregle: en Notion, crea un secreto nuevo para tu integración y después, en una terminal, ejecuta brain notion token set.",
  token_missing: "Tu token de Notion no está guardado en tu equipo, así que aquí el cerebro lee y escribe en Notion a través de tu agente: en una terminal, ejecuta brain notion token set.",
  push_failed: (reason) => `Sin copia de seguridad: ${reason}. Di «${PHRASES.fix_my_backup.es}».`,
  backup_unreadable: `No se sabe si tu cerebro tiene copia de seguridad: no se pudo leer su historial. Di «${PHRASES.fix_my_backup.es}».`,
  no_backup: `Tu cerebro no tiene copia de seguridad en tu equipo: di «${PHRASES.fix_my_backup.es}».`,
  ahead: (ahead) => `${counted(ahead, "cambio", "cambios")} aún sin copia de seguridad: di «${PHRASES.fix_my_backup.es}».`,
  uncommitted: (uncommitted) => `${counted(uncommitted, "nota cambiada", "notas cambiadas")} sin guardar aún en el historial de tu cerebro, así que ninguna copia de seguridad ${uncommitted === 1 ? "la" : "las"} tiene: di «${PHRASES.save_my_changes.es}».`,
  run_problem: (job, when, words) => `${job} del ${when} ${words}.`,
  run_review: (job, when, paths) => `${job} del ${when} cambió archivos que no debía: ${paths}; revísalos en una sesión y después deshaz los cambios o di «${PHRASES.skip_it.es}».`,
  earlier: (more) => ` (y ${more === 1 ? "otra vez" : `otras ${more} veces`} antes)`,
  run_missed: (job, when, more, say) => `No se ejecutó ${job.replace(/^La /, "la ")} el ${when}${more}: di «${say}» para hacerlo ahora, o «${PHRASES.skip_it.es}».`,
  say: { "catch-up": PHRASES.catch_up.es, "weekly-review": PHRASES.weekly_review.es },
  run_waiting: (job, says) => `${job} te necesita: ${says}`,
  suppressions: (count) => `${counted(count, "registro del texto que excluiste no se puede leer", "registros del texto que excluiste no se pueden leer")}, así que ese texto sigue oculto hasta que se ${count === 1 ? "arregle" : "arreglen"}: brain lint dice cuáles son.`,
  skills_invalid: (state) => `Las habilidades del cerebro ${state}: ejecuta brain upgrade.`,
  not_installed: `Tu horario no está instalado en tu equipo: di «${PHRASES.schedule_my_brain.es}».`,
  mismatch: `El horario de tu equipo no coincide con el del cerebro: di «${PHRASES.schedule_my_brain.es}».`,
  not_recorded: `Tu horario aún no está en el cerebro: di «${PHRASES.schedule_my_brain.es}».`,
  offer: `Tu cerebro puede ejecutar por su cuenta Ponte al día y la revisión semanal: di «${PHRASES.schedule_my_brain.es}» o «sin horario».`,
  drop_folder_protected: (place) => `La carpeta para tus archivos está en ${place}, un lugar que macOS protege, y puede que una ejecución programada no pueda leerla: di «${PHRASES.move_my_drop_folder.es}».`,
  protected_places: { documents: "Documentos", desktop: "Escritorio", downloads: "Descargas", icloud: "iCloud Drive", "cloud-storage": "la carpeta de una app en la nube", "other-disk": "otro disco" },
  old_entries: `Tu horario aún usa sus entradas antiguas en tu equipo: di «${PHRASES.schedule_my_brain.es}» para actualizarlas.`,
  changed_hook: (path) => `El hook de la revisión de secretos del cerebro se cambió en esta copia, así que brain upgrade lo deja como está: ${path}.`,
  repo_not_found: (name) => `El repositorio enlazado ${name} no está en su ruta en tu equipo.`,
  skills_drift: (count) => `${counted(count, "archivo de habilidades es distinto", "archivos de habilidades son distintos")} de la versión fijada: ejecuta brain upgrade para ${count === 1 ? "restaurarlo" : "restaurarlos"}.`,
  skills_competing: (count) => `${counted(count, "copia de habilidades compite con las del cerebro; mira data.skills.competing y quítala", "copias de habilidades compiten con las del cerebro; mira data.skills.competing y quítalas")}.`,
  backlog: "Se acumulan entradas sin procesar: ejecuta Ponte al día más a menudo o sube el límite por ejecución.",
  captures: (waiting) => `${counted(waiting, "captura de Claude Desktop te espera", "capturas de Claude Desktop te esperan")}: di «${PHRASES.show_my_captures.es}».`,
  no_title: "(sin título)",
  quoted: (title) => `«${title}»`,
  and_more: (more) => ` y ${more} más`,
  orphaned: (count, titles) => `${counted(count, "tarea que el cerebro guardó para Notion espera", "tareas que el cerebro guardó para Notion esperan")} una nota que nunca se guardó (${titles}): en una sesión, di «${PHRASES.drop_it.es}» para ${count === 1 ? "descartarla" : "descartarlas"}.`,
  off: (name) => `${name}: sin activar, como elegiste.`,
  until_resumed: "hasta que las reanudes",
  until_day: (day) => `hasta el ${day}`,
  paused: (until) => `Ejecuciones programadas: en pausa, como elegiste, ${until}.`,
  github_cli: "La CLI de GitHub: sin activar, como elegiste.",
  markitdown: "MarkItDown: sin activar, como elegiste.",
  no_credits: "Notion Brain Assistant: sin configurar (no tienes créditos de Notion).",
  no_minutes_prompt: "El prompt de las notas de reunión: sin configurar (tus reuniones no usan Notion AI).",
});

export function signInStep(agent: string | null): string {
  return agent === "codex" ? attentionTexts().codex_sign_in : attentionTexts().claude_sign_in;
}

export const backupTexts = texts({
  reasons: {
    no_backup: "no backup is set up",
    off_branch: "the brain is not on its working branch",
    unknown: "the push failed",
    behind: "your backup has changes this copy doesn't have",
    sign_in: "GitHub sign-in needed",
    unreachable: "GitHub can't be reached; check your connection",
  },
}, {
  reasons: {
    no_backup: "no hay ninguna copia de seguridad configurada",
    off_branch: "el cerebro no está en su rama de trabajo",
    unknown: "no se pudo enviar la copia",
    behind: "tu copia de seguridad tiene cambios que no están en tu equipo",
    sign_in: "hay que iniciar sesión en GitHub",
    unreachable: "no se puede conectar con GitHub; revisa tu conexión",
  },
});

export const branchTexts = texts({
  fix: 'Say "fix my backup".',
  no_working: (count: number, fix: string) => `Can't tell which branch is the brain's working branch: ${count} branches, none of them main or master. ${fix}`,
  detached: (working: string, fix: string) => `The brain is on a detached HEAD, not its working branch ${working}. ${fix}`,
  elsewhere: (current: string, working: string, fix: string) => `The brain is on branch ${current}, not its working branch ${working}. ${fix}`,
  more: (more: number) => ` (and ${more} more branches)`,
  unmerged: (branch: string, commits: number, working: string, more: string, fix: string) => `Branch ${branch} has ${commits} commit(s) that ${working} lacks${more}. ${fix}`,
}, {
  fix: `Di «${PHRASES.fix_my_backup.es}».`,
  no_working: (count, fix) => `No se sabe cuál es la rama de trabajo del cerebro: hay ${count} ramas y ninguna es main ni master. ${fix}`,
  detached: (working, fix) => `El cerebro está en un commit suelto (detached HEAD), no en su rama de trabajo ${working}. ${fix}`,
  elsewhere: (current, working, fix) => `El cerebro está en la rama ${current}, no en su rama de trabajo ${working}. ${fix}`,
  more: (more) => ` (y ${counted(more, "rama más", "ramas más")})`,
  unmerged: (branch, commits, working, more, fix) => `La rama ${branch} tiene ${counted(commits, "commit que falta", "commits que faltan")} en ${working}${more}. ${fix}`,
});

export const briefTexts = texts({
  fix: {
    SECTION_NOT_FOUND: (area: string, project: string) => `each page has toggle headings but none named "${area}" or "${project}"; name one so, then say "write the brief again".`,
    TEMPLATE_NOT_APPLIED: (project: string, log: string) => `the template's toggles never appeared on the new page; add "${project}" and "${log}" toggle headings, then say "write the brief again".`,
    WRITE_REFUSED: (codes: string) => `Notion refused the write (${codes}); say "write the brief again", and if it fails again, say "check my Notion space".`,
  },
  and_more: (shown: string, more: number) => `${shown} and ${more} more`,
  no_code: "no code",
  one_page: "1 Notion page",
  pages: (count: number) => `${count} Notion pages`,
  not_written: (count: string, titles: string, fix: string) => `The brief on ${count} wasn't written (${titles}): ${fix}`,
}, {
  fix: {
    SECTION_NOT_FOUND: (area, project) => `cada página tiene encabezados desplegables, pero ninguno se llama «${area}» ni «${project}»; ponle ese nombre a uno y di «${PHRASES.write_the_brief_again.es}».`,
    TEMPLATE_NOT_APPLIED: (project, log) => `los desplegables de la plantilla no aparecieron en la página nueva; añade los encabezados desplegables «${project}» y «${log}» y di «${PHRASES.write_the_brief_again.es}».`,
    WRITE_REFUSED: (codes) => `Notion rechazó la escritura (${codes}); di «${PHRASES.write_the_brief_again.es}» y, si vuelve a fallar, «${PHRASES.check_my_notion_space.es}».`,
  },
  and_more: (shown, more) => `${shown} y ${more} más`,
  no_code: "sin código",
  one_page: "1 página de Notion",
  pages: (count) => `${count} páginas de Notion`,
  not_written: (count, titles, fix) => `No se escribió el resumen del cerebro en ${count} (${titles}): ${fix}`,
});

export const versionTexts = texts({
  cli_older: (recorded: string, running: string, fix: string) => `This brain was last upgraded by ${recorded}, and the installed version is ${running}: run ${fix}.`,
  brain_older: (running: string, recorded: string | null) => `The installed version is ${running}, and this brain was ${recorded === null ? "never upgraded by it" : `last upgraded by ${recorded}`}: run brain upgrade.`,
  continue_migration: (open: string) => `say "continue Notion migration ${open}"`,
  migration_open: (open: string) => `Notion migration ${open} stopped halfway: say "continue Notion migration ${open}", or "undo" it.`,
  undo_migration: (template: string) => `say "undo Notion migration ${template}"`,
  space_newer: (template: string, newest: string, fix: string) => `Your Notion space has migration ${template}, and this version knows them up to ${newest}: ${fix}.`,
  apply_migrations: 'say "apply the Notion migrations"',
  space_older: (behind: number) => `Your Notion space is ${behind} migration${behind === 1 ? "" : "s"} behind: say "apply the Notion migrations".`,
}, {
  cli_older: (recorded, running, fix) => `Este cerebro se actualizó por última vez con la versión ${recorded}, y la instalada es la ${running}: ejecuta ${fix}.`,
  brain_older: (running, recorded) => `La versión instalada es la ${running}, y este cerebro ${recorded === null ? "nunca se ha actualizado con ella" : `se actualizó por última vez con la ${recorded}`}: ejecuta brain upgrade.`,
  continue_migration: (open) => `di «${PHRASES.continue_notion_migration(open).es}»`,
  migration_open: (open) => `La actualización de Notion ${open} se quedó a medias: di «${PHRASES.continue_notion_migration(open).es}» o «${PHRASES.undo_notion_migration(open).es}».`,
  undo_migration: (template) => `di «${PHRASES.undo_notion_migration(template).es}»`,
  space_newer: (template, newest, fix) => `Tu espacio de Notion tiene la actualización ${template}, y esta versión las conoce hasta la ${newest}: ${fix}.`,
  apply_migrations: `di «${PHRASES.apply_notion_migrations.es}»`,
  space_older: (behind) => `A tu espacio de Notion ${behind === 1 ? "le falta 1 actualización" : `le faltan ${behind} actualizaciones`}: di «${PHRASES.apply_notion_migrations.es}».`,
});

export const inputsTexts = texts({
  places: {
    login: RUN_FAILURES.login.en,
    unreachable: RUN_FAILURES.unreachable.en,
    not_listed: "Notion not listed",
    drop_folder: "drop folder",
    drop_folder_no_answer: "drop folder (no answer)",
    drop_folder_not_allowed: "drop folder (not allowed)",
    linked_repo: "linked repo",
    linked_repo_no_answer: "linked repo (no answer)",
    database: "database",
  },
  not_read: (unread: number | string) => `${unread} not read`,
  not_taken: (left: number | string) => `${left} not taken in`,
  not_listed: "didn't list its inputs",
  left_out: (open: number) => `${open} input${open === 1 ? "" : "s"} left out`,
  incomplete: (parts: string) => `didn't account for everything: ${parts}`,
}, {
  places: {
    login: RUN_FAILURES.login.es,
    unreachable: RUN_FAILURES.unreachable.es,
    not_listed: "Notion sin consultar",
    drop_folder: "carpeta para tus archivos",
    drop_folder_no_answer: "carpeta para tus archivos (no respondió)",
    drop_folder_not_allowed: "carpeta para tus archivos (sin permiso)",
    linked_repo: "repositorio enlazado",
    linked_repo_no_answer: "repositorio enlazado (no respondió)",
    database: "base de datos",
  },
  not_read: (unread) => `${unread} sin leer`,
  not_taken: (left) => `${left} sin procesar`,
  not_listed: "no hizo la lista de sus entradas",
  left_out: (open) => counted(open, "entrada sin revisar", "entradas sin revisar"),
  incomplete: (parts) => `no dio cuenta de todo: ${parts}`,
});

export const scanTexts = texts({
  reasons: {
    UNPARSEABLE: "frontmatter that can't be parsed",
    NOT_A_NOTE: "no frontmatter, or no id in it",
    UNREADABLE: "can't be opened",
    SKIPPED_SYMLINK: "symbolic links are not followed",
  },
  left_out: (count: number, reason: string, names: string) => `${count} file${count === 1 ? "" : "s"} left out: ${reason}. Run ${names} to see which.`,
}, {
  reasons: {
    UNPARSEABLE: "el frontmatter no se puede interpretar",
    NOT_A_NOTE: "falta el frontmatter, o su id",
    UNREADABLE: "no se puede abrir",
    SKIPPED_SYMLINK: "los enlaces simbólicos no se siguen",
  },
  left_out: (count, reason, names) => `${counted(count, "archivo quedó fuera", "archivos quedaron fuera")}: ${reason}. Ejecuta ${names} para ver ${count === 1 ? "cuál" : "cuáles"}.`,
});

export const orphanTexts = texts({
  no_page: {
    title: (title: string) => `${title}: its page is gone from Notion or out of reach`,
    why: (title: string) => `${title} is no longer in Notion, or the brain can no longer reach it, and its note is in the brain`,
  },
  no_note: {
    title: (title: string) => `${title}: its note is gone from the brain`,
    why: (title: string, id: string) => `${title} is in Notion, and its note ${id} is gone from the brain`,
  },
}, {
  no_page: {
    title: (title) => `${title}: su página ya no está en Notion o no se puede ver`,
    why: (title) => `${title} ya no está en Notion, o el cerebro ya no puede ver su página, y su nota está en el cerebro`,
  },
  no_note: {
    title: (title) => `${title}: su nota ya no está en el cerebro`,
    why: (title, id) => `${title} está en Notion, y su nota ${id} ya no está en el cerebro`,
  },
});

export const trackedTexts = texts({
  gone: { title: "in the trash", why: "is in Notion's trash" },
  unreadable: { title: "unreadable", why: "can't be read in Notion" },
  status: { title: (status: string) => status, why: (status: string) => `is ${status} in Notion` },
  title: (question: string, words: string) => `${question}: its task is ${words}`,
  why: (page: string, words: string) => `${page} ${words}`,
}, {
  gone: { title: "está en la papelera", why: "está en la papelera de Notion" },
  unreadable: { title: "no se puede leer", why: "no se puede leer en Notion" },
  status: { title: (status) => `está en «${status}»`, why: (status) => `tiene el estado «${status}» en Notion` },
  title: (question, words) => `${question}: su tarea ${words}`,
  why: (page, words) => `${page} ${words}`,
});

export const repoHealthTexts = texts({
  path_missing: (path: string, name: string) => `${path} doesn't exist or isn't the top of a Git working tree: move it back, or record where it is now with brain repo refresh ${name} --path <path>`,
  kit_missing: (kit: string, name: string) => `${kit} is gone from ${name}`,
  kit_changed: (kit: string, name: string) => `${kit} changed since it was applied: run brain repo refresh ${name}`,
  kit_uncommitted: (kit: string, name: string) => `${kit} isn't committed in ${name}: commit it there`,
  no_kit: (name: string) => `${name} has no link kit: the skill can write one, and brain repo refresh ${name} applies it`,
  placement_archived: (id: string, name: string) => `${id} is archived: place ${name} elsewhere or unlink it`,
  commit_unknown: (commit: string, name: string) => `The recorded commit ${commit} isn't an ancestor of HEAD (rewritten history): run brain repo record ${name} --reset`,
  changes_waiting: (waiting: number) => `${waiting} file(s) changed since the last ingest`,
  pattern_matches_nothing: (pattern: string) => `${pattern} matches no file at HEAD`,
  never_read: (id: string, path: string) => `${id} came from ${path}, which never_read now excludes; nothing was removed`,
  file_missing: (file: string) => `${file} doesn't exist at HEAD`,
  task_source_missing: (path: string) => `The task source ${path} doesn't exist at HEAD`,
  status_unmapped: (raw: string, count: number, kit: string) => `"${raw}" (${count}) maps to no status meaning: map it in ${kit}`,
  connected_without_workflow: (name: string) => `${name}'s tasks are connected, but no connected workflow names it: set one up or adopt the repo`,
  workflow_without_connected: (id: string, name: string) => `${id} runs in ${name}, but the kit's mode isn't connected`,
  link_stale: (name: string) => `.brain in ${name} places it elsewhere than the kit: run brain link again`,
  rollup_changed: (path: string, name: string) => `${path} changed after the rollup: rebuild it with brain repo tasks ${name}`,
  rollup_old: (name: string) => `The rollup is more than 24 hours old: rebuild it with brain repo tasks ${name}`,
}, {
  path_missing: (path, name) => `${path} no existe o no es la raíz de un repositorio de Git: devuélvelo a su sitio, o indica dónde está ahora con brain repo refresh ${name} --path <path>`,
  kit_missing: (kit, name) => `${kit} ya no está en ${name}`,
  kit_changed: (kit, name) => `${kit} cambió desde que se aplicó: ejecuta brain repo refresh ${name}`,
  kit_uncommitted: (kit, name) => `${kit} no tiene commit en ${name}: haz el commit allí`,
  no_kit: (name) => `${name} no tiene kit de enlace: la habilidad puede escribir uno, y brain repo refresh ${name} lo aplica`,
  placement_archived: (id, name) => `${id} está en el archivo: coloca ${name} en otro lugar o desenlázalo`,
  commit_unknown: (commit, name) => `El commit registrado ${commit} no es un antecesor de HEAD (se reescribió el historial): ejecuta brain repo record ${name} --reset`,
  changes_waiting: (waiting) => `${counted(waiting, "archivo cambió", "archivos cambiaron")} desde la última vez que se procesó`,
  pattern_matches_nothing: (pattern) => `${pattern} no coincide con ningún archivo en HEAD`,
  never_read: (id, path) => `${id} viene de ${path}, que never_read ahora excluye; no se quitó nada`,
  file_missing: (file) => `${file} no existe en HEAD`,
  task_source_missing: (path) => `La fuente de tareas ${path} no existe en HEAD`,
  status_unmapped: (raw, count, kit) => `«${raw}» (${count}) no corresponde a ningún estado conocido: asígnalo en ${kit}`,
  connected_without_workflow: (name) => `Las tareas de ${name} están conectadas, pero ningún flujo de trabajo conectado nombra ese repositorio: configura uno o adopta el repositorio`,
  workflow_without_connected: (id, name) => `${id} se ejecuta en ${name}, pero el modo del kit no es connected`,
  link_stale: (name) => `El archivo .brain de ${name} lo coloca en un lugar distinto al del kit: ejecuta brain link otra vez`,
  rollup_changed: (path, name) => `${path} cambió después del resumen de tareas: vuelve a crearlo con brain repo tasks ${name}`,
  rollup_old: (name) => `El resumen de tareas tiene más de 24 horas: vuelve a crearlo con brain repo tasks ${name}`,
});

export const settleTexts = texts({
  no_database: (id: string) => `${id}: needs you: a page made for it may be in Notion, but its database is no longer in brain.json, so it can't be looked up; set the database again`,
  left: (id: string, recent: boolean) => `${id}: a write not confirmed is left for the next run (${recent ? "sent less than 10 minutes ago" : "Notion couldn't be read"})`,
  yours: (name: string) => `${name} is yours`,
  absent: (name: string) => `${name} is absent`,
  not_whole: (name: string) => `${name} can't be read whole`,
  outcomes: { written: "written", "not-written": "not-written", "part-written": "part-written", edited: "edited", unclear: "unclear", gone: "gone", duplicate: "duplicate" },
  read_back: (id: string, outcome: string, named: readonly string[]) => `${id}: a write not confirmed was read back: ${outcome}${named.length > 0 ? `, ${named.join(", ")}, kept` : ""}`,
}, {
  no_database: (id) => `${id}: te necesita: puede haber en Notion una página creada para esta nota, pero su base de datos ya no está en brain.json y no se puede buscar; vuelve a indicar la base de datos`,
  left: (id, recent) => `${id}: una escritura sin confirmar queda para la próxima ejecución (${recent ? "se envió hace menos de 10 minutos" : "no se pudo leer Notion"})`,
  yours: (name) => `${name} es tuyo`,
  absent: (name) => `falta ${name}`,
  not_whole: (name) => `${name} no se puede leer completo`,
  outcomes: { written: "escrita", "not-written": "no escrita", "part-written": "escrita en parte", edited: "alguien la editó", unclear: "no está claro", gone: "la página ya no está", duplicate: "hay más de una página" },
  read_back: (id, outcome, named) => `${id}: se leyó en Notion una escritura sin confirmar: ${outcome}${named.length > 0 ? `; ${named.join(", ")}; se conserva` : ""}`,
});

export const taskTexts = texts({
  left: (key: string, recent: boolean) => `${key}: a task not confirmed is left for the next run (${recent ? "sent less than 10 minutes ago" : "Notion couldn't be read"})`,
  unsure: (note: string) => `${note}: a task may be in Notion under another title; it is asked in your next session, and nothing is made until then`,
  dropped: (note: string, code: string, message: string) => `${note}: a kept task is no longer wanted (${code}): ${message}`,
  orphaned: (note: string, key: string) => `${note}: a task kept over a day ago waits for a note that isn't in the brain; it is asked in your next session (brain sync sends --drop ${key})`,
  waiting: (note: string, forNote: boolean) => `${note}: a task waits for ${forNote ? "its note" : "its links to be published"}`,
  results: { unknown: "unknown", refused: "refused", left: "left" },
  other: (note: string, result: string, status: number | null) => `${note}: a task ${result}${status === null ? "" : ` (${status})`}`,
}, {
  left: (key, recent) => `${key}: una tarea sin confirmar queda para la próxima ejecución (${recent ? "se envió hace menos de 10 minutos" : "no se pudo leer Notion"})`,
  unsure: (note) => `${note}: puede haber una tarea en Notion con otro título; se te pregunta en tu próxima sesión, y hasta entonces no se crea nada`,
  dropped: (note, code, message) => `${note}: una tarea guardada ya no hace falta (${code}): ${message}`,
  orphaned: (note, key) => `${note}: una tarea guardada hace más de un día espera una nota que no está en el cerebro; se te pregunta en tu próxima sesión (brain sync sends --drop ${key})`,
  waiting: (note, forNote) => `${note}: una tarea espera ${forNote ? "su nota" : "a que se publiquen sus enlaces"}`,
  results: { unknown: "sin confirmar", refused: "rechazada por Notion", left: "pendiente de enviar" },
  other: (note, result, status) => `${note}: una tarea ${result}${status === null ? "" : ` (${status})`}`,
});

export const competingTexts = texts({
  plugin: (path: string) => `the retired ultimate-brain plugin is enabled in ${path}; disable it`,
  global: (path: string, name: string) => `${path} competes with the pinned skill ${name}; remove it`,
  duplicate: (path: string, folder: string, name: string) => `${path} and ${folder}/${name} both define the skill ${name}, and neither is your version of the other: rename one, or remove it`,
}, {
  plugin: (path) => `el plugin ultimate-brain, ya retirado, está activado en ${path}; desactívalo`,
  global: (path, name) => `${path} compite con la habilidad fijada ${name}; quítala`,
  duplicate: (path, folder, name) => `${path} y ${folder}/${name} definen la misma habilidad, ${name}, y ninguna es tu versión de la otra: cambia el nombre de una o quítala`,
});

export const freshnessTexts = texts({
  unknown: "Can't tell; refresh to track.",
  types: {
    domain: "domain", area: "area", project: "project", person: "person", org: "org", meeting: "meeting", decision: "decision",
    question: "question", source: "source", goal: "goal", reference: "reference", concept: "concept",
  },
  groups: { facts: "has changed facts", timeline: "has a changed timeline", version: "has a newer source version or other cited passages" },
  changed_supersession: "has a changed supersession",
  superseded: "was superseded",
  and: " and ",
  stale: (parts: string) => `Stale: ${parts}. Refresh this report.`,
}, {
  unknown: "No se sabe si está al día; actualiza el reporte para saberlo.",
  types: {
    domain: "dominio", area: "área", project: "proyecto", person: "persona", org: "organización", meeting: "reunión", decision: "decisión",
    question: "pregunta", source: "fuente", goal: "objetivo", reference: "documento", concept: "concepto",
  },
  groups: { facts: "tiene cambios en sus datos", timeline: "tiene cambios en su cronología", version: "tiene una versión más nueva u otros pasajes citados" },
  changed_supersession: "tiene cambios en lo que la reemplaza",
  superseded: "ya tiene reemplazo",
  and: " y ",
  stale: (parts) => `Desactualizado: ${parts}. Actualiza este reporte.`,
});

export const statusTexts = texts({
  sends_unreadable: "The list of tasks kept for Notion (_runs/sends.json) can't be read, so whether one waits for a note that was never saved isn't known.",
  captures_unreadable: "The folder of your captures from Claude Desktop can't be read, so how many wait isn't known.",
  more: (more: number) => `${more} more: say "show my brain's warnings".`,
  report: (title: string, id: string, message: string) => `Report ${title} (${id}): ${message}\n`,
  summary: (first: string, owner: string, notes: number, reports: string, taskNote: string | null) => `${first}Owner: ${owner}\nNotes: ${notes}\n${reports}${taskNote === null ? "" : `${taskNote}\n`}`,
  tasks_status: (option: string, asOf: string) => `Tasks status option "${option}" was absent in the Notion schema snapshot as of ${asOf}.`,
}, {
  sends_unreadable: "La lista de tareas guardadas para Notion (_runs/sends.json) no se puede leer, así que no se sabe si alguna espera una nota que nunca se guardó.",
  captures_unreadable: "La carpeta de tus capturas de Claude Desktop no se puede leer, así que no se sabe cuántas te esperan.",
  more: (more) => `${more} más: di «${PHRASES.show_warnings.es}».`,
  report: (title, id, message) => `Reporte ${title} (${id}): ${message}\n`,
  summary: (first, owner, notes, reports, taskNote) => `${first}Cerebro de: ${owner}\nNotas: ${notes}\n${reports}${taskNote === null ? "" : `${taskNote}\n`}`,
  tasks_status: (option, asOf) => `La opción de estado «${option}» no estaba en tu base de datos de tareas de Notion cuando se leyó (${asOf}).`,
});

export const statusLineTexts = texts({
  trust: { "off-working-branch": "not on its branch", "suppressions-unreadable": "restricted notes unreadable", "skills-invalid": "skills broken" },
  jobs: { "catch-up": "catch-up", "weekly-review": "weekly" },
  cannot_sign_in: "can't sign in",
  failed: (job: string) => `${job} failed`,
  missed: (job: string) => `${job} missed`,
  needs_you: (job: string) => `${job} needs you`,
  line: (items: string, left: number) => `Brain: ${items}${left > 0 ? ` · +${left}` : ""}`,
  only_count: (count: number) => `Brain: +${count}`,
  recovery: "recovery needed",
  decisions: (waiting: number) => `${waiting} decision${waiting === 1 ? "" : "s"} waiting`,
  backup: { failed: "backup failed", unreadable: "backup unreadable", none: "no backup" },
  ahead: (count: number) => `${count} change${count === 1 ? "" : "s"} not backed up`,
  uncommitted: (count: number) => `${count} note${count === 1 ? "" : "s"} not saved`,
  week: (open: number) => `week: ${open} to tick`,
  on_claude: "The status line is on in Claude Code sessions in this brain.\n",
  on_codex: "Codex sessions in this brain start with the status line.\n",
  changed: (settings: string) => `${settings} has another status line now, so it is left as it is.`,
  off: "The status line is off.\n",
}, {
  trust: { "off-working-branch": "fuera de su rama", "suppressions-unreadable": "no se puede leer qué texto excluiste", "skills-invalid": "habilidades dañadas" },
  jobs: { "catch-up": "Ponte al día", "weekly-review": "la revisión semanal" },
  cannot_sign_in: "no puede iniciar sesión",
  failed: (job) => `falló ${job}`,
  missed: (job) => `falta ${job}`,
  needs_you: (job) => `${job} te necesita`,
  line: (items, left) => `Cerebro: ${items}${left > 0 ? ` · +${left}` : ""}`,
  only_count: (count) => `Cerebro: +${count}`,
  recovery: "hay que recuperarlo",
  decisions: (waiting) => counted(waiting, "decisión te espera", "decisiones te esperan"),
  backup: { failed: "falló la copia", unreadable: "copia ilegible", none: "sin copia de seguridad" },
  ahead: (count) => `${counted(count, "cambio", "cambios")} sin copia`,
  uncommitted: (count) => `${counted(count, "nota", "notas")} sin guardar`,
  week: (open) => `semana: ${open} por marcar`,
  on_claude: "La línea de estado está activada en las sesiones de Claude Code de este cerebro.\n",
  on_codex: "Las sesiones de Codex de este cerebro empiezan con la línea de estado.\n",
  changed: (settings) => `${settings} tiene ahora otra línea de estado, así que se deja como está.`,
  off: "La línea de estado está desactivada.\n",
});

export const ackTexts = texts({
  never: {
    "off-working-branch": 'it is about trust: say "fix my backup"',
    "suppressions-unreadable": "restricted text stays hidden until the records are fixed: brain lint names them",
    "skills-invalid": "the brain's skills need repair: run brain upgrade",
    "backup-push-failed": 'your latest work may be on this computer only: say "fix my backup"',
    "backup-unreadable": 'nobody can tell whether your work is backed up: say "fix my backup"',
    "migration-open": 'a Notion space left halfway speaks until the migration is continued or undone: say "continue Notion migration" and its number',
    "agent-sign-in": "scheduled runs can't sign in until it is fixed: in a terminal, run brain schedule token set, or codex login with Codex",
    "run-problem": "a failed run speaks until the next good run of the job",
    "run-missed": 'a missed run speaks until it runs, or until you say "skip it" (brain schedule dismiss)',
  },
  no_silence: "it can't be silenced",
  refused: (key: string, fix: string) => `${key} can't be acknowledged: ${fix}`,
  speaks: (key: string) => `${key} speaks again.\n`,
  not_acknowledged: (key: string) => `${key} wasn't acknowledged.\n`,
  noted: (key: string) => `Noted: ${key} stays quiet until something about it changes.\n`,
}, {
  never: {
    "off-working-branch": `de él depende que puedas fiarte del cerebro; di «${PHRASES.fix_my_backup.es}»`,
    "suppressions-unreadable": "el texto que excluiste sigue oculto hasta que se arreglen los registros: brain lint dice cuáles son",
    "skills-invalid": "hay que reparar las habilidades del cerebro: ejecuta brain upgrade",
    "backup-push-failed": `puede que tu último trabajo esté solo en tu equipo: di «${PHRASES.fix_my_backup.es}»`,
    "backup-unreadable": `nadie puede saber si tu trabajo tiene copia de seguridad: di «${PHRASES.fix_my_backup.es}»`,
    "migration-open": `un espacio de Notion a medias avisa hasta que continúes o deshagas la actualización de Notion: di «${PHRASES.continue_notion_migration("…").es}» con su número`,
    "agent-sign-in": "las ejecuciones programadas no pueden iniciar sesión hasta que se arregle: en una terminal, ejecuta brain schedule token set, o codex login si usas Codex",
    "run-problem": "una ejecución fallida avisa hasta la próxima que salga bien",
    "run-missed": `una ejecución que faltó avisa hasta que se haga, o hasta que digas «${PHRASES.skip_it.es}» (brain schedule dismiss)`,
  },
  no_silence: "no se puede silenciar",
  refused: (key, fix) => `El aviso ${key} no se puede silenciar: ${fix}`,
  speaks: (key) => `El aviso ${key} vuelve a mostrarse.\n`,
  not_acknowledged: (key) => `El aviso ${key} no estaba silenciado.\n`,
  noted: (key) => `Anotado: el aviso ${key} no se muestra hasta que cambie algo.\n`,
});
