import { OLD_PRODUCT, PRODUCT } from "../lib/product-name.ts";
import { texts } from "./language.ts";
import { PHRASES } from "./words.ts";

const capitalised = (text: string): string => text.charAt(0).toUpperCase() + text.slice(1);

type Switched = "on" | "off";

const activado = (state: Switched): string => (state === "on" ? "activado" : "desactivado");

export const secretScanTexts = texts({
  hook: {
    scanFailed: "  cause=\"brain secrets scan failed with exit $code\"",
    upgradeIt: "  fix=\"say 'upgrade my brain' to your agent\"",
    notOnPath: "  cause=\"the brain command isn't on PATH here\"",
    putOnPath: "  fix=\"commit from a terminal where brain --version works, or add the folder brain is in to this app's PATH\"",
    passed: "    echo \"The brain's secret scan couldn't run: $cause. You passed this one commit, so it wasn't checked; recorded in $log.\" >&2",
    stopped: "echo \"The brain's secret scan couldn't run, so it stopped this commit: $cause.\" >&2",
    fixIt: "echo \"Fix it: $fix. Then commit again.\" >&2",
    passIt: "echo \"Or pass this one commit unchecked: run git config brain.secretScan pass-once in the brain's folder, then commit again. The pass is recorded in $log.\" >&2",
  },
  scanStopped: "The brain's secret scan couldn't run, so it stopped this commit:",
  keys: (count: number) => count === 1 ? "1 key or token" : `${count} keys or tokens`,
  found: (keys: string) => `The brain's secret scan stopped this commit: ${keys} in what you're committing.`,
  foundInHistory: (keys: string) => `${keys} in your brain's history.`,
  changeIt: "Taking it out of the file now leaves it in the history. Change that key where it was made, so that the old one stops working; then allow it here.",
  takeItOut: "Take the key out of the file, then commit again. A source the brain wrote can't be edited: delete it and capture the message again without the key. If a brain command was making this commit, it has put its files back as they were, so nothing is left to delete: run it again once the key is out of what it read.",
  allowIt: "If it isn't a key, allow it: brain secrets allow <fingerprint> --reason \"<why>\"",
  allowed: (fingerprint: string) => `Allowed ${fingerprint}\n`,
  notGit: "The brain isn't a Git working tree, so there is no commit to check.",
  hookChanged: (path: string) => `The brain's secret scan hook was changed in this clone, so it was left as it is: ${path}. To get this version's hook, delete that file and run brain upgrade.`,
  hooksPath: "Git reads hooks from core.hooksPath",
  outerRepo: "the brain is a folder inside another Git repository",
  yourHook: "a pre-commit hook of your own is there",
  notOn: (why: string, folder: string) => `The brain's secret scan isn't on in this clone: ${why}. Add this line to that repository's pre-commit hook: brain secrets scan --brain "${folder}" || exit 1`,
  on: "Secret scan: on in this clone.",
  onFromNow: "Secret scan: on in this clone. From now on a commit also stops when the scan can't run; the message says how to fix it or pass that one commit.",
}, {
  hook: {
    scanFailed: "  cause=\"brain secrets scan falló con el código $code\"",
    upgradeIt: "  fix=\"di «actualiza mi cerebro» a tu agente\"",
    notOnPath: "  cause=\"el comando brain no está en el PATH aquí\"",
    putOnPath: "  fix=\"haz el commit desde una terminal donde funcione brain --version, o añade la carpeta de brain al PATH de esta aplicación\"",
    passed: "    echo \"La revisión de secretos del cerebro no se pudo ejecutar: $cause. Dejaste pasar este commit, así que no se revisó; quedó anotado en $log.\" >&2",
    stopped: "echo \"La revisión de secretos del cerebro no se pudo ejecutar, así que detuvo este commit: $cause.\" >&2",
    fixIt: "echo \"Para arreglarlo: $fix. Después, repite el commit.\" >&2",
    passIt: "echo \"O deja pasar solo este commit sin revisar: ejecuta git config brain.secretScan pass-once en la carpeta del cerebro y repite el commit. Queda anotado en $log.\" >&2",
  },
  scanStopped: "La revisión de secretos del cerebro no se pudo ejecutar, así que detuvo este commit:",
  keys: (count) => (count === 1 ? "1 clave o token" : `${count} claves o tokens`),
  found: (keys) => `La revisión de secretos del cerebro detuvo este commit: hay ${keys} en lo que vas a guardar.`,
  foundInHistory: (keys) => `${keys} en el historial de tu cerebro.`,
  changeIt: "Quitarla ahora del archivo la deja en el historial. Cambia esa clave donde se creó, para que la vieja deje de funcionar; después, permítela aquí.",
  takeItOut: "Quita la clave del archivo y repite el commit. Una fuente que escribió el cerebro no se puede editar: bórrala y vuelve a capturar el mensaje sin la clave. Si el commit lo estaba haciendo un comando de brain, ya dejó sus archivos como estaban y no queda nada que borrar: ejecútalo otra vez cuando la clave ya no esté en lo que leyó.",
  allowIt: "Si no es una clave, permítela: brain secrets allow <fingerprint> --reason \"<por qué>\"",
  allowed: (fingerprint) => `Permitido: ${fingerprint}\n`,
  notGit: "El cerebro no es un repositorio de Git, así que no hay ningún commit que comprobar.",
  hookChanged: (path) => `El hook de la revisión de secretos se cambió en este clon, así que se dejó como está: ${path}. Para tener el de esta versión, borra ese archivo y ejecuta brain upgrade.`,
  hooksPath: "Git lee los hooks de core.hooksPath",
  outerRepo: "el cerebro es una carpeta dentro de otro repositorio de Git",
  yourHook: "ya hay un hook pre-commit tuyo",
  notOn: (why, folder) => `La revisión de secretos del cerebro no está activa en este clon: ${why}. Añade esta línea al hook pre-commit de ese repositorio: brain secrets scan --brain "${folder}" || exit 1`,
  on: "Revisión de secretos: activa en este clon.",
  onFromNow: "Revisión de secretos: activa en este clon. Desde ahora, un commit también se detiene cuando la revisión no se puede ejecutar; el mensaje dice cómo arreglarlo o cómo dejar pasar solo ese commit.",
});

