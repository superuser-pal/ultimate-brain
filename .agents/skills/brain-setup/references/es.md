# Setup in Spanish

The reviewed Spanish of setup, opened only when setup speaks Spanish (SKILL.md, "In Spanish"). The English files still say what to do and when; this one gives the words.

**Find a text** by its file, its heading and its first words in English, then say the Spanish as written, with each `<…>` filled in and invented examples (`add-notes`, a time, a count) replaced as in English. A sentence that isn't here: say it in Spanish yourself, with «tú» and the words of brain-query's references/words-es.md.

**What the user may answer:** in Spanish or in English, and in their own words. On the settings screen «sí» or «activado» is `on`, «no» or «desactivado» is `off`, «preguntar» is `ask`, «automático» is `auto`, «recuérdamelo» is `remind`, «Estándar» is Standard, «Sencillo» is Simple and «A tu medida» is Custom. What is written to `brain.json` or the log is always the English value.

**The names of Notion pages, databases and buttons** below are those of a Spanish space. The space may be in English (`notion.language` isn't `es`): you still speak Spanish, but each name of a page, database, property, option or button is the English one, as the space shows it, and so is every text the user pastes or types into Notion for it: the prompt, the line after it, the Instructions and a skill's name. An ordinary word (un Proyecto, tu Agente) and the invented samples stay in Spanish, and Notion's own menus are in the language of the user's Notion.

| English space | Spanish space |
|---|---|
| Brain Data | Datos del cerebro |
| How it works | Cómo funciona |
| Skills | Habilidades |
| Home | Inicio |
| Today | Hoy |
| Run Today | Ejecuta Hoy |
| Tidy capture | Refinar captura |
| Write up | Redactar |
| Refresh report | Actualizar reporte |
| Areas | Áreas |
| Projects | Proyectos |
| Meetings | Reuniones |
| Tasks | Tareas |
| People | Personas |
| Documents | Documentos |
| Domains | Dominios |
| Orgs | Organizaciones |
| Status | Estado |
| Active | Activo |
| Planned | Planificado |
| On Hold | En pausa |
| Ready | Listo |
| Selection | Selección |

## SKILL.md

### Rules for the whole setup

- "Stopped at" → Nos quedamos en: <step>. Di «configura mi cerebro» para seguir desde ahí.
- "Not backed up:" → Sin copia de seguridad: <reason>. Di «arregla mi copia de seguridad».

### Start or resume

- "Your backup is a public repository." → Tu copia de seguridad está en un repositorio público. ¿La hago privada? Ejecutaré `gh repo edit --visibility private --accept-visibility-change-consequences`.
- "Setup: 6 of 9 done." → Configuración: 6 de 9 pasos. Siguiente: pega el prompt de las notas de reunión.
- "All <total> required items done." → Los <total> pasos obligatorios están completos. Siguiente: <the next step>.
- "Let's set up your brain." → Vamos a configurar tu cerebro. Lleva más o menos una hora y puedes parar cuando quieras: di «configura mi cerebro» y seguimos donde lo dejaste.

### The two answers

- "Tidy capture, Write up and Refresh report message" → Refinar captura, Redactar y Actualizar reporte le escriben a Notion Brain Assistant, así que con tu plan no hacen nada. Pídemelo a mí: «refina esa captura», «redacta este documento», «actualiza este reporte».
- "Setup: 4 of 8 done" → Configuración: 4 de 8 pasos

## prerequisites.md

### Step 1: prerequisites, all at once

- "Before we start" →

```text
Antes de empezar, esto es lo que tiene tu equipo:
✓ Node 22.11
✓ Git 2.47
✗ Identidad de Git: la ponemos en la siguiente pantalla
✓ Agente: Claude Code
✗ Conexión con Notion: la hacemos en el paso 3
✓ gh, con la sesión iniciada
✓ MarkItDown
? Créditos de Notion y tus reuniones: te lo pregunto ahora

¿Tienes el plan Business o Enterprise de Notion con créditos de Notion? (sí / no / no lo sé)
La página de Notion sobre los créditos: <the link>
```

- "Where do your meeting transcripts come from?" →

```text
¿De dónde salen las transcripciones de tus reuniones? Elige todas las que uses:
1. Las notas de reunión de Notion AI
2. Otra herramienta que escribe en tus Reuniones (Granola, Fireflies, una automatización)
3. Pego una transcripción o unas notas en la página de la reunión
4. Transcripciones que dejo en la carpeta para mis archivos
```

### What the answers decide

- "Install Node 22.6 or later:" → Instala Node 22.6 o posterior: <Node's command>.
- "Install Git:" → Instala Git: <Git's command>.
- "Open Claude Code or Codex" → Abre Claude Code o Codex en la carpeta de tu cerebro y di «configura mi cerebro».
- "Setup needs the GitHub CLI (gh), signed in, to create your backup. Two steps:" →

```text
Para crear tu copia de seguridad hace falta la CLI de GitHub (gh) con la sesión iniciada. Son dos pasos:
1. Instálalo: brew install gh
2. En tu terminal, ejecuta: gh auth login
   Cuando te pregunte, acepta que configure las credenciales de Git.
Abre una ventana nueva de la terminal y di otra vez «configura mi cerebro».
```

- "Setup needs the GitHub CLI (gh), signed in, to create your backup. One step:" → Para crear tu copia de seguridad hace falta la CLI de GitHub (gh) con la sesión iniciada. Es un solo paso:
- "Then say" → Después, di otra vez «configura mi cerebro».
- "Setup needs MarkItDown" →

```text
Hace falta MarkItDown, que convierte los PDF, los archivos de Word y las presentaciones en texto exacto, para que el cerebro los cite tal cual.
1. Instala Python: winget install --id Python.Python.3.12 -e
2. Instala pipx: py -m pip install --user pipx
3. Instala MarkItDown:
   py -m pipx install "markitdown[all]"
   py -m pipx ensurepath
Cierra todas las terminales, sal de Claude Code y vuelve a abrirlo (no basta con cerrar su terminal). Después, di otra vez «configura mi cerebro».
```

- "Close every terminal" → Cierra todas las terminales, sal de <your agent> y vuelve a abrirlo (no basta con cerrar su terminal). Después, di otra vez «configura mi cerebro».
- "Open a new terminal window" → Abre una ventana nueva de la terminal y di otra vez «configura mi cerebro».
- "Check under Settings → Billing" → Míralo en Notion, en Configuración → Facturación. Si más adelante tienes créditos, di «hazme otra vez las preguntas de la configuración».

## settings.md

### The screen

- "Your brain's settings." →

```text
La configuración de tu cerebro. Di «déjalo así» o cambia lo que quieras («carpeta para mis archivos ~/Inbox/brain», «copia de seguridad: recuérdamelo»).

 1. Carpeta del cerebro: ~/brain
    Tu cerebro: notas en Markdown dentro de un repositorio de Git. Todo lo que el cerebro sabe está aquí.
 2. Identidad de Git: Sam Rivera <sam@studio.example>, para todos tus repositorios
    Cada cambio que hace el cerebro se guarda con este nombre; sin él no se guarda nada.
 3. Copia de seguridad: un repositorio privado de GitHub, que creo por ti
    Una copia privada de tu cerebro en GitHub, para que no se pierda nada y puedas usarlo en otro equipo.
 4. Carpeta para tus archivos: ~/brain-dropbox/ (creada)
    Lo que dejes aquí se lee la próxima vez que el cerebro se ponga al día: documentos, exportaciones, notas.
 5. Idioma: español
    El cerebro te habla y escribe sus notas en español, sea cual sea el idioma de la fuente.
 6. Módulos: Organizaciones, Documentos, Reportes y Tareas, activados · Planificación, desactivado · Dominios: lo vemos al añadir tu trabajo
    Qué partes de tu espacio de Notion usa el cerebro; puedes cambiarlo cuando quieras.
 7. Publicar: preguntar
    El cerebro te pregunta antes de publicar en Notion, o publica al final de cada ejecución (automático).
 8. Copia de seguridad al final de cada ejecución: activada
    El cerebro guarda la copia al terminar, o te recuerda que lo hagas.
 9. Memoria al abrir los repositorios enlazados: desactivada
    Al abrir una sesión, los agentes de tus repositorios enlazados cargan lo que el cerebro recuerda de ellos.
10. MarkItDown: activado
    Convierte los PDF, los archivos de Word y las presentaciones en texto exacto, para que las citas sean exactas.
11. CLI de GitHub (gh): activado
    Crea tu copia de seguridad, comprueba que siga siendo privada y envía por ti el reporte de la configuración.
12. El horario: te lo pregunto después de la primera comprobación
    La revisión semanal y la puesta al día se hacen solas a estas horas, con tu agente; al ponerse al día, el cerebro solo procesa lo que has marcado como Listo.
13. Cómo te habla el cerebro: Estándar
    Estándar, Sencillo (palabras sencillas, respuestas cortas, la respuesta primero) o A tu medida (eliges cuánto explica, cuánto se extiende y si va al grano); pide el cambio cuando quieras.
14. La línea de estado: desactivada
    Una línea corta debajo del prompt con lo que te espera: una ejecución que falló o no se hizo, decisiones por tomar, la fila de la semana por marcar.

Lo que queda después de esta pantalla:
 - Duplicar la plantilla de Notion y conectar tu agente con Notion
 - Conectar el cerebro con sus bases de datos de Notion
 - Pegar el prompt de las notas de reunión y comprobarlo
 - Crear tu propio Notion Brain Assistant y comprobarlo, con sus botones
 - Decir con qué nombres apareces
 - Contarme tu trabajo, para que el cerebro empiece con él
 - Comprobar los primeros resultados
```

- "Backup: the private GitHub repository" → Copia de seguridad: el repositorio privado de GitHub que ya tienes
- "Early access needs the GitHub CLI" → El acceso anticipado necesita la CLI de GitHub: con ella funciona tu copia de seguridad.
- "Early access needs MarkItDown" → El acceso anticipado necesita MarkItDown: con él las citas de tus documentos son exactas.
- "Item 2 needs your email." → Falta tu correo en el punto 2.
- "Your agent writes the minutes" → Tu agente escribe las notas de cada reunión que tenga transcripción; tú las revisas antes de marcarla como Listo.

### Item 4: one drop folder per brain

- "4. Drop folder:" →

```text
 4. Carpeta para tus archivos: ~/client-brain-dropbox/ (creada; ~/brain-dropbox/ ya la lee tu cerebro de ~/GitHub/brain)
    Lo que dejes aquí se lee la próxima vez que el cerebro se ponga al día: documentos, exportaciones, notas.
```

- "(already there:" → (ya existe: sus archivos se leen la primera vez que el cerebro se ponga al día)
- "~/brain-dropbox/ is read" → ~/brain-dropbox/ ya la lee tu cerebro de ~/GitHub/brain, así que cada uno se llevaría los archivos del otro. Elige otra carpeta.

### "Move my drop folder"

- "Your drop folder is in Documents" → La carpeta para tus archivos está en Documentos, y macOS deja esperando ahí una ejecución programada hasta que alguien da un permiso. ¿La pasamos a ~/brain-dropbox/? Yo creo la carpeta y tú arrastras tus archivos.
- "In Finder, open" → En el Finder, abre ~/Documents/brain-dropbox/, selecciona todo lo que tiene (también las carpetas) y arrástralo a ~/brain-dropbox/. Si el Finder pregunta por un archivo con el mismo nombre, elige «Conservar ambos». Después di «hecho».
- "New files go in" → Los archivos nuevos van en ~/brain-dropbox/ a partir de ahora. Lo que tu cerebro ya procesó no se procesa otra vez: reconoce cada archivo por su contenido.

### Item 5: the language

- "From now on I speak to you in English." → A partir de ahora te hablo en español. Tu espacio de Notion conserva sus nombres y las notas que ya tienes se quedan como están.

### Spanish replies, offered once

- "Your notes are in Spanish." → Tus notas están en español. ¿Quieres que también te hable en español, con los mensajes del programa? Tu espacio de Notion conserva sus nombres. (sí / no)

### Item 13: how the brain talks to you

- "Choose one level for each" →

```text
Elige un nivel para cada cosa, o di «déjalo así» para quedarte con el primero:
 - Explicaciones: algunas (cada término nuevo se define una vez) · para expertos (no se define ninguno) · sencillas (sin jerga, con un ejemplo para cada término)
 - Extensión: normal · corta (cinco cosas como mucho; di «más» para ver el resto) · completa (con los detalles y los motivos)
 - Qué va primero: el contexto · la respuesta (y «paso 3 de 5» cuando el trabajo tiene varios pasos)
```

- "Custom: plain words" → A tu medida: palabras sencillas, respuestas cortas, la respuesta primero

### Item 14: the status line

- "The same line, first in each session." → La misma línea, al principio de cada sesión.

### Changing the response style

- "Saved, but your AGENTS.md" → Guardado, pero tu AGENTS.md ha perdido sus marcadores y el cerebro todavía no puede aplicarlo. Ejecuta `brain upgrade` para restaurarlos.
- "From now on: plain words" → A partir de ahora: palabras sencillas, respuestas cortas, la respuesta primero.
- "Linked folders follow" → Las carpetas enlazadas cambiarán la próxima vez que ejecutes brain link en ellas, o con brain upgrade si son proyectos registrados en el cerebro.

### The `AGENTS.md` lines

- "Your AGENTS.md has lost the markers" → Tu AGENTS.md ha perdido los marcadores que rodean las reglas del cerebro, así que no sé dónde empiezan las tuyas. Ejecuta `brain upgrade` o vuelve a poner los marcadores a mano, y di otra vez «configura mi cerebro».

## notion.md

### Step 3: the template and the connection

- "Open this link and choose Duplicate" → Abre este enlace y elige Duplicar, en el espacio de trabajo que vas a usar para tu cerebro: <link>.
- "The Spanish template isn't out" → En esta versión todavía no está la plantilla en español, así que esta es la que está en inglés. Yo te sigo hablando en español; los nombres en Notion están en inglés y se quedan así.
- "Once the space is duplicated" → Cuando hayas duplicado el espacio y me hayas conectado, vuelve a abrirme en la carpeta de tu cerebro y di «configura mi cerebro».
- "Wait until the duplicate opens" → Espera a que la copia se abra en tu espacio de trabajo y di «compruébalo otra vez».

### The Example rows

- "Your template still has these" → Tu plantilla todavía tiene estas <n> filas de ejemplo. Las muevo ahora a la papelera de Notion, para que nada de tu cerebro salga de ellas. ¿Te parece bien?

### Step 4a: the minutes prompt

In an English space the prompt is the English one, and so is its line, here and at the end of the message about the transcript: `Write the minutes on this page, below the transcript, and nothing else.`

- "Write the minutes on this page" →

```text
Escribe las notas en esta página, debajo de la transcripción, y nada más.
```

- "Notion AI replaced the transcript." → Notion AI ha reemplazado la transcripción. Vuelve a ponerla en la página, encima de las notas: restaura una versión anterior desde el historial de versiones de Notion (••• arriba a la derecha) o pega otra vez el ejemplo. Conserva las notas. La próxima vez, ejecuta el prompt en el chat de Notion AI de la página y añade: Escribe las notas en esta página, debajo de la transcripción, y nada más.
- "no `Selection:` line" → falta la línea `Selección:` en el tema 2
- "the quote in [s1.i2]" → la cita de [s1.i2] no está en el ejemplo

### The sample meeting

- "Weekly sync, Harbor Lane renovation" →

```text
Reunión semanal, renovación de Harbor Lane

Yo: Buenos días a los dos. Hoy hay dos cosas: la distribución de la cocina y el calendario.
Robin: Sobre la cocina, el cliente aprobó ayer por la tarde la distribución con isla.
Yo: Genial, entonces vamos con la isla y dejamos de dibujar la opción en paralelo.
Robin: De acuerdo, la opción en paralelo queda descartada desde hoy.
Jamie: Sobre el calendario, los azulejos no se pueden empezar a poner hasta el catorce.
Yo: Le mando al cliente el calendario actualizado a más tardar el viernes.
Jamie: Bien, y yo miro si el electricista puede venir antes.
Yo: Gracias, eso es todo por esta semana.
```

### Step 4b: Notion Brain Assistant

- "Your workspace has two pages" → En tu espacio de trabajo hay dos páginas que se llaman <top page>. Cámbiale el nombre a esta, por ejemplo a <top page> · Test, para distinguirlas en Notion, y di «hecho».

### Your own agent: create it, or keep the one you have

- "Does this space already have" → ¿Ya creaste en este espacio un Notion Brain Assistant (antes de la 0.17.0 se llamaba Brain Assistant) que responde en su chat?
- "Add **Brain Data**" → Añade **Datos del cerebro**, **Cómo funciona** y **Habilidades**, las que están dentro de <top page>, y nada más. En el selector, cada resultado muestra la página en la que está: elige solo los que están dentro de <top page> y, si alguno no lo muestra, pega el enlace de la página.
- "The agent runs the skills" → El agente usa las habilidades de la base de datos Habilidades que tenga en Herramientas y acceso, así que deja ahí solo una: la que está dentro de tu página principal.

### The checks

In an English space the user writes **Run Today** (not `/Today`): Notion Brain Assistant's skills have their English names there.

- "To check it, I'll create" → Para comprobarlo, voy a crear en tu espacio una tarea y hasta tres páginas de prueba, las leeré y después las moveré a la papelera. ¿Te parece bien?
- "In Notion Brain Assistant's chat" → En el chat de Notion Brain Assistant, escribe **Ejecuta Hoy** (por su nombre, no `/Hoy`). Tiene que mostrar **Setup check: delete me**, de la base de datos Tareas que está en <top page> › Datos del cerebro, y nada de fuera de <top page>. Pega aquí lo que muestra, o cuéntamelo.
- "Open Notion Brain Assistant's settings." → Abre la configuración de Notion Brain Assistant. ¿En Herramientas y acceso están Datos del cerebro, Cómo funciona y Habilidades, las de <top page>, y nada más? ¿Y cada mención de sus instrucciones abre la página que está dentro de <top page>? (Pasa el cursor por encima o ábrela.)
- "Open the button's settings" → Abre la configuración del botón y comprueba que en **Enviar mensaje a** está tu Notion Brain Assistant. Después haz clic en **<button>** en la página **<title>** y avísame cuando Notion Brain Assistant haya respondido.
- "You checked that Tidy capture" → Tú has comprobado que Refinar captura le escribe a tu Notion Brain Assistant; yo he leído la página de prueba y está refinada.

### Recorded

- "Next: in Tidy capture's settings" → Siguiente: en la configuración de Refinar captura, elige tu Notion Brain Assistant en Enviar mensaje a y di «comprueba otra vez Notion Brain Assistant».

### The samples

The check that reads the tidied sample back looks for Sam Rivera, 1200 (`1.200` and `1,200` count) and «3 de marzo».

- "call sam rivera" →

```text
llamar a sam rivera x el presupuesto. dice q 1200 está bien si empezamos antes del 3 de marzo
preguntar también por la segunda habitación
```

- "A short guide" →

```text
Una guía breve para tener las notas de las reuniones en un solo lugar.
```

- "## Where it stands" →

```text
## En qué punto está
- El proyecto de ejemplo va según lo previsto.

## Lo que falta saber
- Nada
```

### Step 4c: your Notion token

- "Do you own your Notion workspace?" → ¿El espacio de trabajo de Notion es tuyo? Si lo es, el cerebro puede leer y actualizar Notion por su cuenta, más rápido y sin consumir el uso de tu plan de Claude o ChatGPT: es un solo paso en Notion, unos cinco minutos, una vez. Si no lo es, o prefieres no hacerlo, todo funciona igual que ahora.
- "Then your agent keeps reading" → Entonces tu agente sigue leyendo y escribiendo en Notion por el cerebro, como ahora: solo el propietario del espacio de trabajo puede crear la integración que haría falta.
- "Saved: the brain reads" → Guardado: a partir de ahora el cerebro lee y actualiza con él las propiedades de Notion.

## seeding.md

### 1. Describe

- "A quick map before you start" →

```text
Un mapa rápido antes de empezar: un Dominio es una parte grande de tu vida, como tu trabajo, un negocio propio o tu vida personal.
Un Área es algo que cuidas dentro de él y que no tiene fecha de fin: Clientes, Finanzas, Familia, Salud.
Un Proyecto tiene un objetivo y un final, como «Renovar la web», y está dentro de un Área.
Dime los tuyos si ya los tienes claros, o solo cuéntame tu trabajo y yo te los propongo.
```

- "Tell me about your work" → Cuéntame tu trabajo en unas pocas frases: qué haces, para quién y con quién. Añade cualquier otra parte de tu vida que quieras tener en el cerebro (otro negocio, proyectos personales). Si hay una carpeta o un repositorio con los planes de un proyecto, dime también cuál es.

### 2. The preview

- "Who else do you work with most?" → ¿Con quién más trabajas a menudo?
- "Here is what I'd set up." →

```text
Esto es lo que voy a crear. No escribo nada hasta que me digas que sí.

Dominios (hay dos contextos, así que se activa el módulo Dominios)
 1. Trabajo del estudio · El estudio de diseño de interiores que llevo con dos socios
 2. Casa · La vida familiar y la casa
Áreas
 3. Clientes · Trabajo del estudio · Qué seguir: presupuesto, plazos, cambios de alcance, riesgos
 4. Familia · Casa · Qué seguir: fechas del colegio, citas
Proyectos
 5. Renovación de Harbor Lane · Clientes · Activo · Renovar la cocina y el baño del cliente de aquí a la primavera · Cliente: Harbor Lane Homes
 6. Rediseño del jardín · Familia · Planificado · Replantar el jardín de atrás este verano
Organizaciones
 7. Harbor Lane Homes
Personas
 8. Robin Vale · Harbor Lane Homes · Responsable de obra
 9. Jamie Ortiz · Harbor Lane Homes · Electricista
10. Kim Okafor · Harbor Lane Homes · Contacto del cliente (ya está en el cerebro)
Documentos clave
11. Cuando me digas que sí, deja de 3 a 5 documentos clave en <drop folder> (un brief, un plan, un contrato). Cada uno será un Documento dentro de su Proyecto.

Has nombrado a 3 personas: ¿con quién más trabajas a menudo?
Responde «sí a todo», «sí 1–7, 9», un cambio («5: Estado En pausa») o «quita el 6».
```

### 3. The writes, after the yes

- "On Home, add a shortcut" → En Inicio, añade un acceso directo a cada uno de tus Dominios o Áreas en el bloque destacado Dominios: escribe @ y elige su página.

### Key documents

- "Drop your 3 to 5 key documents" → Deja ahora tus 3 a 5 documentos clave en <drop folder> y di «hecho».

## first-value.md

### Which checks to run

- "Kept from last time" → De la última vez quedan bien: tareas, reporte. Ahora compruebo: organización, respuesta.

### Before the checks: the seeded documents' parts

- "From <document>:" → De <document>: <subject> (3 notas, 1 añadido): ¿acepto todo, todo menos … o nada?

### The four checks

- "Are these exactly your own commitments" → ¿Estos son exactamente tus compromisos en <document>, con el proyecto y la fecha límite correctos, y sin ninguno de otra persona?
- "Clients" →

```text
Clientes
  Renovación de Harbor Lane: 2 decisiones, 1 pregunta, 1 Documento
Familia
  Rediseño del jardín: 1 Documento
Personas, por Organización
  Harbor Lane Homes: Robin Vale, Jamie Ortiz, Kim Okafor
```

- "Is each where you expect it" → ¿Está cada cosa donde la esperas? ¿Hay alguien repetido?
- "Ask me one question about it" → Hazme una pregunta sobre esto, una que de verdad me harías.

### Log the attempt

- "First value isn't there yet" →

```text
Todavía falta algo para el primer resultado:
- organización: Robin Vale aparece dos veces. Siguiente: di «fusiona las dos notas de Robin Vale».
- respuesta: no aceptaste nada de tus documentos. Siguiente: di «qué tengo que decidir» y acepta algo.
Cuando esté, di «configura mi cerebro»: solo comprobaré otra vez estas dos cosas.
```

- "Your first meeting is the last check" → Tu primera reunión es la última comprobación: márcala como Listo cuando tenga sus notas y, la próxima vez que el cerebro se ponga al día, te dirá cómo ha ido.

### Step 8: the schedule

- "A scheduled run in Codex isn't ready yet" → Codex todavía no puede hacer las ejecuciones programadas: usa Claude Code para el horario.
- "A scheduled run in Codex reads Notion" → Una ejecución programada en Codex lee Notion con tu token. Sin él, usa Claude Code para el horario, o di tú «ponte al día».

## report.md

The setup report stays in English: it goes to the product's repository, which others read. Say so when you show it: «El reporte está en inglés porque lo lee el equipo del producto.»

### The setup report

- "Send this to the product" → ¿Lo envío al producto como issue `beta-setup`, para ayudar a mejorar la configuración? El issue es público y aparece con tu nombre de GitHub. No se envía nada más.

### Filing it, after a yes

- "Set a meeting Ready after" → Marca una reunión como Listo cuando tenga sus notas y di «ponte al día».

## backup.md

### The report's last line

- "<n> changes not backed up yet" → <n> cambios todavía sin copia de seguridad (Copia de seguridad al final de cada ejecución: recuérdamelo).
- "Not run: off-working-branch." → No se ejecutó: off-working-branch. El cerebro no está en su rama de trabajo; di «arregla mi copia de seguridad» en una sesión del cerebro.
- "no backup is set up" → no hay ninguna copia de seguridad configurada
- "the brain is not on its working branch" → el cerebro no está en su rama de trabajo
- "your backup has changes" → tu copia de seguridad tiene cambios que no están en tu equipo
- "GitHub sign-in needed" → hay que iniciar sesión en GitHub
- "GitHub can't be reached" → no se puede conectar con GitHub; revisa tu conexión
- "the push failed" → no se pudo enviar la copia

### Off the working branch, at the start of a run

- "Your brain is on branch" → Tu cerebro está en la rama add-notes, no en main. ¿Lo arreglo primero? Traeré ese trabajo de vuelta a main, aquí en tu equipo.
- "Not backed up: the brain" → Sin copia de seguridad: el cerebro no está en su rama de trabajo. Di «arregla mi copia de seguridad».

### "Fix my backup"

- "Say "fix my backup" in a session" → Di «arregla mi copia de seguridad» en una sesión de tu cerebro.
- "Your backup isn't a GitHub repository" → Tu copia de seguridad no está en un repositorio de GitHub que yo pueda comprobar: asegúrate de que sea privado.
- "Your brain folder isn't a Git repository" → La carpeta de tu cerebro no es un repositorio de Git: ejecuta `brain init` en ella, o dime dónde está tu cerebro.

### Check 4: bringing the work back, locally

- "Your work on add-notes" → Voy a traer tu trabajo de add-notes, 2 cambios, a la copia principal de tu cerebro, y después quito add-notes. ¿Sigo?
- "Which of these is your brain?" → ¿Cuál de estas es tu cerebro?
- "Two changes touch the same lines" → Dos cambios tocan las mismas líneas en <files>. Dime cuál conservo, o arréglalo en tu editor y di otra vez «arregla mi copia de seguridad».

### Check 5: the push

- "Your backup has changes this copy" → Tu copia de seguridad tiene cambios que no están en tu equipo, hechos en otro equipo o en la web de GitHub. No los he mezclado: no se ha perdido nada en ninguno de los dos lados.

### The end

- "Backup fixed:" → Copia de seguridad arreglada: <n> cambios guardados en ella.
- "Backup checked: nothing to fix." → Copia de seguridad revisada: no hay nada que arreglar.

### The brain's warnings, and "I know"

- "<k> more: say" → <k> más: di «muestra los avisos de mi cerebro».

## own-skills.md

### Make it theirs

- "I'll make brain-catch-up your own version." → Voy a hacer una versión tuya de brain-catch-up. Ninguna actualización la cambiará y, cuando cambie la del producto, te mostraré las novedades. ¿Uso también tu versión en las ejecuciones programadas?

### A commit that is refused (`SKILL_EDITED`)

- "That changes brain-catch-up" → Eso cambia brain-catch-up, una habilidad de Ultimate Brain. ¿Lo conservo como versión tuya o descarto el cambio?

### An upgrade that stops (`UPGRADE_NEEDS_YOU`)

- "You changed <skill>." → Cambiaste <skill>.
- "The product no longer has" → El producto ya no tiene <skill>, y tú la cambiaste.
- "This release has a skill" → Esta versión trae una habilidad que se llama <skill>, y tú tienes otra con el mismo nombre.
- "You changed the brain's writing rules." → Cambiaste las reglas de escritura del cerebro.
- "Your <skill or Factory>" → Tu <skill or Factory> usa un nombre que esta versión cambió
