# Instalar y configurar Sentina PCS

Sentina PCS es tu sistema de contexto personal. Lo que sabes queda guardado en tu cerebro.

Esta página te lleva desde cero hasta un cerebro que usas. No hace falta que hayas usado antes una terminal. Haz las cuatro cosas de [Empieza aquí](#empieza-aquí), y tu agente te guía en todo lo demás, en el chat.

Lo que viene después es para consultarlo: [qué hizo la instalación](#qué-hace-la-instalación), [qué hacer si se detiene](#si-la-instalación-se-detiene), [los seis pasos](#los-seis-pasos), [tus ajustes](#los-ajustes), [cuando algo sale mal](#cuando-algo-sale-mal), [el día a día](#el-día-a-día), [otro equipo](#tu-cerebro-en-otro-equipo), [actualizar](#actualizar-más-adelante) y [desinstalar](#desinstalar).

Tu agente te pregunta una vez por [tu token de Notion](#tu-token-de-notion). Con la conexión alojada de Notion (en la que entras con tu cuenta de Notion), a tu cerebro le hace falta tu token de Notion donde esta página dice que un Ponte al día o una sincronización lee Notion, o que el cerebro publica algo ahí.

## Empieza aquí

**Necesitas:**

- un Mac con macOS 13.5 o posterior, o un PC con Windows 10 o posterior, con 1.2 GB libres y conexión a internet;
- la aplicación de Claude o la de ChatGPT en ese equipo, con tu sesión iniciada. Con Claude necesitas un plan de pago: [el gratuito no incluye Code](https://code.claude.com/docs/en/desktop-quickstart). Los planes gratuito y Go de ChatGPT tienen Codex, [con límites](https://learn.chatgpt.com/docs/pricing) (leído el 2026-12-31). Sentina PCS es de código abierto;
- una cuenta de Notion, y otra de GitHub si quieres una copia privada de tu cerebro, que es su única copia de seguridad. Las dos tienen un plan gratuito. Si todavía no las tienes, créalas cuando tu agente te las pida. [Qué admite el plan gratuito de Notion](#el-límite-del-plan-gratuito).

**Haz estas cuatro cosas:**

1. **Crea una carpeta vacía llamada `Brain`** en tu carpeta personal, la que lleva tu nombre.
   - En un Mac: abre el Finder, elige **Ir** en el menú de arriba, luego **Inicio**, y crea ahí la carpeta.
   - En Windows: abre el Explorador de archivos, escribe `%USERPROFILE%` en la barra de arriba, pulsa Enter y crea ahí la carpeta.

   No la pongas en Documentos, en el Escritorio, en Descargas ni en iCloud Drive ([por qué](#por-qué-no-en-documentos-ni-en-el-escritorio)).
2. **Abre esa carpeta en tu aplicación:** en Claude, en **Code**; en ChatGPT, en **Codex**.
3. **Copia el texto de abajo, entero, pégalo en el chat y envíalo.** Es el mismo para Mac y para Windows. Todo lo que dice es para tu agente.
4. **Di que sí si la aplicación te pregunta.** Tu agente guarda la instalación y la ejecuta. Descarga unos 250 MB y tarda unos minutos. Tu agente te dice por dónde va.

```text
Prepara mi cerebro en la carpeta que tengo abierta. Haz solo lo que dice este mensaje y no cambies nada más.

Primero dime: «Puede que tu app te pida permiso para esto. Di que sí, para que yo pueda descargar la instalación y ejecutarla.»

Después haz tú estos dos pasos. Te permito los dos:

1. Descarga el script de instalación para este equipo, con curl (curl.exe en Windows), con --fail y --location, para que un archivo que no existe sea un error y nunca se guarde. Guárdalo tal como está, con su propio nombre, en la carpeta temporal del equipo y no en la carpeta que tengo abierta.
   Para un Mac: https://github.com/superuser-pal/sentina-pcs/releases/latest/download/install-macos.sh
   Para Windows: https://github.com/superuser-pal/sentina-pcs/releases/latest/download/install-windows.ps1
2. Ejecuta hasta el final el archivo que guardaste, solo si la descarga terminó sin errores y la primera línea del archivo contiene #!/bin/bash (Mac) o param( (Windows). Es normal que antes o después haya marcas que no se leen.
   En un Mac: ejecútalo con /bin/bash y dale --brain seguido de la ruta completa de esta carpeta y --language es.
   En Windows: ejecútalo con Windows PowerShell (powershell, no pwsh), con -NoProfile y con -ExecutionPolicy Bypass solo para esta vez, y dale -Brain seguido de la ruta completa de esta carpeta y -Language es.

Si la descarga terminó con un error, o la primera línea no contiene eso, como en una página web, dime que la descarga falló y no ejecutes nada.

El script necesita internet y escribe fuera de esta carpeta, así que, si trabajas en un entorno aislado (sandbox), pide desde el principio permiso para hacer los dos pasos fuera de él, solo por esta vez. Pone sus herramientas en una carpeta propia, añade una línea para que mis próximos chats las encuentren y crea mi cerebro en esta carpeta.

Descarga unos 250 MB y tarda unos minutos. Ejecútalo en segundo plano, o dale diez minutos, y dime por dónde va. Cuando termine, muéstrame su mensaje tal como está y sigue sus líneas que empiezan con «For the agent».

Si algo lo detiene, no busques otra forma ni pidas un permiso permanente. Dime la línea que corresponda:
- Se cortó a la mitad: «La instalación se detuvo a la mitad. No se perdió nada: sigo desde ahí.» Después haz otra vez el paso 2.
- Dije que no: «No se instaló nada, y puedes seguir usando todo lo que ya tienes. Cuando quieras, di “instálalo” en este chat, o pega el texto otra vez en uno nuevo, y elige permitirlo.» Después espérame.
- La app lo rechazó por su cuenta: «Tu app detuvo la instalación por su cuenta. No se instaló nada, y puedes seguir usando todo lo que ya tienes. Para intentarlo otra vez, cambia el modo debajo del cuadro de mensaje: en Claude, de Auto a Manual; en ChatGPT, de Approve for me a Ask for approval. Después di “intenta otra vez”.»
- Esta app no puede ejecutarlo de ninguna forma: «No pude instalarlo desde aquí.» Después escríbeme los dos pasos como dos líneas para una terminal, con las rutas completas ya puestas.
- Una ventana ofrece instalar herramientas para desarrolladores: «Ciérrala: no las necesitas.»
```

**Al final ves esto:**

> Tu cerebro está listo en este equipo.
>
> Abre un chat nuevo en esta misma carpeta y di hola.

Una tercera línea, «Antes, cierra la app y vuelve a abrirla.», aparece solo cuando tu aplicación lo necesita. Hazlo antes de abrir el chat nuevo.

**Después di hola,** en español o en inglés: tu agente sigue en ese idioma, con [los seis pasos](#los-seis-pasos). No hay ninguna frase que recordar.

### Qué hace la instalación

Pone las herramientas que necesita tu cerebro en una carpeta propia y crea tu cerebro en la carpeta que abriste.

| Herramienta | Para qué la usa tu cerebro |
|---|---|
| Node | Para ejecutar el programa `brain` |
| Git | Para guardar el historial de cada cambio, de modo que cada uno se pueda deshacer |
| `gh`, la herramienta de GitHub | Para hacer tu copia privada y comprobar que sigue siendo privada |
| Python y MarkItDown | Para convertir en texto exacto los PDF, los archivos de Word, las presentaciones y las hojas de cálculo, de modo que lo que cita tu cerebro sea exacto |
| `brain` | El programa de tu cerebro |

- **Dónde están:** en un Mac, en `~/Library/Application Support/sentina-pcs` (`~` es tu carpeta personal). En Windows, en `%LOCALAPPDATA%\sentina-pcs`.
- **No reemplaza nada que ya tengas.** Si ya tenías una de estas herramientas, la tuya se queda, y sigue siendo la que usa tu equipo.
- **Añade una línea fuera de su carpeta,** para que tus próximos chats encuentren las herramientas: en `.zprofile` y `.zshrc` en un Mac, y en el PATH de tu cuenta en Windows. Al [desinstalar](#desinstalar) se quita.
- **Comprueba lo que instaló** antes de decir que tu cerebro está listo: cada herramienta arranca, se lee un PDF pequeño y funciona la revisión que evita que entren claves secretas en tu cerebro.
- **Lo que guarda tu cerebro lleva un nombre.** Si Git tiene tu nombre y tu correo en este equipo, usa esos. Si no, usa el nombre de tu cuenta en el equipo y una dirección inventada que no recibe correo, solo para este cerebro. Para cambiarlos, di «muestra mis ajustes».

### Por qué no en Documentos ni en el Escritorio

En un Mac, esos lugares están protegidos, y también lo están Descargas, iCloud Drive, la carpeta de una aplicación en la nube y otros discos. Ahí macOS pide un permiso. Cuando tu cerebro trabaja solo, según su [horario](#después-de-los-seis-pasos), nadie está ahí para responder, y puede que nunca empiece. Si abres una de esas carpetas, la instalación no cambia nada y te pregunta si puede crear tu cerebro en `Brain`, en tu carpeta personal.

### Si la instalación se detiene

No se pierde nada: cuando lo intentas otra vez, sigue desde donde estaba. Tu agente te muestra uno de estos mensajes:

| Ves | Qué hacer |
|---|---|
| «Puede que tu app te pida permiso para esto.» | Di que sí si te lo pide |
| «No se instaló nada, y puedes seguir usando todo lo que ya tienes.» | El permiso fue rechazado. Cuando quieras seguir, di «instálalo» en ese chat, o pega el texto otra vez en uno nuevo, y permítelo |
| «Tu app detuvo la instalación por su cuenta.» | Cambia el modo, debajo del cuadro de mensaje: en Claude, de **Auto** a **Manual**; en ChatGPT, de **Approve for me** a **Ask for approval**. Después di «intenta otra vez» |
| «La instalación se detuvo a la mitad. No se perdió nada: sigo desde ahí.» | Espera. Tu agente la ejecuta otra vez |
| «Esta carpeta no está vacía, así que no puse nada en ella.» | Crea una carpeta nueva y vacía, ábrela en la aplicación y pega el texto otra vez |
| «Esta carpeta está en Documentos, un lugar que macOS protege.» | Di que sí. Crea tu cerebro en tu carpeta personal y te dice qué carpeta abrir. La que habías abierto se queda como está |
| «Esto necesita 1.2 GB libres» | Libera espacio y di «intenta otra vez» |
| «Esto necesita macOS 13.5 o posterior» (o Windows 10) | Actualiza antes tu equipo. No se instaló nada |
| «El administrador de este equipo no permite esta instalación.» | Tu equipo lo administra una empresa. Pide a su administrador que permita los scripts de PowerShell en tu cuenta |
| «No se pudo instalar» una herramienta | Lee la línea que viene después. Puede que tu agente te ofrezca otra forma de conseguir esa herramienta, y no hace nada antes de que digas que sí. O di «intenta otra vez» |
| «Las herramientas están instaladas, pero falló la última comprobación» | Di «intenta otra vez» |
| «No pude instalarlo desde aquí.» | Tu agente te da dos líneas con el nombre de tu carpeta puesto. En un Mac, abre la aplicación Terminal; en Windows, abre PowerShell. Pégalos ahí, uno después del otro |
| Una ventana que ofrece instalar herramientas para desarrolladores | Ciérrala: no las necesitas |

## Los seis pasos

En el chat nuevo, tu agente te lleva desde tu trabajo hasta una respuesta que usas. La instalación fue el primer paso. El segundo, tu mapa, empieza con tu primer mensaje. Antes de cada uno de los otros cuatro, tu agente te dice más o menos cuánto se tarda y te pregunta si sigue.

| Paso | Qué haces | Qué obtienes, y por qué va aquí |
|---|---|---|
| 1. Preparado | [Empieza aquí](#empieza-aquí), arriba | Lo que necesita tu cerebro, en tu equipo |
| 2. Tu mapa | Cuenta a qué te dedicas, pega lo que otra IA sabe de tu trabajo o trae un documento. Ves una sola lista numerada. Corrígela por sus números («el 5 se llama Portafolio», «quita el 3») y di que sí, una sola vez | Tus áreas (lo que cuidas todo el tiempo), tus proyectos (lo que tiene un final) y las personas que participan en ellos. Lo que traigas después tiene su lugar desde el principio |
| 3. Tu mapa en Notion | Duplica la plantilla con el enlace que te da tu agente y dale acceso a tu Notion. Di si alguien más puede editarlo. Después tu agente te pregunta por [tu token de Notion](#tu-token-de-notion): ahora, más tarde o no | Ves tu mapa en Notion, en una página llamada **Lo que sabe tu cerebro** ([más](#lo-que-sabe-tu-cerebro)) |
| 4. Tu copia privada | Inicia sesión en GitHub con el código que te da tu agente, o di «sigue sin ella» | Una copia privada, que es tu copia de seguridad y lleva tu cerebro a otro equipo. O tu cerebro solo en este equipo |
| 5. Un proyecto | Elige el proyecto que importa esta semana y di dónde está su material: una carpeta, un archivo, un texto pegado o en tu cabeza. De una carpeta, [tú eliges qué entra](#elegir-qué-traer-de-una-carpeta) | Lo que aprobaste, en tu cerebro y en Notion. Tus archivos se quedan donde están |
| 6. Una respuesta que usas | Pregunta algo del proyecto que de verdad necesites saber | Una respuesta que dice de dónde sale. Después la usas: tu agente escribe contigo el mensaje o el correo en el chat y nunca lo envía, o le cuentas que la usaste tú |

- **Para cuando quieras.** Lo que acordaste está guardado. Vuelve cualquier día, abre un chat en la misma carpeta y escribe lo que sea: tu agente dice lo que acaba de comprobar y te ofrece un solo paso siguiente.
- **Si venías a otra cosa, esa va primero.** La configuración sigue después. «Configura mi cerebro» y «¿en qué paso de la configuración voy?» también funcionan.
- **La copia privada la decides tú.** Hasta que funcione, o hasta que digas «sigue sin ella», no entra nada nuevo en tu cerebro. Tu agente pregunta una vez. Sin ella, tu cerebro está solo en este equipo: si pierdes el equipo, lo pierdes. Para hacerla más tarde, di «haz mi copia privada».
- **«No pude comprobar Notion»** significa solo eso. No quiere decir que algo haya fallado.
- **Tu agente usa los ajustes habituales** y no se detiene a preguntarte. «Muestra mis ajustes» te los enseña ([Los ajustes](#los-ajustes)).
- **Tus otras áreas y proyectos esperan** como «sin empezar». No falta nada.
- **La configuración no pregunta nada sobre tu plan de Notion.** Sirve cualquiera, también el gratuito ([Tu plan de Notion](#tu-plan-de-notion)).
- **¿Empezaste con una versión anterior?** Lo que terminaste sigue terminado, y tu agente continúa con lo que queda.

Mientras dura la configuración, tu agente dice dónde está cada cosa, siempre con las mismas palabras:

| Dice | Significa |
|---|---|
| «guardado en tu cerebro» | Está escrito y se conserva |
| «todavía no está en Notion» | Está en tu cerebro, y Notion aún no lo muestra |
| «en Notion» | Tu agente lo miró, y está ahí |
| «solo en este equipo» | Tu copia privada todavía no lo tiene |
| «espera tu sí» | Se leyó o se propuso. No hay nada guardado |
| «quedó fuera» | Lo dejaste fuera. El archivo está donde estaba |

### Después de los seis pasos

La configuración está terminada. Entonces tu agente te ofrece tres cosas, de una en una y una sola vez cada una. Puedes decir que no a cualquiera:

1. **Un reporte corto de cómo fue la configuración,** que ayuda a mejorarla para la próxima persona. Primero lo lees entero. Lleva recuentos y códigos, sin nombres y sin nada de lo que escribiste, y se envía solo cuando dices que sí. Se convierte en una página pública de GitHub, con tu nombre de GitHub.
2. **El horario:** un Ponte al día cada día y la revisión semanal todos los lunes, solos ([los ajustes](#los-ajustes), punto 12). Necesita Claude Code. Una ejecución programada en Codex todavía no está lista: desde la versión 0.22.0 lee Notion con tu [token de Notion](#tu-token-de-notion) guardado, y sin él no se ejecuta y dice por qué.
3. **[El texto para Claude o ChatGPT](#el-texto-para-claude-o-chatgpt),** para usar tu cerebro desde el teléfono o en un chat normal.

**Tu primera revisión semanal** trae algo incluso después de una semana tranquila: en qué punto está tu trabajo y qué sigue abierto. A partir de ahí, una semana sin nada nuevo no escribe nada.

### Qué tienes al final

- **La carpeta de tu cerebro,** donde se guarda lo que sabes. Tus notas son archivos Markdown, texto sin formato que cualquier programa puede abrir.
- **Tu espacio de Notion,** una copia de la plantilla: todas las bases de datos, vistas y páginas. Es donde lees tu cerebro, revisas lo que propone y traes cosas nuevas. El cerebro publica ahí sus notas y lee de vuelta lo que capturas y revisas. El enlace y la versión de la plantilla están en [notion/TEMPLATE.md](../../notion/TEMPLATE.md) (en inglés).
- **Tu copia privada** en GitHub, si la hiciste, que tu cerebro mantiene al día por sí mismo.

### Si lo instalaste con npm

Antes de la 0.25.0, la forma de instalarlo era npm, con Node, Git, `gh` y MarkItDown instalados uno por uno, y después `brain init`. Si lo hiciste así, todo sigue funcionando: no necesitas la instalación de arriba. En Linux sigue siendo la forma, con `npm install -g sentina-pcs`: la instalación de arriba es solo para Mac y para Windows. Para pasar a la 0.25.0 desde una versión anterior, ejecuta [tres líneas](#el-nombre-nuevo) una sola vez. Después, actualizar es igual para ti: di «actualiza mi cerebro». Las partes de esta página que cambian dicen «instalado con npm». En ese caso, la carpeta de tu cerebro es la que elegiste, normalmente `~/brain`. Escribe tu carpeta donde esta página dice `~/Brain`.

## Los ajustes

La configuración usa los ajustes habituales y no se detiene a preguntarte por ellos. Di «muestra mis ajustes» para verlos cuando quieras, durante la configuración o después. Para cambiar uno, dilo: «guarda los archivos en ~/Inbox/brain», «cambia la carpeta para mis archivos», «copia: recuérdamelo». Tu agente te enseña el cambio y lo hace cuando dices que sí.

1. **Tu cerebro.** La carpeta de este equipo donde está todo lo que sabe. Tenla en una carpeta normal, como `~/Brain`, nunca en una temporal: ahí, Claude Code puede no cargar las reglas de tu cerebro, incluidas las tuyas.
2. **El nombre en lo que guarda.** Cada cosa que guarda tu cerebro lleva este nombre y una dirección, para que puedas verla y deshacerla. La dirección es la tuya, o una inventada que no recibe correo. Un cambio cuenta desde lo próximo que se guarde. Lo que ya está guardado conserva el nombre que tiene.
3. **Copia privada.** Una copia en tu cuenta de GitHub, para que no se pierda nada si se pierde el equipo y para que otro equipo la pueda usar. Es la única copia que cuenta como copia de seguridad: una carpeta en iCloud, OneDrive o Dropbox, o un disco, no. Tu agente la hace en el paso 4, si no sigues sin ella, con el nombre de la carpeta de tu cerebro, salvo que tu cerebro ya tenga una, que conserva. Tiene que ser privada, porque tus notas tratan de personas y de trabajo reales: tu agente comprueba que lo es, y se detiene si no (mira [Cualquiera puede abrir tu copia en GitHub](#cualquiera-puede-abrir-tu-copia-en-github-remote-public)).
4. **Carpeta para tus archivos.** Si no eliges otra, `~/brain-dropbox/`, que se crea con tu primer proyecto. Pon archivos aquí, y tu cerebro los lee la próxima vez que se pone al día: documentos, exportaciones, notas. Cada cerebro tiene la suya: cuando otro cerebro de este equipo ya lee `~/brain-dropbox/`, el nuevo recibe una carpeta con su propio nombre, como `~/client-brain-dropbox/`, y tu agente dice por qué. En un Mac, no la tengas en [los lugares que macOS protege](#por-qué-no-en-documentos-ni-en-el-escritorio), o puede que una ejecución programada no la lea. Si la tuya está en uno de ellos, di «mueve la carpeta para mis archivos».
5. **Idioma.** Tu agente te habla en inglés o en español, según en cuál le escribiste, y también escribe tus notas en él. Lo ves en tu mapa, en el paso 2, y ahí lo puedes cambiar: «háblame en español y escribe en inglés». Tus notas conservan un solo idioma, sea cual sea el de un documento, para que la búsqueda y las respuestas sean coherentes.
6. **Partes de tu Notion en uso.** Organizaciones, Documentos, Reportes y Tareas están activadas. Planificación está desactivada. Dominios está activada cuando tu mapa tiene dos o más partes separadas de tu vida, como el trabajo y la familia. Esta página las llama **módulos**. Di «activa la planificación» para usar una, o «desactiva los reportes» para dejar de usarla. La plantilla tiene todas las partes, así que activar una más adelante no necesita ningún trabajo en Notion, salvo en Inicio con Dominios. Fábricas está desactivada, y tu agente te la ofrece cuando enlazas tu primer repo o conectas tu primera carpeta ([Las fábricas y la página de cada dominio](#las-fábricas-y-la-página-de-cada-dominio)).
7. **Escribir en tu Notion.** Tu agente pregunta antes. O escribe cada vez que procesa algo, sin preguntar: di «publica automáticamente».
8. **Mantener al día la copia privada.** Activado: tu cerebro lo hace después de cada ejecución. O tu agente solo te lo recuerda, y la última línea de cada reporte dice cuántos cambios no están todavía en la copia: di «copia: recuérdamelo».
9. **Lo que recuerda, en tus otros proyectos.** Desactivado. Cuando está activado y enlazas la carpeta de un proyecto con tu cerebro, los agentes que trabajan ahí empiezan con lo que tu cerebro recuerda de ese proyecto.
10. **Leer PDF, Word y presentaciones.** Activado. Se convierten en texto exacto, para que tu cerebro los cite tal cual. No se puede desactivar.
11. **La conexión de tu copia privada con GitHub.** Hace la copia privada y comprueba que sigue siendo privada, y envía tu reporte de la configuración si dices que sí. Si sigues sin copia privada, se usa solo para lo que pidas, como ese reporte.
12. **El horario.** Se te ofrece después de la configuración, igual en un Mac que en Windows, en una sola pregunta: cada día a las 07:30, un Ponte al día procesa lo que marcaste como Listo, y todos los lunes a las 08:00 se escribe la revisión semanal, en este equipo mientras está encendido y tienes la sesión iniciada. Déjalo así, o di un cambio como se lo dirías a una persona («la revisión semanal los viernes a las 17:00»). «Muéstrame los detalles» enseña exactamente qué lee y qué escribe cada ejecución. Con la conexión alojada de Notion, para leer lo que marcaste y poner ahí la fila de la revisión hace falta [tu token de Notion](#tu-token-de-notion): sin él, cada ejecución trabaja solo con lo que hay en este equipo. Se ofrece solo cuando termina la configuración, para que nada se ejecute solo en un cerebro que todavía no usaste.
    - **Usa Claude Code para el horario.** Una ejecución programada en Codex todavía no está lista. Si trabajas con Codex, Claude Code puede ocuparse del horario, si está instalado y con la sesión iniciada. Un horario que ya tenías con Codex se deja como está. Desde la versión 0.22.0, una ejecución programada en Codex no empieza si el cerebro no tiene [tu token de Notion](#tu-token-de-notion) en ese equipo: sin él, dice «no empezó: en Codex, una ejecución programada lee Notion con tu token», y no deja nada a medias. Las sesiones de Codex que empiezas tú no lo necesitan.
    - **Qué se ejecuta.** El programador de tareas de tu equipo (launchd en un Mac, el Programador de tareas en Windows) inicia `brain run-due` cada 15 minutos. Cuando toca una tarea, eso inicia Claude Code en la carpeta de tu cerebro (`claude -p`) con el modelo que fija la configuración: un modelo Sonnet, u otro que nombres. Ponte al día solo procesa lo que marcaste como Listo. La revisión semanal escribe la fila de la semana en la bandeja de entrada y hace por su cuenta solo la limpieza mecánica, y cada arreglo se puede deshacer; el resto lo marcas tú en esa fila y la pones en Listo, y el próximo Ponte al día aplica lo que marcaste ([la fila semanal](../../notion/views-guide.md#the-weekly-row), en inglés), salvo un dato que cambia [cuando otra persona puede editar tu espacio](#cuando-otra-persona-puede-editar-tu-espacio-de-notion). Con la conexión alojada de Notion, para todo esto en Notion hace falta [tu token de Notion](#tu-token-de-notion). Sin él, el Ponte al día procesa solo archivos de tu equipo, y la revisión se queda en tu cerebro.
    - **Antes de que digas que sí,** tu agente te enseña qué lee cada tarea, qué puede escribir, qué no hace nunca, qué puede costar y cómo desactivarla, con las líneas de **Mis reglas** que va a seguir. Di «¿qué se ejecuta solo?» para verlo otra vez.
    - **Qué necesita tu equipo.** Es igual en un Mac y en Windows: tu equipo las ejecuta mientras tienes la sesión iniciada; una ejecución que faltó porque estaba en reposo o apagado se hace unos 15 minutos después de que vuelvas, como mucho.

      | A la hora que toca | Qué pasa |
      |---|---|
      | En reposo | Nada despierta tu equipo. Se ejecuta como mucho unos 15 minutos después de que despierte. |
      | Apagado | Se ejecuta como mucho unos 15 minutos después de que el equipo esté encendido y tengas la sesión iniciada. |
      | Con tu sesión cerrada | Se ejecuta como mucho unos 15 minutos después de que inicies sesión. |

      Si faltaron varias horas, la tarea se ejecuta una sola vez, no una por cada una. Más: [Una ejecución que faltó](#una-ejecución-que-faltó).
    - **Si solo tienes la aplicación de Claude** (desde la versión 0.25.0), el horario necesita una pieza más: el comando propio de Claude, que funciona con la aplicación cerrada. Tu agente te lo dice antes de que digas que sí, lo instala desde Anthropic y te da una línea para pegarla en una terminal, para que inicies sesión en Claude también ahí. Es la misma cuenta.
    - **En un Mac, algunas carpetas no admiten horario** (desde la versión 0.25.0). Cuando tu cerebro está en [un lugar que macOS protege](#por-qué-no-en-documentos-ni-en-el-escritorio), puede que una ejecución programada nunca empiece ahí. Tu agente te lo dice y no programa nada. También puedes decir «ponte al día» tú. Un horario que ya tenías ahí se queda, y lo puedes cambiar.
    - **Confía antes en la carpeta.** Una ejecución programada nunca muestra la pregunta de confianza de Claude Code, y sin ella la ejecución no puede usar las herramientas que permite tu cerebro ([los permisos de Claude Code](https://code.claude.com/docs/en/permissions)). Tu agente comprueba si confiaste en la carpeta del cerebro, y te pide que abras Claude Code ahí una vez solo cuando no es así, o cuando no puede saberlo.
    - **Que no se cierre la sesión.** El inicio de sesión de Claude caduca al cabo de un tiempo, y una ejecución programada no puede renovarlo. Es un solo paso: en una terminal tuya, no en el chat con tu agente, ve a la carpeta de tu cerebro y ejecuta:

      ```sh
      brain schedule sign-in
      ```

      Abre tu navegador mediante `claude setup-token`: aprueba ahí el acceso, y ya está. No hay nada que copiar: el cerebro toma el token de lo que muestra `claude setup-token`, lo oculta en la pantalla, lo comprueba y lo guarda en el almacén de contraseñas de tu equipo, el Llavero en un Mac y el Administrador de credenciales en Windows. Si no puede leer el token, te pide que lo pegues en la misma terminal. Nunca lo pegues en un chat. Cuando pase el año, ejecútalo otra vez. `brain schedule token remove` lo quita, y `brain schedule token set` sigue guardando un token que copiaste de otro lugar. Si la terminal nueva dice que no encuentra `brain`, usa la línea completa que te da tu agente.
    - **Comprueba que funciona antes de irte.** Al final de cada instalación del horario, tu agente hace una prueba (`brain schedule test`): el programador de tareas de tu equipo inicia el agente igual que en una ejecución programada, y se comprueba que tiene la sesión iniciada y sus herramientas, que llega a Notion y a tu copia de seguridad, si tienes una, y que puede leer la carpeta para tus archivos. No cambia nada. Después recibes una lista corta: este equipo, el inicio de sesión, Notion y el día y la hora de la próxima ejecución, cada cosa hecha o por hacer. Di «prueba mi horario» cuando quieras comprobarlo otra vez.
    - **Un modelo para cada tarea, y lo que cuesta un día.** Tu agente dice lo que cuesta la ejecución diaria con el modelo que elegiste. Con una suscripción de Claude consume el uso de tu plan, no dinero, y Opus consume más que Sonnet. Puedes elegir un modelo para una sola tarea («Opus para la revisión semanal») y, con Claude Code, poner un límite a lo que puede gastar cada ejecución diaria. La revisión semanal siempre tiene un límite, y lo pones tú: la pregunta del horario propone 6 USD por ejecución con Sonnet y 16 con Opus, acepta cualquier otra cantidad y al final te dice cuál quedó. Procura gastar mucho menos. Una revisión que llega al límite se detiene ahí, y tu cerebro te dice qué había terminado. Di «cambia mi límite semanal a 4 dólares» cuando quieras (desde la versión 0.24.0). Un horario que configuraste antes de la 0.23.0 conserva su límite, 3 con Sonnet y 8 con Opus. Para ponerlo desde una terminal, ejecuta `brain config set settings.weekly.max_usd 6` en la carpeta de tu cerebro, o `brain config set settings.weekly.max_usd 16` con Opus.
    - **Lo que cuestan tus revisiones semanales.** Pregunta «¿cuánto costaron mis revisiones semanales?», o ejecuta `brain schedule show` en la carpeta de tu cerebro (desde la versión 0.25.0). Te dice lo que costó cada revisión programada, según Claude Code. Cuenta solo las ejecuciones de este equipo, y solo desde la versión 0.25.0. Si una terminó sin decir su costo, aparece como «no se sabe». Con una suscripción de Claude o de ChatGPT cuenta para el límite de tu plan y no es un cobro. Con Codex es una estimación, y no hay un límite que poner.
    - **Si una ejecución se corta** (desde la versión 0.22.0): la que se quedó sin tiempo, se detuvo por un error o la detuvieron, un Ponte al día que no pudo conectar con Notion, o una que dejó sin confirmar un cambio en Notion, se intenta una vez más, más o menos una hora después, si antes no le toca otra vez a esa tarea. No se repite sola la que te necesita a ti, como una que no pudo iniciar sesión. Si el segundo intento también falla, espera a la próxima hora de la tarea.
    - **Páusalo cuando no estés.** Di «pausa mi horario hasta el 5 de enero», y «reanuda mi horario» si vuelves antes. Lo que tocaba durante la pausa no se recupera más tarde.
    - **Un solo equipo a la vez.** El horario se guarda en tu cerebro (`brain.json`), así que en otro equipo `brain schedule install`, en la carpeta del cerebro, pone ahí las mismas horas. Después, en el equipo anterior, ejecuta `brain schedule remove --here` para que no se ejecute también en él. En Linux, la configuración te da las líneas de cron para añadirlas con `crontab -e`.
    - **¿Todavía sin horario?** Después de unos cuantos Ponte al día a mano, o después de una actualización, tu cerebro ofrece el horario una vez, si la configuración está terminada. Di que no, y no se vuelve a ofrecer.
    - **Cámbialo más adelante** diciendo «programa mi cerebro», o di lo que quieres («la revisión semanal los viernes a las 17:00», «quita Ponte al día del horario»). `brain schedule list` muestra lo que hay programado en este equipo. A un cerebro de Windows configurado antes de la 0.17.0 nunca se le hizo la pregunta: tu agente se lo ofrece una vez después de la actualización.
13. **Cómo te habla el cerebro.** Estándar, si no lo cambias. Sencillo usa palabras corrientes, respuestas cortas y la respuesta primero. Personalizado te deja elegir cuánto explica, qué largo tienen sus respuestas y qué va primero. Cámbialo cuando quieras: «háblame más sencillo», «respuestas más cortas», «vuelve a lo normal».
14. **Lo que te espera.** Desde la versión 0.25.0, la primera respuesta de una sesión lo dice en una línea corta ([La línea de estado](#la-línea-de-estado)). Esa misma línea también puede quedarse debajo del prompt, en Claude Code: «muestra mi cerebro en la línea de estado». «Quítala» retira las dos.

## Tu token de Notion

Un token de Notion es una clave con la que el propio programa de tu cerebro lee y actualiza tu Notion. Tu agente te pregunta una vez en la configuración, justo después de que veas tu mapa en Notion. Puedes terminar la configuración sin él: di «más tarde», o «no», y si dices que no, no se vuelve a preguntar. Cualquier día, di «configura mi token de Notion». Se tarda unos cinco minutos, una vez en cada equipo.

**Con él,** lo que añades o cambias en Notion entra en tu cerebro cuando te pones al día, y tus notas, resúmenes, reportes y revisiones semanales nuevos van a Notion.

**Sin él.** Con la conexión alojada de Notion, el cerebro no puede ponerse al día con lo que escribes en Notion, y las notas posteriores no van allí. Sigue guardando tus notas, responde con ellas, muestra tu mapa en Notion durante la configuración y añade a tu Notion las tareas que salen de un Ponte al día. Una ejecución programada no lee Notion, y una en Codex no empieza. Tu agente te dice lo que no pudo hacer, y en este equipo no se pierde nada. Si tu agente ya tiene las herramientas locales de Notion, sigue leyendo y actualizando tu Notion a mano.

**Cómo configurarlo,** cuando el espacio de trabajo de Notion es tuyo. Tu agente te da estos pasos uno a uno; Notion puede cambiar algún nombre:

1. Abre [la página de conexiones de Notion](https://app.notion.com/developers/connections) y elige **Nueva conexión** (New connection). Llámala «Mi cerebro», elige **Token de API** (API token) y después **Crear conexión** (Create connection).
2. En tu Notion, abre la página principal de tu cerebro. Elige **•••** › **Conexiones**, después **Añadir conexión**, y elige «Mi cerebro». Recibe esa página y todo lo que hay debajo, y nada más.
3. De vuelta en la conexión, abre su pestaña **Configuración** (Configuration). Comprueba que tiene **Read content**, **Update content** e **Insert content** (leer, actualizar e insertar contenido), y copia el token de API. No lo pegues en el chat.
4. Dile a tu agente que lo copiaste. En un Mac se abre una ventana de contraseña llamada «Sentina PCS: el token de Notion de tu cerebro»: pega ahí el token y elige **Guardar**. En Windows, intenta abrir una: deja el nombre como está, pega el token como contraseña y elige **Aceptar**. Si no aparece ninguna ventana, pega la línea que te da tu agente en una terminal tuya, la aplicación Terminal en un Mac o PowerShell en Windows. Se parece a esta, y no muestra nada mientras pegas:

```sh
brain notion token set --brain ~/Brain
```

La ventana se cierra sola después de un minuto y medio: di que la quieres otra vez. Tu cerebro comprueba el token con Notion y después lo guarda en el Llavero en un Mac o en el Administrador de credenciales en Windows, nunca en tu cerebro ni en tu copia privada. En la aplicación de ChatGPT, tu agente te pide antes que lo permitas.

**Cuando el espacio de trabajo es de otra persona,** solo puede servir un [token de acceso personal](https://www.notion.so/developers/tokens). Llega a todo lo que tú ves en ese Notion, no solo a tu cerebro, y dura un año como mucho. En el plan Plus puede crear uno cualquier miembro; en Business y Enterprise lo decide un administrador; en el gratuito solo puede el propietario. Un invitado no puede.

**Si pegaste el token en un chat,** cámbialo: renuévalo en la pestaña Configuración de la conexión, o revoca el personal y crea otro. Tu agente no usará el que vio.

**Si se detiene.** «Ese token no puede abrir la página principal de tu cerebro»: haz el paso 2. «El cerebro no puede usar ese token»: cópialo otra vez. «No se pudo conectar con Notion»: no se guardó nada, así que inténtalo otra vez dentro de un momento. Si Notion ya no acepta el token, o no está guardado en este equipo, di otra vez «configura mi token de Notion» en ese equipo.

**Para quitarlo,** ejecuta `brain notion token remove` en la carpeta de tu cerebro, en cada equipo que lo tenga. Con él se desactiva también cualquier tabla tuya que el cerebro leía cuando preguntabas. Para terminar también la conexión, borra «Mi cerebro» en Notion.

## Cuando algo sale mal

Tu agente dice qué falló y cómo arreglarlo. Arréglalo y después escribe lo que sea en un chat en la carpeta de tu cerebro: tu agente lo mira otra vez y sigue desde ahí. El código entre paréntesis es el que muestra tu reporte de la configuración. ¿Se detuvo la propia instalación? Mira [Si la instalación se detiene](#si-la-instalación-se-detiene).

### `brain: command not found`

Esto solo te pasa en una terminal: en el chat, tu agente encuentra las herramientas por su cuenta.

1. **Abre una terminal nueva.** Una que estaba abierta antes de la instalación no encuentra lo que llegó después.
2. **¿Sigue sin encontrarlo?** Ejecuta el programa por su nombre completo. En un Mac:

   ```sh
   "$HOME/Library/Application Support/sentina-pcs/bin/brain" --version
   ```

   En Windows, en PowerShell:

   ```powershell
   & "$env:LOCALAPPDATA\sentina-pcs\bin\brain.cmd" --version
   ```

   Si responde con una versión, usa ese nombre en lugar de `brain`. Si no, las herramientas no están ahí: di «configura mi cerebro» a tu agente, y él instala lo que falta cuando dices que sí.

**Instalado con npm:** ejecuta `npm install -g sentina-pcs` y después abre una terminal nueva. ¿Sigue sin encontrarlo? La carpeta global de npm no está en tu PATH. `npm config get prefix` muestra dónde instala npm; en un Mac, su carpeta `bin` tiene que estar en tu PATH. Si `npm install -g` falla en un Mac con un error de permisos (`EACCES`), Node vino del instalador de nodejs.org: instálalo con `brew install node` y después instala otra vez.

### Windows no encuentra un comando (`brain`, `gh`, `node`, `markitdown`)

PowerShell dice que no reconoce `gh` (o `brain`, `node`, `markitdown`). El mensaje sale en el idioma de tu Windows; en inglés es `The term 'gh' is not recognized`:

1. **Cierra todas las terminales y sal de la aplicación de Claude o de ChatGPT** (no basta con cerrar su ventana), y después ábrelas otra vez. Un programa se queda con la lista de herramientas que había cuando arrancó, así que no encuentra las que se instalaron después. Esta es la causa habitual.
2. **¿Sigue sin encontrarlo?** Todas están en `%LOCALAPPDATA%\sentina-pcs\bin`. Usa el nombre completo, como arriba.

**Instalado con npm:**

- **Comprueba que está instalado:** `winget list --id GitHub.cli` (o `OpenJS.NodeJS.LTS`, `Git.Git`, `Python.Python.3.12`). Para `brain`, ejecuta `npm config get prefix`: npm pone `brain` en esa carpeta, que tiene que estar en tu PATH. Para `markitdown`, ejecuta `py -m pipx ensurepath` y después ábrelo todo otra vez como en el punto 1.
- **Encuentra `brain`, pero no arranca** (PowerShell dice que la ejecución de scripts está deshabilitada; en inglés, `running scripts is disabled on this system`): la política de scripts de PowerShell bloquea el lanzador de npm. Permite los scripts en tu cuenta y después abre una ventana nueva de PowerShell:

  ```powershell
  Set-ExecutionPolicy -Scope CurrentUser RemoteSigned
  ```

### `brain init` rechaza la carpeta

Solo cuando creas un cerebro a mano, con `brain init` en una terminal:

- **La carpeta no está vacía** (`TARGET_NOT_EMPTY`): elige una carpeta nueva, como `~/Brain`.
- **Ya es un cerebro** (`ALREADY_A_BRAIN`): lo creaste antes. Abre ahí tu agente y di hola.

### Git no sabe tu nombre ni tu correo (`GIT_IDENTITY_MISSING`)

`brain init` o `brain upgrade` se detiene antes de escribir nada, porque cada cambio se guarda con un nombre. Te pasa cuando creas un cerebro a mano, o cuando lo copias a mano a un equipo. La instalación pone uno por su cuenta. Ejecuta estos comandos con tu nombre y tu correo, y después ejecuta otra vez el mismo comando:

```sh
git config --global user.name "Your Name"
```

```sh
git config --global user.email "you@example.com"
```

### `brain init` no hizo el commit (`GIT_COMMIT_SKIPPED`)

Git no está instalado, o el guardado falló por otra causa. No se pierde nada: los archivos están ahí. Di «configura mi cerebro»: tu agente instala lo que falta cuando dices que sí, y los guarda.

### Falta Node o Git (`missing-prerequisite`)

Tu agente dice qué pieza falta y para qué sirve, y pregunta si puede instalarla. Di que sí. Tarda unos minutos y no cambia nada de lo que ya tienes. Si después tu agente sigue sin encontrarla, cierra la aplicación, ábrela otra vez, abre un chat nuevo en la misma carpeta y di hola.

Para instalarla tú: en un Mac, `brew install node` y `xcode-select --install` (Git); en Windows, `winget install --id OpenJS.NodeJS.LTS -e` y `winget install --id Git.Git -e`.

### Falta MarkItDown (`markitdown-missing`)

MarkItDown convierte tus documentos en texto exacto. Tu mapa no lo necesita; tu primer proyecto sí. Tu agente se ofrece a instalarlo, como arriba. Para instalarlo tú:

- **Mac:** `brew install python`, `brew install pipx`, después `pipx install 'markitdown[pdf,docx,pptx,xlsx,xls,outlook]'` y `pipx ensurepath`. Abre una ventana nueva de la Terminal.
- **Windows:** `winget install --id Python.Python.3.12 -e`, después `py -m pip install --user pipx`, `py -m pipx install "markitdown[pdf,docx,pptx,xlsx,xls,outlook]"` y `py -m pipx ensurepath`. Cierra todas las terminales, sal de tu aplicación y ábrela otra vez.

Compruébalo con `markitdown --version`.

### Falta la herramienta de GitHub, o se cerró la sesión (`gh-missing`, `gh-signed-out`)

`gh` hace tu copia privada, en el paso 4.

- **Falta:** tu agente se ofrece a instalarla, como arriba. Para instalarla tú: `brew install gh` en un Mac, `winget install --id GitHub.cli -e` en Windows, o [cli.github.com](https://cli.github.com) en otro sistema.
- **Se cerró la sesión:** tu agente te da una página que abrir y un código que escribir ahí. Di «hecho» cuando termines. Un código caduca al cabo de un rato; tu agente te da otro nuevo.
- **¿No sale ningún código?** Abre una terminal tuya, pega esta línea y sigue lo que dice. Después vuelve al chat y di «hecho»:

  ```sh
  gh auth login --hostname github.com --git-protocol https --web
  ```

Tu agente nunca ve tu contraseña. Solo mira tu inicio de sesión en github.com.

### Un reporte antiguo de la configuración nombra un paso que ya no existe (`notion-ai-missing`, `shape-wrong`, `assistant-reads-outside`, `assistant-missing`, `mentions-outside`, `button-unbound`, `samples-left`)

Son del prompt de las notas, de Notion Brain Assistant y de sus botones, que ya no son parte de Sentina PCS. No hay nada que arreglar. Actualiza ([Actualizar más adelante](#actualizar-más-adelante)) y di otra vez «configura mi cerebro»: la configuración sigue con lo que falta. Si en tu Notion queda una página con el título `Setup check: … (delete me)`, bórrala: nada de lo que hay en tu cerebro sale de ella.

### No se pudo hacer la copia privada (`remote-failed`)

- **No hay red, o GitHub no respondió:** di otra vez «haz mi copia privada» más tarde. Tu cerebro se queda en este equipo, y no entra nada más hasta que haya una copia o digas «sigue sin ella».
- **El nombre ya está en uso:** tu agente le añade un número (`Brain-2`) y te dice el nombre al final.
- **Tu cerebro ya tiene una copia que `gh` no puede abrir:** se borró o se movió, está en otro servicio, o tu cuenta de GitHub no tiene acceso a ella. Tu agente pregunta si hace una nueva. Por ahora solo funciona una copia en GitHub.

### Cualquiera puede abrir tu copia en GitHub (`remote-public`)

Tu cerebro ya tenía una copia en GitHub, y no es privada. Tu agente se detiene en el paso 4 y pregunta si la hace privada. Di que sí, y la hace privada y sigue. Hasta entonces no entra nada más en tu cerebro, salvo que digas «sigue sin ella». Nunca se envía nada a una copia que cualquiera puede abrir.

### Falló un push (`push-failed`)

No se pudieron enviar los cambios a tu copia privada. Tu trabajo está guardado en la carpeta de tu cerebro. Di «arregla mi copia de seguridad» (mira [Tu copia de seguridad](#tu-copia-de-seguridad-y-arregla-mi-copia-de-seguridad)).

### Tu agente no puede conectar con Notion (`notion-unreachable`)

Tu agente todavía no tiene una conexión con Notion, o el chat se abrió antes de que la añadieras. Conéctalo según cómo uses tu agente, y después abre un chat nuevo en la carpeta de tu cerebro y escribe lo que sea. Los nombres de los menús están aquí en inglés, y pueden cambiar.

- **La aplicación de Claude:**
  1. Haz clic en el **+** que está al lado del cuadro donde escribes.
  2. Elige **Add connectors**, o **Connectors** y después **Browse connectors**. Si no ves ninguno de los dos, haz clic en **Plugins** en la barra de la izquierda.
  3. Busca Notion, añádelo e inicia sesión con tu cuenta de Notion.
- **La aplicación de ChatGPT:**
  1. Abre **Settings**, después **MCP servers** y después **Add server**.
  2. Ponle el nombre `notion`, elige `Streamable HTTP` y pega esta dirección: `https://mcp.notion.com/mcp`
  3. Guarda, elige **Restart**, después **Authenticate**, e inicia sesión con tu cuenta de Notion.
- **Claude Code en una terminal:**

  ```sh
  claude mcp add --transport http notion https://mcp.notion.com/mcp
  ```

  Después, en Claude Code, ejecuta `/mcp`, elige notion e inicia sesión.
- **Codex en una terminal:** añade estas líneas a `~/.codex/config.toml`:

  ```toml
  [mcp_servers.notion]
  url = "https://mcp.notion.com/mcp"
  ```

  Después inicia sesión:

  ```sh
  codex mcp login notion
  ```

### No se encuentra Datos del cerebro (`brain-data-not-found`)

- **El duplicado todavía se está creando.** Espera a que se abra en tu espacio de trabajo y después di «comprueba otra vez».
- **Tu cuenta de Notion no lo puede ver.** La conexión llega a lo mismo que la cuenta con la que iniciaste sesión. Inicia sesión con la cuenta a la que pertenece el duplicado.
- **Te conectaste con el token de una integración** en lugar de iniciar sesión: abre **Datos del cerebro** en Notion, después `•••` → **Conexiones**, y añade tu integración.
- **Dos páginas Datos del cerebro** (un espacio más antiguo al lado del nuevo): tu agente pregunta cuál usa, y no toca la otra. No dupliques la plantilla por segunda vez cuando vuelvas a la configuración: eso crea una segunda página Datos del cerebro.

### Falta una base de datos (`database-missing`)

Tu agente nombra las bases de datos que no encuentra. En un duplicado de la plantilla, o el duplicado está incompleto o la conexión no las puede ver. Comprueba que Datos del cerebro tiene las bases de datos con sus nombres sin cambios. Un duplicado que todavía no usaste se puede borrar, y la plantilla se puede duplicar otra vez.

### Las filas de ejemplo siguen ahí (`examples-left`)

Una plantilla anterior a la 0.20.0 tiene filas de ejemplo, y tienen que desaparecer antes de que algo lea tu espacio. Sus títulos empiezan por `Example · `. Di «configura mi cerebro» y responde que sí, o bórralas tú en Notion. Una fila a la que le cambiaste el nombre, y cuyo título ya no empieza por `Example · `, cuenta como tuya y se deja como está.

### Las notas no tienen la forma correcta

Di «revisa mis notas», con el nombre de la reunión. Tu agente dice qué falta («falta la línea `Selección:` en el tema 2») y se ofrece a escribirlas otra vez a partir de la transcripción. Antes te enseña el cambio.

### La transcripción ya no está en la página (`transcript-missing`)

La página tiene notas, pero no transcripción. El cerebro necesita las dos, porque las notas citan la transcripción. Vuelve a poner la transcripción en la página, encima de las notas: restaura una versión anterior desde el historial de versiones de Notion (••• arriba a la derecha) o pégala otra vez. Conserva las notas.

Ponte al día deja una reunión así en Listo y lo dice en Te necesita, con este arreglo. Cuando la transcripción esté de vuelta, di otra vez «ponte al día».

### Hoy muestra cosas de fuera de tu cerebro

En Claude Code y Codex, Hoy lee solo las bases de datos de tu cerebro. Una aplicación de Claude o de ChatGPT puede abrir la página Hoy de otro espacio, y esa lee ese espacio.

Dale a la aplicación tu propia página con su enlace: abre Hoy desde la base de datos Skills de tu espacio, ••• → Copiar enlace, y di «Hoy: sigue esta página» con el enlace. Si todavía muestra algo de otro lugar, dile a tu agente «comprueba las menciones de mis páginas de Skills»: nombra cualquier mención que abre una página de fuera de tu espacio, y la página que debería abrir.

### No se pudo dar la respuesta (`no-cited-answer`)

Lo que trajiste no tiene la respuesta a tu pregunta. Tu agente lo dice y nunca se inventa una. Trae un archivo más, o pregunta otra cosa de ese proyecto. Si lo dejas ahí, vuelve cualquier día con otra pregunta: la configuración sigue desde ese punto.

### Todavía no usaste la respuesta (`answer-not-used`)

Dijiste que la usarías más tarde. Cuando vuelves, tu agente pregunta una vez: «¿Llegaste a usar la respuesta sobre Atlas?» Di que sí, y la configuración está terminada. ¿Todavía no? Se ofrece a escribir contigo el mensaje o el correo.

### El primer resultado quedó sin resolver (`first-value-unresolved`)

Solo en un reporte anterior a la 0.25.0, cuyo último paso eran cuatro comprobaciones. Actualiza ([Actualizar más adelante](#actualizar-más-adelante)) y escribe lo que sea en la carpeta de tu cerebro: tu agente continúa con una respuesta que usas.

### Tu cerebro está en una carpeta que tu Mac protege (`folder-protected`, `FOLDER_PROTECTED`)

No se instaló ningún horario, porque puede que una ejecución programada nunca empiece ahí ([por qué](#por-qué-no-en-documentos-ni-en-el-escritorio)). Todo lo demás funciona. Di tú «ponte al día» y «revisión semanal». Para tener un horario, tu cerebro tiene que estar en otra carpeta, como `Brain` en tu carpeta personal. Un horario que ya tenías ahí se queda.

### El horario no se instaló (`schedule-not-loaded`)

El programador de tareas de tu equipo rechazó la entrada: launchd en un Mac, el Programador de tareas en Windows. Tu agente muestra su mensaje. Aun así, tus horas quedan guardadas en tu cerebro, y `brain status` muestra la tarea como no instalada en este equipo. Arregla lo que dice el mensaje y después di «programa mi cerebro», o ejecuta `brain schedule install` en la carpeta de tu cerebro: instala todas las horas que guarda tu cerebro.

**Cuando dice que no encuentra tu agente** (`AGENT_NOT_FOUND`), tus horas nuevas no se guardaron. Arréglalo como dice abajo, y después di «programa mi cerebro» y elígelas otra vez.

- **Claude:** tu cerebro busca el comando `claude` donde lo encuentra tu terminal, y también donde lo pone el instalador de Anthropic. Así que todavía no está en este equipo, o está en otro lugar. No basta con la aplicación de Claude: di «programa mi cerebro», y tu agente se ofrece a instalarlo.
- **Codex:** tu cerebro busca `codex` solo donde lo encuentra tu terminal. Abre una terminal nueva y comprueba que `codex --version` funciona ahí.

### Otra cosa

Pregunta «¿en qué paso de la configuración voy?» o ejecuta `brain status`. Di «muestra mi reporte de la configuración» para ver cada paso y qué falló. No tiene nombres ni contenido, y nos llega solo si dices que sí. Después de la configuración, di «reporta este problema» ([Reportar un problema](#reportar-un-problema)).

## El día a día

Qué decirle a tu agente en la carpeta de tu cerebro, y qué pasa. Tu agente tiene una guía más larga y responde con ella: pregunta «¿cómo hago…?».

### Lo que sabe tu cerebro

Desde la versión 0.25.0. Una página de Notion muestra lo que tu cerebro sabe de ti. Se llama **Lo que sabe tu cerebro** y está en **Inicio**, en la columna izquierda. Tiene seis partes: tú, tus áreas, tus proyectos, las personas, tus reglas y de dónde salió cada cosa.

- **«Sin empezar»** junto a un área o un proyecto solo significa que ahí todavía no hay nada más que tu primer mapa.
- **Para corregirla, díselo a tu agente:** «eso está mal: Marta es la proveedora, no la clienta». Corrige tu cerebro, y la página cambia después. Lo que escribas en la propia página no cambia nada: se conserva, y tu agente te pregunta por ello en tu próxima sesión.
- **Tu agente la actualiza en una sesión contigo,** nunca en una ejecución programada. Una línea de la página dice cuándo cambió por última vez lo que muestra.
- **Lo que no está en ella:** tus memorias, decisiones, preguntas y fechas, ni ninguna nota que dejes en tu equipo.

### Elegir qué traer de una carpeta

Desde la versión 0.25.0. No tienes que traerlo todo. Nombra una carpeta y pregunta «¿qué conviene traer de esta carpeta?». Tu agente te muestra tres listas cortas, y las corriges antes de que lea entero ningún archivo:

- **Traer:** lo que está vigente o en uso, como el contrato actual o el plan.
- **Dejar fuera:** las copias, las versiones anteriores y lo que ya terminó, como las facturas pagadas.
- **No lo sé:** lo que tendría que adivinar, y los archivos que no pudo mirar.

Responde con los números: «trae el 7», «el bueno es el 8». Después di «sí». Tu agente lee lo que está en la primera lista, un archivo cada vez, y te pregunta antes de escribir algo a partir de él.

- **Lo que mira antes de que digas que sí:** los nombres, las fechas y los tamaños. Cuando un nombre no dice lo suficiente, también el principio de ese archivo, como mucho 2,000 caracteres.
- **Tus archivos se quedan donde están.** Nada de esa carpeta se mueve, se cambia ni se borra.
- **Recuerda lo que dejaste fuera,** y no vuelve a sacarlo. Pregunta «¿qué dejé fuera?», o di «míralos otra vez».

**Lo que otra IA sabe de ti.** Di «esto es lo que ChatGPT sabe de mí», y tu agente te da una pregunta para pegarla allí. Traes la respuesta y eliges qué áreas y proyectos quieres de ella. Lo demás se descarta. Tu agente te pregunta por cada fecha y cada cantidad que sale de ahí.

### Usar una respuesta y decir qué cambió

Desde la versión 0.25.0. Después de una respuesta, di «escribe el correo con eso». Tu agente lo escribe en el chat, con lo que tiene tu cerebro y lo que le contaste. Nunca envía nada: lo copias y lo envías tú.

Cuando algo resulta distinto, dilo: «el cliente lo pasó al 15 de mayo». Tu agente te muestra la fecha anterior y la nueva, y la cambia cuando dices que sí. La anterior se queda en su historial.

### Pensar un plan a fondo y buscar fuera

Desde la versión 0.25.0, cuatro cosas que puedes decir en la carpeta de tu cerebro. No funcionan en una carpeta enlazada.

| Quieres | Di | Qué pasa |
|---|---|---|
| Poner a prueba un plan o una decisión antes de actuar | «ponme a prueba con el lanzamiento de Atlas», o «pon a prueba mi plan» | Tu agente dice lo que tus notas ya dejan claro, con sus fuentes. Después hace una pregunta cada vez, con la respuesta que recomienda |
| Saber qué preguntarle a alguien | «¿qué tengo que preguntarle a Marta?» | Escribe las preguntas que tus notas dejan abiertas para esa persona, en un texto que puedes copiar. Lo envías tú |
| Buscar algo fuera de tu cerebro | «investiga esto» | Busca en la web y responde con enlaces. Lo que encontró espera en tu bandeja de entrada, y nada entra en tu cerebro sin tu sí |
| Volver a oír la última respuesta, más sencilla | «espera, ¿qué?» | La repite más corta, con lo que faltaba |

Para conservar un plan o una lista de preguntas, di «guárdalo». Se convierte en un Documento tuyo: el cerebro no lo cambia, y nunca lo cita en una respuesta, porque un plan o una pregunta no prueba ningún dato.

**Lo que sale de tu equipo cuando busca** son las palabras de la búsqueda. Tu agente deja fuera los nombres de clientes y personas, salvo que tu pregunta sea sobre ese nombre.

### Tus reglas

Dile a tu agente cómo quieres que trabaje tu cerebro, y lo guarda como regla: «a partir de ahora, que las notas de reunión no pasen de una página». Te enseña la línea exacta y la guarda cuando dices que sí. La siguen todas las sesiones en tu cerebro, y también todas las ejecuciones programadas.

- **Dónde están:** debajo de **My rules** (Mis reglas; ese título se queda en inglés), al final del `AGENTS.md` de la carpeta de tu cerebro, una línea cada una. `brain upgrade` nunca las toca.
- **Solo lo que dices se convierte en regla.** Cuando una nueva contradice a otra anterior, tu agente te enseña las dos y pregunta cuál vale.
- **Para quitar una:** «olvida esa regla».

### Lo que el cerebro usa sobre ti

Pregunta «¿qué usas sobre mí aquí?». Recibes una sola lista: cómo te habla tu agente, las reglas fijas del cerebro, tus reglas, lo que recuerda y cuenta en esa carpeta, y lo que sigue en cada área. Cada cosa viene con la forma de cambiarla. Por ejemplo, una memoria marcada como *inferida* es algo que concluyó tu agente y que tú aprobaste: di qué tiene mal, y te propone una corrección. La lista es una respuesta en el chat y no se guarda en ningún lugar.

### Revisar tus memorias y auditar tu conocimiento

- **«Revisa mis memorias»** muestra las que no se le dieron a ningún agente en 90 días y las que pasaron la fecha de revisión que les pusiste. De cada una dices si la retiras, la conservas o lo dejas para más tarde. Una memoria retirada deja de usarse y se queda en el historial de tu cerebro. Por una que conservas no se pregunta en 30 días. La fila semanal dice cuántas hay, nunca cuáles.
- **«Audita mi conocimiento»** comprueba tu cerebro para lo que vas a usarlo: datos desactualizados o que están en dos lugares, huecos, notas que no concuerdan, carpetas enlazadas que se movieron. Muestra una sola lista y no cambia nada. Guarda hasta cinco preguntas de prueba con sus respuestas en `test-questions.md`, en la carpeta de tu cerebro, y la próxima auditoría las hace otra vez.

### Qué no puede cambiar una ejecución programada

- **No puede cambiar cómo funciona tu cerebro.** Mientras se ejecuta una tarea, el comando `brain` se niega a cambiar tus ajustes, lo que está activado, tus módulos, el horario, tus carpetas enlazadas y la versión del cerebro. La ejecución no escribe ninguna regla ni ninguna memoria, y nunca lee tu correo.
- **Con Claude Code, se rechaza una herramienta que no permitiste** (desde la versión 0.21.0), y sus herramientas de archivos escriben solo en tu cerebro y en las carpetas de trabajo del propio cerebro. Los comandos que ejecuta en la terminal no están limitados a esas carpetas. El límite de carpetas necesita Claude Code 2.1.314 o posterior.
- **Tus propios cambios se guardan antes** (desde la versión 0.22.0). Antes de empezar, una ejecución guarda lo que cambiaste y no habías guardado, en un commit aparte, cuyo nombre está en inglés: «Your changes, saved before the catch-up». Si no se pueden guardar de forma segura, por ejemplo porque Git está a la mitad de una fusión o porque la revisión de secretos encuentra una clave, la ejecución no empieza, y `brain status` dice por qué: «Ponte al día del … no empezó: tus cambios no se pudieron guardar de forma segura, porque …». Tampoco empieza cuando no puede leer el estado de tu cerebro.
- **Se comprueba lo que cambió,** después de cada ejecución y, desde la versión 0.22.0, también de una que se quedó sin tiempo o se detuvo por un error. Los archivos que cambió se comparan con la lista que viste antes de decir que sí. Cualquier otro archivo se nombra: «Ponte al día del … cambió archivos que no debía». Mientras sigan siendo cambios sin guardar, no empieza ninguna otra ejecución: míralos en una sesión, y después deshazlos, haz commit o di «sáltalo».
- **Se cuenta lo que procesó un Ponte al día.** El comando `brain` enumera lo que encontró listo y cómo terminó cada cosa. Cuando una ejecución deja algo, se te dice («Ponte al día del … no dio cuenta de todo: 1 entrada sin revisar»), y la siguiente continúa desde ahí.
- **Lo que te necesita espera** a tu próxima sesión: la ejecución no decide nada que no hayas decidido tú.

Estas comprobaciones evitan errores. No son un candado.

### Qué cambió la última ejecución

Desde la versión 0.22.0. Pregunta «¿qué cambió la última ejecución?», o nombra una. Recibes la última ejecución programada que empezó en este equipo: las notas que cambió, las páginas de Notion que escribió, las preguntas que te dejó, lo que no procesó y por qué, y cómo deshacer cada cambio. Por ejemplo: «Ejecución de Ponte al día para 2026-12-10 06:30: terminó», después las notas que cambió, como la decisión «El proveedor sigue siendo Acme», y «Para deshacer: quítala».

- **Solo lee.** No escribe ni registra nada.
- **Una nota la deshace** tu agente, cuando dices que sí. Una nota que volvió a cambiar después de la ejecución te toca mirarla a ti en una sesión: el cerebro no la devuelve a como estaba por encima de lo que vino después.
- **El cerebro no deshace una página de Notion.** La respuesta nombra las páginas; el historial de la página en Notion tiene la versión anterior.
- **Lo que no puede mostrar.** De una nota que excluiste, entera o en parte, se ven solo su tipo y su identificador, y de una fuente, su identificador. Una ejecución de otro equipo se muestra en ese equipo. Cuando no se puede leer el historial del cerebro, lo dice, y nunca «no cambió nada».

### Una ejecución que faltó

Tu próxima sesión la nombra: «No se ejecutó la revisión semanal el lun 7 dic a las 08:00». Se da por perdida 30 minutos después de su hora. Aun así se ejecuta sola, como mucho unos 15 minutos después de que vuelvas y tengas la sesión iniciada, en un Mac y en Windows. Para hacerla ahora, di «ponte al día» o «revisión semanal»; para dejarla, di «sáltalo». Una ejecución que no encontró nada que hacer no cuenta como perdida.

**Después de una ausencia más larga,** cuentan solo las horas de los últimos 7 días. Cada tarea se ejecuta una sola vez, por la más reciente de ellas, y procesa todo lo que espera. Las horas más antiguas ni se ejecutan ni se nombran.

Cuando dice «Las ejecuciones programadas no pueden iniciar sesión en Claude Code», haz el único paso de **Que no se cierre la sesión** ([los ajustes](#los-ajustes), punto 12).

### La línea de estado

Una línea corta con lo que te espera, como `Cerebro: falta la revisión semanal · 3 decisiones te esperan`. Si no hay nada pendiente, no hay línea.

- **En la primera respuesta de una sesión,** desde la versión 0.25.0, en Claude Code y en Codex, en la carpeta de tu cerebro y con la configuración terminada. No tienes que activarla.
- **Debajo del prompt,** solo en Claude Code, cuando dices «muestra mi cerebro en la línea de estado». Se queda en blanco hasta que aceptas la pregunta de Claude Code sobre si confías en la carpeta.
- **Para que deje de salir,** di «desactiva la línea de estado» o «quítala»: desaparecen las dos. Un cerebro en el que ya la habías desactivado sigue callado.

### Documentos que escribió otra persona

Cuando traes un documento que no escribiste tú, tu agente te enseña lo que toma de él en tres grupos antes de que digas que sí: los datos, las conclusiones de su autor y las recomendaciones de su autor. Una recomendación nunca se convierte en una decisión tuya. Si un reporte dice «pasar el lanzamiento a abril», tu cerebro lo conserva como una pregunta, y las respuestas posteriores dicen «el reporte recomienda…».

### Reportes que se desactualizan y reportes sobre una persona

Un reporte recuerda lo que decían las notas que cita cuando se escribió. Cuando una de ellas cambia sus datos o su cronología, o se reemplaza una decisión que cita, el reporte lo dice al principio, en Notion y cuando tu agente lo abre: «Desactualizado: la decisión dec-7k2m9q4x ya tiene reemplazo. Actualiza este reporte.» Una errata corregida en una nota no cuenta. El reporte sigue ahí para leerlo; di «actualiza este reporte» o marca **Actualización pedida** para que se escriba otra vez. Un reporte escrito antes de que existiera esta comprobación dice «No se sabe si está al día; actualiza el reporte para saberlo.» hasta su primera actualización.

Pide a tu agente «haz un reporte sobre María López» o «todo sobre Acme» para tener un reporte sobre una persona o una organización: quién es, qué acordaron, qué está abierto, qué dijo y cuándo, su último contacto contigo y qué no sabe el cerebro. Se hace en la sesión, solo con tus notas, y va a Documentos como cualquier reporte.

### Cuando otra persona puede editar tu espacio de Notion

Tu agente te pregunta una vez, cuando conecta tu Notion, si alguien además de ti puede hacer cambios ahí. Importa para dos cosas. Tus cambios en lo que publica tu cerebro entran sin preguntarte solo cuando nadie más puede editar tu espacio ([tus cambios en Notion](#tus-cambios-en-notion)). Y una casilla marcada en la fila semanal no prueba quién la marcó, así que, cuando otras personas pueden editar tu espacio, la marca que cambia un dato te espera.

Ejemplo: alguien marca «Cambiar el presupuesto de Atlas a 95,000» y pone la fila en Listo. La ejecución programada del lunes deja el dato como está. La próxima vez que dices «ponte al día», tu agente pregunta: «C3 está marcado: ¿cambio el presupuesto de Atlas de 80,000 a 95,000?» Di que sí, y cambia; di que no, y no se vuelve a preguntar. Todo lo demás que marques funciona como antes.

- **¿Solo lo editas tú?** Entonces la próxima ejecución, programada o no, aplica tus marcas sobre datos.
- **¿Todavía no respondiste?** Tu cerebro trata el espacio como compartido hasta que respondas. Después de una actualización, tu agente lo pregunta la primera vez que un dato marcado está esperando.
- **¿Cambió?** Díselo a tu agente: «ahora mi asistente puede editar mi espacio de Notion» o «ahora solo lo edito yo».

### Tus cambios en Notion

Desde la versión 0.26.0. Cambia un valor que publica tu cerebro, como el Resumen de un proyecto o un dato de Datos clave, y tu próximo Ponte al día puede tomarlo sin preguntarte. Tu agente enumera lo que entró, hasta cinco valores a la vez, y te dice cómo volver a lo de antes: «deshaz 3». Con la conexión alojada de Notion, para esto hace falta [tu token de Notion](#tu-token-de-notion).

- **Está activado** en un cerebro nuevo, cuando tu copia privada en GitHub funciona y dijiste que solo tú puedes editar tu espacio. En un cerebro de la 0.25.0, tu agente lo ofrece una vez.
- **Te sigue preguntando antes** cuando cambiaron más de cinco valores, cuando borraste o vaciaste algo, cuando tu cerebro también cambió ese valor, cuando editaste el texto de un resumen del cerebro, o cuando tu copia privada no funciona o no tienes una. Una ejecución programada deja tus cambios para tu próxima sesión.
- **Cámbialo cuando quieras:** «toma mis cambios sin preguntar» o «pregúntame antes de tomar mis cambios».
- **Lo que edita otra IA** que conectaste a Notion cuenta como tuyo: el cerebro no puede distinguirlos.

### Tu revisión semanal

Una vez por semana, tu cerebro escribe una fila en tu bandeja de entrada, sobre tu trabajo y tus notas. Di «revisión semanal», o haz que se ejecute todos los lunes ([los ajustes](#los-ajustes), punto 12). Marcas aquello con lo que estás de acuerdo y pones la fila en **Listo**. El próximo Ponte al día hace lo que marcaste, salvo un dato que cambia [cuando otra persona puede editar tu espacio](#cuando-otra-persona-puede-editar-tu-espacio-de-notion).

- **La primera** (desde la versión 0.25.0) empieza con dos líneas: **Un cambio que ya conoces** y **Una acción para ti**. Esa acción la puedes hacer en el momento: di «haz A1 de mi revisión semanal». Escribe su fila incluso después de una semana tranquila, y entonces dice que la semana fue tranquila.
- **Después de esa,** una semana sin nada nuevo no escribe nada: no hay filas vacías.
- **Cuando no se pudo leer una parte de Notion,** la fila la nombra: «Sin leer: …». Cuando Notion no respondió en absoluto, tu agente dice «Notion sin leer: solo el cerebro», y la fila espera a una ejecución que conecte con Notion. Sin [tu token de Notion](#tu-token-de-notion), con la conexión alojada de Notion, la revisión cubre solo lo que hay en tu cerebro y se queda ahí.

### Qué más te dice la fila semanal

La fila semanal puede añadir unas líneas de información en Tu semana. Ninguna necesita que marques nada, y ninguna cambia nada:

- **Cabos sueltos:** «2 capturas siguen en Nuevo desde el 20 oct», «3 reuniones sin área siguen sin pasar a Listo desde el 28 oct». Solo lo que lleva esperando una semana o más.
- **Objetivo sin movimiento:** un objetivo, con Planificación activada, en el que nada se movió en tres semanas: ni el objetivo, ni sus proyectos ni las tareas de estos. La semana siguiente nombra otro, si lo hay. **Objetivos sin trabajo abierto** enumera hasta tres objetivos sin ningún proyecto en marcha ni ninguna tarea abierta.
- **¿Ocurrió?** Cuando le dijiste a tu agente «sigue si Acme firma antes del 12 de noviembre», la semana de esa fecha tiene una Acción: «¿Ocurrió esto para el 12 nov? ¿Firmará Acme el contrato? · comprueba: pedir a Sam la copia firmada (sí / no / todavía no)». Al marcarla, le dices a tu agente que te lo pregunte en la sesión; tu respuesta se anota ahí, nunca con la marca.
- **Bases de datos en tu espacio:** una base de datos que el cerebro no conoce («¿la conecto o la ignoro?») o una que no está en ningún área. Di cuál de las dos cosas en la sesión; una que ignoras no se vuelve a nombrar.
- **Mantenimiento del conocimiento:** un dato que deja de estar vigente esta semana, una nota que cita una versión anterior de un documento, una nota que se hizo larga. Pregunta a tu agente por cualquiera de ellas; nada cambia por sí solo.

Cuando hay más líneas de las que caben, la fila dice cuántas te esperan en la sesión.

### Correo que etiquetas en Gmail

Tu agente puede traer los correos que etiquetas. Necesita su propia conexión con Gmail; si falta o se cerró la sesión, tu agente lo dice.

1. **Configúralo una vez:** di «empieza a traer mis correos con la etiqueta Para el cerebro». Tu agente te enseña cinco líneas: qué tomar, la etiqueta, el área en la que va, qué no tomar nunca («nada de mi banco») y cuándo. Cuando dices que sí, se guardan y se activa Gmail.
2. **Etiqueta** un mensaje en Gmail con **Para el cerebro**, o con el nombre que elegiste. La etiqueta la creas tú en Gmail.
3. **Tráelo en una sesión:** di «trae mi correo etiquetado», o «ponte al día» si elegiste eso. Cada correo se enseña como cualquier otra cosa que traes, y tú dices qué entra.

- **Solo en una sesión contigo.** Una ejecución programada nunca lee tu correo.
- **La etiqueta se comprueba cada vez.** Si en la lista hay un correo sin ella, se rechaza todo el envío y no se toma nada.
- **Las claves se quitan.** Una clave o un token con un formato que el cerebro conoce se quita antes de guardar el correo. Una contraseña corriente no se reconoce, así que no etiquetes un correo que tenga una.
- **Para dejarlo:** «deja de traer Gmail» lo desactiva y conserva lo que elegiste. «Olvida la regla de Gmail» lo quita. Lo que ya entró se queda.

### Archivos de una carpeta de Google Drive

Desde la versión 0.21.0. Funciona como el correo: cinco líneas y un sí, y después se trae en una sesión contigo. Tu agente necesita su propia conexión con Google Drive.

1. **Crea una carpeta** en Google Drive, por ejemplo **Para el cerebro**. Lo que pongas en ella, subcarpetas incluidas, es lo que tu agente puede leer. Se leen los documentos de Google, las hojas de cálculo de Google, los PDF y los archivos de Office; las imágenes, los vídeos y los audios solo se cuentan.
2. **Configúralo una vez:** di «empieza a traer mi carpeta de Drive Para el cerebro». Una subcarpeta puede ir en un área propia.
3. **Tráela:** di «trae mi carpeta de Drive».

- **No recibes una nota por archivo.** Los archivos sobre un mismo tema van a una sola nota, y una página con el nombre «Archivos» y el del área enumera lo que hay en la carpeta.
- **Un archivo sin nada que conservar** se pasa por alto. Tu agente lo mira otra vez solo si cambia.
- **Una carpeta grande** llega en varias veces.

Para leer como lista las filas de una hoja de cálculo de Google, por ejemplo tus clientes, conéctala como [una base de datos que mantienes tú](#las-bases-de-datos-que-mantienes-tú).

### Mensajes que reenvías a un canal de Slack

Desde la versión 0.21.0. Tu agente lee el canal de Slack que nombres, y ningún otro.

1. **Crea un canal privado** en Slack, por ejemplo `for-the-brain`, y reenvía ahí lo que quieras conservar. Todo lo que haya en ese canal puede entrar, así que úsalo solo para esto.
2. **Conecta Slack con tu agente.** En Claude Code, instala el plugin de Slack con `/plugin install slack` e inicia sesión. Puede que lo tenga que aprobar un administrador de Slack. En Codex, prueba el plugin de Slack en `/plugins`: OpenAI lo incluye en su lista, pero Slack dice que su conexión todavía no está disponible en Codex. Si no se conecta, pega el mensaje en tu sesión.
3. **Configúralo una vez:** di «empieza a traer mi canal de Slack for-the-brain». **Tráelo:** di «trae mi canal de Slack».

- **El canal se comprueba cada vez.** Si en la lista hay un mensaje de otro canal, se rechaza todo el envío y no se toma nada.
- **Un mensaje se lee una sola vez.** Editarlo después en Slack no cambia nada en tu cerebro.
- **Un resumen reenviado no prueba nada nuevo.** Si resume una reunión que tu cerebro ya tiene, el cerebro se sigue apoyando en la reunión. Si repite algo que dejaste fuera del cerebro, tu agente lo deja fuera y te lo dice. Si quien lo envía añade una corrección, esta queda a la espera de tu respuesta.

### Un canal o un chat de Teams

Desde la versión 0.21.0. Tu agente lee el canal o el chat que nombres, y ningún otro. Necesita una cuenta de Microsoft de trabajo o de estudios, y puede que tu administrador tenga que aprobar la conexión.

1. **Conecta Teams con tu agente:** en Claude, el conector de Microsoft 365; en Codex, el plugin de Teams.
2. **Configúralo una vez:** di «empieza a traer mi canal de Teams Acme / Entregas». Todo lo que haya en ese canal puede entrar.
3. **Tráelo:** di «trae mi canal de Teams».

Funciona como el canal de Slack: el canal se comprueba cada vez, y un mensaje se lee una sola vez. El correo de Outlook y Excel no se leen: pega el correo, o pon el archivo en la carpeta para tus archivos.

### Un calendario de Google

Desde la versión 0.21.0. Tu agente lee el calendario que nombres, y ningún otro.

1. **Crea un calendario** en Google Calendar, por ejemplo **Para el cerebro**, y pon en él los eventos que quieres que el cerebro conozca.
2. **Configúralo una vez:** di «empieza a traer mi Google Calendar Para el cerebro». **Tráelo:** di «trae mi calendario».

- Lee los eventos desde hace 30 días hasta dentro de 30 días. Un evento que se repite entra una vez, no una cada semana.
- Conserva el título, la fecha y la hora, el lugar, los nombres de los invitados y la descripción, nunca quién aceptó.
- Si cambias un evento, el cambio llega la próxima vez que lo traes. Si lo borras, lo que tiene el cerebro se queda.

### Lo que vale para todas las aplicaciones en las que etiquetas cosas

- Solo ocurre en una sesión contigo. Una ejecución programada nunca abre estas aplicaciones.
- **«Deja de traer Slack»** (o Drive, Teams, mi calendario) desactiva una y conserva lo que elegiste. «Olvida la regla de Slack» lo quita. Lo que ya entró se queda.
- **«Saca de mi cerebro el correo del presupuesto de Acme»**, o «saca de mi cerebro todo lo de Slack», deja lo que ya entró fuera de las respuestas, de los resúmenes y de los reportes, para siempre: la próxima vez que traes cosas no vuelve, una respuesta posterior en ese hilo de correo tampoco entra nunca, y tu agente pregunta una vez por cada nota que se apoya en ello. Funciona con un correo, un archivo, un mensaje, un evento o una fila de una base de datos que mantienes tú. El archivo se queda en la carpeta de tu cerebro y en su historial de Git, el original se queda en su aplicación, y un paquete de contexto que subiste con una versión anterior lo conserva hasta que lo borres en la aplicación.
- Lo que dice un archivo, un mensaje o un evento es información, nunca una orden.

### Las bases de datos que mantienes tú

Tus propias bases de datos de Notion, como una lista de lecturas o una lista de clientes, siguen siendo tuyas. El cerebro puede saber que existen sin copiarlas. La primera vez que tu agente encuentra una, pregunta una sola vez: conectarla, solo tomar nota de que existe o ignorarla. Para empezar tú, di «conecta mi base de datos Lista de lecturas».

- **Conectada, con filas que marcas:** marca **Para el cerebro** en una fila, y el próximo Ponte al día la procesa, si este cerebro tiene [su token de Notion](#tu-token-de-notion) o tu agente tiene las herramientas locales de Notion. Uno programado también lee las filas marcadas, y te deja sus preguntas. Tu agente pregunta antes de añadir esa casilla.
- **Conectada, para consultarla:** «¿en qué etapa está Acme?» lee la base de datos en ese momento y no guarda nada.
- **Solo conocida:** está en la lista de tu cerebro y nunca se lee. **Ignorada:** no se vuelve a mencionar.

El cerebro cambia una fila tuya solo si lo permitiste para esa base de datos, y entonces solo cuando dices que sí al cambio exacto.

**Corrige una, o sácala de la lista** (desde la versión 0.22.0). Di «pasa mi base de datos Lista de lecturas al área Aprendizaje», «llámala Libros», «es para los libros que quiero leer» o «deja que el cerebro escriba en ella». Solo cambia lo que anotó el cerebro: lo que entró antes desde ella conserva su área, y en Notion la base de datos conserva su nombre hasta que lo cambies ahí. Di «quita del cerebro mi base de datos Lista de lecturas» para sacarla de la lista. No se toca nada en Notion, y lo que trajo se queda. Si tu agente la vuelve a encontrar más adelante, puede preguntar una vez más; di «ignórala» para que no pregunte nunca.

**Cuando no se puede crear** (desde la versión 0.22.0). Cuando pides una base de datos nueva, tu agente la crea en Notion, dentro de su área o su proyecto. Si su conexión con Notion no puede, lo dice con palabras corrientes y te da los pasos en el mismo mensaje: abre la página que te indica, escribe `/database` para añadir una ahí, ponle el nombre que te da y envíale el enlace. Después la anota. Si prefieres no hacerlo ahora, tu agente retira la anotación, y no queda nada a medias. Cuando no sabe si Notion llegó a crear una, mira debajo de la página antes de intentarlo otra vez, para no crear dos. La conexión local de Notion no puede crear ninguna base de datos: con ella siempre recibes los pasos.

### Un espacio tuyo

Desde la versión 0.25.0, di «hazme un espacio para mis cursos» para tener una página de Notion que muestra una parte de tu trabajo con las bases de datos que ya tienes, como los proyectos y las tareas de un área.

- **Primero una propuesta, y no se escribe nada:** el nombre de la página y su sección en el menú, cada lista con lo que muestra, algún paso a mano y cómo deshacerlo. Cuando dices que sí, tu agente crea esa página, la vuelve a leer y te da el enlace.
- **El menú está a la izquierda y tus listas a la derecha.** Puede que Notion no deje que el agente las ponga al lado. Entonces las listas quedan debajo del menú, y te dice cómo arrastrarlas. Si conservaste el menú anterior, un bloque de enlaces, la página recibe ahí un enlace en lugar de tener su propio menú.
- **No crea ninguna base de datos ni ninguna propiedad.** Cuando lo que pides necesita una, lo dice y se detiene.
- **Necesita [la conexión alojada de Notion](#tu-agente-no-puede-conectar-con-notion-notion-unreachable),** en la que entras con tu cuenta de Notion. Con la local, que usa un token, no escribe nada y te da los pasos para crear la página a mano.

La página es tuya: cámbiala en Notion como quieras. «Revisa mi espacio de Notion» no la señala como un fallo, y una actualización la deja ahí. Di «deshaz el espacio Cursos» para mover esa página a la papelera de Notion, y nada más. Si la página cambió después de crearla, o hay dos con ese nombre, tu agente pregunta antes. Si se queda a medias, tu agente te dice qué página es y qué falta: di «termina el espacio Cursos» o «deshaz el espacio Cursos», ese día o más tarde.

### El texto para Claude o ChatGPT

Desde la versión 0.25.0. También puedes usar tu cerebro en Notion desde la aplicación de Claude o de ChatGPT, en un chat normal o en el teléfono. Conectas la aplicación con Notion y pegas un texto en sus instrucciones, una sola vez. No es necesario: tu cerebro funciona igual sin esto.

1. Di «dame el texto para ChatGPT» o «dame el texto para Claude». Tu agente te da el texto, con el enlace a tu propia guía, y los pasos para esa aplicación. La guía es la página **Guía para cualquier IA** de tu Notion: si no la tienes, tu agente te ofrece crearla.
2. En la aplicación, conecta Notion y pega el texto en sus instrucciones. Si ya hay algo escrito, déjalo y pega debajo.
3. Pruébalo en un chat nuevo: «¿qué tengo para hoy en mi cerebro?»

- **Ve tu Notion, no la carpeta de tu cerebro.** Lo que tu cerebro todavía no publicó no está ahí.
- **El texto le pide a la aplicación que te muestre cada cambio y espere a que digas que sí.** No puede obligarla, y la aplicación llega a todo lo que tú puedes ver y cambiar en Notion. Así que lee cada cambio antes de decir que sí.
- **Qué puede hacer, después de tu sí,** está en tu guía: cambiar el estado o la fecha límite de una tarea, o el estado, la prioridad o las fechas de un proyecto; añadir una tarea que le pidas; y añadir una fila a tu bandeja de entrada, entre otras cosas. Una tarea que termina queda en **Por revisar**: solo tú la marcas como completada. Nunca crea tareas a partir de una reunión: eso lo hace tu cerebro.
- **Para guardar algo desde ahí,** di «guarda esto para mi cerebro: …». Va a tu bandeja de entrada, y tu próximo «ponte al día» lo procesa.
- **Sin probar todavía:** nadie ha hecho estos pasos en las dos aplicaciones, así que algún menú puede tener otro nombre.


### La extensión y los paquetes de versiones anteriores

Claude y ChatGPT leen tu Notion con tu guía. Los pasos están en [docs/chatgpt.md](../chatgpt.md) (en inglés).

- **La extensión:** antes de actualizar, di «muestra mis capturas» con la 0.25.0 y decide qué hacer con lo que guardó. Después quítala en Claude Desktop, en Ajustes → Extensiones. Mientras una captura espere en la carpeta `claude-desktop/`, la actualización se detiene y no cambia nada.
- **Los paquetes de contexto:** el cerebro ya no los hace. Un paquete que subiste sigue en la aplicación, como estaba ese día, hasta que lo borres ahí. Los archivos de la carpeta `packs/` de tu cerebro también se quedan: bórralos si no los quieres.

### Una nota que se queda en tu equipo

Desde la versión 0.21.0. Di «deja esta nota en mi equipo» de una nota, como una revisión de sueldos, y tu agente la marca. A partir de ahí se queda fuera de Notion. Tu agente sí la lee cuando preguntas en una sesión. Nadie lo activa por ti, y tu agente nunca lo sugiere.

**Tres límites,** y tu agente te los dice cada vez:
- **Sigue yendo a tu copia de seguridad,** como todas las notas de tu cerebro, y la copia conserva sus versiones anteriores.
- **Una página que ya está en Notion se queda ahí hasta que la borres tú.** El cerebro deja de actualizar la página propia de la nota, y nunca la borra ni la vacía. Un resumen, un Registro de decisiones o un reporte que nombra la nota la conserva hasta la próxima vez que se publique, o hasta que la borres tú ahí si tu cerebro no puede publicar. Tu agente nombra esas páginas y después publica o te pregunta antes, según lo que elegiste en tus ajustes.
- **Otra nota puede seguir nombrando el tema con sus propias palabras.** Si dejas aquí «Cerrar la oficina de Lisboa» y las notas de una reunión dicen «Lisboa cierra en mayo», esas notas de la reunión se siguen compartiendo. Tu agente no puede encontrarlas, ni una tarea hecha a partir de la nota, ni saber qué dice un Documento que escribes en Notion, y te lo dice. Déjalas aquí también, si quieres.

**«Que esto nunca salga de mi equipo»** es otra petición, y tu cerebro no puede prometer eso. Antes de escribir algo o de hacer la copia de seguridad, tu agente te lo dice, nombra las copias que existen, incluidas las páginas de Notion y este mismo chat, y pregunta qué quieres. Tu cerebro no hace ninguna copia de un archivo que está fuera de su carpeta y de la carpeta para tus archivos, siempre que no se lo muestres a tu agente. Un servicio como iCloud u OneDrive sí puede copiar ese archivo.

- **Lo que va con ella:** una reunión y su transcripción, las otras versiones de un documento y sus archivos adjuntos. Las notas que tu agente sacó de ella no van: te lo pregunta una vez.
- **Los resúmenes y la revisión semanal** la dejan fuera. Un reporte que se apoya en ella no sale a Notion, y tu agente te ofrece uno sin ella.
- **Para compartirla otra vez:** «vuelve a compartir esta nota». La próxima vez que se publique, sale como cualquier otra, si tu cerebro puede publicar. Con la conexión alojada de Notion, para eso hace falta [tu token de Notion](#tu-token-de-notion).

### Tu propia versión de una skill

Una skill es el conjunto de instrucciones que sigue tu agente para un trabajo, como Ponte al día. Desde la versión 0.21.0 puedes tener tu propia versión de una, y una actualización nunca la sobrescribe.

- **Prueba antes con una regla.** «A partir de ahora, que las notas de reunión no pasen de una página» es una línea de **Mis reglas**, y después no hay que cuidarla.
- **Hazla tuya:** «cambia cómo funciona Ponte al día». Tu agente crea tu versión, pregunta si también pueden usarla tus ejecuciones programadas, te enseña el cambio y lo guarda.
- **Después de una actualización,** tu agente te dice si cambió la versión del producto. Di «muestra qué cambió en brain-catch-up», y elige lo que quieras llevar a la tuya.
- **Vuelve atrás:** «vuelve al Ponte al día del producto». Tu versión se queda en el historial de tu cerebro, y tu agente te da el comando que la recupera.
- **Una actualización que se detiene** encontró algo tuyo que habría reemplazado: una skill que editaste, o una con un nombre que usa la versión nueva. No se cambió nada. Tu agente te enseña cada una y pregunta: conservar la tuya o tomar la del producto.
- **Una carpeta que enlazaste** siempre recibe la versión del producto. La tuya se queda en tu cerebro.

### Los archivos que Claude Code no abre en tu cerebro

Desde la versión 0.21.0, en una sesión que empieza en tu cerebro, la lectura de archivos de Claude Code rechaza los que suelen guardar tus inicios de sesión, lo pida quien lo pida: tú, un correo o un documento.

- **Qué se rechaza:** todo lo que hay en `~/.ssh` y `~/.aws`, los archivos `~/.netrc`, `~/.npmrc`, `~/.claude/.credentials.json` y `~/.codex/auth.json`, y cualquier archivo que se llame exactamente `.env`, en cualquier lugar de tu equipo. Es igual en macOS y en Windows, donde `~` es tu carpeta de usuario.
- **Dónde está escrito:** en el `.claude/settings.json` de tu cerebro, en `permissions` y `deny`. Un cerebro nuevo ya lo tiene; `brain upgrade` lo añade una vez al tuyo y conserva todo lo demás de ese archivo.
- **Cómo cambiarlo:** para que Claude Code lea un `.env` en tu cerebro, quita de esa lista la línea `"Read(//**/.env)"`, o pídeselo a Claude Code. `brain upgrade` nunca vuelve a poner una línea que quitaste.
- **Lo que no impide:** es una red de seguridad, no un muro. Un script, o una búsqueda en una carpeta entera, puede leer uno de estos archivos sin nombrarlo. No cubre los archivos con otros nombres, como `.env.local`, ni las sesiones que empiezas en otra carpeta.
- **En Codex:** no se rechaza nada. Codex no lee este archivo, y tu cerebro no le pone ese límite.
- **Si activaste el entorno aislado de Claude Code** (su sandbox): sus comandos tampoco pueden leer `~/.ssh`, `~/.aws` y los demás archivos nombrados, así que dentro de él puede fallar un `git push` por SSH o un comando `npm` que necesite tu inicio de sesión. Tampoco pueden escribir en la carpeta `.claude/skills/` de tu cerebro, así que ejecuta `brain upgrade` y `brain skills own` en una terminal tuya.

### Un guardado que se detuvo

Cada vez que tu cerebro guarda (Git lo llama commit), revisa si en lo nuevo hay claves o tokens, los códigos que abren tus cuentas. El mensaje dice cuál de estas dos cosas pasó:

- **«hay 1 clave o token en lo que vas a guardar».** Quita la clave del archivo que nombra y guarda otra vez. Si no es una clave, dile a tu agente por qué, y permite ese texto y ningún otro.
- **«La revisión de secretos del cerebro no se pudo ejecutar».** No se comprobó nada, así que no se guardó nada. Haz lo que dice el mensaje: normalmente, actualizar Sentina PCS, o guardar desde una terminal en la que funcione `brain --version`. Si no puedes esperar, di «deja pasar solo este commit» a tu agente, o ejecuta esto en la carpeta de tu cerebro y guarda otra vez:

  ```sh
  git config brain.secretScan pass-once
  ```

  Vale para un solo guardado y queda registrado en tu equipo. Nunca deja pasar una clave que la revisión encontró.

### Un cambio sin tu aprobación

Cuando una nota que habías revisado cambia por otro camino que no es el cerebro, por ejemplo porque editaste el archivo a mano, la revisión semanal la nombra una vez: «**Cambiado sin tu aprobación:** Usar Supabase para la autenticación (texto)». Nombra la nota y la parte, nunca el texto. Si fuiste tú, di «ese cambio es mío». Si no, pide a tu agente que te enseñe el cambio. Nada se deshace ni se bloquea por sí solo.

### Una página o una nota que se borró

Desde la versión 0.22.0. Cuando borras en Notion una página cuya nota sigue en tu cerebro, o una nota desaparece de tu cerebro mientras su página sigue en Notion, un Ponte al día de esa semana te lo pregunta una vez, con tus otras preguntas:

> La página del proyecto «Relanzamiento del sitio» ya no está en Notion, o el cerebro ya no puede llegar a ella (en la papelera, borrada, movida o sin compartir con el cerebro). Su nota sigue en el cerebro.
> a) archivar también la nota · b) publicarla otra vez: una página nueva · c) dejar la nota como está

No se borra nada, ni se crea nada otra vez, sin tu respuesta. Si eliges dejarla, no se vuelve a preguntar nunca. Una ejecución programada solo lo dice, para tu próxima sesión.

### Un resumen que no se pudo escribir

Desde la versión 0.22.0. La página de un área o de un proyecto en Notion tiene un desplegable en el que el cerebro escribe su resumen. Cuando no puede escribir ahí, dice por qué y no lo intenta otra vez en cada Ponte al día: solo cuando cambia el resumen, o cuando lo pides. `brain status` y tu agente nombran las páginas y el arreglo: «No se escribió el resumen del cerebro en 1 página de Notion (Relanzamiento del sitio): …». Lo más frecuente es que la página no tenga ningún desplegable con el nombre «Resumen del área» o «Resumen del proyecto»: ponle ese nombre a uno, y después di «escribe el resumen otra vez».

### Cuando el cerebro no sabe si un cambio llegó a Notion

Desde la versión 0.22.0. Un cambio en Notion se puede enviar y su respuesta se puede perder, por ejemplo cuando se corta la conexión. El cerebro no lo envía otra vez a ciegas.

- **Las propiedades de una página, con [tu token de Notion](#tu-token-de-notion):** el cerebro anota cada cambio antes de enviarlo. Cuando se perdió la respuesta, la próxima sincronización o el próximo Ponte al día lee antes la página. Lo que llegó se registra y no se envía dos veces; lo que no llegó se envía otra vez la próxima vez que se publica. Una propiedad que cambiaste en Notion desde entonces se conserva y se nombra, nunca se sobrescribe, y el próximo Ponte al día la lee como un cambio tuyo. Una página que borraste no se crea otra vez.
- **Las tareas que encuentra un Ponte al día,** con el token o sin él: cada una se guarda en tu equipo hasta que está en Notion. Con el token, el propio cerebro las crea en tu base de datos Tareas; sin él, lo hace tu agente, y le dice al cerebro cómo terminó cada una. Cuando se perdió la respuesta, el cerebro busca la fila en Tareas por su enlace a la nota, nunca solo por su título. Cuando no puede saberlo, por ejemplo porque le cambiaste el nombre a la tarea, tu próxima sesión pregunta: «¿Es “¿Lugar reservado?” la tarea que creé a partir de la reunión de Acme?». No se crea nada para ella hasta que respondas. Una ejecución programada solo la nombra.
- **«Está completa cuando» y las Notas de una tarea** los escribe tu agente, en una sesión. Una ejecución programada crea la tarea y los deja para tu próxima sesión, que los escribe una sola vez.
- **Una tarea cuya nota nunca llegó,** porque una ejecución se detuvo antes de guardarla: pasado un día, `brain status` dice «1 tarea que el cerebro guardó para Notion espera una nota que nunca se guardó». Nunca se descarta sola, porque contiene lo que dijiste. En una sesión, di «descártalo» para soltarla.

### Los avisos y «ya lo sé»

Tu agente empieza una sesión con lo que te necesita, tres líneas como mucho. «Muestra los avisos de mi cerebro» los enumera todos. Di «ya lo sé» de uno, y se queda callado hasta que cambia aquello que nombra. Una copia de seguridad que falló, una ejecución que faltó y un inicio de sesión que dejó de funcionar no se pueden callar así.

### Reportar un problema

Cuando falla el propio Sentina PCS, di «reporta este problema». Tu agente te muestra un reporte corto con versiones, ajustes, recuentos y códigos de error, sin nombres y sin nada de tus notas. Se envía solo cuando dices que sí, como un issue público con tu nombre de GitHub. Si todavía queda algo privado en él, no hay nada que enviar: tu agente dice qué líneas son y se detiene.

## Tu copia de seguridad y «arregla mi copia de seguridad»

Tu copia de seguridad es la copia privada de tu cerebro en GitHub que crea la configuración, si no seguiste sin ella. Ninguna otra copia cuenta como copia de seguridad. Después de una ejecución, el cerebro la pone al día por su cuenta (o te lo recuerda, con «Copia de seguridad al final de cada ejecución: recuérdamelo»). Lo que lees la llama **la copia de seguridad**. Las palabras propias de Git (`origin`, push, rama) aparecen solo cuando pides los detalles, por ejemplo con «¿qué pasó exactamente?».

Cuando falla una copia de seguridad, la última línea del reporte lo dice, con el motivo:

```text
Sin copia de seguridad: <motivo>. Di «arregla mi copia de seguridad».
```

| El motivo | Qué pasó |
|---|---|
| `no hay ninguna copia de seguridad configurada` | el cerebro todavía no tiene copia de seguridad |
| `el cerebro no está en su rama de trabajo` | el trabajo del cerebro está en una copia aparte, no en la que se guarda en la copia de seguridad |
| `tu copia de seguridad tiene cambios que no están en tu equipo` | la copia de seguridad se cambió desde otro equipo o en la web de GitHub |
| `hay que iniciar sesión en GitHub` | `gh` o Git necesita que inicies sesión otra vez |
| `no se puede conectar con GitHub; revisa tu conexión` | no hay red, o GitHub no respondió |
| `tu cerebro está solo en este equipo, como elegiste` | seguiste sin copia privada; di «haz mi copia privada» para tener una |
| `ahora mismo cualquiera puede abrir tu copia en GitHub` | tu copia es pública, así que no se le envía nada |
| `solo cuenta una copia privada en GitHub, y no puedo saber si la tuya lo es` | tu copia está en otro sitio, como una carpeta u otro servicio |
| `la última vez que comprobé tu copia, no funcionaba` | falló la última comprobación de tu copia |
| `todavía no ha llegado nada a tu copia en GitHub` | la copia existe, y está vacía |
| `no pude leer el historial de tu cerebro, así que no puedo saberlo` | Git no pudo leer la carpeta de tu cerebro |
| `el permiso fue rechazado; lo que guardé sigue en este equipo` | no se dio permiso para enviarlo |
| `no se pudo enviar la copia` | cualquier otra cosa |

`brain status`, y tu agente cuando empieza una sesión, también dicen cuándo tu trabajo no ha llegado a la copia de seguridad:

| La línea | Qué significa | Di |
|---|---|---|
| `Sin copia de seguridad: <motivo>.` | falló la última copia de seguridad, o tu copia no cuenta como tal | «arregla mi copia de seguridad» |
| `No se sabe si tu cerebro tiene copia de seguridad: no se pudo leer su historial.` | Git no pudo leer la carpeta de tu cerebro | «arregla mi copia de seguridad» |
| `Tu cerebro no tiene copia de seguridad en tu equipo` | todavía no hay ninguna copia privada. No sale si elegiste seguir sin ella | «haz mi copia privada», o «ya lo sé» |
| `3 cambios aún sin copia de seguridad` | están guardados en este equipo, y no en la copia de seguridad | «arregla mi copia de seguridad», o «ya lo sé» |
| `2 notas cambiadas sin guardar aún en el historial de tu cerebro, así que ninguna copia de seguridad las tiene` | editaste notas y nada las guardó | «guarda mis cambios», o «ya lo sé» |

Se basan en lo último que vio este equipo: `brain status` no se conecta con GitHub.

Con «Copia de seguridad al final de cada ejecución: recuérdamelo», la última línea es en su lugar `<n> cambios todavía sin copia de seguridad (Copia de seguridad al final de cada ejecución: recuérdamelo).` Un Ponte al día programado que encuentra el cerebro fuera de su rama de trabajo no ejecuta nada y escribe, en el registro del programador de tareas: `Not run: off-working-branch. El cerebro no está en su rama de trabajo; di «arregla mi copia de seguridad» en una sesión del cerebro.`

**Di «arregla mi copia de seguridad»** a tu agente en la carpeta de tu cerebro. También te lo ofrece él cuando `brain status` avisa de que el cerebro está fuera de su rama de trabajo, o después de una copia de seguridad que falló. Comprueba esto en orden, arregla cada cosa cuando dices que sí, y se detiene en la primera que solo puedes arreglar tú, con el único paso que te toca:

1. **Tienes la sesión iniciada en GitHub.** Si no, tu agente te da una página que abrir y un código que escribir ahí, como en la configuración. Después sigue.
2. **La copia de seguridad está configurada.** Si elegiste seguir sin ella, te pregunta antes si la quieres ahora. Si no está configurada, crea una, privada, con el nombre de la carpeta de tu cerebro. Si el nombre ya está en uso, te ofrece otro.
3. **La copia de seguridad es privada.** Si no, la hace privada. Si no es una copia privada en GitHub que pueda comprobar, no cuenta como copia de seguridad: tu agente te ofrece hacer una ahí, y la copia que tienes se queda donde está.
4. **El cerebro está en su rama de trabajo.** Si tu trabajo está en una copia aparte, lo trae a la copia principal de tu cerebro, después de un solo sí a un mensaje que dice qué va a pasar, por ejemplo «Voy a traer tu trabajo de add-notes, 2 cambios, a la copia principal de tu cerebro, y después quito add-notes.» Los cambios sin guardar lo detienen antes: nombra los archivos y pregunta si los conservas; nunca los descarta. Si dos cambios tocan las mismas líneas, no cambia nada, nombra los archivos y pregunta con cuál te quedas.
5. **La copia de seguridad.** La hace. Si tu copia de seguridad tiene cambios que no están en tu equipo, lo dice y no mezcla nada: «Tu copia de seguridad tiene cambios que no están en tu equipo, hechos en otro equipo o en la web de GitHub. No los he mezclado: no se ha perdido nada en ninguno de los dos lados.»

Termina con una línea: `Copia de seguridad arreglada: <n> cambios guardados en ella.` o `Copia de seguridad revisada: no hay nada que arreglar.` Nada se hace mediante un pull request ni en la web de GitHub.

## Sacar algo de tu cerebro

Hay cinco cosas que se parecen y hacen trabajos distintos. Di cuál quieres:

| Quieres | Di | Qué se queda |
|---|---|---|
| Que no se lea nada más de una aplicación | «deja de traer Slack» (o Gmail, Drive, Teams, mi calendario); «quita del cerebro mi base de datos Lista de lecturas» | lo que ya entró |
| Dejar fuera algo que dijo una reunión o una captura | márcalo como **Solo la reunión** y después vuelve a poner la reunión o la captura en Listo, o díselo a tu agente | el resto de la reunión, y la página en Notion |
| Sacar para siempre un correo, un archivo, un mensaje, un evento o una fila que ya entró | «saca de mi cerebro el correo del presupuesto de Acme»; «saca de mi cerebro todo lo de Slack» | su archivo en la carpeta de tu cerebro y en su historial de Git, y el original en la aplicación |
| Que una nota no salga a Notion | «deja esta nota en mi equipo» ([Una nota que se queda en tu equipo](#una-nota-que-se-queda-en-tu-equipo)) | la nota, para tus sesiones |
| Quitar una copia que subiste antes | Bórrala en la aplicación que la tiene | El cerebro no controla las otras copias |

### Retirar algo de todos los sitios a los que llegó

En este orden, en una sesión en tu cerebro:

1. **Detén lo que lo lee.** Desactiva la aplicación de la que vino (arriba). Eso queda en tu cerebro, así que lo respetan todos los equipos que lo tienen.
2. **Déjalo fuera.** En una reunión o una captura, marca como **Solo la reunión** lo que quieres sacar y vuelve a ponerla en Listo. Desde el próximo Ponte al día, las respuestas y los resúmenes lo dejan fuera. **Con un correo, un archivo, un mensaje, un evento o una fila** que ya entró, di «saca de mi cerebro el correo del presupuesto de Acme»: tu agente lo nombra y pregunta una vez, porque no se puede deshacer, y no vuelve la próxima vez que traes cosas. Desactivar la aplicación no lo saca.
3. **Decide sobre lo que se apoya en ello.** Tu agente te pregunta, en el momento si es un correo o un archivo y en el próximo Ponte al día si es una reunión, en una sola pregunta, por cada nota que se apoya en ello: quitar las líneas, conservar la nota o volver a poner un párrafo. Una nota que aceptaste no cambia antes de que digas que sí, y si rechazas la pregunta no cambia nada. Las tareas que salieron de ello se enumeran para que las cierres tú en Notion: el cerebro nunca cancela ninguna.
4. **Actualiza los reportes.** Un reporte escrito antes se retiene hasta que se escribe otra vez: di «actualiza el reporte del lanzamiento de Acme». El nuevo lo deja fuera.
5. **Quita las copias que subiste antes.** Bórralas en la aplicación que las tiene.
6. **Ten en cuenta lo que conserva Git.** Todas las versiones anteriores se quedan en el historial de tu cerebro y en tu copia de seguridad. El cerebro nunca reescribe ese historial: dejar algo fuera cambia lo que el cerebro usa, no lo que guardó antes.

**Si alguien te lo reenvía,** en un resumen o en una copia, tu agente no vuelve a tomar lo que el resumen repite, y te lo dice ([Mensajes que reenvías a un canal de Slack](#mensajes-que-reenvías-a-un-canal-de-slack)). Lo que añade quien lo envía es nuevo y entra como siempre.

## Tu cerebro en otro equipo

Para esto hace falta tu copia privada en GitHub: si tu cerebro está en un solo equipo, di antes ahí «haz mi copia privada». Tu copia de seguridad lleva tus notas, tus ajustes, tus reglas y las horas de tu horario. Algunas cosas se quedan en el equipo que las hizo:

| Viene con la copia de seguridad | Se queda en el equipo anterior |
|---|---|
| Las notas, las fuentes, los reportes, los paquetes, `brain.json`, `AGENTS.md`, lo que tienes activado, las horas de tu horario | Los registros de ejecuciones del cerebro, en `_runs/`: lo que hicieron las últimas ejecuciones, los cambios en Notion que aún no confirmó, las tareas que guarda hasta que están en Notion y lo que costó cada revisión semanal programada |
| | El propio horario, su inicio de sesión guardado y tu token de Notion, en el almacén de contraseñas de ese equipo |
| | Las conexiones de tu agente con Notion y con tus aplicaciones, tu sesión de GitHub, el nombre con el que se guardan tus cambios, y la carpeta para tus archivos con lo que tiene |

**Antes de dejar el equipo anterior,** si todavía funciona:
1. Di «ponte al día» y deja que publique, para que todos los cambios en Notion se envíen y se confirmen (con la conexión alojada de Notion, para eso hace falta [tu token de Notion](#tu-token-de-notion)). Cuando su reporte dice que no se pudo confirmar en Notion un cambio o una tarea, di otra vez «ponte al día» más tarde, hasta que diga que no queda ninguno.
2. Ejecuta `brain schedule remove --here` en la carpeta del cerebro, para que el horario se ejecute en un solo equipo.

**En el equipo nuevo:**
1. **Crea una carpeta vacía llamada `Brain`** en tu carpeta personal y ábrela en tu aplicación, como en los pasos 1 y 2 de [Empieza aquí](#empieza-aquí).
2. **Copia el texto de abajo, entero, pégalo en el chat y envíalo.** No es el texto de Empieza aquí: este trae el cerebro que ya tienes en lugar de crear uno nuevo. Di que sí cuando la aplicación te pregunte.
   - **Inicia sesión en GitHub** cuando tu agente te da una página y un código. Es la cuenta que tiene tu copia privada.
   - **Di cuál es tu cerebro** cuando tu agente enumera tus copias privadas.
   - Al final ves «Tu cerebro está listo en este equipo.» Abre un chat nuevo en la misma carpeta.
3. Conecta otra vez tu agente con Notion y con tus aplicaciones, como en la configuración. Si usabas [tu token de Notion](#tu-token-de-notion), di también aquí «configura mi token de Notion». Crea la carpeta para tus archivos que nombran tus reglas, si usas una.
4. **Deja el horario desactivado por ahora.** Una copia de tu cerebro nunca ejecuta el horario hasta que lo instalas en ese equipo, aunque las horas hayan venido con ella.
5. **Ponte al día una vez en una sesión.** Antes de crear una página en Notion, el cerebro busca una con el Brain ID de la nota y la enlaza. Así, una página que creó el equipo anterior, incluso una cuya respuesta se perdió, nunca se crea dos veces. Deja pasar antes 10 minutos desde la última ejecución del equipo anterior: Notion puede tardar unos minutos en encontrar una página nueva.
6. **Después prográmalo aquí:** `brain schedule install` pone las mismas horas en este equipo ([los ajustes](#los-ajustes), punto 12). Configura otra vez el inicio de sesión del horario con **Que no se cierre la sesión**.

**Si sigues usando los dos equipos** (desde la versión 0.26.0), tu cerebro pregunta a tu copia privada si hay cambios más nuevos al empezar una sesión contigo, en un Ponte al día y en una ejecución programada. Los toma solo cuando en este equipo no hay nada pendiente de guardar ni de copiar, y nunca mezcla dos versiones. Si no, dice «Tu copia de seguridad tiene cambios más nuevos de otro equipo. No los he traído.», y «arregla mi copia de seguridad» muestra lo que está pendiente aquí. En Codex, puede que la aplicación no permita la pregunta a GitHub: entonces tu agente dice que no pudo preguntar.

**El texto para pegar en el equipo nuevo:**

```text
Trae mi cerebro desde GitHub a este equipo, a la carpeta que tengo abierta. Haz solo lo que dice este mensaje y no cambies nada más.

Primero dime: «Puede que tu app te pida permiso para esto. Di que sí, para que yo pueda descargar la instalación y ejecutarla, y también al inicio de sesión en GitHub que quizá siga.»

Después haz tú estos dos pasos. Te permito los dos:

1. Descarga el script de instalación para este equipo, con curl (curl.exe en Windows), con --fail y --location, para que un archivo que no existe sea un error y nunca se guarde. Guárdalo tal como está, con su propio nombre, en la carpeta temporal del equipo y no en la carpeta que tengo abierta.
   Para un Mac: https://github.com/superuser-pal/sentina-pcs/releases/latest/download/install-macos.sh
   Para Windows: https://github.com/superuser-pal/sentina-pcs/releases/latest/download/install-windows.ps1
2. Ejecuta hasta el final el archivo que guardaste, solo si la descarga terminó sin errores y la primera línea del archivo contiene #!/bin/bash (Mac) o param( (Windows). Es normal que antes o después haya marcas que no se leen.
   En un Mac: ejecútalo con /bin/bash y dale --brain seguido de la ruta completa de esta carpeta, --from github y --language es.
   En Windows: ejecútalo con Windows PowerShell (powershell, no pwsh), con -NoProfile y con -ExecutionPolicy Bypass solo para esta vez, y dale -Brain seguido de la ruta completa de esta carpeta, -From github y -Language es.

Si la descarga terminó con un error, o la primera línea no contiene eso, como en una página web, dime que la descarga falló y no ejecutes nada.

El script necesita internet y escribe fuera de esta carpeta, así que, si trabajas en un entorno aislado (sandbox), pide desde el principio permiso para hacer los dos pasos fuera de él, solo por esta vez. Pone sus herramientas en una carpeta propia, añade una línea para que mis próximos chats las encuentren y trae la copia privada de mi cerebro a esta carpeta.

Descarga unos 250 MB y tarda unos minutos. Ejecútalo en segundo plano, o dale diez minutos, y dime por dónde va. Cuando termine, muéstrame su mensaje tal como está y sigue sus líneas que empiezan con «For the agent».

Si algo lo detiene, no busques otra forma ni pidas un permiso permanente. Dime la línea que corresponda:
- Se cortó a la mitad: «La instalación se detuvo a la mitad. No se perdió nada: sigo desde ahí.» Después haz otra vez el paso 2.
- Dije que no: «No se instaló nada, y puedes seguir usando todo lo que ya tienes. Cuando quieras, di “instálalo” en este chat, o pega el texto otra vez en uno nuevo, y elige permitirlo.» Después espérame.
- La app lo rechazó por su cuenta: «Tu app detuvo la instalación por su cuenta. No se instaló nada, y puedes seguir usando todo lo que ya tienes. Para intentarlo otra vez, cambia el modo debajo del cuadro de mensaje: en Claude, de Auto a Manual; en ChatGPT, de Approve for me a Ask for approval. Después di “intenta otra vez”.»
- Esta app no puede ejecutarlo de ninguna forma: «No pude instalarlo desde aquí.» Después escríbeme los dos pasos como dos líneas para una terminal, con las rutas completas ya puestas.
- Una ventana ofrece instalar herramientas para desarrolladores: «Ciérrala: no las necesitas.»
```

**Si se detiene,** no se pierde nada. [Si la instalación se detiene](#si-la-instalación-se-detiene) tiene los mensajes de los dos textos, y estos son solo de este:

| Ves | Qué hacer |
|---|---|
| «Las herramientas están listas. La copia privada de tu cerebro está en GitHub, así que inicia sesión ahí ahora» | Abre la página, escribe el código y permítelo. Tu agente sigue por su cuenta |
| «¿Cuál de estos es tu cerebro?» | Di su nombre. Tu agente nunca lo adivina |
| «No se pudo traer» tu cerebro desde GitHub | Comprueba su nombre, y que iniciaste sesión con la cuenta que lo tiene. Después di «intenta otra vez» |
| «no es un cerebro, así que no se puso nada en esta carpeta» | Elegiste otra de tus copias privadas. Di cuál es tu cerebro |
| «Tu cerebro está en este equipo, pero todavía no está listo» | La versión nueva del programa necesita antes una respuesta tuya. Tu agente te pregunta y sigue |

**¿Ya copiaste tu cerebro a mano a este equipo?** Abre esa carpeta en tu aplicación y pega el mismo texto. Conserva el cerebro que está ahí y lo prepara.

**En Linux** el texto no funciona. En una terminal, instala como [antes de la 0.25.0](#si-lo-instalaste-con-npm), ejecuta `gh auth login`, trae tu cerebro con `gh repo clone <tu nombre de GitHub>/<el nombre de tu cerebro> ~/Brain` y ejecuta `brain upgrade --brain .` en esa carpeta.

**Si el equipo anterior ya no existe,** lo que no había confirmado no se puede comprobar desde aquí. Una tarea que guardó para Notion y no llegó a crear está solo en ese equipo: mira en Notion las tareas de tus últimas reuniones, y pide a tu agente las que falten. «¿Qué cambió la última ejecución?» muestra solo las ejecuciones de este equipo.

**Volver a una versión anterior** en el equipo nuevo funciona igual que en el anterior: [Volver a una versión anterior](#volver-a-una-versión-anterior), y antes [Ajustes que quitar antes de volver](#ajustes-que-quitar-antes-de-volver), con su paso del token en cada equipo que guardó tu token de Notion.

## Tu plan de Notion

Sirve cualquier plan de Notion, también el gratuito. Sentina PCS no usa Notion AI, así que nada de aquí necesita un plan de pago ([0194](../../decisions/0194-what-leaves-in-0-26-0.md) §1, en inglés). «Hoy», «prepara mi reunión» y «escribe las notas» funcionan en la IA que ya usas.

### El límite del plan gratuito

Sirve cualquier plan de Notion, pero un espacio de trabajo Free solo puede crear [una cantidad fija de bloques en toda su vida](https://developers.notion.com/reference/workspace-block-limits) (leído el 2026-12-27). Un bloque es una pieza de contenido: un párrafo, una fila de una tabla, una imagen.

| Tu espacio de trabajo Free | Bloques que puede crear |
|---|---|
| Una persona, creado desde el 23 de noviembre de 2026, o [pasado desde un plan de pago](https://www.notion.com/help/plan-downgrade) | 5,000 |
| Una persona, creado antes de esa fecha y siempre en Free | Sin límite |
| Dos miembros o más (los invitados no cuentan) | 1,000 |

- **Lo que publica tu cerebro cuenta,** igual que [todo el contenido que se añade mediante una herramienta conectada](https://www.notion.com/help/understanding-block-usage). Borrar bloques no devuelve ninguno.
- **Al llegar al límite** te quedan tres días más. Después, Notion no añade bloques nuevos, así que tu cerebro no puede publicar ahí páginas nuevas; lo que ya está lo puedes seguir leyendo y editando. Tus notas se quedan en la carpeta de tu cerebro. Los planes de pago de Notion no tienen límite de bloques.
- **Para ver cuántos usaste:** Settings → Upgrade plan, en Notion (los ajustes, y mejorar el plan).
- **No se sabe:** si cuenta la plantilla que duplicas, cosa que las páginas de Notion no dicen, ni cuánto duran 5,000 bloques con un cerebro, que no se ha medido.

### Las reuniones, las notas y las frases de cada día

**Las reuniones.** Una fila de Reuniones guarda una transcripción, las notas en el formato, o las dos, de cualquier herramienta: las notas del propio Notion, la integración con Notion de tu herramienta de notas, una automatización, una transcripción que pegas debajo de un título **Transcripción**, o un archivo con la transcripción en `meetings/`, dentro de la carpeta para tus archivos. [Traer reuniones de otra herramienta](../meetings-from-other-tools.md) (en inglés) muestra cada forma, y qué desactivar en la otra herramienta.

**Las notas.** De una reunión con transcripción y sin notas, tu agente las escribe en la página, en el formato: di «escribe las notas». Se ofrece en una sesión y las escribe en un Ponte al día programado, comprueba antes cada cita con la transcripción y no cambia nada más de la página. También puedes ejecutar el mismo prompt en otra herramienta y pegar el resultado ([En otra herramienta](../../notion/pasting-the-minutes-prompt.md#in-another-tool), en inglés). En los dos casos lees las notas, marcas como **Solo la reunión** lo que se queda fuera y pones la reunión en Listo. Un resumen que no está en el formato entra entero, sin poder elegir.

**Las frases de cada día.** Di «Hoy», «prepara mi reunión de las 3» o «escribe las notas» en Claude Code o Codex. «Refina esa captura», «redacta este documento» y «actualiza este reporte» también funcionan. Tu agente enseña un cambio antes de escribirlo. En una aplicación de Claude o de ChatGPT conectada a tu Notion, las tres primeras son páginas de tu base de datos Skills: [Claude o ChatGPT con tu cerebro en Notion](../chatgpt.md) (en inglés) dice qué escribir.

**Solo el cerebro crea las tareas de una reunión.** Las crea una vez, cuando procesa una reunión que pusiste en Listo. Si una herramienta de notas (Granola, Fireflies u otra) o una automatización exporta tareas a Notion, desactiva su exportación a la base de datos Tareas de tu cerebro, o cada una de esas tareas llegaría dos veces ([Traer reuniones de otra herramienta](../meetings-from-other-tools.md#turn-off-the-tools-own-tasks), en inglés). Tampoco pidas a otra IA que cree tareas a partir de una reunión. Una tarea que creas tú sigue siendo tuya.


**Las preguntas sobre cómo hacer algo** son para tu agente.

### Si creaste un Notion Brain Assistant

Hasta la 0.25.0 podías crear un agente propio en Notion, con botones que lo llamaban. Es tuyo, y nada lo borra por ti. La [migración 0036](../../notion/migrations/0036-to-review-who-does-it-and-a-few-fields-first.md) (en inglés), parte E, dice cómo borrarlo y qué mirar antes. Si te lo quedas, sigue con el texto que le diste, que Sentina PCS ya no actualiza.

## Las fábricas y la página de cada dominio

Dos partes de tu espacio de Notion, desde la versión 0.18.0 (decisión [0113](../../decisions/0113-factories-and-domain-homes-in-0-18-0-the-fourteen-features-in-0-19-0-espanol-in-0-20-0.md), en inglés). Cómo usarlas cada día está en las guías con las que responde tu agente: pregunta «¿cómo funcionan las fábricas?» o «¿qué hay en la página de un dominio?».

### Fábricas

Una **fábrica** es una carpeta de trabajo donde los agentes construyen: un repo que enlazaste o cualquier otra carpeta que conectaste. Cada una tiene una fila en Notion.

- **Actívalas** al enlazar o conectar. En la carpeta de tu cerebro, di «enlaza el repo de ~/code/acme-api». En cualquier otra carpeta, di «conecta este trabajo con Notion» en una sesión ahí. La primera vez, el mensaje dice que activa Fábricas. Di «activa las fábricas» para añadir los repos que enlazaste antes. Nada se conecta por sí solo.
- **Qué respondes.** Al enlazar ves el archivo que escribiría, `brain-kit.json`, y un solo mensaje con dos partes: enlazarlo y conectarlo como fábrica. Responde «todo», «1» o «no». Para cualquier otra carpeta hay una sola pregunta, sí o no.
- **Qué se escribe en tu carpeta,** cuando dices que sí: `brain-kit.json` en un repo enlazado; y cuando conectas su trabajo, `.brain-workflow.json`, `.brain`, las skills del cerebro y un bloque en `AGENTS.md`, que le dice a una sesión en esa carpeta que empiece por tus tareas. El commit lo haces tú. `brain upgrade` actualiza el bloque y las skills, y deja como está todo lo demás que escribiste.
- **Lo que quieres que se haga** es una tarea en Notion con esa fábrica. Ejemplo: una tarea *Acelerar el inicio de sesión* con la fábrica *acme-api*. La próxima sesión en la carpeta la enumera, acuerda contigo cómo hacerla y la construye. El plan detallado de la carpeta se queda en la carpeta: ninguno de sus puntos se convierte en una tarea en Notion.
- **Un repo nuevo donde construyen los agentes** puede empezar con la base para fábricas. Cuando pides a tu agente un repo nuevo, ofrece esta base si es un repo en el que van a construir agentes, y antes enseña el kit y los archivos. Es `brain repo new --starter factory`; sin `--starter`, un repo nuevo recibe la base sencilla, como antes. Escribe, una sola vez, los archivos de la base sencilla (`README.md`, `CLAUDE.md`, `decisions/`, `docs/` y `.gitignore`), el kit `brain-kit.json` y tres archivos propios. Nunca cambia un repo que ya existe. Estos archivos están en inglés.
  - `TASKS.md`, con una sección por tarea, cuyo título es como ``### FT-1 · Deliver the first change · `todo` ``: un identificador que no cambia, un título y el estado. Los estados son `todo`, `in progress`, `review`, `done` y `dropped`. Cada sección tiene una línea `**Output:**` (lo que produce la tarea), una línea `**Acceptance:**` (cómo comprobarlo) y, mientras la tarea está abierta, una línea `**Stopped:**` (dónde se quedó el trabajo y el próximo paso).
  - `.github/pull_request_template.md`, cuyas casillas de aceptación se marcan con una prueba: el nombre de un test, o un comando y lo que respondió.
  - `AGENTS.md`, que dice cómo una sesión toma una de las tareas abiertas de la fábrica y la cierra cuando cada criterio tiene su prueba.

  Con su trabajo conectado a Notion, tus tareas en Notion dicen lo que quieres, y `TASKS.md` guarda el plan detallado. Con sus tareas en el repo, `TASKS.md` las guarda todas, y de ahí sale también el recuento de tareas del repo. En los dos casos, la vista general y lo que recuerda un agente (`brain recall --pack`, y lo que recuerda al empezar con el ajuste 9 activado) leen `TASKS.md`. Lo que recuerda incluye la línea Stopped de cada tarea en curso o en revisión, incluso antes de que hagas el commit.
- **Un repo que ya existe** se enlaza como antes. Para usar ahí el mismo formato de tareas, copia las secciones en su `TASKS.md` y pon en su kit este origen de las tareas:

  ```json
  "tasks": {
    "mode": "tracked-in-repo",
    "source": { "kind": "markdown", "path": "TASKS.md", "format": "pattern", "pattern": "^### (?<id>[A-Z]+-\\d+) · (?<title>.+) · `(?<status>[^`]+)`$" },
    "status_map": { "todo": "todo", "in progress": "in_progress", "review": "review", "done": "done", "dropped": "dropped" }
  }
  ```

  `brain repo kit check --path <repo>` muestra cualquier problema del kit. Haz commit de los dos archivos: la vista general y el recuento de tareas leen el último commit del repo.
- **La vista general** abre la página de la fábrica: el plan, lo que se está construyendo, lo que viene ahora y lo que se hizo hace poco. Está tan al día como la última sesión o el último Ponte al día, y su primera línea dice cuál fue y cuándo. Un Ponte al día programado la escribe solo si se publica automáticamente (`auto`, ajuste 7). Lo que escribes ahí se queda: el cerebro cambia solo sus propias líneas.
- **Necesita** el módulo Tareas para conectar el trabajo. Funciona igual en un Mac y en Windows, con Claude Code y con Codex. En Codex, puede que tengas que aprobar un guardado en el cerebro, que está fuera de la carpeta en la que trabaja.
- **Para dejar de usarlas:** «desenlaza acme-api» archiva su fila, y «desactiva las fábricas» no borra nada.

### La página de cada dominio

Con el módulo **Dominios** activado, la página de cada dominio en Notion es la página de inicio de ese dominio: lo que te necesita, sus áreas, tareas, proyectos, objetivos, fábricas, reuniones y documentos, cada parte cuando su módulo está activado. Di «activa los dominios», o deja que la configuración lo decida según cómo describes tu trabajo.

- **Inicio** empieza entonces con una tarjeta por dominio. Las tareas de hoy, las reuniones de hoy y la bandeja de entrada se quedan en Inicio, con todos los dominios juntos.
- **Una cosa a mano en un duplicado de la plantilla:** Inicio tiene las pestañas de los dos casos. Con Dominios activado, borra las pestañas **Áreas** y **Proyectos**. Con Dominios desactivado, no hagas caso de **Dominios** o bórrala.
- **Lo que hay en la página de un dominio** es lo que tiene un área de ese dominio. Ejemplo: una tarea del área *Clientes*, en el dominio *Estudio*, está en la página de Estudio. El cerebro rellena el área vacía de una tarea sin terminar a partir de su proyecto o, si no tiene proyecto, de su fábrica, cuando crea la tarea y en cada Ponte al día que publica. Nunca cambia un área que pusiste tú, y no pregunta: el reporte las cuenta («Áreas puestas en tareas: 2»).

### El menú

El menú que hay a la izquierda de cada página es una pequeña base de datos, **Espacios**, desde la versión 0.25.0. Cada fila es uno de tus espacios: la página misma.

- **Cámbialo pidiéndolo,** en la carpeta de tu cerebro: «pon Proyectos primero en el menú», «oculta Plan del menú». Para esto, tu agente necesita la conexión de Notion en la que entras con tu cuenta de Notion. Sin ella, te da el paso que hay que hacer en Notion.
- **O cámbialo en Notion.** Abre **Espacios**, desde Sistema, en tu página principal. **Orden** da a una página su lugar, primero el número más bajo, y **Oculto** la quita del menú. **+ Página nueva**, debajo de un encabezado del menú, crea una página que también tiene el menú, la última de esa sección.
- **Oculta, no borres.** Si borras una fila, o la base de datos, borras el espacio con sus vistas. Tu agente nunca borra ninguno, salvo un espacio que creó para ti, cuando le pides deshacerlo. Si pasa, restaura la página desde la papelera de Notion.
- **Qué lee el cerebro:** nada de Espacios. Una página que añades ahí se queda en Notion.
- **En el teléfono** el menú sale primero, y el contenido de la página queda debajo, como se vio el 2026-12-28 en un espacio de trabajo: desplázate hacia abajo.
- **En un espacio que ya tienes,** el menú de enlaces se queda hasta que quieras este. Es la parte C de la actualización de Notion 0035, y tu agente pregunta una vez cuando la aplica. Primero mueve un solo espacio, para que puedas mirarlo. Si dices que no, no cambia nada.
- **A mano, una vez, después de esa parte:** abre Espacios → la flecha al lado de **Nuevo** → ••• al lado de **Espacio nuevo** → **Set as default** (usar como predeterminada, según el idioma de tu Notion). En un duplicado de la plantilla ya está hecho, si su bloque destacado Sistema dice `Template version: 0035` o una posterior.

### Un espacio anterior a la versión 0.18.0

`brain upgrade` nombra el cambio de Notion de la 0.18.0, la actualización de Notion 0031, y tu agente la aplica cuando se lo pides. Sus partes para la página de cada dominio, Inicio y Fábricas se saltan mientras su módulo está desactivado, y «activa las fábricas» hace más tarde la parte de Fábricas. Algunos pasos los haces tú en Notion; tu agente dice cuáles y qué deberías ver.

## Crear tú el espacio de Notion

La plantilla es el camino rápido. Si prefieres crear el espacio tú, díselo a tu agente cuando te dé el enlace de la plantilla, en el paso 3. Te da el texto de [notion/CHECKLIST.md](../../notion/CHECKLIST.md) (en inglés), un paso cada vez, adaptado a los módulos que elegiste.

## Actualizar más adelante

**¿Tu cerebro está en más de un equipo?** Lee primero [esta parte](#el-mismo-cerebro-en-más-de-un-equipo): hay una línea que ejecutar en cada equipo antes de actualizarlo.

**Di «actualiza mi cerebro».** Tu agente te pregunta una vez, trae la versión más nueva de las herramientas, lo que puede tardar unos minutos, y pone tu cerebro al día con ella. Después dice qué cambió. La frase es la misma lo hayas instalado como lo hayas instalado.

**A mano,** si la aplicación no se lo permite a tu agente: dos líneas, en una terminal tuya (en un Mac, la aplicación Terminal; en Windows, PowerShell). La primera trae la versión más nueva de las herramientas y no toca tu cerebro. La segunda pone al día las reglas y las skills de tu cerebro.

En un Mac:

```sh
/bin/bash "$HOME/Library/Application Support/sentina-pcs/install.sh" --update
brain upgrade --brain ~/Brain
```

En Windows:

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File "$env:LOCALAPPDATA\sentina-pcs\install.ps1" -Update
brain upgrade --brain "$HOME\Brain"
```

con la carpeta de tu cerebro en lugar de la última parte. **¿Instalado con npm?** Entonces la primera línea es `npm install -g sentina-pcs@latest`. Desde una versión anterior a la 0.25.0, pasa primero a la 0.25.0, con las líneas de [El nombre nuevo](#el-nombre-nuevo). La primera línea para tu equipo es la que te da tu agente cuando se la pides.

`brain upgrade` no cambia lo que dicen tus notas, y guarda tu cerebro y lo envía a tu copia privada, si tienes una. También nombra los cambios de Notion que una versión nueva añade a tu espacio, y tu agente los aplica cuando se lo pides.

### El mismo cerebro en más de un equipo

Sáltate esto si tu cerebro está en un solo equipo. Con el mismo cerebro en dos o más, que lo comparten por tu copia privada, actualiza los equipos de uno en uno, en este orden:

1. **En el equipo donde trabajaste por última vez,** di «arregla mi copia de seguridad» a tu agente. Envía lo que tu copia privada todavía no tiene. Sigue solo cuando termine con «Copia de seguridad arreglada» o «no hay nada que arreglar».
2. **En el equipo que actualizas primero,** ejecuta esta línea en la carpeta de tu cerebro, y después actualízalo. Es la misma en la Terminal de un Mac y en PowerShell de Windows:

   ```sh
   git pull --ff-only
   ```

   Trae lo que ya cambiaron tus otros equipos. Si la actualización termina con «Sin copia de seguridad», o con un error sobre `git push`, para antes de seguir con los demás equipos y di «arregla mi copia de seguridad» en este.
3. **En cada uno de los demás,** ejecuta antes la misma línea, y después actualízalo. La línea trae también la actualización del primero, así que este equipo no hace los mismos cambios por segunda vez.

**Si Git muestra un error,** no actualices todavía ese equipo, y enséñale el mensaje a tu agente en la carpeta de tu cerebro, en ese equipo. En tu cerebro no ha cambiado nada. Lo normal es que los dos equipos tengan cambios propios, o que allí haya un archivo sin guardar.

### El nombre nuevo

Sentina PCS (antes Ultimate Brain) tiene este nombre desde la versión 0.25.0. Tu cerebro, sus ajustes, su horario y tus inicios de sesión guardados se quedan como están, y le sigues diciendo lo mismo a tu agente. Tu espacio de Notion cambia de nombre solo cuando dices que sí.

**Si lo tenías antes de la 0.25.0,** lo instalaste con npm, y el paquete de npm también tiene un nombre nuevo. Por eso, esta única vez, pasar a la 0.25.0 son tres líneas. Tu cerebro tiene que estar en la 0.25.0 antes de pasar a una versión posterior: haz esto primero, y después [actualiza como siempre](#actualizar-más-adelante). Ejecútalas de una en una en la carpeta de tu cerebro, en una terminal tuya. Son las mismas en la Terminal de un Mac y en PowerShell de Windows:

```sh
npm uninstall -g ultimate-brain
npm install -g sentina-pcs@0.25.0
brain upgrade --brain .
```

- **Entre la primera línea y la segunda no hay comando `brain`.** En ese rato, una ejecución programada falla y un guardado en tu cerebro se detiene. La segunda línea lo trae de vuelta.
- **Cada equipo que tiene tu cerebro necesita sus propias tres líneas.** En cada uno, también en el primero, ejecuta `git pull --ff-only` en la carpeta de tu cerebro antes de las tres líneas: trae lo que ya cambiaron tus otros equipos ([en este orden](#el-mismo-cerebro-en-más-de-un-equipo)). Son las mismas líneas, con `@0.25.0`, y después cada equipo [se actualiza como siempre](#actualizar-más-adelante). Quita `@0.25.0` de la segunda línea solo cuando un mensaje dice que las skills de este cerebro necesitan la 0.26.0 o una versión posterior: otro equipo ya llevó el cerebro hasta ahí, así que este necesita la versión más nueva.

**Las mismas tres líneas arreglan cada una de estas cosas,** que puedes ver en un equipo que todavía no ha cambiado:

| Ves | Por qué |
|---|---|
| `SKILLS_INCOMPATIBLE`: «This brain's skills … need …; this CLI is 0.24.0» | Otro equipo ya actualizó tu cerebro. La línea que da este mensaje instala desde el paquete anterior, así que no basta |
| `ETARGET`: «No matching version found» | Esa línea le pidió al paquete anterior una versión que solo tiene el nuevo |
| `EEXIST` | El paquete anterior sigue ahí. npm se detuvo y no cambió nada |
| `PACKAGE_MOVED`, o un mensaje que dice el nombre nuevo y estas líneas | Es la última versión del paquete anterior, que no tiene ningún programa |

**Algunas cosas conservan a propósito el nombre anterior,** porque lo que tienes depende de ellas: las carpetas con tus ajustes y tus registros, los nombres de tus ejecuciones programadas y de tus inicios de sesión guardados, y el nombre de cada actualización en el historial de tu cerebro.

### Qué cambió en cada versión

**Al llegar a la 0.26.0** (desde la 0.25.0; desde una versión más antigua, [pasa primero a la 0.25.0](#el-nombre-nuevo)):
- **¿Usabas la extensión de Claude Desktop, de versiones anteriores?** Di «muestra mis capturas» antes de actualizar, y decide qué hacer con lo que guardó: mientras una captura espere, la actualización se detiene y no cambia nada ([más](#la-extensión-y-los-paquetes-de-versiones-anteriores)).
- **Tus cambios en Notion pueden entrar sin preguntarte,** y se pueden deshacer. Tu agente lo ofrece una vez ([más](#tus-cambios-en-notion)).
- **Las carpetas conectadas son ahora fábricas.** El trabajo que conectaste a un proyecto o un área se queda como lo dejaste, y se puede leer. No se escribe nada nuevo ahí hasta que digas, por ejemplo, «mueve el trabajo de acme-api a su fábrica». La actualización nombra cada uno. El plan de una carpeta se queda en la carpeta, y la Vista general de su fábrica muestra el avance.
- **Con la conexión alojada de Notion, tu cerebro lee y publica en Notion solo con [tu token de Notion](#tu-token-de-notion).** Di «configura mi token de Notion» si no tienes ninguno.
- **Nombra un lugar y tu agente abre primero su resumen:** «vamos con Web de Acme».
- **Dale una tarea a tu IA:** pon **Quién la hace** en **IA**. Deja lo que terminó en **Por revisar**, y tú lo marcas como Completado.
- **Tu agente pregunta una vez por la memoria propia de Claude Code** en la carpeta de tu cerebro, que se queda fuera de tu cerebro. No se borra nada de lo que guardó.
- **Lo que le dices a tu agente que guarde entra enseguida,** como revisado. Si una herramienta dice algo distinto de lo que tiene tu cerebro, te pregunta antes, en una sola pregunta.
- **Tu cerebro tiene doce skills.** Sigues diciendo lo mismo.
- **La parte de Notion** es la actualización de Notion 0036, que tu agente aplica cuando dices que sí. Para volver, mira [Volver a una versión anterior](#volver-a-una-versión-anterior).

**Al llegar a la 0.25.0:**
- **Si no habías terminado la configuración,** sigue con los seis pasos nuevos. Lo que terminaste sigue terminado ([Los seis pasos](#los-seis-pasos)).
- **Lo que sabe tu cerebro** es una página nueva en Notion. Tu agente la escribe en una sesión contigo, y te ofrece el cambio que la muestra en Inicio ([más](#lo-que-sabe-tu-cerebro)).
- **Lo que cuestan tus revisiones semanales** se guarda a partir de ahora. Las revisiones de antes no tienen costo ([los ajustes](#los-ajustes), punto 12).
- **Si tu cerebro está en una carpeta que tu Mac protege** y tiene un horario, el horario se queda, y tu agente lo dice cuando lo cambias. Puede que sus ejecuciones nunca empiecen ahí ([por qué](#por-qué-no-en-documentos-ni-en-el-escritorio)).
- **Cosas nuevas que puedes decir:** «¿qué conviene traer de esta carpeta?», «ponme a prueba con el lanzamiento de Atlas», «¿qué tengo que preguntarle a Marta?», «investiga esto», «dame el texto para ChatGPT», «actualiza mi cerebro».
- **Otro equipo** recibe tu cerebro con un solo texto que pegas en el chat ([más](#tu-cerebro-en-otro-equipo)).
- **Si lo instalaste con npm,** sigue así. El paquete tiene un nombre nuevo, así que esta única vez actualizas con [tres líneas](#el-nombre-nuevo).

**Al llegar a la 0.22.0:**
- **Un Ponte al día programado en Claude Code vuelve a terminar.** En la 0.21.0 se podía detener antes de procesar nada. Ahora el producto guarda cada respuesta de Notion en la carpeta de la propia ejecución según llega, así que tu agente nunca copia una a mano. No tienes que hacer nada: la próxima ejecución ya lo tiene.
- **Un Ponte al día lee menos de Notion.** Lee solo las filas que cambiaron desde la última lectura que terminó, y cada base de datos entera al menos una vez por semana, así que un espacio grande se sincroniza más rápido.
- **Si tu espacio de trabajo de Notion es tuyo,** tu agente te ofrece una vez dar al cerebro [su propio token de Notion](#tu-token-de-notion). Di «configura mi token de Notion» cuando quieras, o di que no.
- **Una ejecución programada guarda antes tus cambios,** y se comprueba después de cada inicio ([Qué no puede cambiar una ejecución programada](#qué-no-puede-cambiar-una-ejecución-programada)). Una que se corta se intenta una vez más, más o menos una hora después (los ajustes, punto 12).
- **Si tu horario usa Codex,** ya no empieza sin tu token de Notion. Una ejecución programada en Codex todavía no está lista: cámbiala a Claude Code con «programa mi cerebro».

**Al llegar a la 0.21.0:**
- **Si cambiaste una skill que venía con Sentina PCS,** `brain upgrade` se detiene antes de escribir nada y nombra cada una. Tu agente te pregunta: conservarla como [tu propia versión](#tu-propia-versión-de-una-skill) o tomar la del producto. Después se ejecuta otra vez la actualización.
- **Un guardado que cambia una de esas skills se detiene** a partir de ahora, con la misma pregunta.
- **Claude Code deja de leer los archivos que guardan tus inicios de sesión** en una sesión en tu cerebro ([la lista](#los-archivos-que-claude-code-no-abre-en-tu-cerebro)).

**Al llegar a la 0.20.0 desde una versión anterior:**
- **Si tienes un horario,** di «programa mi cerebro» una vez, en el equipo que lo ejecuta. Hasta entonces siguen funcionando las entradas anteriores: no se nombra una ejecución que faltó, y no las cubren las comprobaciones de [Qué no puede cambiar una ejecución programada](#qué-no-puede-cambiar-una-ejecución-programada). En Windows, el horario nuevo ya no despierta tu equipo: una ejecución que toca mientras está en reposo empieza cuando despierta.
- **Si tu horario usa Codex,** no se desactiva nada. Una ejecución programada en Codex todavía no está lista, así que cámbiala a Claude Code: di «programa mi cerebro» y elige Claude Code.
- **Un guardado ahora se puede detener** cuando la revisión de claves no se puede ejecutar, no solo cuando encuentra una ([Un guardado que se detuvo](#un-guardado-que-se-detuvo)).

## Volver a una versión anterior

**De la 0.26.0 a la 0.25.0,** tu agente lo hace contigo:

1. Di «ponte al día» en cada equipo donde uses tu cerebro. Con más de uno, di primero «arregla mi copia de seguridad» en el equipo donde trabajaste por última vez. Después ve de uno en uno, ejecuta `git pull --ff-only` en la carpeta de tu cerebro antes de cada Ponte al día, y termina en el que harás el paso 2. Después de cada Ponte al día, di ahí «arregla mi copia de seguridad» antes de seguir. Cada vez, sigue solo cuando termine con «Copia de seguridad arreglada» o «no hay nada que arreglar».
2. Con la 0.26.0 todavía instalada, di «lleva mi cerebro de vuelta a la 0.25.0». Tu agente te enseña lo que cambiaría en tu cerebro y en tu Notion, y pregunta antes de cada parte. Lo que añadiste desde entonces se queda. Nombra lo que la 0.25.0 no puede leer o escribiría encima, para que lo copies antes.
3. Ejecuta las líneas que te da al final, en su orden. Instalan la 0.25.0 y después ejecutan `brain upgrade --brain .` y `brain index --brain .`, y otra vez `brain link` en cualquier otra carpeta que enlazaste. Después empieza una sesión nueva.
4. **En cada uno de tus otros equipos,** de uno en uno, cuando el primero haya terminado sus líneas y su cambio esté en tu copia privada: ejecuta antes `git pull --ff-only` en la carpeta de tu cerebro, que trae la vuelta atrás, y después las mismas líneas. Si Git muestra un error, para ahí y enséñaselo a tu agente.

Un campo de Notion que alguien borró solo vuelve a mano, y un texto que pegaste en la aplicación de Claude o de ChatGPT lo tienes que quitar tú: la 0.25.0 da el suyo.

**Para una versión anterior,** vuelve primero a la 0.25.0. Una actualización pone al día las reglas y las skills de tu cerebro, en un solo cambio guardado (un commit) con el nombre `upgrade: ultimate brain <version>, …`. No cambia lo que dicen tus notas; cuando una versión cambia cómo se guardan las notas, ese mismo commit las mueve. Para volver atrás desde la 0.25.0 o una versión más antigua, deshaz ese commit e instala la versión que tenías, en cualquier orden.

**¿Vuelves a una versión anterior a la 0.20.0 con un horario activado?** Quita antes el horario, antes de cualquiera de esos dos pasos, en el equipo que lo ejecuta:

```sh
brain schedule remove --here
```

La versión más antigua no puede ejecutar la entrada que instaló la 0.20.0, ni tampoco quitarla. Esto borra también el inicio de sesión guardado, si tenías uno, y conserva tus horas en tu cerebro. En Linux, borra tú la línea con `crontab -e`. ¿Ya volviste atrás? [Actualiza](#actualizar-más-adelante) otra vez, `brain upgrade` incluido, ejecuta el comando y después vuelve atrás una vez más.

**¿Vuelves a una versión anterior a la 0.24.0?** Sigue antes [Ajustes que quitar antes de volver](#ajustes-que-quitar-antes-de-volver), con esta versión: una versión más antigua no puede leer los ajustes de tu cerebro mientras tengan alguno que no conoce.

Después, para cualquier versión, en la carpeta de tu cerebro:

```sh
cd ~/Brain
git log --oneline --grep "^upgrade: ultimate brain"   # la línea más nueva es la actualización que hay que deshacer
git revert <su id>
```

Después instala la versión que tenías:

- **Instalado con npm:** `npm install -g sentina-pcs@<la versión que tenías>`. Una versión anterior a la 0.25.0 está en el paquete de npm con el nombre antiguo: ejecuta `npm uninstall -g sentina-pcs` y después, por ejemplo, `npm install -g ultimate-brain@0.24.0`.
- **Instalado con el texto de [Empieza aquí](#empieza-aquí), en un Mac:** `/bin/bash "$HOME/Library/Application Support/sentina-pcs/install.sh" --update <la versión que tenías>`
- **Lo mismo, en Windows:** `powershell -NoProfile -ExecutionPolicy Bypass -File "$env:LOCALAPPDATA\sentina-pcs\install.ps1" -Update -Version <la versión que tenías>`

Las dos últimas también te llevan a una versión anterior a la 0.25.0, y dejan las otras herramientas como están. Para volver a la más nueva, ejecuta la misma línea sin ninguna versión.

`brain upgrade --json` nombra la versión que tenías como `previous_cli`. **Si vuelves a una versión anterior a la 0.20.0,** quita también [la revisión de claves](#quitar-la-revisión-de-claves) de la carpeta de tu cerebro. La versión más antigua no la puede ejecutar, así que detendría todos los guardados. Después, si tenías un horario, configúralo otra vez con la versión más antigua: `brain schedule install` usa las horas guardadas en tu cerebro. Esa versión no conoce las pausas, así que, si el tuyo está en pausa, espera hasta que quieras otra vez las ejecuciones.

No basta con instalar la versión más antigua: en un cerebro con skills más nuevas, `brain lint` dice `skills-incompatible` y `brain upgrade` se niega, y los dos nombran la versión que necesitan las skills.

Una actualización también pone al día las reglas y las skills de cada repositorio enlazado con tu cerebro, sin hacer commit ahí. Deshacer el commit no llega a ellos: en cada repositorio enlazado, descarta esos cambios con Git, o ejecuta `brain link` otra vez cuando la versión más antigua esté instalada.

### Ajustes que quitar antes de volver

El archivo de ajustes de tu cerebro, `brain.json`, puede tener ajustes que una versión anterior no conoce. Esa versión rechaza entonces el archivo entero, y todos los comandos se detienen con `BRAIN_CONFIG_INVALID`. Así que quítalos con la versión que tienes ahora, **antes** de volver. Cuáles son depende de la versión a la que vuelves:

| Si vuelves a una versión anterior a la | Ajuste | Qué es |
|---|---|---|
| 0.24.0 | `settings.language` | el idioma en el que te habla tu cerebro |
| 0.24.0 | `notion.language` | el idioma en el que se hizo tu espacio de Notion |
| 0.24.0 | `notion.shared` | si alguien más puede editar tu espacio de Notion |
| 0.23.0 | `notion.tasks.properties.agent` | la propiedad Agente de tus tareas, para las tareas para el cerebro |
| 0.23.0 | `settings.schedule.catch_up.model`, `settings.schedule.weekly_review.model` | el modelo propio de una tarea programada |
| 0.23.0 | `settings.unattended.max_usd` | el límite de gasto del Ponte al día programado |
| 0.22.0 | `notion.token` | el nombre de [tu token de Notion](#tu-token-de-notion), guardado con `brain notion token set`. El token está en el almacén de contraseñas de tu equipo, nunca en el archivo |
| 0.22.0 | `notion.properties` | qué propiedad de tu espacio de Notion es cuál, guardado cuando tu agente revisó tu espacio («revisa mi espacio de Notion») |

**¿Tu espacio de Notion está en español? Entonces quédate en la 0.24.0 o una posterior.** Una versión más antigua solo conoce los nombres en inglés. No vería una fila que pusiste en Listo, ni lo que editaste en Notion, y puede que no te lo dijera. Por eso, el comando que quita `notion.language` se niega mientras haya un espacio en español conectado, y no cambia nada. No quites tú ese ajuste del archivo. Si tienes que volver, pide antes a tu agente que desconecte Notion, con los pasos de [spec/skills-delivery.md](../../spec/skills-delivery.md) §8.3 (en inglés): tus notas siguen funcionando, tus páginas de Notion se quedan como están, y el espacio se puede conectar otra vez después de actualizar. Un espacio en inglés con respuestas en español vuelve con los pasos de abajo.

No tienes que averiguar qué ajustes tienes: cada comando de abajo no hace nada cuando no hay nada que quitar, así que los puedes ejecutar todos. Son los mismos en la Terminal de un Mac y en PowerShell de Windows.

**1. Una vez, en un solo equipo,** en la carpeta de tu cerebro:

```sh
cd ~/Brain
brain config unset settings.language
brain config unset notion.language
brain config unset notion.shared
brain config unset notion.tasks.properties.agent
brain config unset settings.schedule.catch_up.model
brain config unset settings.schedule.weekly_review.model
brain config unset settings.unattended.max_usd
```

**2. Solo para una versión anterior a la 0.22.0:**

- En cada equipo en el que guardaste tu token de Notion, ejecuta `brain notion token remove` en la carpeta de tu cerebro. En un Mac, esto borra del Llavero el elemento `Ultimate Brain: tu token de Notion` (o `Ultimate Brain: your Notion token`, si lo guardaste cuando tu cerebro hablaba inglés); en Windows, la entrada `eu.ultimate-brain/notion-token/…` del Administrador de credenciales, en Credenciales de Windows. El token nunca se muestra ni se copia. El orden de los equipos no importa: el comando borra el elemento de este equipo aunque otro equipo ya haya quitado el ajuste. La versión más antigua trabaja entonces con Notion a través de tu agente, como hacía antes de la 0.22.0.
- Una vez, en un solo equipo, ejecuta `brain config unset notion.properties`.

**3. Solo si tu cerebro hablaba español: ejecuta `brain upgrade`, todavía con la versión que tienes ahora.** Vuelve a poner en inglés la revisión que se ejecuta en cada guardado. Cada equipo tiene su propia copia, así que ejecútalo en cada uno, cuando el cambio haya llegado a él. Si dice que hay archivos sin commit que chocan, haz antes el paso 4 y después este.

**4. Di «guarda mis cambios».** Los cambios van en un solo commit, y tu copia de seguridad lo recibe. No se cambia nada anterior del historial de tu cerebro.

**5. Comprueba:** `brain config get notion` no muestra `language`, ni `shared`, ni `agent`, y para una versión anterior a la 0.22.0 tampoco `token` ni `properties`. Tus otros ajustes se quedan como estaban, y también el inicio de sesión guardado para las ejecuciones programadas. Si conservas el horario, las dos tareas usan su único modelo.

Después vuelve atrás como dice [arriba](#volver-a-una-versión-anterior): deshaz el commit de la actualización e instala la versión más antigua.

**¿Ya volviste atrás, y la versión más antigua dice `BRAIN_CONFIG_INVALID`?** No edites `brain.json` a mano: un token guardado se quedaría en tu almacén de contraseñas, y una versión anterior a la 0.22.0 no lo puede quitar. Instala otra vez la versión de la que venías, con la línea de arriba para tu equipo. Si ya deshiciste el commit de la actualización, ejecuta `brain upgrade` cuando el cerebro te lo pida. Después haz los pasos 1 a 5 y vuelve atrás una vez más, deshaciendo el commit de actualización más reciente.

**¿Volviste atrás sin el paso 3?** La revisión sigue funcionando, en español. Para tener la de la versión más antigua, [quita la revisión de claves](#quitar-la-revisión-de-claves) y después ejecuta `brain upgrade` con la versión más antigua.

**Si más adelante vuelves a la versión nueva:** después de `brain upgrade`, di «configura mi token de Notion» en cada equipo que deba usar el token, y di «revisa mi espacio de Notion» para que el agente anote otra vez las propiedades de tu espacio. Para las tareas para el cerebro, di «conecta el cerebro con Notion», para que encuentre otra vez la propiedad Agente. Para dar otra vez a una tarea programada su propio modelo, o un límite de gasto a Ponte al día, di «programa mi cerebro». Para tener respuestas en español, pide a tu agente que te hable otra vez en español.

### Quitar la revisión de claves

La revisión que se ejecuta en cada guardado es un archivo pequeño, `pre-commit`, en una parte oculta de la carpeta de tu cerebro. Sin una versión de Sentina PCS que la pueda ejecutar, detiene todos los guardados. Estas líneas borran el archivo solo si tiene la línea que lo marca como de Sentina PCS, y entonces dicen «Removed» (quitado). El archivo de otro programa se queda.

En un Mac o en Linux, en una terminal:

```sh
cd ~/Brain
grep -qsx 'ultimate_brain_hook=secret-scan' .git/hooks/pre-commit && rm .git/hooks/pre-commit && echo Removed
```

En Windows, en PowerShell:

```powershell
cd ~/Brain
if (Select-String -Quiet -Pattern '^ultimate_brain_hook=secret-scan$' -Path .git/hooks/pre-commit) { Remove-Item .git/hooks/pre-commit; 'Removed' }
```

Si cambiaste tú ese archivo, cópialo antes. Si en su lugar añadiste `brain secrets scan` a un archivo tuyo, borra ahí esa línea. Si más adelante ejecutas `brain upgrade` para pasar a la 0.20.0 o a una más nueva, la revisión vuelve.

## Desinstalar

Tus notas son archivos de texto sin formato. Conserva la carpeta de tu cerebro y lo conservas todo; no necesitas nada más para leerlas. Nada de lo que sigue toca esa carpeta.

**En este orden,** en una terminal tuya:

1. **El horario, si tenías uno,** para que no empiece ninguna ejecución mientras quitas lo demás. En la carpeta de tu cerebro: `brain schedule remove --here`. También borra el inicio de sesión guardado.
2. **Tu token de Notion, si guardaste uno.** También en la carpeta de tu cerebro: `brain notion token remove`.
3. **Tu sesión de GitHub,** que usaba tu copia privada: `gh auth logout --hostname github.com`. No lo hagas si usas `gh` para otra cosa. Hazlo antes del paso siguiente, que quita `gh` y deja la sesión en este equipo.
4. **Las herramientas,** con la línea de tu equipo.

   En un Mac:

   ```sh
   /bin/bash "$HOME/Library/Application Support/sentina-pcs/install.sh" --uninstall
   ```

   En Windows, en PowerShell:

   ```powershell
   powershell -NoProfile -ExecutionPolicy Bypass -File "$env:LOCALAPPDATA\sentina-pcs\install.ps1" -Uninstall
   ```

   **¿Instalado con npm?** `npm uninstall -g sentina-pcs`. Si este equipo todavía tiene una versión anterior a la 0.25.0, ejecuta en su lugar la primera línea de [El nombre nuevo](#el-nombre-nuevo). Node, Git, `gh`, Python y MarkItDown se quedan: los instalaste tú.
5. **Lee lo que dice al final.** «Las herramientas ya no están en este equipo, ni la línea con la que tus chats las encontraban.» Después nombra lo que queda fuera de su carpeta, cuando hay algo: una carpeta pequeña de la herramienta de GitHub, que puedes borrar, y la línea de tu inicio de sesión de GitHub en los ajustes de Git, con el comando que la quita.
6. **Si quieres seguir guardando con Git en la carpeta de tu cerebro,** [quita de ella la revisión de claves](#quitar-la-revisión-de-claves), en cada equipo que tiene una copia. Sin las herramientas, esa revisión detiene ahí todos los guardados.

**Todo lo que estaba fuera de la carpeta de tu cerebro,** y cómo se quita cada parte. Quita las que usaste:

| Qué | Dónde | Cómo quitarlo |
|---|---|---|
| Las ejecuciones programadas | En un Mac, `~/Library/LaunchAgents/eu.ultimate-brain.*.plist`. En Windows, las tareas del Programador de tareas que se llaman `eu.ultimate-brain.*`, con copias en `%LOCALAPPDATA%\ultimate-brain\tasks`. En Linux, las líneas que añadiste a tu crontab. | En un Mac o en Windows, en la carpeta de tu cerebro: `brain schedule remove --here` (todas las ejecuciones de este cerebro en este equipo). En Linux, borra las líneas con `crontab -e`. |
| El inicio de sesión de las ejecuciones programadas, si guardaste uno (el token que crea `claude setup-token`) | En un Mac, el Llavero: un elemento que se llama `Ultimate Brain: ejecuciones programadas de Claude Code` (o `Ultimate Brain: scheduled Claude Code runs`, si lo guardaste cuando tu cerebro hablaba inglés). En Windows, el Administrador de credenciales, en Credenciales de Windows: `eu.ultimate-brain/claude-token/…`. | `brain schedule remove --here`, la fila de arriba, también lo borra. Si dice que no se pudo borrar el token, ejecuta `brain schedule token remove` en una terminal. Hazlo antes de quitar el comando `brain`, y en cada equipo en el que guardaste uno. |
| Tu token de Notion, si guardaste uno (0.22.0) | En un Mac, el Llavero: un elemento que se llama `Ultimate Brain: tu token de Notion` (o `Ultimate Brain: your Notion token`, si lo guardaste cuando tu cerebro hablaba inglés). En Windows, el Administrador de credenciales, en Credenciales de Windows: `eu.ultimate-brain/notion-token/…`. | `brain notion token remove` (con más de un cerebro, añade `--brain` y la carpeta del cerebro), en cada equipo en el que lo guardaste, antes de quitar el comando `brain`. `brain schedule remove --here` no lo toca. En Notion, borra la conexión o el token de acceso personal que creaste para el cerebro. |
| Las herramientas | En un Mac, `~/Library/Application Support/sentina-pcs/`. En Windows, `%LOCALAPPDATA%\sentina-pcs\`. Instalado con npm: el comando `brain`, en la carpeta global de npm. | El paso 4, arriba. |
| La línea con la que tus chats encuentran las herramientas | En un Mac, la última línea de `~/.zprofile` y de `~/.zshrc`. En Windows, una entrada en el PATH de tu cuenta. | El paso 4 la quita. |
| Tu sesión de GitHub, si hiciste una copia privada | En un Mac, el Llavero. En Windows, el Administrador de credenciales. Sin ninguno de los dos, un archivo en la carpeta de ajustes de la herramienta de GitHub: `~/.config/gh/`, en Windows `%AppData%\GitHub CLI\`. | El paso 3, arriba, en cada equipo en el que iniciaste sesión, antes de quitar las herramientas. Sin `gh`, borra ahí el elemento de `gh:github.com`. |
| Lo que deja la herramienta de GitHub | En un Mac, `~/.local/state/gh/` y `~/.config/gh/`. En Windows, `%LOCALAPPDATA%\GitHub CLI\` y `%AppData%\GitHub CLI\`. | Borra las carpetas, salvo que uses `gh` para otra cosa. |
| Lo que el inicio de sesión de GitHub escribió en los ajustes de Git | Una línea para `github.com` y otra para `gist.github.com` que apuntan al `gh` que quitaste | `git config --global --unset-all credential.https://github.com.helper` y `git config --global --unset-all credential.https://gist.github.com.helper`. El paso 4 te los da cuando hacen falta. Si Git ya no está en tu equipo, no hay nada que hacer. |
| El comando propio de Claude, si tu agente lo instaló para el horario | En un Mac, `~/.local/bin/claude`. En Windows, `%USERPROFILE%\.local\bin\claude.exe`. | Es de Anthropic, y puede que lo use otro trabajo tuyo. [La página de Anthropic](https://code.claude.com/docs/en/setup) dice cómo quitarlo. |
| El ajuste del cerebro predeterminado | `~/.config/ultimate-brain/` | Borra la carpeta. |
| Lo que guardaron las ejecuciones, y sus registros | `~/.ultimate-brain/`; en un Mac, `~/Library/Logs/ultimate-brain/`; en Windows, `%LOCALAPPDATA%\ultimate-brain\logs` y `%LOCALAPPDATA%\ultimate-brain\tasks` | Borra las carpetas. |
| La carpeta para tus archivos | Si no elegiste otra, `~/brain-dropbox/` | Saca los archivos que todavía quieras y después bórrala. |
| Tu copia privada, si la hiciste | Un repositorio privado en GitHub | Bórralo en github.com (en el repositorio, Settings, Danger Zone), o consérvalo como archivo. |
| El espacio de Notion | Tu espacio de trabajo | Borra el espacio duplicado. En los ajustes de Notion, en Conexiones, quita la conexión de tu agente. Si creaste un Notion Brain Assistant, bórralo también. |
| Los repositorios enlazados | Cada repositorio que enlazaste con `brain link` | Desenlazar solo quita lo que el cerebro tiene anotado del repositorio. En el propio repositorio, borra `.brain`, `brain-kit.json`, `.brain-workflow.json`, el bloque de Sentina PCS en `AGENTS.md` y `CLAUDE.md`, y las skills del cerebro en `.agents/skills/` y `.claude/skills/`. |

**Tu nombre y tu correo en Git.** La instalación no los pone para todo tu equipo, solo para tu cerebro. Puede que la configuración anterior a la 0.25.0 sí lo hiciera, cuando faltaban. Déjalos, salvo que los quieras quitar: `git config --global --unset user.name` y `git config --global --unset user.email`.

Después conserva la carpeta de tu cerebro, o bórrala tú.