export const secureStoreTexts = texts({
  claudeLabel: "Ultimate Brain: scheduled Claude Code runs",
  notionLabel: "Ultimate Brain: your Notion token",
  beingChecked: (label: string) => `${label} (being checked)`,
  claudePaste: "Paste the token that claude setup-token printed: all of it, on one line. It is not your computer's password.\n",
  claudePrompt: "Paste the token from claude setup-token",
  notionPaste: "Paste your Notion token: the API token of the connection you added to your brain's top page, or your personal access token. Most start with ntn_. It is not your computer's password.\n",
  notionPrompt: "Paste your Notion token",
  macosGuide: (paste: string) => `${paste}macOS asks for it twice and calls it a password: first "password data for new item", then "retype password for new item".\nNothing shows while you paste. Paste it and press Enter, then paste it again and press Enter.\n`,
  windowsGuide: (paste: string, prompt: string) => `${paste}Windows asks for it once: "${prompt}".\nOnly asterisks show while you paste. Paste it and press Enter.\n`,
  signInStillInUse: "A sign-in you saved before is still the one in use",
  tokenStillInUse: "A token you saved before is still the one in use",
  stores: { keychain: "Keychain", manager: "Credential Manager" },
  tokenUnconfirmed: (store: string) => `The ${store} didn't confirm the new token, so it isn't known which one is in use. Run brain notion token set again`,
  signInUnconfirmed: (store: string) => `The ${store} didn't confirm the new sign-in, so it isn't known which one is in use. Run brain schedule token set again`,
  copyLeft: (left: string, command: string) => `A copy of what you pasted may still be in the ${left.includes("/") ? "Credential Manager" : "Keychain"}, as ${left}: the next ${command} set or ${command} remove deletes it`,
  pastesDiffer: (code: number, still: string) => `the two pastes were different, or the Keychain refused it (security ended with ${code}). ${still}`,
  keychainUnread: (still: string) => `the Keychain didn't give back what was pasted, so it couldn't be checked. ${still}`,
  managerUnsaved: (code: number, still: string) => `the Credential Manager didn't save it (PowerShell ended with ${code}). ${still}`,
  managerUnread: (still: string) => `the Credential Manager didn't give back what was pasted, so it couldn't be checked. ${still}`,
  securityEnded: (code: number) => `security delete-generic-password ended with ${code}`,
  powershellEnded: (code: number) => `PowerShell ended with ${code}`,
}, {
  claudeLabel: "Ultimate Brain: ejecuciones programadas de Claude Code",
  notionLabel: "Ultimate Brain: tu token de Notion",
  beingChecked: (label) => `${label} (por comprobar)`,
  claudePaste: "Pega el token que mostró claude setup-token: completo y en una sola línea. No es la contraseña de tu equipo.\n",
  claudePrompt: "Pega el token de claude setup-token",
  notionPaste: "Pega tu token de Notion: el token de API de la conexión que agregaste a la página principal de tu cerebro, o tu token de acceso personal. Casi todos empiezan por ntn_. No es la contraseña de tu equipo.\n",
  notionPrompt: "Pega tu token de Notion",
  macosGuide: (paste) => `${paste}macOS lo pide dos veces y lo llama contraseña: primero "password data for new item" y luego "retype password for new item".\nNo se ve nada mientras pegas. Pégalo y pulsa Intro; después pégalo otra vez y pulsa Intro.\n`,
  windowsGuide: (paste, prompt) => `${paste}Windows lo pide una vez: "${prompt}".\nSolo se ven asteriscos mientras pegas. Pégalo y pulsa Intro.\n`,
  signInStillInUse: "Si ya habías guardado un inicio de sesión, sigue en uso",
  tokenStillInUse: "Si ya habías guardado un token, sigue en uso",
  stores: { keychain: "Llavero", manager: "Administrador de credenciales" },
  tokenUnconfirmed: (store) => `El ${store} no confirmó el token nuevo, así que no se sabe cuál está en uso. Ejecuta brain notion token set otra vez`,
  signInUnconfirmed: (store) => `El ${store} no confirmó el inicio de sesión nuevo, así que no se sabe cuál está en uso. Ejecuta brain schedule token set otra vez`,
  copyLeft: (left, command) => `Puede que quede una copia de lo que pegaste en el ${left.includes("/") ? "Administrador de credenciales" : "Llavero"}, como ${left}: se borra la próxima vez que ejecutes ${command} set o ${command} remove`,
  pastesDiffer: (code, still) => `lo que pegaste las dos veces no coincide, o el Llavero lo rechazó (security terminó con ${code}). ${still}`,
  keychainUnread: (still) => `el Llavero no devolvió lo que pegaste, así que no se pudo comprobar. ${still}`,
  managerUnsaved: (code, still) => `el Administrador de credenciales no lo guardó (PowerShell terminó con ${code}). ${still}`,
  managerUnread: (still) => `el Administrador de credenciales no devolvió lo que pegaste, así que no se pudo comprobar. ${still}`,
  securityEnded: (code) => `security delete-generic-password terminó con ${code}`,
  powershellEnded: (code) => `PowerShell terminó con ${code}`,
});

export const setupTokenTexts = texts({
  shown: "(the token: kept, not shown)",
}, {
  shown: "(el token: guardado, no se muestra)",
});

export const notionTokenTexts = texts({
  through: (reason: string) => `The brain's program couldn't use Notion this time: ${reason}.`,
  reasons: {
    "no-store": "this system has no secure store for the brain's Notion token",
    missing: "the brain's Notion token isn't saved on this computer",
    unreadable: "the secure store couldn't give the brain's Notion token",
    refused: "Notion stopped accepting the brain's token",
  },
  unreachable: "Notion couldn't be reached to check the token, so it wasn't saved, and a token you saved before is still the one in use. Run brain notion token set again in a moment.",
  noAnswer: "Notion didn't answer, so it isn't known whether the call reached it.",
  refusedNow: (says: string) => `Notion refused the brain's token, so nothing more was sent. ${says} A personal access token runs out within a year. To give the brain a new token, say "set up my Notion token".`,
  matches: "The Notion space matches the design.",
  stillInUse: "Nothing was saved, and a token you saved before is still the one in use",
  whyRefused: {
    empty: "nothing was pasted",
    characters: "it has spaces or characters a Notion token never has",
    "not-notion": "it is another service's key, not a Notion token",
    "too-short": "it is too short for a Notion token. Copy all of it. Your computer's password isn't what is asked for, and what you typed wasn't kept",
    "refused-by-notion": "Notion doesn't accept it. Copy your connection's API token again, from its Configuration tab in Notion's developer portal. A personal access token that ran out or was revoked never works again: make a new one",
  },
  notShared: (count: number, still: string) => `That token can't open your brain's top page in Notion, the page Brain Data is in ("${PRODUCT}" in a fresh duplicate, or "${OLD_PRODUCT}" in one from before 0.25.0): it couldn't read ${count} of your brain's databases. With a connection's token: in Notion, open that page, choose ••• › Connections › Add connection, and add yours. With a personal access token: your own Notion account must be able to open that page. Then run brain notion token set again. ${still}.`,
  notUsable: (why: string, still: string) => `That isn't a token the brain can use: ${why}. ${still}. Then run brain notion token set again.`,
  noStore: "This system has no secure store the brain uses (the Keychain on macOS, the Credential Manager on Windows), so the brain can't keep a Notion token here",
  ownTerminal: "Run brain notion token set in a terminal of your own, not through an agent: you paste the token there, and it never passes through the session. An agent runs it with --window, which asks you in a password window",
  notSaved: (why: string) => `The token wasn't saved: ${why}`,
  saved: "Saved. On this computer, the brain's own program now reads your Notion with it. It also updates your pages' properties, and writes your briefs, your weekly review and new documents and reports.\n",
  notDeleted: (why: string) => `The secure store refused to delete the token: ${why}. Nothing changed: the token stays saved and in use`,
  removed: "Removed the saved Notion token. The brain's own program no longer reads or updates your Notion.\n",
  noneSaved: "No Notion token was saved on this computer.\n",
  tablesOff: (titles: string) => `Tables I no longer read when you ask: ${titles}. Your yes was for the brain's own program. To have one read another way, ask me about it, and I ask you first.`,
}, {
  through: (reason) => `Esta vez el programa del cerebro no pudo usar Notion: ${reason}.`,
  reasons: {
    "no-store": "este sistema no tiene un almacén seguro para el token de Notion del cerebro",
    missing: "el token de Notion del cerebro no está guardado en tu equipo",
    unreadable: "el almacén seguro no pudo dar el token de Notion del cerebro",
    refused: "Notion dejó de aceptar el token del cerebro",
  },
  unreachable: "No se pudo conectar con Notion para comprobar el token, así que no se guardó; si ya habías guardado uno, sigue en uso. Ejecuta brain notion token set otra vez dentro de un momento.",
  noAnswer: "Notion no respondió, así que no se sabe si la petición le llegó.",
  refusedNow: (says) => `Notion rechazó el token del cerebro, así que no se envió nada más. ${says} Un token de acceso personal caduca como mucho al año. Para darle al cerebro un token nuevo, di «${PHRASES.set_up_token.es}».`,
  matches: "El espacio de Notion coincide con el diseño.",
  stillInUse: "No se guardó nada; si ya habías guardado un token, sigue en uso",
  whyRefused: {
    empty: "no pegaste nada",
    characters: "tiene espacios o caracteres que un token de Notion nunca tiene",
    "not-notion": "es la clave de otro servicio, no un token de Notion",
    "too-short": "es demasiado corto para un token de Notion. Cópialo entero. No se te pide la contraseña de tu equipo, y lo que escribiste no se guardó",
    "refused-by-notion": "Notion no lo acepta. Copia otra vez el token de API de tu conexión, en su pestaña Configuración del Portal para desarrolladores de Notion. Un token de acceso personal que caducó o se revocó ya no vuelve a servir: crea uno nuevo",
  },
  notShared: (count, still) => `Ese token no puede abrir la página principal de tu cerebro en Notion, la que contiene Brain Data («${PRODUCT}» en un duplicado recién hecho; en uno anterior a la 0.25.0, «Segundo Cerebro», o «${OLD_PRODUCT}» si la plantilla era la inglesa): no pudo leer ${count} de las bases de datos de tu cerebro. Con el token de una conexión: en Notion, abre esa página, elige ••• › Conexiones › Agregar conexiones y añade la tuya. Con un token de acceso personal: tu propia cuenta de Notion tiene que poder abrir esa página. Luego ejecuta brain notion token set otra vez. ${still}.`,
  notUsable: (why, still) => `El cerebro no puede usar ese token: ${why}. ${still}. Luego ejecuta brain notion token set otra vez.`,
  noStore: "Este sistema no tiene un almacén seguro que el cerebro use (el Llavero en macOS, el Administrador de credenciales en Windows), así que el cerebro no puede guardar aquí un token de Notion",
  ownTerminal: "Ejecuta brain notion token set en una terminal tuya, no a través de un agente: ahí pegas el token, y nunca pasa por la sesión. Un agente lo ejecuta con --window, que te lo pide en una ventana de contraseña",
  notSaved: (why) => `El token no se guardó: ${why}`,
  saved: "Guardado. En tu equipo, el propio programa del cerebro ya lee tu Notion con él. También actualiza las propiedades de tus páginas y escribe tus resúmenes, tu revisión semanal y los documentos e informes nuevos.\n",
  notDeleted: (why) => `El almacén seguro no dejó borrar el token: ${why}. No cambió nada: el token sigue guardado y en uso`,
  removed: "Se quitó el token de Notion guardado. El propio programa del cerebro ya no lee ni actualiza tu Notion.\n",
  noneSaved: "No había ningún token de Notion guardado en tu equipo.\n",
  tablesOff: (titles) => `Tablas que ya no leo cuando me preguntas: ${titles}. Tu sí era para el propio programa del cerebro. Para que lea una de otra forma, pregúntame por ella y antes te pido permiso.`,
});

export const tokenWindowTexts = texts({
  title: "Sentina PCS: your brain's Notion token",
  later: "Later",
  save: "Save",
  mac: [
    "This is your brain's own window. It asks for your Notion token, not for your computer's password.",
    "Paste the token you copied in Notion, then choose Save. You see only dots.",
    "It is kept in this computer's Keychain once Notion accepts it. It never goes to the chat. This window closes by itself in a minute and a half.",
  ],
  windows: [
    "This is your brain's own window. It asks for your Notion token, not for your computer's password.",
    "Leave the name as it is. Paste the token you copied in Notion as the password, then choose OK. You see only dots.",
    "It is kept in this computer's Credential Manager once Notion accepts it. It never goes to the chat. This window closes by itself in a minute and a half.",
  ],
  ended: {
    closed: "You closed the window, so nothing was saved. A token you saved before is still the one in use.",
    "no-answer": "The window closed after a minute and a half with no answer, so nothing was saved. A token you saved before is still the one in use.",
    stopped: "The command was stopped before the token was checked, so nothing was saved. A token you saved before is still the one in use.",
  },
  notOpened: {
    sandbox: "No window was opened: this app runs commands in a sandbox, where no window can open and Notion can't be reached. Nothing was saved. Run the same command outside the sandbox, after the user's yes.",
    remote: "No window was opened: this session comes from another computer, so nobody would see it here. Nothing was saved. Run brain notion token set in a terminal.",
    system: "The password window couldn't be opened here. Nothing was saved. Run brain notion token set in a terminal of your own, or leave it for later.",
  },
}, {
  title: "Sentina PCS: el token de Notion de tu cerebro",
  later: "Más tarde",
  save: "Guardar",
  mac: [
    "Esta ventana es de tu cerebro. Te pide tu token de Notion, no la contraseña de tu equipo.",
    "Pega el token que copiaste en Notion y elige Guardar. Solo verás puntos.",
    "Se guarda en el Llavero de tu equipo cuando Notion lo acepta. Nunca llega al chat. Esta ventana se cierra sola al cabo de un minuto y medio.",
  ],
  windows: [
    "Esta ventana es de tu cerebro. Te pide tu token de Notion, no la contraseña de tu equipo.",
    "Deja el nombre como está. Pega como contraseña el token que copiaste en Notion y elige Aceptar. Solo verás puntos.",
    "Se guarda en el Administrador de credenciales de tu equipo cuando Notion lo acepta. Nunca llega al chat. Esta ventana se cierra sola al cabo de un minuto y medio.",
  ],
  ended: {
    closed: "Cerraste la ventana, así que no se guardó nada. Si ya habías guardado un token, sigue en uso.",
    "no-answer": "La ventana se cerró sin respuesta al cabo de un minuto y medio, así que no se guardó nada. Si ya habías guardado un token, sigue en uso.",
    stopped: "El comando se detuvo antes de comprobar el token, así que no se guardó nada. Si ya habías guardado un token, sigue en uso.",
  },
  notOpened: {
    sandbox: "No se abrió ninguna ventana: esta aplicación ejecuta los comandos en un entorno aislado (sandbox), donde no se puede abrir una ventana ni llegar a Notion. No se guardó nada. Ejecuta el mismo comando fuera de él, con el sí de la persona.",
    remote: "No se abrió ninguna ventana: esta sesión viene de otro equipo, así que nadie la vería aquí. No se guardó nada. Ejecuta brain notion token set en una terminal.",
    system: "No se pudo abrir aquí la ventana de contraseña. No se guardó nada. Ejecuta brain notion token set en una terminal tuya, o déjalo para más tarde.",
  },
});

export const switchTexts = texts({
  database: (name: string) => `the connected database ${name}`,
  refused: (label: string, name: string) => `${capitalised(label)} is switched off, so nothing is read from it or sent to it. To switch it on, say "switch on ${label}" in your agent session, or run: brain switch on ${name}`,
  listed: (label: string, state: Switched) => `${state} ${label}\n`,
  already: (label: string, state: Switched) => `${label} is already ${state}\n`,
  now: (label: string, state: Switched) => `${label}: ${state}\n`,
  isOn: (label: string) => `${label} is on\n`,
  notionHasNone: "Notion has no switch: it is where the brain's own databases are. Nothing is switched off here.",
  ownHasNone: (name: string) => `${name} has no switch: it is one of the brain's own databases in Notion. Nothing is switched off here.`,
  noneNamed: (name: string, connected: string) => `No connected database is called ${name}, so nothing is read from it or sent to it. ${connected === "" ? "No database is connected." : `Connected: ${connected}.`}`,
}, {
  database: (name) => `la base de datos conectada ${name}`,
  refused: (label, name) => `El acceso a ${label} está desactivado, así que no se lee nada de ahí ni se le envía nada. Para activarlo, di «${PHRASES.switch_on(label).es}» en la sesión con tu agente, o ejecuta: brain switch on ${name}`,
  listed: (label, state) => `${activado(state)}: ${label}\n`,
  already: (label, state) => `El acceso a ${label} ya está ${activado(state)}\n`,
  now: (label, state) => `Acceso a ${label}: ${activado(state)}\n`,
  isOn: (label) => `El acceso a ${label} está activado\n`,
  notionHasNone: "Notion no tiene interruptor: ahí están las bases de datos propias del cerebro. Aquí no hay nada desactivado.",
  ownHasNone: (name) => `${name} no tiene interruptor: es una de las bases de datos propias del cerebro en Notion. Aquí no hay nada desactivado.`,
  noneNamed: (name, connected) => `Ninguna base de datos conectada se llama ${name}, así que no se lee nada de ahí ni se le envía nada. ${connected === "" ? "No hay ninguna base de datos conectada." : `Conectadas: ${connected}.`}`,
});

export const pullTexts = texts({
  actions: { created: "created", changed: "changed", unchanged: "unchanged", removed: "removed" },
  checks: { new: "new", passed: "passed", refused: "refused" },
  rule: (app: string, action: string) => `${app}: ${action}\n`,
  refused: (name: string, untagged: number) => `${name}: refused, ${untagged} without the tag\n`,
  planned: (name: string, taken: number, left: number) => `${name}: ${taken} to read, ${left} left\n`,
}, {
  actions: { created: "creada", changed: "cambiada", unchanged: "sin cambios", removed: "quitada" },
  checks: { new: "nueva", passed: "aceptada", refused: "rechazada" },
  rule: (app, action) => `Regla de ${app}: ${action}\n`,
  refused: (name, untagged) => `Regla de ${name}: rechazada, ${untagged} sin la etiqueta\n`,
  planned: (name, taken, left) => `${name}: ${taken} por leer, ${left} para la próxima vez\n`,
});

export const databaseTexts = texts({
  actions: { added: "added", "id-recorded": "id-recorded", connected: "connected", known: "known", ignored: "ignored", changed: "changed", unchanged: "unchanged", removed: "removed" },
  done: (title: string, name: string, action: string, page: string | undefined) => `${title} (${name}): ${action}\n${page === undefined ? "" : `Make it under the page ${page}\n`}`,
}, {
  actions: { added: "añadida", "id-recorded": "id guardado", connected: "conectada", known: "en la lista, sin leer", ignored: "ignorada", changed: "cambiada", unchanged: "sin cambios", removed: "quitada" },
  done: (title, name, action, page) => `${title} (${name}): ${action}\n${page === undefined ? "" : `Créala dentro de la página ${page}\n`}`,
});

export const modulesTexts = texts({
  listed: (on: boolean, name: string, missing: string) => `${on ? "on " : "off"} ${name}${missing !== "" ? ` (missing: ${missing})` : ""}\n`,
  already: (module: string, state: Switched) => `${module} is already ${state}\n`,
  also: (module: string, state: Switched) => ` (${module} ${state} too: reports are Documents)`,
  now: (module: string, state: Switched, also: string, missing: string) => `${module}: ${state}${also}${missing !== "" ? ` (Notion still needs: ${missing})` : ""}\n`,
}, {
  listed: (on, name, missing) => `${on ? "activado:   " : "desactivado:"} ${name}${missing !== "" ? ` (falta: ${missing})` : ""}\n`,
  already: (module, state) => `${module} ya está ${activado(state)}\n`,
  also: (module, state) => ` (${module} también ${activado(state)}: los reportes son documentos)`,
  now: (module, state, also, missing) => `${module}: ${activado(state)}${also}${missing !== "" ? ` (en Notion todavía falta: ${missing})` : ""}\n`,
});

export const inputFileTexts = texts({
  repoOutput: (path: string) => `${path} is inside the source repository. Choose an output path outside it. Nothing was written.`,
}, {
  repoOutput: (path) => `${path} está dentro del repositorio de origen. Elige una ruta de salida fuera de ese repositorio. No se escribió nada.`,
});
