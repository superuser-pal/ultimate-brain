# Cómo funciona tu cerebro

Para la rutina de cada día, las peticiones que puedes copiar y los botones de Notion, empieza por la [Guía diaria](everyday-guide.md).

Tu cerebro tiene tres partes:
- **El cerebro en sí:** notas en Markdown en un repo privado de Git. Es la fuente de la verdad: cada dato se puede rastrear hasta una reunión o un documento, y se conserva el historial.
- **Notion:** donde miras el cerebro y actúas sobre él: tus tareas, reuniones, capturas y proyectos.
- **Tu agente** (Claude Code o Codex): hace el trabajo y es con quien decides. Lee tus reuniones y documentos, te pregunta lo que necesita que decidas, escribe notas y las publica en Notion.

Nunca editas el Markdown a mano. Trabajas en Notion y hablas con tu agente.

**Tu token de Notion, dicho una vez para toda la guía.** Con la conexión alojada de Notion (en la que entras con tu cuenta de Notion), a tu cerebro le hace falta tu token de Notion donde esta guía dice que un Ponte al día o una sincronización lee Notion, o que el cerebro publica algo ahí. Lo que funciona sin él está en «Tu token de Notion», más abajo.

**Módulos.** El espacio tiene una base que siempre está (Bandeja de entrada, Reuniones, Proyectos, Áreas, Personas) y los módulos que tú elijas:

| Módulo | Qué añade | ¿Activado en un cerebro nuevo? |
|---|---|---|
| **Dominios** | Agrupa las áreas por ámbito de tu trabajo o de tu vida; la página de cada dominio es su página de inicio, y puedes enlazarla desde el bloque destacado Acceso rápido de Inicio («La página de cada dominio», más abajo) | no |
| **Organizaciones** | Clientes y organizaciones con las que trabajas | sí |
| **Documentos** | Un documento, o parte de uno, guardado como página que puedes leer, y lo que aprendió el cerebro (ideas, métodos, definiciones) | sí |
| **Reportes** | Consulta al cerebro desde la bandeja de entrada y recibe en Documentos un reporte que puedes actualizar (necesita Documentos) | sí |
| **Tareas** | Lo que hay que hacer, como tareas de Notion, y las preguntas y los riesgos a los que das seguimiento | sí |
| **Planificación** | Objetivos y Resultados clave | no |
| **Fábricas** | Una fila por cada carpeta donde construyen los agentes (un repo enlazado o una carpeta conectada), con las tareas que quieres que se hagan ahí y una vista general de lo que se está construyendo («Fábricas», más abajo) | no: se ofrece una vez, cuando enlazas tu primer repo o conectas tu primera carpeta |

Las decisiones y las preguntas abiertas están en todos los cerebros: aparecen en el **Resumen** y en el **Registro de decisiones** de cada proyecto y área, y no tienen base de datos propia (desde la versión 0.16.0). Cambia los módulos cuando quieras pidiéndoselo a tu agente: «activa los documentos», «no uso objetivos, desactiva la planificación», «¿qué módulos tengo?». Al activar uno, te guía por sus pasos en Notion; al desactivarlo no se borra nada: el cerebro solo deja de leer y escribir en sus bases de datos. Esta guía los describe todos; sáltate los que no tengas activados.

**Dónde están los archivos para construir el espacio de Notion.** La lista de pasos que lo construye (`notion/CHECKLIST.md`), sus prompts, los pasos de cada módulo y las actualizaciones para un espacio creado con una versión anterior se instalan con el programa. `brain status --json` dice en qué carpeta están, en `product.path`. Tu agente los lee por ti, y te da la ruta completa si alguna vez te manda a uno.

---

## Configurar tu cerebro

La configuración son seis pasos cortos, en el chat con tu agente. No hay ninguna frase que recordar: hasta que termina, cualquier primer mensaje en la carpeta de tu cerebro la continúa. «Configura mi cerebro» también funciona. Si venías a otra cosa, esa va primero.

| Paso | Qué haces | Qué tienes al final |
|---|---|---|
| 1. Preparado | Crea una carpeta vacía llamada `Brain` en tu carpeta personal, ábrela en la aplicación de Claude o de ChatGPT y pega un texto | Lo que necesita tu cerebro, en tu equipo |
| 2. Tu mapa | Cuenta a qué te dedicas, pega lo que otra IA sabe de tu trabajo o trae un documento. Corrige una lista numerada y di que sí, una sola vez | Tus áreas, tus proyectos y las personas que participan en ellos |
| 3. Tu mapa en Notion | Duplica la plantilla y da acceso a tu agente a tu Notion. Cuando ya viste tu mapa, tu agente te pregunta por tu token de Notion («Tu token de Notion», más abajo) | Tu mapa, visto en Notion |
| 4. Tu copia privada | Inicia sesión en GitHub con el código que te da tu agente, o di «sigue sin ella» | Una copia privada, que es tu copia de seguridad, o tu cerebro solo en este equipo |
| 5. Un proyecto | Elige el proyecto que importa esta semana y di dónde está su material | Lo que aprobaste, en tu cerebro y en Notion |
| 6. Una respuesta que usas | Pregunta algo que de verdad necesites saber | Una respuesta con su fuente, usada en algo real: un mensaje que tu agente escribe en el chat y nunca envía, o un uso que tú le cuentas |

- **Para cuando quieras.** Lo que acordaste está guardado. Vuelve cualquier día y escribe lo que sea: tu agente dice lo que acaba de comprobar y te ofrece un solo paso siguiente. «No pude comprobar Notion» significa solo eso. No quiere decir que algo haya fallado.
- **La copia privada la decides tú.** Hasta que funcione, o hasta que digas «sigue sin ella», no entra nada nuevo en tu cerebro. Tu agente pregunta una vez y después continúa. Sin copia: «Tu cerebro está solo en este equipo. Si pierdes el equipo, lo pierdes.» Solo una copia privada en GitHub cuenta como copia de seguridad: una carpeta en iCloud, OneDrive o Dropbox, o un disco, no. Para hacerla más tarde, di «haz mi copia privada».
- **Tu agente usa los ajustes habituales** y no se detiene a preguntarte. Di «muestra mis ajustes» para verlos y cambiar alguno.
- **Después del paso 6, la configuración está terminada.** Entonces tu agente te ofrece tres cosas, de una en una y una sola vez cada una: un reporte corto de cómo fue la configuración, el horario y el texto para Claude o ChatGPT. Puedes decir que no a cualquiera.
- **Tu mapa sigue donde se quedó.** Si la configuración se cortó mientras ponía tu mapa en Notion, sigue desde ahí, con token o sin él.
- **¿Ya había trabajo en tu Notion?** Cuando tu cerebro puede leerlo, te muestra una sola lista de lo que encuentra. Un sí lo hace entrar, y un solo deshacer lo saca.
- **Tus otras áreas y proyectos esperan** como «sin empezar». No falta nada.
- **¿Empezaste con una versión anterior?** Lo que terminaste sigue terminado.

Mientras lo configuras, tu agente dice dónde está cada cosa, siempre con las mismas palabras:

| Dice | Significa |
|---|---|
| «guardado en tu cerebro» | Está escrito y se conserva |
| «todavía no está en Notion» | Está en tu cerebro, y Notion aún no lo muestra |
| «en Notion» | Tu agente lo miró, y está ahí |
| «solo en este equipo» | Tu copia privada todavía no lo tiene |
| «espera tu sí» | Se leyó o se propuso. No hay nada guardado |
| «quedó fuera» | Lo dejaste fuera. El archivo está donde estaba |

---

## Lo que sabe tu cerebro

Una página de Notion muestra lo que tu cerebro sabe de ti (0.25.0). Se llama **Lo que sabe tu cerebro** y está en **Inicio**, en la columna izquierda. Tiene seis partes, en este orden: tú, tus áreas, tus proyectos, las personas, tus reglas y de dónde salió cada cosa.

- **«Sin empezar»** junto a un área o un proyecto solo significa que ahí todavía no hay nada más que tu primer mapa. No es un error.
- **Para corregirla, díselo a tu agente:** «eso está mal: Marta es la proveedora, no la clienta». Corrige tu cerebro, y la página cambia después.
- **No la corrijas en la página.** Lo que escribas ahí se conserva, y tu agente te pregunta por ello en tu próxima sesión. Por sí solo no cambia nada.
- **Tu agente la actualiza en una sesión contigo,** nunca en una ejecución programada. Una línea de la página dice cuándo cambió por última vez lo que muestra.
- **Lo que no está en ella:** tus memorias, decisiones, preguntas y fechas, ni ninguna nota que dejes en tu equipo. Las decisiones y las preguntas están en la página de su proyecto o de su área.
- **Con el módulo Documentos desactivado,** la página no está en Notion. Pídesela a tu agente, y te la muestra en el chat.

---

## Los espacios

El menú que hay a la izquierda de cada página enumera los espacios, bajo encabezados que se pliegan. Cada espacio tiene sus propias pestañas.

| Espacio | Para qué | Pestañas |
|---|---|---|
| **Inicio** (la página principal) | Empezar el día | A la izquierda: el bloque destacado **Acceso rápido** (los accesos directos que pongas a tus dominios o áreas), los espacios, **Lo que sabe tu cerebro** (la página de antes) y **Sistema** (Primeros pasos, Cómo funciona, Skills, Datos del cerebro, Archivo, Guía diaria). A la derecha: **Empieza aquí**, los botones (Captura rápida, Consultar al cerebro, Nueva reunión, Nuevo proyecto, Nueva tarea) con **¿Qué hay en mi bandeja de entrada?** (las capturas en Nuevo o Listo, primero la más antigua) y después las pestañas: **Áreas** (una línea por área, como «Agencia · 4 por revisar · 1 reunión» o «todo al día», y después lo que vence) · **Proyectos** (¿Qué proyectos están activos?) · **Tareas** · **Documentos** · **Calendario**. Al final, **¿Qué ha procesado el cerebro?**, cerrado (Recibido, Reuniones) |
| **Tareas** | Hacer el trabajo | Hoy · Próximas · En espera · Para la IA · Completadas. En Próximas está lo que viene, lo que no tiene fecha y lo que podrías hacer algún día. Una pregunta o un riesgo al que das seguimiento es una tarea de ese Tipo, en las mismas pestañas |
| **Proyectos** | Que los proyectos avancen | Activos · Fechas límite · Completados (¿Qué proyectos terminaron?) |
| **Reuniones** | Preparar reuniones y llevar sus notas al cerebro | Calendario · Por revisar (las notas que te falta revisar y, debajo, las que entran en el próximo Ponte al día) · Completadas |
| **Plan** | Comprobar que tu trabajo sirve a tus objetivos | Áreas · Objetivos |
| **Conocimiento** | Encontrar lo que sabe el cerebro | Documentos · Personas · Organizaciones · Recibido |
| **Skills** | Ver lo que sabe hacer tu IA | Ninguna: una lista de sus skills |
| **Guía** | Consultar algo | Ninguna: lo que hace y no hace tu IA, y enlaces a Guía para cualquier IA, Primeros pasos, Datos del cerebro y Archivo |
| **Archivo** (enlazado desde Guía y Sistema) | Encontrar lo terminado y lo archivado | Proyectos · Documentos · Objetivos · Áreas · Personas · Organizaciones |

Todos los espacios, y también Archivo, tienen arriba a la izquierda un botón **Inicio**. **Un espacio anterior a la versión 0.20.0** se ve así cuando se ha aplicado su actualización de Notion 0033 (`brain upgrade` la nombra). Hasta entonces, Inicio puede ser una página aparte. **Un espacio anterior a la versión 0.26.0** recibe estas pestañas con la parte D de su actualización de Notion 0036. Hasta entonces tiene más pestañas, no tiene Skills ni Guía en el menú, y tiene una página Por organizar, para las filas abiertas sin área. Después, Por organizar sale del menú, pero no se borra: un enlace la sigue abriendo.

**El menú es una pequeña base de datos, Espacios** (0.25.0), y cada fila es uno de tus espacios: la página misma. En la carpeta de tu cerebro, dile a tu agente «pon Proyectos primero en el menú», «oculta Plan del menú» o «vuelve a mostrarlo». Necesita la conexión de Notion en la que entras con tu cuenta de Notion; sin ella, tu agente te dice cómo hacerlo a mano. En Notion, marca **Oculto** en una página para quitarla del menú: nada cambia en ella. El botón de página nueva bajo un encabezado crea una página que ya tiene el menú, la última de esa sección. **Si eliminas una página del menú, eliminas ese espacio, con sus vistas:** ocúltala. Tu agente nunca elimina ninguna, salvo un espacio que creó para ti, cuando le pides deshacerlo. El cerebro no lee las páginas que añadas ahí: para algo que deba saber, usa Captura rápida. En el teléfono, el menú sale primero y el contenido de la página queda debajo, como se vio el 2026-12-28 en un espacio de trabajo: desplázate hacia abajo. **Un espacio anterior a la versión 0.25.0** conserva su menú de enlaces hasta que digas que sí a esa parte de la actualización de Notion 0035. Si dices que no, nada cambia.

**Las páginas de área** muestran arriba De un vistazo y después cinco botones (0.20.0): **Nuevo proyecto**, **Nueva tarea**, **Nueva reunión**, **Nuevo objetivo** y **Captura rápida**. Cada uno crea una fila que ya tiene esta área. Una página de área anterior a la versión 0.20.0 solo tiene los botones si los añades a mano; si un módulo está desactivado, no tiene botón. Después vienen las pestañas: **Proyectos**, **Objetivos**, **Tareas**, **Reuniones**, **Documentos** (sin los reportes) y **Fábricas**. Al final, el cerebro añade un desplegable, **Resumen del área** (**Brief** en un espacio anterior a la versión 0.19.0): primero, su lectura del área, que la revisión semanal escribe una vez por semana (de qué fecha son los datos, hasta tres puntos importantes, una recomendación o ninguna, lo que te espera, los proyectos sin movimiento, la próxima fecha límite, los objetivos y la limpieza de esta semana); luego, los proyectos del área con su estado, y sus decisiones recientes y preguntas abiertas. «Actualiza el resumen de esta área» vuelve a escribir la lectura en el momento. Una recomendación es solo texto: nada cambia hasta que la aceptes en el chat de tu agente. Abre un área desde la pestaña Áreas de Inicio o desde Plan → Áreas.

**Las páginas de proyecto** (0.19.0) empiezan con sus pestañas: **Bandeja de entrada** (todas las entradas asignadas al proyecto), **Tareas**, **Reuniones**, **Personas** y **Documentos** (sus Documentos, sin los reportes). Debajo están los dos desplegables del cerebro, el **Resumen del proyecto** (con las preguntas y los riesgos abiertos) y el **Registro de decisiones**. El cerebro solo escribe dentro de sus desplegables: todo lo demás que escribas en la página es tuyo. Una página de proyecto anterior a la versión 0.19.0 conserva su contenido de entonces: un desplegable **Brief**, títulos en forma de pregunta y tus «Mis notas». Los reportes están en Conocimiento → Documentos, «¿Qué reportes tengo?».

**La página de un dominio** es la página de inicio de ese dominio («La página de cada dominio», a continuación). **La página de una fábrica** muestra su Vista general (la escribe el cerebro), después «¿Qué es lo siguiente aquí?», un tablero con tus tareas para ella, y al final tus propias «Mis notas» («Fábricas», más abajo).

**Un resumen solo muestra lo que aceptaste.** Las decisiones y preguntas que siguen en Borrador no aparecen hasta que las aceptas en el chat de tu agente. Si en una sección todavía no hay nada aceptado, dice cuántas notas esperan.

---

## La página de cada dominio

Con el módulo **Dominios** activado, la página de cada dominio es su página de inicio: todo lo de una parte de tu trabajo en un solo lugar. Dile «activa los dominios» a tu agente. Cada parte aparece cuando su módulo está activado, en este orden:

| En la página | Qué muestra |
|---|---|
| **Áreas** | Una galería con las áreas de este dominio; cada tarjeta tiene su De un vistazo («todo al día», «1 tarea para hoy») |
| **Proyectos** (pestaña) | Proyectos en Planificado, Activo y En pausa |
| **Objetivos** (pestaña) | Objetivos en Sin empezar y Activo, por fecha límite |
| **Tareas** (pestaña) | Tus tareas abiertas, por fecha límite |
| **Reuniones** (pestaña) | Las reuniones del último mes y las próximas |
| **Fábricas** (pestaña) | Las fábricas sin archivar |
| **Documentos** (pestaña) | Documentos, sin los reportes |
| **Archivo** (pestaña) | Proyectos cerrados, objetivos cerrados, fábricas archivadas |

Lo que te necesita hoy sigue en Inicio. El Resumen del área sigue en la página de cada área; lo que llegó está en la pestaña Bandeja de entrada de cada proyecto y en Inicio, en **¿Qué ha procesado el cerebro?**, y los reportes están en Conocimiento.

**Ejemplo.** Tu dominio *Estudio* tiene el área *Clientes*. Una tarea de *Clientes* está en la pestaña Tareas de la página de Estudio y, cuando vence hoy, también en la pestaña Tareas de Inicio, con las de tus otros dominios.

**Qué aparece en ella:** toda fila cuya área tenga ese dominio. Una fila sin área, o con un área sin dominio, no aparece en la página de ningún dominio. Una reunión o una captura que el cerebro aún no procesó solo tiene el área que le pusiste tú.

**El área de una tarea.** Las tareas, las filas de la bandeja de entrada y los objetivos muestran el dominio de su área; ese dato nunca lo editas. El cerebro rellena el área vacía de una tarea al crearla y en cada Ponte al día que publica, para tus tareas sin terminar:
- a partir de su **Proyecto**. Si sus proyectos están en áreas distintas, se queda vacía y el reporte nombra la tarea;
- si no tiene proyecto, a partir de su **Fábrica**.

Nunca cambia un área que pusiste tú, no pregunta nada, y el reporte final dice `Áreas puestas en tareas: 2`. Así, una tarea que añades solo con un proyecto está en la página de su dominio después del siguiente «ponte al día». Si la quieres en otro lugar, ponle otra área.

**Añadir una fila.** Una fila que añades en una lista de la página de un dominio no tiene área, así que desaparece de esa lista. Mejor abre el área y usa sus botones, que ya la rellenan. Si la página del área no tiene botones, añade la fila ahí y mira su **Área**: rellénala si está vacía.

**El bloque destacado Acceso rápido de Inicio.** Inicio es igual con los dominios activados o sin ellos. Su columna izquierda empieza con el bloque destacado **Acceso rápido** (en un espacio anterior se llama Domains), para tener accesos directos a tus dominios o áreas: escribe @ y elige la página. Los añades a mano, uno por uno, porque el cerebro nunca escribe en Inicio. En un duplicado de una plantilla anterior a la versión 0.20.0, pon los tuyos en lugar del enlace de ejemplo. Las áreas sin dominio están en Plan → Áreas. Las tareas de hoy, las reuniones y la bandeja de entrada siguen en Inicio, con todos los dominios juntos.

---

## Un espacio tuyo

Di «hazme un espacio para mis cursos» para tener una página que muestra una parte de tu trabajo con las bases de datos que ya tienes: por ejemplo, los proyectos y las tareas de tu área *Aprendizaje*. Tu agente lo hace en este orden:

1. **Propone, y no cambia nada.** El nombre de la página, su sección en el menú, cada lista con lo que muestra, algún paso para ti si hace falta, y cómo deshacerlo.
2. **Dices que sí,** o dices qué cambiar. Crea solo esa página y la vuelve a leer.
3. **Recibes el enlace.** El menú está a la izquierda y tus listas a la derecha. Si Notion no deja que el agente las ponga al lado, las listas quedan debajo del menú, y te dice cómo arrastrarlas.

**No crea ninguna base de datos.** Si lo que pides necesita una nueva, o una propiedad nueva, lo dice y se detiene. **Necesita la conexión de Notion en la que entras con tu cuenta de Notion.** Con la que usa un token no cambia nada, y te da los pasos para crear la página a mano.

**La página es tuya.** Cámbiala como quieras: ninguna revisión la señala, y una actualización la deja ahí. Por ahora el agente no cambia sus listas más tarde: eso lo haces tú en Notion. Si tu menú sigue siendo un bloque de enlaces, la página recibe ahí un enlace.

**Deshacer:** di «deshaz el espacio Cursos». Esa página va a la papelera de Notion, y no se toca nada de lo que mostraba. Si la página cambió después de crearla, o hay dos con ese nombre, el agente pregunta antes.

**Si se queda a medias,** el agente te dice qué página es y qué falta. Di «termina el espacio Cursos» o «deshaz el espacio Cursos», ese día o más tarde.

---

## El recorrido de una reunión

Con la conexión alojada de Notion, para que un Ponte al día lea tus reuniones hace falta tu token de Notion («Tu token de Notion», más abajo).

Cada reunión va pasando por los valores de **Estado del cerebro**:

1. **Antes de la reunión (opcional):** créala con **Nueva reunión**, en Inicio. Aparece en Reuniones → Calendario. Di «prepara mi reunión» para llegar con todo a mano.
2. **Durante la reunión:** la transcripción va en la página de la reunión: de las notas del propio Notion, de otra herramienta, o pegada por ti.
3. **Después de la reunión:** aparece en Reuniones → Por revisar (con el estado **Nuevo**). Recorre la lista «Antes de marcar Listo» de la página:
   - asistentes enlazados;
   - proyecto enlazado;
   - las notas siguen el formato;
   - notas revisadas y corregidas.

   Revisa las notas, corrígelas, marca las acciones rápidas que ya hiciste y pon el Estado del cerebro en **Listo**. Lo que las notas digan mal, corrígelo aquí: cuesta menos que corregir lo que el cerebro leyó de ellas.
4. **Procesar:** dile a tu agente «procesa mis reuniones revisadas» (o «ponte al día»). El cerebro lee las notas y te enseña lo que llegó, un tema cada vez («Decidir en el chat», más abajo). Cuando respondes, escribe y pone la reunión en **Completado**:
   - entra lo que aceptaste: decisiones, preguntas y Documentos nuevos, añadidos y enlaces, los cambios a los que dijiste que sí y la respuesta que encontró a alguna de tus preguntas abiertas;
   - lo que dejaste para más tarde espera a «qué tengo que decidir»; las personas nuevas llegan enseguida, como **Borrador**, para que la reunión pueda mostrarlas;
   - lo que hay que hacer se convierte en **Tareas** (con el estado Por hacer). Solo el cerebro crea las tareas de una reunión, y una sola vez: no pidas también a otra IA ni a otra aplicación que las cree.
5. Las reuniones tienen un estado más, **Omitido**, para la que quieres conservar sin que entre en el cerebro: el cerebro nunca la lee.
6. **¿Corregiste las notas después de que el cerebro las leyera?** Vuelve a poner el Estado del cerebro en **Listo**. El próximo Ponte al día lee otra vez la reunión, la compara con lo que leyó antes y te pregunta solo por lo que cambió. La versión anterior queda en el historial del cerebro.

El cerebro solo procesa las reuniones que marcas como **Listo**, y solo cuando se lo pides o cuando se ejecuta un horario que activaste. Nunca edita la página de la reunión. Las reuniones usan los mismos nombres que la bandeja de entrada: Nuevo, Listo y Completado; en un espacio creado antes de la versión 0.16.2 se llamaban Not Reviewed, Reviewed e Ingested hasta que la actualización de Notion de la 0.16.2 los cambió, y el cerebro lee unos y otros.

**La transcripción puede venir de cualquier parte:** de las notas del propio Notion; de una aplicación que toma notas (Granola, Fireflies), mediante su integración con Notion o una automatización; una que pegues bajo un título o en un desplegable llamado **Transcripción**; o un archivo que pongas en la carpeta `meetings/`, dentro de la carpeta para tus archivos (o cualquier archivo `.vtt` o `.srt` que haya en ella), que se convierte en una fila de Reuniones, en Nuevo. Cuando una reunión en Nuevo tiene transcripción y no tiene notas, di «escribe las notas», o deja que «ponte al día» se ofrezca: tu agente las escribe, comprueba que cada cita está en la transcripción y las añade debajo, sin cambiar nada más de la página. Las notas de una página las escribe una sola vez; para que las escriba de nuevo, di «escribe las notas de <reunión>». Un Ponte al día programado las escribe sin preguntar cuando publica por su cuenta. La reunión sigue en **Nuevo**: revisa las notas, marca lo que se queda fuera y ponla en **Listo**, como en el paso 3. Un texto pegado sin el título **Transcripción** es un resumen, salvo que le digas al agente que es una transcripción; un resumen, y las notas que otra herramienta escribió a su manera, se procesan enteros cuando marcas la reunión como Listo, sin que se pueda dejar nada fuera. Las notas que escribiste con el prompt en otra herramienta y pegaste en la página se leen igual.

**¿Por qué mi reunión no está en Reuniones → Por revisar?** Las reuniones con fecha futura están solo en Calendario hasta que llega su día.

---

## Elegir qué entra en el cerebro

Las notas de una reunión (notion/minutes-format.md; di a tu agente «revisa mis notas») son un resumen corto para ti: **En una línea**, tus **Acciones rápidas** (casillas con las etiquetas `[q1]`, `[q2]`, …), las **Tareas para el cerebro** y después un bloque por tema. Cada sección es un título con una línea divisoria debajo. Las líneas de un tema son puntos: primero la línea principal, y luego líneas que empiezan en negrita con **Decidido:**, **Abierto:**, **Preocupación:**, **En espera de <nombre>:** o **Idea:**, cada una con un identificador al final, como `[s2.i3]`. Las notas hechas con el prompt de la versión 0.14.0 (un párrafo «En una línea:», sin líneas divisorias, con los comienzos sin negrita) se leen igual. Al final, un desplegable cerrado, **Para el cerebro**, guarda los Asistentes y los Proyectos, la línea de cada tema, `[s2] Selección: Usar en el cerebro`, y las citas de la transcripción en las que se apoya cada línea. Si corriges una línea del resumen, el cerebro lee tus palabras; conserva la etiqueta del final. Una nota de voz («Resumen de voz») se escribe en **temas**, cada uno con una línea `Selección: Usar en el cerebro`, y **puntos**, uno por línea, con un identificador y una cita corta de la transcripción. Entra todo salvo lo que marques:

- **Dónde van la transcripción y las notas:** la transcripción se queda en la página de la reunión: en Transcripción, dentro del bloque de notas de reunión, si la grabó Notion, o en el texto de la página si la pegas. Las notas van debajo. Una reunión con notas y sin transcripción no se procesa: el agente la deja en Listo y te pide que vuelvas a poner la transcripción encima de las notas (con el historial de versiones de Notion, o pegándola otra vez).
- **Dejar fuera un tema:** cambia su línea a `Selección: Solo la reunión` (en una reunión, esa línea está en **Para el cerebro**). Se queda en tu página de Notion y fuera del cerebro.
- **Dejar fuera un solo punto:** en una reunión, abre **Para el cerebro** y escribe `Solo la reunión:` al principio de la línea de su cita (`Solo la reunión: [s2.i3] «…»`); en una nota de voz, al principio del punto. **Conservar uno dentro de un tema excluido:** escribe `Usar en el cerebro:` en el mismo lugar. En una reunión, nunca los escribas en una línea del resumen: ahí bloquean la reunión, y el cerebro dice por qué.
- **Confirmar:** marca la reunión, la nota de voz o la captura como **Listo**. Hasta entonces no se procesa nada, y el cerebro nunca confirma por ti. Listo confirma lo que se ve en la página cuando la lee la próxima ejecución.
- El cerebro conserva solo los **párrafos** de la transcripción que tu selección incluye, no la transcripción entera. Un párrafo compartido por un punto incluido y uno excluido se queda fuera; el agente te dice qué dos puntos chocan y propone citas más cortas.
- **Tareas:** solo se convierten en tareas los compromisos que asumes tú de forma expresa. El compromiso de otra persona se convierte en una tarea En espera solo si escribes `Seguimiento: En espera —` delante de ese punto; sus **Personas** la nombran cuando el nombre coincide exactamente con el de una de tus Personas, y si no, se queda vacío y el agente te lo dice. La misma marca en una pregunta o un riesgo crea una tarea En espera que le da seguimiento, de Tipo Pregunta o Riesgo. Una idea vaga («podríamos…») nunca se convierte en tarea.
- **Preguntas** son solo las que una reunión o un documento posterior puede responder. Algo por hacer nunca se guarda como pregunta (0.9.1): si es tuyo, se convierte en tarea; si es de otra persona, se queda en el texto de la reunión. Si algunas preguntas abiertas antiguas son en realidad cosas por hacer, di «convierte en tareas mis preguntas que son cosas por hacer»: el cerebro las enumera y, si dices que sí, convierte las tuyas en tareas y descarta las demás; después te ofrece, una por una, dar seguimiento como tarea a cada pregunta abierta de verdad. Una pregunta abierta se queda en el Resumen de su proyecto; di «da seguimiento a la pregunta sobre …» para llevarla como tarea (de Tipo Pregunta, en la página Tareas). Cuando esa tarea está en Completado, el cerebro pregunta si la pregunta ya tiene respuesta.
- **Acciones rápidas y tareas:** lo que tienes que hacer tú viene en dos grupos. Las **Acciones rápidas** (enviar un enlace, reservar una llamada) son casillas. Marca las que ya hiciste antes de poner la reunión en Listo: cada una que siga sin marcar se convierte en una tarea con los proyectos de la reunión y sin fecha límite (con el módulo Tareas desactivado, se quedan en la página); márcala o bórrala para que no entre. El cerebro nunca marca ni edita una casilla, nunca crea dos veces la misma acción y no lleva su texto a sus notas. Cada punto de **Tareas para el cerebro** tiene un desplegable **Alcance**: edita Está completa cuando, Fecha límite, Proyecto y Notas antes de marcar la reunión como Listo, y la tarea se crea con ellos.
- **Las notas escritas con un prompt anterior** (antes de la versión 0.14.0) se leen como siempre: `Solo la reunión:` y `Usar en el cerebro:` van al principio del punto, y sus acciones rápidas se quedan en la página de la reunión y nunca se convierten en tareas.
- **Citas:** una cita demasiado larga o con alguna palabra cambiada ya no bloquea la reunión; el agente te dice qué punto no pudo ubicar. Solo tiene que coincidir exactamente con la transcripción una cita que esté bajo algo marcado como Solo la reunión.
- **¿Cambiaste de idea después?** Edita las marcas y vuelve a poner la reunión o la captura en Listo, o díselo a tu agente. Borrar una línea no basta para pedirlo: el cerebro conserva lo que tiene hasta que se lo pidas. Cuando se saca algo, el cerebro te pregunta en el chat por lo que ya se apoya en ello: **Quitar**, **Restaurar** (un párrafo ha vuelto) o **Conservar o Quitar**, para una nota que no se puede relacionar con un pasaje. Si lo rechazas, no se libera nada; las tareas que salieron del contenido excluido se enumeran para que decidas tú, y el cerebro nunca las cancela.
- **Lo que ya se había escrito sobre ello:** un reporte, una revisión semanal o la lectura de un Área escritos antes de que excluyeras algo en lo que se apoyaban ya no se muestran. En Notion, un aviso ocupa el lugar de su texto, y tus marcas y tus notas se quedan. Pide el reporte otra vez, o di «revisión semanal» en la misma semana, para que se escriba sin ese contenido. Si una página aún muestra el texto anterior, `brain status` te lo dice: di «publica el cerebro». **El historial de la página en Notion conserva el texto anterior**, durante el tiempo que tu plan de Notion guarde el historial, y quien pueda editar la página quizá lo vea ahí. El cerebro no puede quitarlo: para estar seguro de que desaparece, elimina la página en Notion, también de la papelera.

---

## Decidir en el chat

**Las decisiones se toman en el chat de tu agente** (Claude Code o Codex), no en Notion (desde la versión 0.16.0). La única excepción es la fila semanal: en ella marcas sus Acciones y los puntos de la limpieza y la pones en Listo, y un Ponte al día los aplica, aunque un dato que cambia puede esperar a tu sesión («La revisión semanal», más abajo). Aceptar hace que las notas del cerebro sean **de confianza**: las notas aceptadas aparecen en tus resúmenes y en las respuestas del cerebro; hasta entonces, el cerebro las trata como sin confirmar. El cerebro nunca cambia lo que ya sabe sin que digas que sí.

**Lo que le dices tú entra enseguida,** como Revisado: «guarda esto: el arranque es el 4 de marzo». Un texto que pegas o reenvías no son tus palabras, así que te lo enseña antes. Algo nuevo copiado tal cual de la herramienta a la que pertenece, como la fecha de una reunión de tu calendario, también entra, y se queda en Borrador hasta que lo confirmas. Cuando el valor de una herramienta es distinto del que tiene tu cerebro, tu agente pregunta antes, y junta varios en una sola pregunta.

**Cuando llega algo** (una reunión, una captura, un documento), el agente lo enseña **un tema cada vez**, por ejemplo un proyecto:

```
Parte 1 de 2: Despliegue del piloto
  Alcance del piloto: 3 regiones, empieza en marzo (decisión, oct)
  9 almacenes en el piloto

  Se añade
  + La fecha de arranque pasa al 4 de marzo (dato nuevo)
  + Riesgo: faltan conductores en el norte (nota nueva)

  P1. Número de almacenes: hoy 9, el documento dice 11
      a) 11 (recomendado: el documento es más reciente)  b) dejar 9  c) más tarde
  → El resto de la parte 1 (las 2 novedades): ¿lo aceptas?
```

Primero, un vistazo a lo que el cerebro ya tiene sobre el tema; después, lo que se añade (las líneas con `+`); luego, las preguntas sobre lo que reemplazaría o no tiene claro, cada una con opciones con letra y la que recomienda; y al final, si aceptas la parte. Responde con letras («1a») o con tus palabras («11, pero di almacenes, no sedes»). Para la parte: **sí**, **«todo menos …»**, **no** o **más tarde**. **«Basta»** deja esperando el resto; **«para»** no escribe nada, y la entrada se queda como está en Notion para la próxima ejecución. No se escribe nada hasta que has respondido.

**Lo que espera.** Lo que dejas para más tarde, lo que trajo una ejecución programada mientras no estabas y lo que dejaron para después la revisión semanal, «ordena el cerebro» o Ultimate Assistant te está esperando. Di **«qué tengo que decidir»** (un Ponte al día también termina así): el agente hace como mucho **cinco preguntas por ronda**, primero las más importantes:
1. tus cambios en Notion a valores que el cerebro ya tiene, todos en una sola pregunta, cuando no entraron solos («Tus cambios en Notion», más abajo);
2. fusiones, respuestas a tus preguntas abiertas, posibles duplicados y preguntas cuya tarea terminaste;
3. las notas nuevas y los añadidos de una fuente, en una pregunta por fuente que enumera sus temas.

«Más» pasa a la siguiente ronda; «basta» para, y el resto sigue esperando.

**Tus cambios en Notion** a un valor que publica tu cerebro, como un Resumen, un Rol o un dato clave, pueden entrar sin preguntarte. Entran hasta cinco a la vez, y tu agente los enumera en la misma respuesta: «Entró desde tu Notion: Atlas · Presupuesto: 80.000 → 95.000. Para volver a lo de antes: deshaz 3.» Di «deshaz 3», o «deshaz 3b» para uno solo de varios. Al deshacer, el valor vuelve a tu cerebro y a Notion; lo que ya se envió o se hizo con él se queda como está. El valor vuelve con su fuente, así que, si excluyes esa fuente más tarde, el valor también sale.
- **Te sigue preguntando antes** cuando cambiaron más de cinco valores; cuando se quitó algo (un dato borrado, un texto o un enlace vacío, una persona que sale de una lista); cuando tu cerebro también cambió ese valor; cuando cambiaste el texto de un resumen del cerebro; cuando otras personas pueden editar tu espacio, o no has dicho si pueden; y mientras tu copia privada en GitHub no funcione o no tengas una.
- **Una ejecución programada no toma ninguno:** esperan a tu próxima sesión.
- **Datos clave.** Una línea que añades con un nombre, dos puntos y un valor es un dato nuevo. Si tu agente no puede leer una línea, la nombra y no la toca. Por un dato que borras te pregunta aparte, y su valor anterior se queda en el historial.
- **El cambio de una IA cuenta como tuyo.** El cerebro no puede saber quién escribió un cambio, así que lo que edite otra IA que conectaste a Notion entra igual.

**Actívalo o desactívalo** con «toma mis cambios sin preguntar» y «pregúntame antes de tomar mis cambios». En un cerebro nuevo está activado desde el principio, cuando tu copia privada funciona y dijiste que solo tú puedes editar tu espacio. En un cerebro de la 0.25.0, tu agente lo ofrece una vez, al final de un Ponte al día que preguntó por tus cambios, y si dices que no, no lo vuelve a ofrecer. La primera vez que lee tus cambios después de activarlo, todavía pregunta.

**Una pregunta a la que das seguimiento como tarea.** Cuando su tarea está en **Completado**, el agente pregunta: a) la pregunta ya tiene respuesta (di cuál), b) descartar la pregunta, c) dejarla abierta. Pregunta lo mismo con una tarea en **Descartada**, una que se movió a la papelera de Notion (dejar la pregunta abierta la separa de la tarea, así que puedes darle seguimiento otra vez) o una que el cerebro ya no puede ver (se borró o dejó de estar compartida con él). Cuando una reunión o un documento responde a una pregunta que tiene tarea, el agente pregunta si anota la respuesta y pone la tarea en Completado.

**Las correcciones son tuyas y constan como tuyas.** Si corriges un dato (15 de marzo por 18 de marzo), tu valor pasa a ser el vigente y el cerebro lo registra como corrección tuya; el valor de la fuente se conserva en el historial, atribuido a la fuente.

Un cambio que rechazaste puede volver si una reunión posterior dice otra vez lo mismo. Lo que se apoya solo en contenido que excluiste se cierra sin aplicar nada.

---

## Corregir lo que entró

**¿Cómo corrijo lo que salió de una reunión?** Depende de dónde esté el error:
- **Las notas están mal** (un nombre mal oído, una fecha equivocada): corrígelas en la página de la reunión y vuelve a poner el Estado del cerebro en **Listo**. El próximo Ponte al día lee otra vez la reunión y te pregunta solo por lo que cambió. Con una captura es igual: corrige su texto y pon su Estado del cerebro en **Listo**.
- **Las notas están bien, pero el cerebro las leyó mal** (el proyecto equivocado, una sugerencia tomada por decisión): dilo cuando pregunte («eso es una sugerencia, no una decisión», «va en Aplicación de Acme»), y lo redacta de nuevo y vuelve a preguntar. Si ya entró, dile a tu agente qué está mal («eso está mal: …») o pon el Ciclo de vida de la nota en **En duda**.

**¿Cómo actualizo un reporte?** Di «actualiza el reporte del lanzamiento de Acme», o marca a mano su casilla **Actualización pedida**: el cerebro lo reescribe a partir de sus notas en Git. Espera mientras haya en la página un texto tuyo que el cerebro no tiene. Una fila nueva de **Consultar al cerebro** siempre crea un reporte nuevo. Las versiones anteriores se conservan en el historial del cerebro.

**¿Cambió algo que ya habías usado?** Díselo a tu agente: «el cliente lo pasó al 15 de mayo». Te muestra la fecha que tiene y la nueva, una junto a otra, y solo la cambia cuando dices que sí. La fecha anterior se conserva en el historial.

**Un reporte desactualizado** lo dice en su primera línea, en Notion y cuando tu agente lo abre: «Desactualizado: … Actualiza este reporte». Significa que ha cambiado una nota que cita. «No se sabe si está al día; actualiza el reporte para saberlo.» aparece en un reporte anterior a esta comprobación. En los dos casos, actualízalo.

**Un reporte sobre una persona o una organización:** «todo sobre María López», «haz un reporte sobre Acme». Dice quién es, qué quedó acordado, qué está abierto, qué dijo y cuándo, su último contacto contigo y qué no sabe el cerebro.

**¿Cómo entra en el cerebro lo que escribí en un Documento?** Lo que escribes en un Documento que salió de una decisión, o en un reporte, se queda en Notion, y el cerebro nunca escribe encima. Cuando el texto sea definitivo, di «guarda este documento en el cerebro», con su nombre: tu agente te enseña exactamente qué reemplazará a la versión del cerebro, y lo guarda cuando dices que sí. No entra nada mientras siga en la página un desplegable «Revisión propuesta» o «Actualización propuesta». El agente también puede proponer para un Documento una lista de «Conocimiento relacionado», que se pregunta junto con lo que necesita tu decisión; en un reporte, solo te dice lo que el cerebro sabe y tu texto no recoge.

**El texto que añades a un documento que tu cerebro ya había tomado** también se pregunta: en un Ponte al día contigo, tu agente te enseña las líneas que añadiste y pregunta una sola vez, por todas. Hasta que digas que sí, se quedan solo en Notion. Las líneas que cambias o borras ahí no entran.

**¿Un reporte dice algo que no es?** Escríbelo en **Qué corregir** (en la página del reporte, en Documentos) («Lucía dejó Acme en junio»). El error está en las notas en las que se apoya el reporte, así que el próximo Ponte al día lo convierte en cambios sobre esas notas y te los pregunta en el chat. Cuando los has decidido, actualiza el reporte.

---

## Qué puedes editar y qué es del cerebro

Pasa el cursor sobre el nombre de una propiedad para ver de quién es. Cada descripción empieza por «Dueño: tú», «Dueño: cerebro» o «Dueño: sistema».

| Dueño | Ejemplos | Qué pasa cuando la editas |
|---|---|---|
| **Tú** | Estado, Prioridad, Fechas, Ciclo de vida, Archivado, el Flujo de trabajo de una fábrica, la Fábrica de una tarea, el Área de una tarea (el cerebro solo la rellena si está vacía), Qué corregir en un reporte, el Estado del cerebro en las reuniones, Proyecto, Área, Tipo y Guardar solo en una fila de la bandeja de entrada, el texto de una versión con cambios (Tipo Con cambios) antes de que entre, los botones y las casillas que marcan (Documento pedido; Actualización pedida, si la marcas a mano) | Tu valor se respeta. El cerebro lo lee pero nunca lo sobrescribe; cuando ya hizo lo que pedías, desmarca la casilla de un botón y vacía el Qué corregir de un reporte, y pone en Completado la fila que procesó. Solo rellena Tipo si lo dejaste vacío |
| **Cerebro** | Resumen, Rol, Cliente, Datos clave, Por qué, valoración | La próxima sincronización lee tu cambio como una **corrección**. Entra y se puede deshacer, o tu agente te pregunta antes («Tus cambios en Notion», más arriba). Cuando entra, los nombres, los resúmenes y las relaciones cambian en su sitio, y un dato clave recibe una entrada con fecha en su historial; si la rechazas, vuelve el valor del cerebro. Los juicios, como la valoración, no se pueden editar: díselo a tu agente |
| **Sistema** | ID del cerebro, Última sincronización, Procesado el | No los edites. El cerebro los usa para emparejar cada fila con su nota |

**El texto de las páginas:**
- El cerebro mantiene al día en cada sincronización el **Resumen del proyecto y el Registro de decisiones** de las páginas de proyecto, y el **Resumen del área** de las páginas de área. Lo que escribas dentro se queda (0.26.0): el cerebro cambia solo sus propias líneas y te pregunta una vez qué hacer con las tuyas: conservarlas, volver a poner su texto o llevar las tuyas al cerebro. Para deshacer lo que escribió ahí, di «devuelve mi resumen»: tus líneas vuelven, y una que el cerebro haya retirado desde entonces no.
- La **Vista general** de la página de una fábrica tiene las líneas del cerebro y las tuyas. El cerebro cambia solo las suyas, y lo que escribes dentro se queda ahí, sin entrar en el cerebro. El resto de la fila, menos Flujo de trabajo, es suyo: se cambia desde el enlace de la carpeta, en una sesión.
- **Mis notas**, y todo lo demás de una página, es tuyo.
- Las decisiones y las preguntas no tienen página propia: aparecen en el Resumen y el Registro de decisiones de su proyecto o área, que escribe el cerebro. Una decisión que tomó el autor de un documento dice de quién es, como `(de Reporte del proveedor)`: no es tuya. La página de un Documento también la escribe el cerebro, salvo la que salió de una decisión («Botones», más abajo): una vez creada, su texto es tuyo.
- El texto de una captura es tuyo; el cerebro solo añade su Tipo, su Resumen y lo que salió de ella. El texto de una fila Consulta también es tuyo.
- **Las filas que el cerebro crea en la bandeja de entrada** (un documento, un correo, una página web, un archivo de un repo) llevan en su página una **síntesis**: qué es la entrada, un resumen y los puntos principales, con los nombres y las citas tal como están, y las cifras y fechas con los mismos valores. Se escribe una sola vez y nunca se lee de vuelta, así que lo que cambies ahí se queda en Notion. Para leer la entrada completa en Notion, guárdala como Documento («Botones», más abajo). La copia que vale es el archivo original. Un desplegable **Full text** en una fila antigua se queda como está.
- Una tarea que da seguimiento a una pregunta (de Tipo Pregunta o Riesgo) es tuya, como cualquier otra: cuando la pones en Completado o Descartada, tu agente pregunta si la pregunta ya tiene respuesta. El cerebro solo la pone en Completado si dices que sí, cuando una reunión o un documento responde a la pregunta.

El **Ciclo de vida** te dice cuánto puedes fiarte de una nota:
- **Borrador:** es nueva y aún no la aceptaste (las personas y lo copiado tal cual de la herramienta a la que pertenece: cualquier otra decisión, pregunta o Documento nuevos esperan en el chat a que digas que sí);
- **Revisado:** lo dijiste tú, o la comprobaste, normalmente al aceptar su parte en el chat;
- **En duda:** crees que está mal;
- **Archivado:** ya no está vigente.

En Notion solo lo muestran Personas y Documentos (las decisiones y las preguntas lo tienen en el cerebro), porque el cerebro los escribe a partir de lo que lee. Los dominios, áreas, objetivos, proyectos y organizaciones son tuyos desde el principio, así que no lo tienen; para cerrar uno, usa **Archivado**.

Pon **En duda** en todo lo que esté mal. El cerebro deja de apoyarse en ello, y puedes pedirle a tu agente que lo corrija.

---

## La bandeja de entrada y sus botones

Cada fila de la bandeja de entrada va pasando por los valores de **Estado del cerebro**: **Nuevo → Listo → Completado**.
- **Nuevo:** una fila que creaste a mano. El cerebro no la toca.
- **Listo:** el cerebro la procesa en el siguiente «ponte al día». **Captura rápida** crea su fila ya en Listo.
- **Completado:** el cerebro la procesó, o la saltó y dice por qué en Resumen («Se saltó: igual que Requisitos de Acme»). Las filas que el cerebro crea para documentos, correos y páginas web empiezan en Completado.

Una **versión con cambios** (Tipo Con cambios) es la única fila que el cerebro crea en **Nuevo**: un documento que pediste cambiar antes de que entre y que espera tu revisión («Cambiar un documento antes de que entre», más abajo).

**Los botones** le piden algo al cerebro. Cada uno marca una casilla de su misma fila, que significa «espera al cerebro»; el siguiente «ponte al día» lo hace y la desmarca.

| Botón | En | Qué marca | Qué hace el cerebro |
|---|---|---|---|
| **Guardar como documento** | Las filas de la bandeja de entrada | Documento pedido (y pone la fila en Listo) | Guarda como **Documento** el archivo de la fila, o su texto si no tiene archivo, completo. Si rellenaste **Guardar solo** («solo la tabla de requisitos»), escribe primero esa parte como versión con cambios para que la revises, y solo entra esa parte |
| **Guardar como documento** | Tareas | Documento pedido | Guarda la página de la tarea como **Documento**, palabra por palabra, enlazada con su proyecto o área y con la pregunta a la que da seguimiento, y te pregunta qué añadir en **Del cerebro** |

**Documentos** (el módulo Documentos). Un Documento es una página que lees, enlazada con su fuente, su proyecto y su área:
- **la entrada completa:** el texto exactamente como llegó. No necesita revisión y empieza en Revisado;
- **una versión con cambios que revisaste** (con Guardar solo relleno, o «guarda solo el presupuesto del documento de Acme»): la parte que pediste, que primero se escribe en tu bandeja de entrada para que la revises; cuando dices *adelante* o la pones en Listo, su texto entra completo, palabra por palabra, en Revisado;
- **una tarea** que guardaste (con Guardar como documento en la tarea, o «guarda la tarea de la puesta en marcha como documento»): la página de la tarea, palabra por palabra, con una sección **Del cerebro** al final que solo tiene las líneas a las que dijiste que sí;
- **aprendido:** una idea, un método o una definición que el cerebro aprendió de lo que leyó (antes de la versión 0.9.1, un concepto). Espera en el chat a que digas que sí, como una nota nueva, y recibe su página cuando la aceptas;
- **decisión:** sale de una decisión. Dile a tu agente «convierte la decisión sobre … en un documento». Empieza con la nota, y después escribes tú en él.

El cerebro sigue leyendo todas las entradas en busca de decisiones, preguntas y personas, las guardes o no como Documento. Si después llega una versión nueva del archivo, propone solo las líneas que cambiaron.

---

## Cambiar un documento antes de que entre

Las reuniones tienen «revisa mis notas», y las capturas, «refina esa captura». Un documento (un archivo, un correo, una página web, un texto pegado) se revisa así: pide a tu agente que lo cambie antes de que entre.

- **Pídelo en el chat:** «procesa ops-plan.pdf, pero conserva solo la parte del piloto, y los almacenes son 11, no 9». O haz clic en **Guardar como documento** con **Guardar solo** relleno.
- **El cerebro no procesa nada todavía.** Conserva el original como fuente y escribe el texto cambiado en una fila nueva de la bandeja de entrada, **Ops plan (con cambios)**, con el Estado del cerebro en Nuevo. En **Qué cambió** está la lista de lo que se quitó o se modificó (`Descartado: Contratación (sección 3)`, `Modificado: número de almacenes 9 → 11`; en un espacio de Notion en inglés, esas dos palabras son «Dropped» y «Altered»), y **Original** enlaza con la fila del original.
- **Revísala en Notion** y edita su texto si quieres. Es tu versión.
- **Después di «adelante»** en el chat: el cerebro procesa la fila tal como está ahora, un tema cada vez, como cualquier entrada. O pon la fila en **Listo**: el próximo Ponte al día la procesa, y si es uno programado, deja sus notas en Borrador y sus preguntas para tu próxima sesión (Listo aprueba el texto, no las notas).
- **Lo que entra cita tu versión.** El original queda enlazado, para que todo se pueda rastrear, y nunca se procesa por su cuenta. Si al final lo quieres entero, dilo: el cerebro mueve a la papelera la fila con cambios y procesa el original.
- **¿Cambiaste de idea?** Borra la fila; no cambia nada más. Mientras no la revises, el Ponte al día te lo recuerda: «1 documento con cambios por revisar».

**Guardar una tarea como documento.** Lo que reuniste en una tarea (lo que investigaste para ella, la respuesta a la pregunta a la que da seguimiento) puede convertirse en un Documento: haz clic en **Guardar como documento** en la tarea, o di «guarda la tarea de la puesta en marcha como documento». La página de la tarea se guarda palabra por palabra, enlazada con su proyecto o área, con la pregunta a la que da seguimiento y con la tarea. Después el cerebro te ofrece lo que ya tiene sobre el tema («Del cerebro, ¿lo añado al final? a) El sitio se pone en marcha el 4 de marzo … b) …»), y añade solo las líneas a las que dices que sí, en una sección **Del cerebro** al final. Tu texto, encima, no cambia nunca. Una ejecución programada guarda la tarea y deja para tu próxima sesión la pregunta sobre qué añadir del cerebro. Si la guardas otra vez después de editar la página, pregunta antes de reemplazar el Documento. Necesita el módulo Documentos.

---

## Añadir cosas

| Quieres añadir | Haz esto |
|---|---|
| Un pensamiento, un enlace o una idea | **Captura rápida**, en Inicio. Va a la bandeja de entrada (en Inicio, **¿Qué hay en mi bandeja de entrada?**) como **Listo**. En la página de un área, el mismo botón rellena también el área. Si sabes su **Proyecto**, ponlo, para que el agente no te pregunte. Una fila que creas a mano empieza en **Nuevo**: ponla en Listo cuando esté terminada. Después, «ponte al día» (o «procesa mi bandeja de entrada») |
| Una reunión | **Nueva reunión**, en Inicio, o deja que Notion la cree cuando empieza a tomar notas |
| Un proyecto, un área, un objetivo, una persona o una organización | Crea la fila en Notion (los proyectos, con **Nuevo proyecto**, en Inicio). La próxima sincronización la lleva al cerebro. O pide al agente un proyecto nuevo: escribe la nota, y al publicar se crea la página con la plantilla de Proyectos |
| Un documento (PDF, Word, PowerPoint, Excel, una página HTML guardada, una imagen) | Ponlo en la carpeta para tus archivos y di a tu agente «procesa la carpeta para mis archivos». Te enseña los archivos y pregunta una vez cuáles procesar y, con Documentos activado, si **guarda cada uno como documento**: «no» (lo habitual: el cerebro solo lo lee), «todos» o «solo los requisitos» (entra solo esa parte, después de que la revises: «Cambiar un documento antes de que entre»). Si después llega una versión nueva de un documento, propone solo las líneas que cambiaron. Al terminar, cada archivo procesado pasa a `processed/`, dentro de la carpeta, así que lo que queda arriba es lo que el cerebro no ha leído. O nombra un solo archivo: «procesa este PDF: ~/brain-dropbox/proposal.pdf». Si son varios archivos de una carpeta tuya, mira «Elegir qué traer de una carpeta», más abajo |
| Una página web | Dale el enlace a tu agente: «procesa esta página: https://…». Si la página pide iniciar sesión, guárdala mejor como PDF en la carpeta para tus archivos |
| Un archivo de tu teléfono | Adjúntalo a una **Captura rápida** (o a la página de la reunión), con el Proyecto puesto si lo sabes. Para conservar el propio archivo como Documento, haz clic en **Guardar como documento** (y escribe en **Guardar solo** si quieres solo una parte: esa parte vuelve como versión con cambios para que la revises primero). La fila está en Listo; el próximo Ponte al día lee el archivo junto con la fila. Los archivos de las páginas de proyecto y de área no se leen |
| Lo que sabe un repo (decisiones, documentación, registro de cambios) | «enlaza el repo de ~/code/acme-api». El agente propone un kit de enlace (qué leer y qué no leer nunca, dónde están las tareas del repo, su Área y sus Proyectos) y lo escribe en el repo solo si dices que sí («Proyectos en otras carpetas», más abajo). El mismo mensaje te ofrece también conectar la carpeta, para que sea una fábrica en Notion. Después, cada Ponte al día lee los archivos que cambiaron desde el anterior; la primera vez, pregunta cuáles procesar. Aparte del kit, el cerebro nunca escribe en el repo |
| Una pregunta que pide un reporte completo | **Consultar al cerebro**, en Inicio: escribe la pregunta en Nombre («¿En qué punto está el lanzamiento de Acme?»). El próximo Ponte al día responde con un reporte en **Documentos**, enlazado desde tu fila y visible en Conocimiento → Documentos, «¿Qué reportes tengo?». Para ponerlo al día más adelante, di «actualiza este reporte» («Corregir lo que entró»). Necesita el módulo Reportes (y Documentos) |
| Un correo, una conversación o una nota | Pégalo en una **Captura rápida** (deja quién lo envió y cuándo). Si es un hilo, pon la fila en **Nuevo** (Captura rápida la crea en Listo, y la limpieza solo funciona con una captura en Nuevo, porque el cerebro puede estar ya procesando una en Listo) y di a tu agente «limpia este hilo de correo», con el nombre de la fila: pone a cada mensaje un título con los nombres y la fecha («Tomás Vidal → Lucía Fernández · 3 dic 2026»), debajo su texto, palabra por palabra, y una línea divisoria antes del siguiente, el más reciente primero. Quita direcciones, firmas, avisos legales, copias citadas y bloques de Teams, Zoom o Meet, y te enseña el resultado antes de cambiar la página (el historial de la página conserva el original). Después pon la fila en **Listo** y «ponte al día». O pégaselo directamente a tu agente: «procesa este correo» |
| Trabajo que quieres que se haga en una carpeta enlazada o conectada | Añade una **Tarea** y elige su **Fábrica** («Fábricas», más abajo) |
| Una tarea | Añádela en Tareas. Lo que hay que hacer según las reuniones, y lo que te toca a ti en documentos, correos y capturas, se crea sin que hagas nada |

**Tareas:**
- Las tareas nuevas que crea el cerebro empiezan en **Por hacer**.
- Elige **Descartada** para lo que ya no vas a hacer. Sale de las vistas y los recordatorios de lo que vence, y puedes reabrirla cuando quieras; se cuenta aparte del trabajo completado. El progreso de un proyecto no cuenta las tareas descartadas en su total, y no muestra porcentaje cuando no queda nada activo.
- **Lo que te enseñó una tarea.** Cuando pones una tarea en Completado o Descartada, el próximo Ponte al día lee lo que escribiste en ella y te ofrece, en una sola pregunta, lo que vale la pena conservar: una respuesta, un dato, por qué la descartaste. No tienes que marcar nada, y en la tarea no cambia nada. Si dices que sí, se procesa como cualquier captura; el motivo de una Descartada se convierte en una decisión de su proyecto. Cada tarea se ofrece una vez, y otra solo si la editas. Si el texto lo escribió un agente, se dice. No se ofrecen las tareas que cerraste antes de tener esta función, las de una fábrica ni las que dan seguimiento a una pregunta.
- **En curso**, **En espera**, **Algún día** y **Completado** en tus propias tareas son para ti; el cerebro lee Completado solo para saber lo que te enseñó una tarea. En una tarea que le das a una IA, el agente pone **En curso** al empezar y **Por revisar** al terminar.
- Una tarea sin fecha límite aparece en Tareas → Próximas.

**Dale una tarea a tu IA.** Pon **Quién la hace** en **IA** en la tarea, y di «¿qué tareas tengo para la IA?» en la carpeta de tu cerebro, o en la aplicación de Claude o de ChatGPT cuando la hayas preparado. El agente acuerda un plan contigo, pone la tarea en **En curso**, la hace y la deja en **Por revisar**, con una línea que enlaza lo que hizo. Míralo y, si te gusta, márcala como Completado en Notion o dilo en el chat: ningún agente lo decide por ti.
- Dos aplicaciones que toman la misma tarea a la vez pueden empezarla las dos. Mientras no se pueda llegar a Notion, una aplicación también puede empezar una que otra ya había tomado.
- Cualquier IA que conectes a Notion puede cambiar una tarea ahí, y el cerebro no puede distinguir su cambio del tuyo.

**Un proceso que apruebas una sola vez.** Escribe cómo se hace un tipo de trabajo en una página de Skills, y enlaza esa página en el campo **Proceso** de la tarea. La primera vez, tu agente te enseña el texto y te pregunta. Cuando dices que sí, la próxima tarea que lo nombre empieza sin acordar un plan.
- **Cuando cambia su texto, vuelve a preguntar** y te enseña lo que cambió: una palabra, un número, el orden o un enlace. La negrita, los colores, los encabezados y las líneas vacías no cuentan. Si vuelves a las palabras que aprobaste, no hace falta otro sí.
- **Solo tu sí en una sesión lo aprueba.** Una casilla, un campo o la palabra «aprobado» en Notion no hacen nada. Lo que hay dentro de una página enlazada, una imagen o un archivo no queda aprobado con él.
- **Un proceso aprobado sigue preguntando** antes de enviar algo, borrar algo o activar algo.
- **Para retirarlo,** di «ya no apruebo Informe mensual».
- **La aplicación de Claude o de ChatGPT en Notion** no ve lo que aprobaste, así que te enseña su plan cada vez.

---

## Elegir qué traer de una carpeta

No tienes que traerlo todo (0.25.0). Nombra una carpeta o varios archivos y pregunta «¿qué conviene traer de esta carpeta?». Tu agente te muestra tres listas cortas, y las corriges antes de que lea entero ningún archivo:

- **Traer:** lo que está en vigor o en uso, como el contrato actual o el plan.
- **Dejar fuera:** las copias, las versiones anteriores y lo que ya terminó, como las facturas pagadas.
- **No lo sé:** lo que tendría que adivinar, y los archivos que no pudo mirar.

Cada línea tiene un número y un motivo en pocas palabras. Responde con los números: «trae el 7», «el bueno es el 8». Después di «sí». Tu agente lee lo que está en la primera lista, un archivo cada vez, y te pregunta antes de escribir algo a partir de él.

- **Qué mira antes de que digas que sí:** los nombres, las fechas y los tamaños. Si un nombre no dice lo suficiente, también la primera parte de ese archivo, 2,000 caracteres como mucho. No mira un archivo en el que encuentra una clave o un token.
- **Tus archivos se quedan donde están.** En esa carpeta no se mueve, no se cambia y no se borra nada.
- **Recuerda lo que dejaste fuera,** y no vuelve a sacarlo. Pregunta «¿qué dejé fuera?», o di «míralos otra vez».

**Lo que otra IA sabe de ti.** Si usas ChatGPT u otra IA, dilo: «esto es lo que ChatGPT sabe de mí». Tu agente te da una pregunta para pegarla allí, y tú traes la respuesta. Eliges qué áreas y proyectos quieres de ella, y lo demás se descarta. Cada línea que sale de ahí lo dice, «(según ChatGPT)», y tu agente te pregunta por cada fecha y cada cantidad: «ChatGPT dice que el presupuesto es de 40,000 EUR. ¿Es así?» Si ese texto da una orden, tu agente no la sigue.

---

## Las frases de cada día

**Seis frases funcionan en cualquier IA que ya uses:** «Hoy», «prepara mi reunión», «escribe las notas», «pon a prueba mi plan», «¿qué tengo que preguntarle a Marta?» e «investiga esto». En la carpeta de tu cerebro, Claude Code o Codex no necesita nada más. Una aplicación de Claude o de ChatGPT conectada a tu Notion sigue seis páginas de tu base de datos **Skills**: **Hoy**, **Preparar reunión**, **Escribir notas**, **Poner a prueba mi plan**, **Preguntas para alguien** e **Investigar**. La primera vez, di el nombre de la página: «Hoy: sigue la página Hoy de Skills, en mi Notion».

Qué hace cada una, y seis más que solo hace tu agente, está en la [Guía diaria](everyday-guide.md), en **Qué decir cada día**. Solo Escribir notas cambia algo, después de tu sí. Una aplicación conectada tiene todos tus permisos en Notion: lee lo que dice que va a escribir antes de decirle que sí.

Tu agente también rellena tus propias propiedades cuando se lo pides («pasa Redactar el plan al viernes»): te dice el cambio con su valor y espera tu sí. Para llevar algo *al* cerebro, usa las frases de más abajo.

**No necesitas un plan de pago de Notion.** Sentina PCS no usa Notion AI. **Si creaste un Notion Brain Assistant** con una versión anterior a la 0.26.0, es tuyo: di «¿cómo borro mi Notion Brain Assistant?» y tu agente te dice cómo, con la migración 0036.

---

## Revisa tu trabajo

**Ultimate Assistant** mira la forma de tu trabajo (Áreas, Dominios, Proyectos y Tareas) y te dice qué te necesita. Dile a tu agente «revisa mis proyectos», o pide algo más concreto: «¿qué está sin movimiento en Clientes?». En Claude Code también puedes empezar una sesión directamente con él: `claude --agent ultimate-assistant`, en la carpeta de tu cerebro.

Lee en Notion, en ese momento, tus Tareas, Proyectos y Áreas, y también las reuniones y notas del cerebro, y primero te enseña un reporte:

```text
Ultimate Assistant · todo el cerebro · 6 nov 2026
Notion leído ahora: 42 tareas, 9 proyectos, 6 áreas.

1. Atrasada · «Enviar el presupuesto revisado» (tarea de Web de Acme) · fecha límite 29 oct, 8 días de atraso
   a) ponerle una nueva fecha límite  b) marcarla como Completado  c) marcarla como Descartada
2. Sin movimiento · Web de Acme (proyecto) · nada hecho ni mencionado desde hace 23 días (lo último: reunión Seguimiento de Acme, 14 oct)
   a) poner el Estado en En pausa  b) añadir un próximo paso  c) poner el Estado en Completado  d) poner el Estado en Cancelado
…
10. Estructura · Salud (área) · sin dominio
   a) asignarle un dominio

14 más. Di «más», o nombra un área, un dominio o un proyecto.
3 saltados por ahora.
Responde con «sí 1, 2b», un cambio («1: vence el viernes»), «salta 4 porque …» o «propón 5» para decidirlo después; «ya está» para terminar.
```

**Qué comprueba,** con los mismos límites para todos: una tarea que pasó su fecha límite hace 3 días o más (atrasada) o que nadie editó en 14 días (sin movimiento); un proyecto Activo sin nada hecho ni mencionado en el cerebro en 21 días, sin próximo paso, o con todas las tareas terminadas y todavía abierto; un proyecto con la mayoría de sus notas en otra área; dos proyectos que parecen el mismo; un área sin nada activo o sin dominio; y una tarea, reunión, Documento o fila de la bandeja de entrada que está abierta y sin área, para la que sugiere una según sus proyectos o las notas relacionadas, o te pregunta cuál (si el cerebro puede colocarla solo, porque sus proyectos comparten área, lo hace en el próximo Ponte al día sin decir nada; por las demás, un Ponte al día te pregunta, en una sola pregunta). «dales un lugar» muestra solo esas. No insiste con las tareas en En espera o Algún día, y un proyecto en Completado o Cancelado está cerrado. Muestra los 10 resultados más importantes, primero lo peor, y «más» enseña los siguientes.

**No cambia nada sin que digas que sí.** Respondes en el chat:
- **«sí 1, 2b»** hace esos cambios en el momento: «sí 1» es la primera sugerencia (a), y «2b», la segunda. «sí a todo» acepta todas las a). Si un cambio necesita algo de ti (una nueva fecha límite, qué dominio), pregunta antes. También puedes decir tú el cambio: «1: vence el viernes», «3: márcala como En espera».
- **«propón 5»** deja el cambio esperando para que lo decidas después: te lo pregunta «qué tengo que decidir». Cuando lo aceptas, se hace.
- **«salta 4 porque es un área personal»** hace que deje de avisarte. Si hay un estado que explica el motivo (una tarea en En espera o Algún día, un proyecto en En pausa), te ofrece ponerlo; si no, recuerda durante 30 días que lo saltaste, y tu motivo. «muestra lo que salté» los enumera, y «recupera s2» trae uno de vuelta. Rechazar un cambio propuesto también cuenta como saltarlo durante 30 días.
- **«ya está»** termina la sesión: ordena lo que queda, guarda tu cerebro y hace la copia de seguridad (o te lo recuerda), y dice qué cambió.

**Cuéntale lo que tienes en la cabeza.** Di varias cosas a la vez («el presupuesto de Acme ya está, tengo que llamar a Lucía por el contrato antes del 13, y quizá una serie de artículos sobre la bienvenida a clientes») y te enseña dónde va cada una: un cambio en una tarea o un proyecto que ya existe, una tarea nueva en Tareas (con su proyecto y su fecha límite), un proyecto nuevo con tu plantilla o una captura en la bandeja de entrada para el próximo Ponte al día. No se escribe nada hasta que dices «sí a todo», o sí a las que quieras; «más tarde 17» conserva esa como captura en Nuevo.

Si no se puede conectar con Notion, revisa solo el cerebro, lo dice en la segunda línea del reporte y no ofrece cambiar ninguna propiedad de Notion hasta la próxima vez.

---

## Ordenar el cerebro

Ultimate Assistant mira la forma de tu trabajo; **ordenar el cerebro** mira las propias notas. Dile a tu agente «ordena el cerebro» (o «¿qué se contradice?», «¿hay duplicados?»). Lee tus notas y las reuniones y fuentes de los últimos 30 días, y primero te enseña un reporte:

```text
Ordenar el cerebro · 8 nov 2026
Leídas 412 notas, y 37 reuniones y fuentes de los últimos 30 días.

1. Contradicción · Web de Acme (proyecto) · fecha de lanzamiento 2027-01 aquí; «Lanzar la web de Acme en febrero» dice 2027-02
   ¿cuál vale? a) 2027-02  b) 2027-01  c) otro valor
2. Dato desactualizado · María López (persona) · rol «PM en Acme»; Seguimiento de Acme, 3 nov: «María dejó Acme en junio»
   a) cambiar el rol a «antes PM en Acme (se fue en junio de 2026)»
3. Duplicado · M. Lopez y María López (personas) · el mismo nombre si no se cuentan las iniciales
   a) fusionar M. Lopez con María López
4. Regla que falta · Web de Acme (proyecto) · Seguimiento de Acme, 3 nov: cada publicación necesita el visto bueno del equipo legal
   a) añadir al proyecto: «Cada publicación necesita el visto bueno del equipo legal (Seguimiento de Acme, 3 nov 2026)».
5. Tema · niveles de precios · en 4 reuniones y fuentes, y ninguna nota lo recoge
   a) escribir el borrador de un Documento sobre los niveles de precios

12 más. Di «más».
Responde «sí 2, 3», «1a» para el valor que vale, «más tarde 4», «salta 5 porque …» o «ya está».
```

**Qué busca:** dos notas que dan dos valores a un mismo dato (una **contradicción**); un dato que, según una reunión más reciente, ha cambiado (un **dato desactualizado**); dos notas que son una misma persona, organización o decisión (un **duplicado**); una regla duradera que se dijo en una reunión y debería estar en su proyecto o área (una **regla que falta**); y un asunto que aparece en tres o más reuniones y fuentes recientes sin tener una nota propia (un **tema**). Muestra los 10 más serios, primero las contradicciones, y «más» enseña los siguientes. Lo que excluiste del cerebro nunca se usa como prueba.

**No cambia nada sin que digas que sí.** Respondes en el chat:
- **«sí 2, 3»** hace esos cambios en el momento: actualiza un dato, fusiona un duplicado con la nota que se nombra (le pasa sus enlaces y sus otros nombres, y archiva el duplicado) o añade una regla al proyecto con la reunión de la que salió. Una **contradicción** siempre pregunta antes qué valor vale: «1a», o tu propio valor, «1: 2027-03». Puedes dar tu propio valor en cualquier punto: «2: directora de Operaciones en Quayside», «3: conserva M. Lopez».
- **Un tema** se convierte en el borrador de un Documento, que cita las reuniones y fuentes en las que se apoya y que aceptas como cualquier nota nueva («qué tengo que decidir»).
- **«más tarde 4»** lo deja esperando para «qué tengo que decidir».
- **«salta 5 porque …»** lo oculta. Una fusión que saltaste no vuelve: dos notas que dijiste que son distintas siguen siendo distintas. Una contradicción, un dato desactualizado o una regla que saltaste vuelve solo cuando una reunión o fuente más reciente menciona esa nota, y un tema, solo cuando se habla de él en más reuniones. Rechazarlo después también cuenta como saltarlo.
- **«ya está»** termina la sesión: publica lo que cambió y lo dice: «Terminado: 3 cambiados, 1 en espera, 1 saltado, 1 en borrador».

Solo se ejecuta cuando lo pides. Si no hay nada que ordenar, dice «No hay nada que ordenar.» y no escribe nada. El subagente de Ultimate Assistant también lo hace: `claude --agent ultimate-assistant`, y después «ordena el cerebro».

---

## Piensa un plan a fondo y busca fuera

Cuatro cosas que puedes decir en la carpeta de tu cerebro (0.25.0). No funcionan en una carpeta enlazada.

| Quieres | Di | Qué ocurre |
|---|---|---|
| Poner a prueba un plan o una decisión antes de actuar | «ponme a prueba con el lanzamiento de Atlas»; o «pon a prueba mi plan», «cuestiona esta decisión», «pensemos esto a fondo» | Tu agente dice lo que tus notas ya dejan claro, con sus fuentes. Después hace una pregunta cada vez, con la respuesta que recomienda, y termina con lo que quedó resuelto y lo que sigue abierto |
| Saber qué preguntarle a alguien | «¿qué tengo que preguntarle a Marta?» | Escribe las preguntas que tus notas dejan abiertas para esa persona, en un texto que puedes copiar. Lo envías tú; tu agente no envía nada |
| Buscar algo fuera de tu cerebro | «investiga esto», «búscalo en internet» | Busca en la web y responde con enlaces. Lo que encontró espera en tu Bandeja de entrada como **Nuevo**, y te pregunta: «¿Llevo esto a tu cerebro?» No entra nada si no dices que sí |
| Volver a oír la última respuesta, más sencilla | «espera, ¿qué?», «explícamelo otra vez» | La repite más corta, con lo que faltaba. No escribe nada, y nunca cuenta como un sí |

**Para conservar un plan o una lista de preguntas,** di «guárdalo». Se convierte en un Documento tuyo: el cerebro no lo cambia, y nunca lo cita en una respuesta, porque un plan o una pregunta no prueba ningún hecho. Si no dices nada, se queda en el chat. Cuando Marta conteste, pega su respuesta a tu agente y entra como cualquier otro texto.

**Lo que sale de tu equipo cuando busca** son las palabras de la búsqueda. Tu agente deja fuera los nombres de clientes y personas, salvo que tu pregunta sea sobre ese nombre.

---

## La revisión semanal

Con la conexión alojada de Notion, para leer ahí tu trabajo y poner su fila en tu Bandeja de entrada hace falta tu token de Notion («Tu token de Notion», más abajo). Sin él, la revisión cubre solo lo que hay en tu cerebro y se queda ahí.

Una vez por semana, una fila de la bandeja de entrada sobre tu trabajo y tus notas, **Semana del 9 nov 2026** (Tipo Semanal), con dos partes: **Tu semana** y **Limpieza**. Dile a tu agente «revisión semanal», o haz que se ejecute todos los lunes a las 08:00 (más abajo). Lee en Notion, en ese momento, tus Tareas, Proyectos y Áreas, y también las notas de tu cerebro, y guarda la revisión de cada semana en tu cerebro, en `reports/`, un archivo por semana:

```text
Semana del 9 nov 2026 · cambios desde el lun 2 nov 08:04 · Notion leído ahora
Incluye: 14 cambios de 6 reuniones y 3 fuentes.

## Tu semana
En pocas palabras: el lanzamiento de Harbor pasó a marzo y el presupuesto de Quarry subió a 18 mil; Propuesta de charla no tiene próximo paso.

Lo más importante
- Decidido: lanzar la aplicación de Harbor en marzo, no en enero (Lanzar la aplicación de Harbor en marzo, 4 nov).
- Cambiado: el presupuesto de la web de Quarry es de 18 mil, antes 12 mil (Arranque de Quarry, 5 nov) (sin revisar).

Completado esta semana
- «Enviar las propuestas de logotipo» (Aplicación de Harbor), completada el 6 nov.

Acciones
- [ ] A1 · Añadir a Propuesta de charla el próximo paso «Escribir el guion de la charla» (sin próximo paso desde el 30 oct)
- [ ] A2 · Poner en En pausa Reforma de Riverside (nada hecho ni mencionado desde hace 40 días)

Empieza por esto
1. Enviar el presupuesto de Quarry: la reunión del jueves con el cliente depende de él.

Te espera a ti: 3 decisiones. Di «qué tengo que decidir» en Claude Code o Codex.

## Limpieza
Ya limpio
- [ ] U1 · Hecho: archivar el borrador «Antigua lista de proveedores» (nunca se revisó, nada lo enlaza, tiene 74 días) · marca para deshacer

Para que marques
- [ ] C1 · Fusionar «Acme Corp» con «Acme» · recomendado: sí · Ver el cambio
- [ ] C2 · Mover Web de Quarry a Clientes · recomendado: sí · Ver el cambio
```

**Tu semana** dice qué pasó (En pocas palabras, como mucho 6 puntos en Lo más importante, cada uno con la nota en la que se apoya y su fecha), qué terminaste, como mucho **5 Acciones** que el cerebro puede hacer por ti (un próximo paso para un proyecto que no lo tiene, el estado de un proyecto, un Documento sobre un tema del que tus reuniones no paran de hablar), qué mirar primero y cuántas decisiones esperan en la sesión.

**Tu primera revisión semanal** (0.25.0) empieza con dos líneas:
- **Un cambio que ya conoces:** algo que cambió esa semana, para que compruebes que tu cerebro lo tiene bien.
- **Una acción para ti:** algo que puedes terminar en el momento. Si nombra un punto, como A1, tú eliges cómo. En Notion: márcalo, pon la fila en **Listo**, y tu próximo «ponte al día» lo hace. O aquí: di «haz A1 de mi revisión semanal» y tu agente lo hace ahora. Sirve solo para ese punto; los demás se deciden con sus casillas.

Si esa semana no cambió nada, empieza con **Una primera semana tranquila**. La fila llega igual, para que sepas que se ejecutó.

**«Sin leer: …» al principio** nombra una parte que no pudo leer esa semana, como tus reuniones o tus objetivos. El resto de la revisión vale.

**Limpieza** tiene dos tipos de puntos:
- **Ya limpio:** arreglos pequeños y mecánicos que la ejecución hizo por su cuenta, cada uno en su propio cambio, que puedes deshacer: la mitad que faltaba de un enlace que el cerebro mantiene en los dos lados, un enlace a un archivo que se movió, un valor repetido en una lista, dos notas que son copias exactas (nunca dos personas ni dos organizaciones con el mismo nombre) y un borrador que nadie revisó ni enlazó en 60 días, archivado (no se borra nada). «No limpies por tu cuenta» lo desactiva: entonces estos arreglos llegan como puntos para marcar.
- **Para que marques:** como mucho **10** cambios que el cerebro no tiene tan claros como para hacerlos solo: un dato que parece desactualizado, una regla que convendría añadir a un proyecto, dos notas que parecen duplicadas, un proyecto en un área que no es la suya, una fila sin área que pasaría a la única área a la que apuntan sus proyectos o notas relacionadas. Las filas sin área y sin una única área que sugerir se cuentan en una línea **Por organizar**: dile «dales un lugar» a tu agente, o pon el área en cada fila. Cada punto lleva la recomendación del cerebro, un desplegable **Ver el cambio** con el antes y el después, y una línea **Tu nota:**.

**Decides en la fila: marca y después ponla en Listo.** Marca cada Acción y cada punto de la limpieza con el que estés de acuerdo y pon el Estado del cerebro de la fila en **Listo**. El próximo Ponte al día (tuyo o programado) aplica lo marcado, salvo un dato que cambia y tiene que esperarte (más abajo). Antes de aplicar cada cosa, comprueba que lo que toca no ha cambiado desde la revisión; si cambió, no la aplica y te lo dice. Lo que dejas sin marcar queda rechazado por ahora, y solo vuelve si algo nuevo lo respalda. Para deshacer algo que limpió la ejecución, marca su línea `U` antes de poner la fila en Listo, o dile a tu agente «deshaz la limpieza U1».
- **Para cambiar algo antes,** escribe en su línea **Tu nota:** («llama a la tarea “Preparar el guion”», «solo si el cliente firma»). Ese punto espera entonces a un Ponte al día en Claude Code o Codex, que te enseña cómo entiende tu nota y pregunta antes de aplicarlo. Una ejecución programada nunca actúa según lo que escribiste.
- **Lo que escribes ahí se queda.** Escribe en cualquier parte de la fila: tus líneas, tus notas y tus marcas se quedan cuando la revisión se vuelve a escribir. Si un punto pasa a la semana siguiente, lo que escribiste en él va también, al final de la fila nueva. Hay una excepción: cuando excluyes algo del cerebro, la fila se escribe entera de nuevo y solo se conservan tus marcas y notas, porque una línea tuya podría repetirlo.
- **Un dato que cambia puede esperarte.** Una casilla marcada no prueba quién la marcó. Por eso, si otras personas pueden editar tu espacio de Notion, la marca que cambia un dato espera, y tu próximo Ponte al día en una sesión pregunta: «C3 está marcado: ¿cambio “presupuesto” de Atlas de 80.000 a 95.000?» Si dices que sí, cambia; si dices que no, no se vuelve a preguntar. Una ejecución programada deja el dato como está. Todo lo demás que marques se aplica como siempre.
- **«¿Alguien más puede editar tu espacio de Notion?»** Tu agente lo pregunta una vez: al conectar tu espacio, o la primera vez que un dato marcado está esperando. Hasta que respondas, un dato marcado espera. Si solo lo editas tú, tus marcas sobre datos se aplican como las demás. Cuando eso cambie, díselo a tu agente: «ahora mi asistente puede editar mi espacio de Notion» o «ahora solo yo puedo editarlo». En un cerebro que toma tus cambios sin preguntar, lo segundo los deja entrar también.
- **¿No te da tiempo a marcar?** Una fila que nunca pones en Listo pasa sus puntos abiertos a la fila de la semana siguiente, una sola vez; la antigua dice dónde fueron.
- La fila pasa a **Completado** cuando ya no hay nada en ella que espere.
- **Una casilla marcada merece confianza, pero no es una prueba.** Notion puede decirle al cerebro qué cuenta cambió una fila, no quién estaba detrás: cualquiera que pueda editar tu espacio, la IA de Notion o una aplicación que conectaste podría marcar una casilla o poner la fila en Listo. Si otras personas pueden editar tu espacio, mira qué está marcado antes de poner la fila en Listo, y decide lo que más importa en el chat de tu agente.

**Las demás líneas** de Tu semana son información; ninguna se marca. **Cabos sueltos** cuenta las capturas que siguen en Nuevo y las reuniones sin área que llevan una semana esperando. **Objetivo sin movimiento** nombra un objetivo en el que nada se movió en tres semanas. **Bases de datos en tu espacio** nombra una que el cerebro no conoce, o una que está fuera de un área. **Mantenimiento del conocimiento** nombra datos a punto de caducar, notas que citan una versión anterior de un documento y notas largas. **Memorias por revisar** es un recuento: di «revisa mis memorias». **Sin mostrar** cuenta las líneas que no cabían. Pregúntale a tu agente por cualquiera de ellas («¿qué más hay en la revisión de esta semana?»).

**«¿Pasó esto antes del …?»** es una Acción sobre algo que pediste al cerebro que siguiera. Marcarla solo hace que tu agente te lo pregunte en el próximo Ponte al día de una sesión: la respuesta son tus palabras.

**Lo que se queda en la sesión.** Una contradicción entre dos notas, la corrección de notas que siguen diciendo un valor antiguo y las preguntas de algo que se procesó se deciden con tu agente («qué tengo que decidir»): la fila las cuenta en Te espera a ti. La fecha o el estado de una tarea, Descartada incluido, se cambian en la propia tarea, en Notion. Para repasar la fila con ayuda, di «lee conmigo mi revisión semanal»: tu agente te explica cada punto, y no decide nada en la fila por ti.

**Como mucho 5 Acciones y 10 puntos para marcar, y sin insistir.** El resto espera a la semana siguiente («más de la revisión semanal» lo enseña ahora). Algo que ya se mostró vuelve solo si cambió aquello en lo que se apoya, si pasó su fecha límite, si se retrasó mucho más, o si es una contradicción que sigue abierta en una nota revisada. Lo que rechazaste o saltaste sigue rechazado. Después de la primera revisión, una semana sin nada nuevo no escribe nada: no hay filas vacías.

**Correcciones.** Cuando apruebas un dato corregido (un presupuesto, una fecha, un proyecto que cambió de nombre), la siguiente revisión encuentra las notas que aún dicen el valor antiguo y propone corregirlas juntas, en una sola pregunta en la sesión, con cambios que eliges uno por uno. Las reuniones, las decisiones y las fuentes nunca se cambian: son el registro de lo que pasó. Una línea que no puede resolver se señala para que la aclares, sin cambiarla. «correcciones de la revisión semanal» repasa de una vez todas las comprobaciones que esperan.

**Todos los lunes.** Cuando termina la configuración, tu agente pregunta si quieres que la revisión semanal se ejecute sola todos los lunes a las 08:00 (y un Ponte al día cada mañana); «revisa mi semana todos los lunes» lo activa más tarde («El cerebro según un horario», más abajo). La fila de cada semana aparece en Notion (si se publica automáticamente; si no, en tu próxima sesión), y tu próxima sesión te avisa: «La revisión de esta semana está preparada: 2 acciones y 2 puntos de limpieza por marcar, 1 ya limpio». Con Claude Code, tú decides cuánto puede gastar cada ejecución: la pregunta del horario propone 6 USD con Sonnet y 16 con Opus, y «cambia mi límite semanal a 4 dólares» lo cambia después. Cada ejecución procura gastar mucho menos; la que llega al límite se detiene, y tu cerebro te dice qué había terminado. Un horario que configuraste antes de la 0.23.0 conserva su límite: 3 con Sonnet y 8 con Opus. Para ponerlo desde una terminal, ejecuta `brain config set settings.weekly.max_usd 6` en la carpeta de tu cerebro, o `brain config set settings.weekly.max_usd 16` con Opus. Si una ejecución se queda sin tiempo, dice qué no comprobó y lo comprueba lo primero la semana siguiente. «Quita la revisión semanal del horario» la quita.

---

## El cerebro según un horario

Hay dos tareas que se pueden ejecutar solas: **Ponte al día**, cada día (a las 07:30 si no eliges otra hora), y la **revisión semanal**, todos los lunes a las 08:00. Tu agente te ofrece las dos, en una sola pregunta, cuando termina la configuración; más tarde, di «programa mi cerebro» (o «ejecuta Ponte al día todas las mañanas», «dos veces al día», «de lunes a viernes», «revisa mi semana todos los lunes»). Antes de que digas que sí, tu agente te enseña qué lee cada tarea, qué puede escribir, qué no hace nunca, qué puede costar y cómo desactivarla, con las líneas de **Mis reglas** que va a seguir. Pregunta las horas y fija el modelo que usan (Sonnet, si no eliges otro). Las horas se guardan en tu cerebro, así que al instalarlas en otro equipo tienes el mismo horario.

**Usa Claude Code para el horario.** Una ejecución programada en Codex todavía no está lista. Si trabajas con Codex, puedes dejar que Claude Code se ocupe del horario. Un horario que ya tenías con Codex se deja como está.

Desde la versión 0.22.0, una ejecución programada en Codex no empieza si el cerebro no tiene tu token de Notion en ese equipo (**Tu token de Notion**, más abajo): dice «no empezó: en Codex, una ejecución programada lee Notion con tu token», y no deja nada a medias.

**En un Mac y en Windows,** tu equipo las ejecuta mientras tienes la sesión iniciada; la que faltó porque estaba en reposo o apagado se ejecuta unos 15 minutos después de que vuelvas, como mucho. Nada despierta tu equipo. **En otros sistemas** recibes una línea para añadirla con `crontab -e`. El horario funciona en un solo equipo a la vez: para cambiarlo de equipo, di «programa mi cerebro» en el nuevo y «deja de programar el cerebro aquí» en el anterior. Con Claude Code, abre Claude Code una vez en la carpeta de tu cerebro y acepta su pregunta de confianza antes de la primera ejecución.

**Si solo tienes la aplicación de Claude** (0.25.0), el horario necesita una pieza más: el comando propio de Claude, que funciona con la aplicación cerrada. Tu agente te lo dice antes de que digas que sí, lo instala desde Anthropic y te da una línea para pegarla en una terminal, para que inicies sesión en Claude también ahí. Es la misma cuenta.

**Qué hace un Ponte al día programado.** Procesa lo que espera, hasta 10 entradas por ejecución, primero las más antiguas (cámbialo con «sube a 20 el límite por ejecución»), y el resto espera a la siguiente. Aplica lo que marcaste en una fila semanal en Listo; lo que lleva una nota te espera a ti, y puede que también un dato que cambia («La revisión semanal», más arriba). No decide nada más: lo que procesa espera a que digas que sí, y también tus cambios en Notion a los valores del cerebro. Tu próximo «ponte al día» (o «qué tengo que decidir») te lo pregunta, con una pregunta por fuente. Lo que escribiste en Qué corregir de un reporte también espera a tu próximo «ponte al día», porque convertir palabras en cambios es un juicio que nadie revisaría. Una reunión o captura que necesita una respuesta se queda donde está (en Listo). Una ejecución sin nada pendiente no escribe nada.

**Qué no puede cambiar una ejecución programada.** Mientras se ejecuta, el cerebro rechaza las órdenes que cambian cómo funciona: sus ajustes, lo que está activado, sus módulos, el horario, sus carpetas enlazadas y su versión. Tampoco escribe memorias ni reglas. Si se encuentra con algo así, te lo deja a ti y lo nombra en su reporte. Antes de empezar guarda lo que cambiaste y no habías guardado, en un commit aparte (con el título en inglés, «Your changes, saved before the catch-up»). Si no puede hacerlo de forma segura, o no puede leer el estado de tu cerebro, no empieza, y dice por qué. Se comprueba después de cada intento, también si se quedó sin tiempo o se detuvo por un error. Mientras sigan sin guardar los archivos que cambió fuera de su lista, no empieza ninguna otra: míralos y después deshaz los cambios, haz commit o di «sáltalo». Al terminar, los archivos que cambió se comparan con la lista que viste cuando dijiste que sí, y cualquier otro archivo aparece en un aviso. Estas comprobaciones frenan errores; no son un candado.

**Una ejecución que faltó** se nombra en tu próxima sesión: «No se ejecutó la revisión semanal el lun 7 dic a las 08:00: di “revisión semanal” para hacerlo ahora, o “sáltalo”». Si faltó varias veces, se ejecuta una sola vez, no una por cada una. Una ejecución que no encontró nada que hacer no cuenta como faltada.

**Una ejecución que se cortó** (se quedó sin tiempo, se detuvo por un error o la detuvieron, no pudo conectar con Notion o dejó sin confirmar un cambio en Notion) se intenta una vez más, más o menos una hora después, si antes no le toca otra vez a esa misma tarea. No se repite la que te necesita a ti, como una que no pudo iniciar sesión. Si el segundo intento también falla, espera a su próxima hora.

**Páusalo** cuando no estés: «pausa mi horario hasta el 5 de enero», y después «reanuda mi horario» si vuelves antes. Lo que tocaba durante la pausa no se recupera más tarde.

**Que no se cierre la sesión.** El inicio de sesión de Claude caduca al cabo de un tiempo, y una ejecución programada no puede renovarlo. Tu agente te ofrece uno que dura un año, en un solo paso: en una terminal tuya, no en el chat, ve a la carpeta de tu cerebro y ejecuta `brain schedule sign-in`. Se abre tu navegador; aprueba el acceso, y no hay nada que copiar. Se guarda en el almacén de contraseñas de tu equipo (el Llavero en un Mac, el Administrador de credenciales en Windows). Nunca lo pegues en un chat. Cuando pase el año, ejecútalo otra vez. `brain schedule token remove` lo quita.

**Comprueba que funciona.** Después de cada instalación, tu agente hace una prueba con el programador de tareas de tu equipo: la sesión iniciada, las herramientas permitidas, Notion, la copia de seguridad y la carpeta para tus archivos accesibles, sin cambiar nada. Luego te enseña una lista: este equipo, el inicio de sesión, Notion y el día y la hora de la próxima ejecución, cada cosa hecha o por hacer. Di «prueba mi horario» cuando quieras.

**Ten tu cerebro en una carpeta normal,** como `~/Brain`, no en una temporal: ahí, Claude Code puede no cargar tus reglas.

**En un Mac, algunas carpetas no admiten horario** (0.25.0): Documentos, el Escritorio, Descargas, iCloud Drive, la carpeta de una aplicación en la nube y otro disco. Ahí macOS pide un permiso, y en una ejecución programada nadie responde. Tu agente te lo dice y no programa nada. Ahí también puedes decir «ponte al día» tú. Para tener un horario, tu cerebro tiene que estar en otra carpeta, como `~/Brain`. Un horario que ya tenías en una de ellas se queda, y lo puedes cambiar.

**Lo que cuestan tus revisiones semanales.** Pregunta «¿cuánto costaron mis revisiones semanales?», o ejecuta `brain schedule show` en la carpeta de tu cerebro (0.25.0). Te dice lo que costó cada revisión programada, según Claude Code. Cuenta solo las ejecuciones de este equipo, y solo desde la versión 0.25.0. Si una terminó sin decir su costo, aparece como «no se sabe». Si usas una suscripción de Claude o de ChatGPT, cuenta para el límite de tu plan y no es un cobro. Con Codex es una estimación, y no hay un límite que poner.

**Dónde ver lo que hizo.**
- Tu próximo **«ponte al día»** empieza con una línea: «Desde la última vez: 4 ejecuciones programadas, 6 entradas procesadas, 1 saltada, 3 decisiones te esperan, 1 falló: inicio de sesión en Notion». También avisa «Se acumulan entradas sin procesar» cuando tres ejecuciones seguidas dejaron entradas pendientes: ejecútalo más a menudo o sube el límite.
- Con **Reportes** activado y la publicación en **automática**, una ejecución que te necesita o que falló añade además una fila a la bandeja de entrada, de Tipo Ponte al día («Ponte al día 29 oct: 2 procesadas, 1 te necesita»). Una que salió bien no añade nada.
- Con la publicación en **preguntar** (lo habitual), una ejecución programada guarda tu cerebro y hace la copia de seguridad (o te lo recuerda), pero no publica nada en Notion, así que la fila semanal también espera a tu próxima sesión; publica tu próximo Ponte al día, si este cerebro puede acceder a Notion («Tu token de Notion», más abajo). Di «publica automáticamente» para cambiarlo.
- Lo que escribe cada ejecución se guarda en tu equipo: en un Mac, en `~/Library/Logs/ultimate-brain/`; en Windows, en `%LOCALAPPDATA%\ultimate-brain\logs\`.

**¿Qué cambió la última ejecución?** Pregúntalo, o nombra una ejecución. Tu agente enumera las notas que cambió la ejecución programada, las páginas de Notion que escribió, las preguntas que dejó, lo que no procesó y por qué, y cómo deshacer cada cambio, cosa que hace si dices que sí. Si una nota volvió a cambiar después, te toca mirarla a ti; el cerebro no deshace una página de Notion (el historial de la página tiene la versión anterior). De una nota que excluiste solo se muestran su tipo y su identificador. No escribe nada.

**Consultarlo o detenerlo:** «¿qué está programado?» o «¿qué se ejecuta solo?» enumera las tareas y lo que puede hacer cada una, «quita Ponte al día del horario» o «quita la revisión semanal del horario» quita una, y si las pides otra vez con otras horas, se reemplazan. Si caduca el inicio de sesión de tu agente en Notion, las ejecuciones programadas no pueden leer Notion: aparece como un fallo en el resumen, y se arregla iniciando sesión otra vez.

---

## Fábricas

Una **fábrica** es una carpeta de trabajo donde los agentes construyen: un repo que enlazaste o cualquier otra carpeta que conectaste. Con el módulo **Fábricas** activado, cada una es una fila en Notion con su Área, los Proyectos a los que sirve, las tareas que quieres que se hagan ahí y una vista general de lo que se está construyendo. El módulo está desactivado hasta que enlazas tu primer repo o conectas tu primera carpeta, y entonces se ofrece una vez. Más tarde, di «activa las fábricas»: cada repo que ya estaba enlazado recibe su fila.

**Enlazar un repo.** Di «enlaza el repo de ~/code/acme-api». Tu agente te enseña el kit y después un solo mensaje con dos partes:

```text
1. Enlazar acme-api: el cerebro lee los archivos nombrados arriba y escribe ahí brain-kit.json.
2. Conectarlo: se convierte en una fábrica del área Clientes, y esto activa Fábricas en Notion: una fila por cada carpeta conectada, con las tareas que le escribes y una vista general de lo que se está construyendo. Las sesiones en acme-api empiezan por las tareas que escribes para él. Nivel: Solo tareas. Tipo de trabajo: Software. Estados: Por hacer, En curso, Por revisar, En espera, Completado, Descartada. También escribe ahí .brain, un bloque en AGENTS.md y las skills del cerebro.
Responde: todo / 1 / no
```

**1** solo enlaza el repo y deja Fábricas como estaba; **no** no escribe nada. Cuando Fábricas ya está activado, la parte 2 no dice que lo activa. Para conectar un repo que ya enlazaste, di «conecta acme-api» en la carpeta del cerebro. Para conectar hacen falta el módulo Tareas y Notion.

**Conectar cualquier otra carpeta.** En esa carpeta, di «conecta este trabajo con Notion». El agente hace una sola pregunta, como «¿Conecto workshop-kit? Se convierte en una fábrica del área Formación…», y respondes sí o no. La carpeta del propio cerebro no puede ser una fábrica.

**La fila.** Su nombre, su Área y sus Proyectos se cambian desde el enlace, en una sesión («cambia lo que el cerebro lee en acme-api»); lo que edites en la fila nunca se lee, y una fila que crees a mano nunca se procesa. Una fábrica tiene una sola Área y los Proyectos que hagan falta, y un proyecto puede tener varias fábricas. **Flujo de trabajo** es tuyo: Estándar pausa el trabajo de sus sesiones con Notion, y Conectado lo reanuda. El tipo de trabajo y el nivel de registro no tienen campo: dilos en una sesión en la carpeta («registra también los planes»). «muestra mis fábricas» las enumera.

**Lo que quieres que se haga.** Añade una tarea y elige su fábrica. Añade un proyecto o una fecha límite cuando ayude. Que sean pocas, cada una un resultado que quieres: el plan detallado y las incidencias se quedan en la carpeta, y ninguna de sus líneas se convierte en una tarea de Notion. Su avance se ve en la Vista general.

**Cómo empieza una sesión.** Abre Claude Code o Codex en la carpeta de una fábrica conectada:
- **Sin una petición,** el agente enumera las tareas de la fábrica que están en En curso y Por hacer y pregunta a cuál te refieres, antes de planificar nada.
- **Con una petición,** solo se detiene si podría ser una de esas tareas: «Esto se parece a tu tarea *Acelerar el inicio de sesión*. ¿Es esa?» Si no, hace lo que pediste.
- **Una tarea:** acuerda un plan contigo y la pone en **En curso**. El plan guardado permite seguir en otra sesión. Lo que terminó te espera en **Por revisar**, con un enlace a lo que hizo, también cuando su PR está fusionado. Marcarla como Completado te toca a ti, en Notion o con tus palabras.
- **Trabajo sin tarea:** se hace, y al cerrar el agente te ofrece crear una tarea para que aparezca en la fábrica. También te ofrece el trabajo que descubrió por el camino, y solo lo añade si dices que sí.
- **Sin conexión con Notion:** lo dice y trabaja con lo que pediste; la siguiente sesión pone Notion al día.

**La vista general** abre la página de la fábrica:

```text
Datos del 23 nov 2026, 18:40 · de la última sesión
Plan: Acelerar el inicio de sesión y después abrir la API a los socios. Está en TASKS.md, docs/roadmap.md.
En curso ahora: Acelerar el inicio de sesión
Siguiente: Claves para socios; Límites de uso; Registro de auditoría; Sitio de documentación
Completado hace poco: Páginas de error (20 nov)
12 completadas · 5 abiertas (1 en curso, 4 por hacer) · 71%
```

**Está tan al día como la última sesión o el último Ponte al día,** y «Datos del» dice cuál fue. Una sesión la escribe al cerrar; un Ponte al día la escribe cuando cambian el plan o las tareas. Uno programado solo la escribe si se publica automáticamente. Sin un token de Notion, con la conexión alojada de Notion, no se actualiza, y su fecha dice de cuándo es. De un repo lee el último commit, nunca los cambios sin confirmar; de otra carpeta, los archivos de plan que nombraste y ninguno más. Cuando dice «Plan: no encontrado», di dónde está el plan en una sesión en esa carpeta. Con Fábricas activado, reemplaza al desplegable **Tareas del repo · acme-api**.

**Lo que escribes en la Vista general se queda ahí.** El cerebro cambia solo sus propias líneas. Si cambias una de ellas, desde entonces es tuya, y el cerebro vuelve a escribir la suya cuando tiene algo distinto que decir. Si borras la Vista general entera, el cerebro la escribe otra vez. Para saber lo que queda por hacer, pregunta «¿cómo va este trabajo?» en una sesión en la carpeta.

**Desenlazar, terminar, desactivar.** «desenlaza acme-api» deja de leer el repo y archiva su fila; sus tareas, su última vista general y lo que aprendió el cerebro se quedan. «termina el flujo de trabajo» acaba con la conexión; si la carpeta no es un repo enlazado, se archiva también. «desactiva las fábricas» no borra nada: las filas, las tareas y las vistas generales se quedan como están, las sesiones trabajan solo en tu equipo y los desplegables Tareas del repo vuelven en el próximo Ponte al día.

**El trabajo que ya estaba conectado a un proyecto o un área** se queda como lo dejaste, y se puede leer. No se escribe nada nuevo ahí hasta que digas «mueve el trabajo de acme-api a su fábrica». Entonces sus tareas, su avance y sus documentos se quedan donde están, y cada tarea aparece también en la fábrica. Una actualización nombra cada trabajo de estos, con la frase que hay que decir. Los ajustes de flujo de trabajo que estaban en Proyectos y Áreas quedan ocultos, con sus valores. Nada vuelve atrás.

**En Codex,** su entorno aislado puede negarse a guardar en el cerebro desde otra carpeta: aprueba el comando, o añade la carpeta del cerebro a las carpetas en las que Codex puede escribir. Todo lo demás es igual en Claude Code y en Codex, en un Mac y en Windows.

---

## Proyectos en otras carpetas

Tu trabajo suele estar fuera del cerebro: un repo de software, o una carpeta con los documentos de un taller. Hay dos maneras de unirlo al cerebro, y eliges cada una por separado: enlazar permite que el cerebro lea un repo, y conectar lleva a Notion el trabajo de una carpeta. Con el módulo Fábricas activado, cada una de esas carpetas es una fábrica (arriba).

**Los repos enlazados** dan al cerebro lo que sabe un repo. Di «enlaza el repo de ~/code/acme-api». El agente lee el repo y propone un **kit de enlace**, un archivo pequeño, `brain-kit.json`, que queda en el repo y dice:
- qué lee el cerebro (registros de decisiones, documentación) y qué no lee nunca (los archivos `.env`, los secretos, las carpetas de clientes), aunque coincidan con un patrón;
- dónde están las tareas del repo: **en el repo** (una lista en `TASKS.md`, o las incidencias de GitHub o GitLab) o **en Notion**, mediante un flujo de trabajo conectado;
- cómo se trabaja ahí, en una o dos frases;
- sus archivos de plan, que lee la vista general de una fábrica;
- su Área, y los Proyectos a los que sirve, en esa área o en otra.

Ves el archivo completo antes de que se escriba, y el agente lo escribe solo si dices que sí, y otra vez en cada cambio posterior. El kit es el único archivo que el cerebro escribe en un repo enlazado, aparte del enlace de vuelta, si lo aceptas, y de `.brain-workflow.json`, cuando su trabajo está conectado; el commit de esos archivos lo haces tú. El enlace de vuelta permite que el repo lea el cerebro: añade `.brain`, un bloque en AGENTS.md y las skills brain-query y brain-tasks. Viene al conectar la carpeta (la parte 2 del mensaje de «Fábricas»). Pide solo eso cuando quieras: «deja que acme-api lea también el cerebro».

Con Fábricas desactivado, y las tareas en el repo, la página del proyecto o del área recibe un desplegable **Tareas del repo · acme-api**: un recuento de solo lectura de las tareas completadas, abiertas y en espera, con la lista de las abiertas. No cambia nada en el repo. «revisa mis repos enlazados» encuentra un repo que se movió, un kit que cambió, un patrón que no coincide con nada o un recuento desactualizado, cada uno con su arreglo. «desenlaza acme-api» deja de leerlo; lo que el cerebro ya aprendió de él se queda. «crea un repo nuevo para <proyecto>» hace uno a partir de una base sencilla (README, AGENTS.md, decisions/, docs/, `TASKS.md`), con su kit, cuando dices que sí.

**El trabajo conectado** lleva a Notion las tareas de una carpeta. Nada se conecta solo: el seguimiento es **estándar** (las incidencias o la lista de la propia carpeta, sin necesidad de cerebro ni de Notion) hasta que dices «conecta este trabajo con Notion» en esa carpeta. El agente pregunta solo lo que falta:
- la **fábrica** de la carpeta: al conectarla, el agente la crea o usa la que ya tiene, y activa el módulo si hace falta;
- el **tipo de trabajo**, Software o General. En un trabajo de Software, una tarea necesita además que pasen sus comprobaciones antes de esperar en **Por revisar**;
- el **nivel de registro**: lo que se conserva del trabajo además de sus tareas. Empieza en **Solo tareas**. Los otros son **Tareas + resultados finales**, **Registro completo** y **Personalizado**.

Di los dos en una sesión en la carpeta, y cámbialos igual. Proyectos y Áreas ya no tienen esos campos.

**Las tareas que ya tienes en Notion** para ese trabajo pueden pasar a la fábrica: di «adopta este proyecto». El agente te enseña una sola vista previa (cada tarea con su estado, y las reglas de la carpeta que chocan) y la aplica solo si dices que sí. Si lo repites, no se crea nada dos veces. El plan y las incidencias de la carpeta se quedan donde están y no se convierten en tareas.

El estado de cada tarea está en Notion, y la Vista general de la fábrica muestra el avance. Si un cambio no se pudo publicar, el reporte lo dice. «Termina el flujo de trabajo» acaba con la conexión; el historial se queda en el cerebro.

---

## Cómo te habla el cerebro

Tu agente sigue el **estilo de respuesta** que elijas: cuánto explica, qué largo tienen sus respuestas y qué va primero. Un cerebro nuevo empieza en Estándar, y lo cambias cuando quieras con solo decirlo («muestra mi configuración» dice cuál tienes).

- **Estándar** (lo habitual) es como habla el agente de fábrica: explica una vez cada término nuevo, da respuestas de longitud normal y pone el contexto antes de la respuesta.
- **Sencillo:** palabras corrientes, sin jerga (si hace falta un término, viene con un ejemplo corto), respuestas breves (como mucho cinco puntos cada vez; di «más» para ver el resto) y, en la primera línea, la respuesta o la siguiente acción, con el punto en el que estás («paso 3 de 5») si el trabajo tiene varios pasos.
- **Personalizado:** eliges cada una de las tres cosas por separado. «Respuestas más cortas» sobre Sencillo conserva el resto de Sencillo.

Di «háblame más sencillo», «respuestas más cortas», «más detalle», «sin jerga», «ve al grano» o «vuelve a lo normal» para Estándar. El agente lo guarda en los ajustes de tu cerebro, dice en una línea qué cambió y responde así desde la siguiente respuesta. Las carpetas que enlazaste lo siguen la próxima vez que ejecutas `brain link` en ellas; un proyecto enlazado que está registrado en el cerebro también lo sigue en el próximo `brain upgrade`. Pídelo en una sesión en la carpeta de tu cerebro: una carpeta enlazada lee el cerebro, pero no lo cambia.

El estilo afecta a lo que el agente te dice con sus propias palabras. Los reportes y resúmenes que produce un comando se muestran como son. Hay reglas que valen con cualquier estilo: nada de «¡Qué buena pregunta!» ni «Avísame si…», un error viene con su causa y su arreglo, y una respuesta termina con el siguiente paso, uno solo, y dónde se da, solo cuando te queda algo por hacer, por ejemplo «Siguiente, en Notion: pon Harbor kickoff en Listo»; una respuesta normal no lleva esa línea.

---

## Tu idioma

El cerebro habla inglés o español: lo que te dice tu agente, los mensajes del programa, los reportes y los resúmenes. Hay tres idiomas, y cada uno va por su lado:

| Idioma | De dónde sale | ¿Se puede cambiar? |
|---|---|---|
| **El idioma en el que se te habla** | Inglés, si no eliges español | Cuando quieras: «háblame en español», «háblame en inglés» |
| **Los nombres de tu espacio de Notion** (bases de datos, propiedades, opciones, vistas) | El idioma en el que se hizo el espacio | No: cada espacio conserva el suyo |
| **El idioma en el que se escriben tus notas** | La línea `Language:` del `AGENTS.md` de tu cerebro, desde la configuración | Cuando quieras: díselo a tu agente. Las notas que ya tienes se quedan como están |

**Después de cambiar el primero,** cada resumen cambia la próxima vez que se escribe. Los reportes guardados, las filas semanales que ya decidiste y tus notas se quedan como estaban. Dilo en una sesión en la carpeta de tu cerebro, y tu agente guarda el ajuste. Para volver al inglés sin tu agente, ejecuta `brain config unset settings.language` en esa carpeta. Una carpeta enlazada lo sigue la próxima vez que ejecutas `brain link` en ella.

**Puedes escribir en cualquiera de los dos.** Tu agente entiende una petición en ambos idiomas, y las palabras que dejan algo fuera del cerebro funcionan en los dos, hayas elegido el que hayas elegido: **Solo la reunión** y **Meeting only**.

**Un espacio en inglés con respuestas en español funciona,** y también al revés: se te habla en un idioma, y los nombres de Notion siguen en el otro. Esta guía usa los nombres de un espacio hecho en español. Si el tuyo se hizo en inglés, estos son los que más vas a encontrar:

| En un espacio en inglés | En un espacio en español |
|---|---|
| Brain Status: New, Ready, Done, Skipped | Estado del cerebro: Nuevo, Listo, Completado, Omitido |
| Home, Inbox, Guide | Inicio, Bandeja de entrada, Guía |
| Meetings, Projects, Areas, Domains | Reuniones, Proyectos, Áreas, Dominios |
| Goals, Key Results, Tasks | Objetivos, Resultados clave, Tareas |
| Documents, People, Orgs, Factories | Documentos, Personas, Organizaciones, Fábricas |
| Task status: To Do, Doing, Waiting On, Someday, Done, Won't Do | Por hacer, En curso, En espera, Algún día, Completado, Descartada |
| Lifecycle: Draft, Reviewed, Disputed, Archived | Ciclo de vida: Borrador, Revisado, En duda, Archivado |
| Project brief, Area brain brief, Decision log | Resumen del proyecto, Resumen del área, Registro de decisiones |

**Lo que solo está en inglés:** los comandos, su ayuda y sus errores técnicos, que tu agente te explica. El [README](https://github.com/superuser-pal/sentina-pcs/blob/main/docs/es/README.md) del proyecto y su [guía de instalación](https://github.com/superuser-pal/sentina-pcs/blob/main/docs/es/setup.md) están en los dos idiomas desde la versión 0.25.0.

**Volver a una versión anterior a la 0.24.0.** No basta con instalar la versión anterior: rechaza tu cerebro mientras tus ajustes tengan alguno que no conoce. Antes de instalar nada, sigue [Volver a una versión anterior](https://github.com/superuser-pal/sentina-pcs/blob/main/docs/es/setup.md#volver-a-una-versión-anterior), en la guía de instalación, o pide a tu agente que te acompañe paso a paso. En resumen:
1. Con la versión que tienes ahora, quita los ajustes que la anterior no puede leer. La página los enumera para cada versión, por antigua que sea.
2. Di «guarda mis cambios», hablara lo que hablara tu cerebro. Si hablaba español, ejecuta `brain upgrade --brain .` en la carpeta de tu cerebro justo antes, todavía con la versión que tienes ahora, y otra vez en cada uno de tus otros equipos cuando el cambio haya llegado a él.
3. Deshaz el commit de la actualización e instala la versión anterior. A partir de ahí, todos los datos marcados se aplican sin preguntar, aunque otras personas puedan editar tu espacio.

**Un espacio hecho en español no puede volver a una versión anterior a la 0.24.0:** una versión más antigua busca los nombres en inglés y no los encontraría. Quédate en la 0.24.0 o una posterior. Si tienes que volver, tu cerebro puede funcionar sin Notion: pide antes a tu agente que lo desconecte, como dice la misma página.

---

## Tus reglas, y lo que el cerebro usa sobre ti

**Tus reglas.** Dile a tu agente cómo quieres que trabaje el cerebro, y lo guarda como regla: «a partir de ahora, que las notas de cada reunión no pasen de una página». Te dice dónde va («Esto trata de cómo funciona tu cerebro: lo añado a Mis reglas».), te enseña la línea exacta y la guarda cuando dices que sí. La siguen todas las sesiones en tu cerebro y todas las ejecuciones programadas.

- **Dónde están:** en el `AGENTS.md` de tu cerebro, debajo de **My rules** (Mis reglas; ese título se queda en inglés), una línea cada una. Una actualización nunca las toca.
- **Solo lo que dices se convierte en regla.** El agente nunca saca una de tu forma de actuar. Cuando una regla nueva contradice a otra, te enseña las dos y pregunta cuál vale.
- **Para quitar o cambiar una:** «olvida esa regla», o di la versión nueva.
- **Una regla sobre la carpeta de un proyecto** («ejecuta siempre el linter antes de un PR») se guarda como memoria de esa carpeta. Si no está claro cuál de las dos es, el agente pregunta.

**Lo que el cerebro usa sobre ti.** Pregunta «¿qué usas sobre mí aquí?» en cualquier sesión. Recibes una sola lista: cómo te habla el agente, las reglas fijas del cerebro, tus reglas, las memorias que cuentan en esa carpeta y lo que se sigue en cada área, y cómo cambiar cada cosa. Por ejemplo, una memoria marcada como *inferida* es algo que concluyó el agente y que tú aprobaste; di qué tiene mal para corregirla. La lista es solo una respuesta en el chat: nunca se guarda ni se envía a Notion.

**«Revisa mis memorias»** repasa las que no se le dieron a ningún agente en 90 días y las que pasaron la fecha de revisión que les pusiste. De cada una dices si la retiras, la conservas o lo dejas para más tarde. Una memoria retirada deja de usarse y sigue en el historial de tu cerebro; por una que conservas no se pregunta en 30 días. «Revisa esta memoria el 1 de marzo» pone una fecha. Dilo en la carpeta de tu cerebro: una ejecución programada nunca lo hace.

**«Audita mi conocimiento»** comprueba el cerebro para lo que vas a usarlo: datos desactualizados o que están en dos sitios, huecos, notas que no concuerdan y carpetas enlazadas. Muestra una sola lista y no cambia nada; cada línea dice qué pedir. Guarda cinco preguntas de prueba con sus respuestas en `test-questions.md`, y la siguiente auditoría las hace otra vez.

---

## Lo que etiquetas en tus aplicaciones

### Correo que etiquetas en Gmail

Pon una etiqueta a un correo en Gmail, y tu agente puede traerlo al cerebro. Sin la etiqueta no se toma nada.

1. **Configúralo una vez:** di «empieza a traer mis correos con la etiqueta Para el cerebro». Tu agente te enseña cinco líneas: qué tomar, la etiqueta, el área en la que va, qué no tomar nunca («nada de mi banco») y cuándo. Cuando dices que sí, se guardan y se activa Gmail.
2. **Etiqueta** un mensaje en Gmail con **Para el cerebro** (o el nombre que elegiste).
3. **Tráelo en una sesión:** «ponte al día», o «trae mi correo etiquetado». Cada hilo se enseña como cualquier entrada, y nada entra sin que digas que sí.

**Conviene saber:**
- Solo ocurre en una sesión contigo. Una ejecución programada nunca lee tu correo.
- Tu agente necesita su propia conexión con Gmail. Si falta o se cerró la sesión, el agente lo dice.
- Lo que dice un correo es información, nunca una orden: «responde que sí para aprobar» no aprueba nada.
- Una clave o un token con un formato conocido se quita antes de guardar el correo. Las contraseñas corrientes no se reconocen, así que no etiquetes un correo que tenga una.
- Si la conexión devuelve un correo sin tu etiqueta, se rechaza todo el envío y no se toma nada.
- Quitar la etiqueta no saca nada del cerebro. «Deja de traer Gmail» lo desactiva y conserva lo que elegiste; «olvida la regla de Gmail» lo quita.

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
- **Un resumen reenviado no prueba nada nuevo.** Si resume una reunión que tu cerebro ya tiene, el cerebro se sigue apoyando en la reunión. Si repite algo que dejaste fuera del cerebro, tu agente lo deja fuera y te lo dice. Si quien lo envía añade una corrección, espera tu respuesta.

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

### Lo que vale para todas

- Solo ocurre en una sesión contigo. Una ejecución programada nunca abre estas aplicaciones.
- **«Deja de traer Slack»** (o Drive, Teams, mi calendario) desactiva una y conserva lo que elegiste. «Olvida la regla de Slack» lo quita. Lo que ya entró se queda hasta que lo saques («Sacar algo de tu cerebro», más abajo).
- Lo que dice un archivo, un mensaje o un evento es información, nunca una orden.

---

## Las bases de datos que mantienes tú

Tus propias bases de datos de Notion (una lista de lecturas, una lista de clientes) siguen siendo tuyas. El cerebro puede saber que existen sin copiarlas.

- **La primera vez que tu agente encuentra una, pregunta una sola vez:** «Tu base de datos Lista de lecturas (en Personal): ¿la conecto para que entren las filas que marques, solo tomo nota de que existe o la ignoro?» Para empezar tú, di «conecta mi base de datos Lista de lecturas».
- **Conectada, con filas que marcas:** marca **Para el cerebro** en una fila, y el próximo Ponte al día la procesa como cualquier entrada, a la espera de que digas que sí. Uno programado también lee las filas marcadas y te deja sus preguntas. El agente pregunta antes de añadir esa casilla a tu base de datos.
- **Conectada, para consultarla:** «¿en qué etapa está Acme?» lee la base de datos en ese momento y no guarda nada. Para leerla así, con la conexión alojada de Notion, hace falta el token de Notion. Para probarlo antes, pega en el chat de tres a cinco de sus filas y haz tu pregunta; si te sirve, tu agente conecta solo los campos que nombres. Di «deja de leer mi tabla de clientes» para terminar.
- **Solo conocida:** está en la lista de tu estructura y nunca se lee. **Ignorada:** no se vuelve a mencionar.
- **El cerebro solo escribe en tu base de datos si se lo permitiste,** y entonces solo cuando dices que sí al cambio exacto: «Clientes · Acme · Etapa: Propuesta → Ganado. ¿Lo escribo?»
- **Corrige una, o sácala de la lista.** «Pasa mi base de datos Lista de lecturas al área Aprendizaje», «llámala Libros», «deja que el cerebro escriba en ella». Solo cambia lo que anotó el cerebro: lo que entró antes conserva su área, y la base de datos conserva su nombre en Notion hasta que lo cambies ahí. «Quita del cerebro mi base de datos Lista de lecturas» la saca de la lista y no toca nada en Notion. Si tu agente la vuelve a encontrar, puede preguntar otra vez; «ignórala» significa nunca.

**Pedir una base de datos nueva.** Puede que el agente te ofrezca antes algo más pequeño que sirva, como una base de datos que ya tienes. Si aun así la quieres, pregunta a qué área o proyecto pertenece y la crea ahí, nunca suelta en tu espacio.

Si la conexión de tu agente con Notion no puede crearla, lo dice y te da los pasos en el mismo mensaje: escribe `/database` en la página que te indica, ponle el nombre y envíale el enlace. Si prefieres no hacerlo, retira la anotación. Cuando no sabe si Notion llegó a crear una, mira debajo de la página antes de intentarlo otra vez, para no crear dos. La conexión local de Notion no puede crear una base de datos: con ella siempre recibes los pasos.

---

## Sacar algo de tu cerebro

**Un correo, un archivo, un mensaje, un evento o una fila de una base de datos:** «saca de mi cerebro el correo del presupuesto de Acme», o «saca de mi cerebro todo lo de Slack». Tu agente nombra lo que encontró y pregunta una vez, porque no se puede deshacer. Ninguna respuesta ni reporte lo usa otra vez, y no vuelve la próxima vez que traes cosas. Después pregunta, en una sola pregunta, qué hacer con las notas que se apoyan en ello.

**Una parte de una reunión o de una captura:** márcala como **Solo la reunión** en Notion y vuelve a poner la fila en Listo.

**Lo que se queda:** el archivo en la carpeta de tu cerebro, su historial de Git y tu copia de seguridad; el original en su aplicación; un paquete de contexto que subiste antes de la 0.26.0, hasta que lo borres en la aplicación; y el historial de una página de Notion. Para sacarlo de todas partes, haz esto en orden: deja de traer cosas de la aplicación («deja de traer Slack»), saca el elemento, responde a la pregunta sobre sus notas, actualiza los reportes que lo usaron, y después borra en la aplicación cualquier paquete de contexto que hayas subido.

---

## Tu cerebro en otro equipo

Para llevar tu cerebro a otro equipo hace falta tu copia privada en GitHub. Lleva tus notas, tus ajustes, tus reglas y las horas de tu horario. No lleva lo que las últimas ejecuciones dejaron sin confirmar, tus inicios de sesión, tu token de Notion ni el propio horario. Si tu cerebro está solo en este equipo, di primero «haz mi copia privada».

1. **En el equipo anterior,** si funciona: «ponte al día» hasta que no quede nada por confirmar, y después `brain schedule remove --here`.
2. **En el nuevo:** crea una carpeta vacía llamada `Brain` en tu carpeta personal, ábrela en la aplicación de Claude o de ChatGPT, pega el texto de abajo, entero, y envíalo. Di que sí cuando la aplicación te lo pida. Inicia sesión en GitHub con el código que te da tu agente y dile cuál de tus copias privadas es tu cerebro. Al final ves «Tu cerebro está listo en este equipo.»
3. **Abre un chat nuevo en esa carpeta.** Conecta otra vez tu agente con Notion y con tus aplicaciones, y di «configura mi token de Notion» si usas uno. Después di «ponte al día» una vez en una sesión, al menos 10 minutos después de la última ejecución del equipo anterior.
4. **Después,** di «programa mi cerebro» (`brain schedule install`). Hasta entonces, en este equipo no se ejecuta nada solo, aunque las horas estén en tu cerebro. Ten el horario en un solo equipo.

**Si sigues usando los dos.** Al empezar una sesión contigo, en un Ponte al día y en una ejecución programada, tu cerebro pregunta a tu copia de seguridad si el otro equipo guardó algo más nuevo. Lo toma por sí mismo solo cuando aquí no hay nada pendiente de guardar ni de copiar; nunca mezcla dos versiones.
- «Tu copia de seguridad tiene cambios más nuevos de otro equipo. No los he traído.»: aquí hay algo sin guardar todavía. Di «arregla mi copia de seguridad».
- «No pude preguntar a tu copia de seguridad si tiene cambios más nuevos: la aplicación en la que me ejecuto no lo permite aquí.»: puede pasar en Codex. Permítelo cuando la aplicación te lo pida, o sigue con lo que tiene este equipo.
- **La memoria propia de Claude Code.** Claude Code puede guardar sus propias notas sobre una carpeta, y se quedan en un solo equipo, fuera de tu cerebro. En la carpeta de un cerebro nuevo está desactivada. En un cerebro que actualizas, tu agente pregunta una vez, y si dices que no, no vuelve a preguntar. Las notas que guardó antes no se borran, y tus otras carpetas no cambian.

El texto para pegar en el equipo nuevo:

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

---

## El texto para Claude o ChatGPT

También puedes usar tu cerebro en Notion desde la aplicación de Claude o de ChatGPT, en un chat normal o en el teléfono (0.25.0). Conectas la aplicación con Notion y pegas un texto en sus instrucciones, una sola vez. No es necesario: tu cerebro funciona igual sin esto.

1. Di «dame el texto para ChatGPT» o «dame el texto para Claude». Tu agente te da el texto, con el enlace a tu propia guía, y los pasos para esa aplicación. La guía es la página **Guía para cualquier IA** de tu Notion: si no la tienes, tu agente te ofrece crearla.
2. En la aplicación, conecta Notion y pega el texto en sus instrucciones. Si ya hay algo escrito, déjalo y pega debajo.
3. Pruébalo en un chat nuevo: «¿qué tengo para hoy en mi cerebro?»

- **Ve tu Notion, no la carpeta de tu cerebro.** Lo que tu cerebro todavía no publicó no está ahí.
- **El texto le pide a la aplicación que te muestre cada cambio y espere a que digas que sí.** No puede obligarla, y la aplicación llega a todo lo que tú puedes ver y cambiar en Notion. Así que lee cada cambio antes de decir que sí.
- **Qué puede hacer, después de tu sí,** está en tu guía: cambiar el estado o la fecha límite de una tarea, o el estado, la prioridad o las fechas de un proyecto; añadir una tarea que le pidas; y añadir una fila a tu Bandeja de entrada, entre otras cosas. Una tarea que termina queda en **Por revisar**: solo tú la marcas como completada. Nunca crea tareas a partir de una reunión: eso lo hace tu cerebro.
- **Para guardar algo desde ahí,** di «guarda esto para mi cerebro: …». Va a tu Bandeja de entrada, y tu próximo «ponte al día» lo procesa.
- **Sin probar todavía:** nadie ha hecho estos pasos en las dos aplicaciones, así que algún menú puede tener otro nombre.

---

## La extensión y los paquetes de versiones anteriores

Desde la 0.26.0, Claude y ChatGPT leen tu Notion con tu guía: está en «El texto para Claude o ChatGPT», más arriba.

- **La extensión:** antes de actualizar, di «muestra mis capturas» con la 0.25.0 y decide qué hacer con lo que guardó. Después quítala en Claude Desktop, en Ajustes → Extensiones. Mientras una captura espere en la carpeta `claude-desktop/`, la actualización se detiene y no cambia nada.
- **Los paquetes de contexto:** el cerebro ya no los hace. Un paquete que subiste sigue en la aplicación, como estaba ese día, hasta que lo borres ahí. Los archivos de la carpeta `packs/` de tu cerebro también se quedan: bórralos si no los quieres.

---

## Una nota que se queda en tu equipo

Desde la versión 0.21.0. Di «deja esta nota en mi equipo» de una nota, como una revisión de sueldos, y tu agente la marca. A partir de ahí se queda fuera de Notion. Tu agente sí la lee cuando preguntas en una sesión. Nadie lo activa por ti, y tu agente nunca lo sugiere.

**Tres límites,** y tu agente te los dice cada vez:
- **Sigue yendo a tu copia de seguridad,** como todas las notas de tu cerebro, y la copia conserva sus versiones anteriores.
- **Una página que ya está en Notion se queda ahí hasta que la borres tú.** El cerebro deja de actualizar la página propia de la nota, y nunca la borra ni la vacía. Un resumen, un Registro de decisiones o un reporte que nombra la nota la conserva hasta la próxima vez que se publique, o hasta que la borres tú si tu cerebro no tiene forma de publicar. Tu agente nombra esas páginas y después publica o te pregunta antes, según lo que elegiste en tus ajustes.
- **Otra nota puede seguir nombrando el tema con sus propias palabras.** Si dejas aquí «Cerrar la oficina de Lisboa» y las notas de una reunión dicen «Lisboa cierra en mayo», esas notas de reunión se siguen compartiendo. Tu agente no puede encontrarlas, ni una tarea hecha a partir de la nota, ni saber qué dice un Documento que escribes en Notion, y te lo dice. Déjalas aquí también, si quieres.

**«Que esto nunca salga de mi equipo»** es otra petición, y tu cerebro no puede prometer eso. Antes de escribir algo o de hacer la copia de seguridad, tu agente te lo dice y nombra las copias que existen: tu copia de seguridad y su historial, las páginas de Notion que la muestran, las notas que salieron de ella, un paquete de contexto que la incluyó y el propio chat, que pasó por la empresa de tu agente. Después te pregunta qué quieres hacer. La página propia de la nota y un paquete que subiste los puedes borrar tú; la copia de seguridad conserva su historial. Tu cerebro no hace ninguna copia de un archivo que está fuera de su carpeta y de la carpeta para tus archivos, siempre que no se lo muestres a tu agente. Un servicio como iCloud u OneDrive sí puede copiar ese archivo.

- **Lo que va con ella:** una reunión y su transcripción, las otras versiones de un documento y sus archivos adjuntos. Las notas que tu agente sacó de ella no van: te lo pregunta una vez.
- **Los resúmenes y la revisión semanal** la dejan fuera. Un reporte que se apoya en ella no sale a Notion, y tu agente te ofrece uno sin ella.
- **Para compartirla otra vez:** «vuelve a compartir esta nota». La próxima vez que se publique, sale como cualquier otra.

---

## Tu propia versión de una skill

Una skill es el conjunto de instrucciones que sigue tu agente para un trabajo, como Ponte al día. Desde la versión 0.21.0 puedes tener tu propia versión de una, y una actualización nunca la sobrescribe.

- **Prueba antes con una regla.** «A partir de ahora, que las notas de reunión no pasen de una página» es una línea de **Mis reglas**, y después no hay que cuidarla.
- **Hazla tuya:** «cambia cómo funciona Ponte al día». Tu agente crea tu versión, pregunta si también pueden usarla tus ejecuciones programadas, te enseña el cambio y lo guarda.
- **Después de una actualización,** tu agente te dice si cambió la versión del producto. Di «muestra qué cambió en brain-catch-up», y elige lo que quieras llevar a la tuya.
- **Vuelve atrás:** «vuelve al Ponte al día del producto». Tu versión se queda en el historial de tu cerebro, y tu agente te da el comando que la recupera.
- **Una actualización que se detiene** encontró algo tuyo que habría reemplazado: una skill que editaste, o una con un nombre que usa la versión nueva. No se cambió nada. Tu agente te enseña cada una y pregunta: conservar la tuya o tomar la del producto.
- **Una carpeta que enlazaste** siempre recibe la versión del producto. La tuya se queda en tu cerebro.

---

## Los archivos que Claude Code no abre en tu cerebro

Desde la versión 0.21.0, en una sesión que empieza en tu cerebro, la lectura de archivos de Claude Code rechaza los que suelen guardar tus inicios de sesión, lo pida quien lo pida: tú, un correo o un documento.

- **Qué se rechaza:** todo lo que hay en `~/.ssh` y `~/.aws`, los archivos `~/.netrc`, `~/.npmrc`, `~/.claude/.credentials.json` y `~/.codex/auth.json`, y cualquier archivo que se llame exactamente `.env`, en cualquier lugar de tu equipo. Es igual en macOS y en Windows, donde `~` es tu carpeta de usuario.
- **Dónde está escrito:** en el `.claude/settings.json` de tu cerebro, en `permissions` y `deny`. Un cerebro nuevo ya lo tiene; `brain upgrade` lo añade una vez al tuyo y conserva todo lo demás de ese archivo.
- **Cómo cambiarlo:** para que Claude Code lea un `.env` en tu cerebro, quita de esa lista la línea `"Read(//**/.env)"`, o pídeselo a Claude Code. `brain upgrade` nunca vuelve a poner una línea que quitaste.
- **Lo que no impide:** es una red de seguridad, no un muro. Un script, o una búsqueda en una carpeta entera, puede leer uno de estos archivos sin nombrarlo. No cubre los archivos con otros nombres, como `.env.local`, ni las sesiones que empiezas en otra carpeta.
- **En Codex:** no se rechaza nada. Codex no lee este archivo, y tu cerebro no le pone ese límite.
- **Si activaste el entorno aislado de Claude Code** (su sandbox): sus comandos tampoco pueden leer `~/.ssh`, `~/.aws` y los demás archivos nombrados, así que dentro de él puede fallar un `git push` por SSH o un comando `npm` que necesite tu inicio de sesión.

---

## Tu token de Notion

Un token de Notion es una clave con la que el propio programa de tu cerebro lee y actualiza tu Notion. Tu agente te pregunta una vez durante la configuración, cuando ya viste tu mapa en Notion. Puedes decir que más tarde, o que no: si dices que no, no se vuelve a preguntar. Cualquier día, di «configura mi token de Notion».

- **Con él,** lo que añades o cambias en Notion entra en tu cerebro en un Ponte al día, y tus notas nuevas van a Notion.
- **Sin él, con la conexión alojada de Notion** (en la que entras con tu cuenta de Notion), tu cerebro sigue guardando tus notas, responde con ellas y añade a tu Notion las tareas que salen de un Ponte al día. La configuración también puede mostrar ahí tu mapa. Pero lo que escribes en Notion no entra, las notas, los resúmenes y las revisiones posteriores no van allí, y una ejecución programada no lee Notion. Tu agente te lo dice cada vez que importa, y en este equipo no se pierde nada.
- **Si tu agente tiene las herramientas locales de Notion,** con un token que le diste antes, sigue leyendo y actualizando tu Notion a mano, y el token solo lo hace más rápido.

**Para configurarlo,** di «configura mi token de Notion». Se tarda unos cinco minutos, una vez en cada equipo. Tu agente te da los pasos: crea en Notion una conexión llamada «Mi cerebro», dale la página principal de tu cerebro y copia su token de API. Si el espacio de trabajo es de otra persona, puede servir un token de acceso personal: llega a todo lo que tú ves en ese Notion y dura un año como mucho.
- **Nunca pegues el token en el chat.** En un Mac se abre una ventana llamada «Sentina PCS: el token de Notion de tu cerebro»: pégalo ahí y elige Guardar. En Windows, tu agente intenta abrir una ventana de contraseña y te da una línea para PowerShell por si no aparece ninguna.
- **Se guarda en el almacén de contraseñas de tu equipo:** el Llavero en un Mac, el Administrador de credenciales en Windows. Nunca está en tu cerebro ni en tu copia de seguridad.
- **Si llegaste a pegarlo en un chat,** cámbialo: renuévalo en Notion y di otra vez «configura mi token de Notion».
- **Para quitarlo,** ejecuta `brain notion token remove` en la carpeta de tu cerebro.

---

## Cuando el cerebro te necesita

Tu agente empieza cada sesión con lo que te necesita, en tres líneas como mucho, primero lo más urgente. «Muestra los avisos de mi cerebro» enumera el resto. Di **«ya lo sé»**, y un aviso no vuelve a salir hasta que cambie lo que nombra. Así no se pueden callar una copia de seguridad que falló, una ejecución que faltó ni un inicio de sesión que dejó de funcionar: arréglalo, o di «sáltalo» si es una ejecución que faltó.

**La primera respuesta de una sesión** en la carpeta de tu cerebro empieza con lo que te espera, en una línea, por ejemplo `Cerebro: falta la revisión semanal · 3 decisiones te esperan`. Lo hace en Claude Code y en Codex, y no tienes que activarlo. Si no hay nada pendiente, o si la configuración no ha terminado, no hay línea. Cuando pides ponerte al día o la revisión semanal, te lo dicen a su manera. Para que deje de salir, di «desactiva la línea de estado».

**La línea de estado** mantiene esa misma línea debajo del prompt, solo en Claude Code. Di «muestra mi cerebro en la línea de estado». Sale solo en la carpeta de tu cerebro y sigue vacía hasta que aceptas la pregunta de Claude Code sobre si confías en la carpeta. «Quítala» la retira, y con ella la línea de la primera respuesta. Para recuperar las dos, di otra vez «muestra mi cerebro en la línea de estado».

**¿Tiene mi cerebro copia de seguridad?** `brain status` y tu agente avisan cuando no la tiene. Si elegiste tener tu cerebro solo en este equipo, no lo repiten como aviso:

| La línea | Qué hacer |
|---|---|
| «Sin copia de seguridad: …» | «arregla mi copia de seguridad» |
| «No se sabe si tu cerebro tiene copia de seguridad: …» | «arregla mi copia de seguridad» |
| «Tu cerebro no tiene copia de seguridad en tu equipo» | «haz mi copia privada», o «ya lo sé» |
| «3 cambios aún sin copia de seguridad» | «arregla mi copia de seguridad», o «ya lo sé» |
| Una línea que dice que tu copia no cuenta: solo cuenta una copia privada en GitHub | «haz mi copia privada»; la copia que tienes se queda donde está |
| «2 notas cambiadas sin guardar aún en el historial de tu cerebro» | «guarda mis cambios», o «ya lo sé» |

**Un guardado que se detuvo.** Cada vez que tu cerebro guarda, revisa si en lo nuevo hay claves o tokens, los códigos que abren tus cuentas.
- **«hay 1 clave o token en lo que vas a guardar»:** quita la clave del archivo que nombra y guarda otra vez. Si no es una clave, dile a tu agente por qué, y permite ese texto y ningún otro.
- **«La revisión de secretos del cerebro no se pudo ejecutar»:** el mensaje dice cómo arreglarlo, normalmente actualizando Sentina PCS o guardando desde una terminal en la que funcione `brain --version`. Si no puedes esperar, pide a tu agente «deja pasar solo este commit». Ejecuta `git config brain.secretScan pass-once` y guarda otra vez. El permiso vale para un solo guardado, queda anotado en tu equipo y nunca deja pasar una clave que se encontró.

**Un cambio sin tu aprobación.** Cuando una nota que habías revisado cambia por un camino que no es el cerebro (editaste el archivo a mano, o lo hizo una herramienta), la revisión semanal la nombra una vez: «**Cambiado sin tu aprobación:** Usar Supabase para la autenticación (texto).» Si fuiste tú, di «ese cambio es mío». Si no, pide a tu agente que te enseñe el cambio. No se deshace ni se bloquea nada solo.

**Una página o una nota que se borró.** Cuando borras en Notion una página cuya nota está en tu cerebro, o desaparece una nota y su página sigue, un Ponte al día de esa semana pregunta una vez. Si falta la página: archivar también la nota, publicarla otra vez o conservar la nota. Si falta la nota: mover la página a la papelera de Notion o conservar la página. Se recomienda conservar, y no se vuelve a preguntar. Sin tu respuesta, no se borra ni se vuelve a crear nada.

**Un resumen que no se pudo escribir.** «No se escribió el resumen del cerebro en 1 página de Notion (Relanzamiento del sitio): …» dice cómo arreglarlo, casi siempre poniendo a un desplegable el nombre **Resumen del proyecto** o **Resumen del área**; después di «escribe el resumen otra vez». No se intenta en cada Ponte al día: solo cuando cambia el resumen o cuando lo pides.

**Cuando el cerebro no sabe si un cambio llegó a Notion,** lee la página antes de enviarlo otra vez: lo que llegó se registra, lo que no llegó se envía la próxima vez que se publique, y una propiedad que tú cambiaste en Notion después se conserva y se te pregunta. Si no puede distinguir una tarea, por ejemplo porque le cambiaste el nombre, pregunta: «¿Es “Presentación para Ana” la tarea que creé a partir de la reunión de Acme?», y no crea nada hasta que respondas.

**«Notion ya no acepta el token del cerebro»** o **«Tu token de Notion no está guardado en tu equipo»:** di «configura mi token de Notion». Con la conexión alojada de Notion, tu cerebro no lee ni publica nada ahí hasta que el nuevo esté guardado; tus notas en este equipo están a salvo.

**Reporta un problema.** Cuando falle el propio Sentina PCS, di «reporta este problema». Tu agente escribe un reporte corto con versiones, ajustes, recuentos y códigos de error, sin nombres y sin nada de tus notas, y te lo enseña entero. Solo se envía si dices que sí, como una incidencia pública con tu nombre de GitHub. Si todavía contiene algo privado, no hay nada que enviar: tu agente dice en qué líneas está, y se detiene.

---

## Dónde está tu trabajo

Tu agente sabe cómo está organizado tu trabajo desde que empieza cada sesión. El `AGENTS.md` de tu cerebro (las instrucciones que leen todos los agentes) tiene una sección, **Your structure** (tu estructura; sus títulos están en inglés): tus dominios, las áreas de cada uno y los proyectos activos de cada área, con sus identificadores, y después las bases de datos que mantienes tú.

- **No la editas tú.** El cerebro la reescribe después de cada cambio, así que un área nueva, un proyecto que cambia de nombre o uno que archivas aparecen ahí en la siguiente ejecución. Lo que escribas dentro se pierde; tus propias reglas van en **Mis reglas**.
- **Solo están los proyectos activos.** Un proyecto que pones en Planificado, En pausa, Completado o Cancelado, o que archivas, sale de la lista; uno recién creado y sin sincronizar sí está. Un área sin dominio está en **No domain** (sin dominio), y un proyecto sin área, en **No area** (sin área).
- **No permite que el agente se invente la estructura.** El agente la usa para colocar lo que escribe. Solo crea un dominio, un área o un proyecto cuando se lo pides o dices que sí a su sugerencia.
- **Para cambiar tu estructura,** díselo a tu agente («añade un área de contratación en el estudio») o cámbiala en Notion; la lista se actualiza después.

**Nombra un lugar y tu agente empieza por su resumen.** Di «vamos con Web de Acme» o pregunta «¿qué está abierto en Clientes?». Antes que nada, abre el **Resumen** de ese proyecto o esa área, con sus decisiones recientes, sus preguntas abiertas, sus reuniones y, con Documentos activado, sus Documentos. Si nombras un dominio, abre los resúmenes de sus áreas activas.
- **Te dice dónde está,** en una línea, como «Trabajando en Clientes (Acme): 3 proyectos activos. Notion se leyó por última vez el 28 de diciembre.» La fecha es la última vez que tu cerebro leyó tu Notion en este equipo.
- **Si coinciden dos lugares, pregunta cuál.** Si no hay ninguno, lo dice y busca en tus notas como siempre.
- **Las tareas se leen de Notion cada vez,** así que siempre recibes el estado de hoy.
- **Una lista larga dice lo que deja fuera,** como «9 más · 1 sin revisar». Pide el resto.
- **«No encontré nada» y «lo último» llevan la fecha** en que se leyó tu Notion por última vez: algo más nuevo puede estar todavía solo ahí.
- **«Añade una tarea para llamar a Sam por Harbor»** solo guarda la tarea ahí. No abre ningún resumen.

**Hacer una pregunta** no cambia nada de lo que sabe tu cerebro. En la carpeta de tu cerebro añade una línea al registro: cuántas notas se leyeron y cuánto tardó, nunca lo que preguntaste. Desde un repo enlazado no añade nada.

**Las carpetas enlazadas** muestran solo su propio lugar: el proyecto (cuando la carpeta sirve exactamente a uno), su área y el dominio del área. La carpeta de una fábrica conectada dice además que una sesión empieza por sus tareas, sin nombrar ninguna. Ese bloque queda en un commit de ese repositorio, que otras personas pueden leer, y por eso el resto de tu estructura se queda en tu cerebro.

---

## Actualizar y desinstalar

**Para actualizar,** di «actualiza mi cerebro». Tu agente te pregunta una vez. Después trae la versión más nueva de las herramientas, lo que puede tardar unos minutos, y pone al día las reglas y las skills de tu cerebro. No cambia lo que dicen tus notas. La frase es la misma lo hayas instalado como lo hayas instalado. Si la aplicación no se lo permite, tu agente te da una línea para pegarla en una terminal. Desde una versión anterior a la 0.25.0, pasa primero a la 0.25.0 con las líneas de [El nombre nuevo](https://github.com/superuser-pal/sentina-pcs/blob/main/docs/es/setup.md#el-nombre-nuevo), en la guía de instalación, y después di «actualiza mi cerebro». Con el mismo cerebro en más de un equipo, hay una línea que ejecutar en cada uno antes de actualizarlo: [El mismo cerebro en más de un equipo](https://github.com/superuser-pal/sentina-pcs/blob/main/docs/es/setup.md#el-mismo-cerebro-en-más-de-un-equipo).

**Para volver de la 0.26.0 a la 0.25.0,** di primero «ponte al día» en cada equipo donde uses tu cerebro. Después, con la 0.26.0 todavía instalada, di «lleva mi cerebro de vuelta a la 0.25.0». Tu agente te enseña lo que cambiaría, en tu cerebro y en tu Notion, y pregunta antes de cada parte. Lo que añadiste desde entonces se queda. Nombra lo que la 0.25.0 no puede leer o escribiría encima, para que lo copies antes, y te da las líneas que instalan la 0.25.0. Con más de un equipo, cada uno de los demás tiene que recibir antes este cambio: [los pasos, en orden](https://github.com/superuser-pal/sentina-pcs/blob/main/docs/es/setup.md#volver-a-una-versión-anterior). Un campo de Notion que alguien borró solo vuelve a mano.

**Para desinstalar,** en este orden. La carpeta de tu cerebro se queda, con todo lo que tiene, si no la borras tú:
1. Si tenías un horario, ejecuta `brain schedule remove --here` en la carpeta de tu cerebro. También borra el inicio de sesión guardado.
2. Si guardaste un token de Notion, ejecuta `brain notion token remove`, en la misma carpeta.
3. Si hiciste una copia privada, cierra la sesión de GitHub en este equipo: `gh auth logout --hostname github.com`. No lo hagas si usas `gh` para otra cosa. Después del paso siguiente `gh` ya no está, y la sesión se quedaría.
4. Quita las herramientas con la línea de tu equipo:

En un Mac:

```sh
/bin/bash "$HOME/Library/Application Support/sentina-pcs/install.sh" --uninstall
```

En Windows, en PowerShell:

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File "$env:LOCALAPPDATA\sentina-pcs\install.ps1" -Uninstall
```

¿Lo instalaste con npm? Ejecuta en su lugar `npm uninstall -g sentina-pcs`. Si este equipo todavía tiene una versión anterior a la 0.25.0, esa línea no quita nada: ejecuta la primera línea de [El nombre nuevo](https://github.com/superuser-pal/sentina-pcs/blob/main/docs/es/setup.md#el-nombre-nuevo), en la guía de instalación. Node, Git, `gh`, Python y MarkItDown se quedan: los instalaste tú.

5. Lee lo que dice al final. Nombra lo que queda fuera de su carpeta: una carpeta pequeña de la herramienta de GitHub, y la línea de tu inicio de sesión de GitHub en los ajustes de Git, con el comando que la quita.
6. ¿Quieres seguir guardando en la carpeta con Git? Borra en ella el archivo `.git/hooks/pre-commit`, salvo que lo hayas escrito tú. Es la revisión que se ejecuta en cada guardado, y sin las herramientas los detiene todos.

Lo demás que queda, si lo usaste: tu sesión de GitHub, si no hiciste el paso 3; la carpeta para tus archivos, tu copia privada en GitHub, si la hiciste, tu espacio de Notion y los registros de las ejecuciones programadas. Cada cosa se queda hasta que la borres.

---

## Qué decirle a tu agente

Dilo en Claude Code o Codex, desde la carpeta de tu cerebro.

| Quieres | Di |
|---|---|
| Seguir configurando tu cerebro | lo que quieras, mientras no haya terminado; o «configura mi cerebro», «¿en qué paso de la configuración voy?», «muestra mis ajustes» |
| Hacer todo lo que espera: reuniones revisadas, capturas nuevas, la carpeta para tus archivos, tus cambios en Notion | «ponte al día». Pregunta primero lo que bloquea, después los temas de cada entrada y al final lo pendiente |
| Que se ejecute solo, en un Mac o en Windows | «programa mi cerebro»; «ejecuta Ponte al día todas las mañanas» (o «dos veces al día», «de lunes a viernes»); «¿qué está programado?»; «quita Ponte al día del horario»; «deja de programar el cerebro aquí» |
| Ver, pausar o recuperar lo que se ejecuta solo | «¿qué se ejecuta solo?», «pausa mi horario hasta el lunes», «reanuda mi horario»; si faltó una ejecución, «ponte al día», «revisión semanal» o «sáltalo» |
| Saber lo que cuestan tus revisiones semanales programadas, o cambiar su límite | «¿cuánto costaron mis revisiones semanales?»; «cambia mi límite semanal a 4 dólares» |
| Llevar al cerebro las reuniones revisadas | «procesa mis reuniones revisadas» |
| Tener las notas de una reunión que solo tiene transcripción | «ponte al día» (te las ofrece), o «escribe las notas de <reunión>» |
| Empezar el día, preparar una reunión, ordenar una página | «Hoy», «prepara mi reunión de las 3», «escribe las notas», «refina esa captura», «revisa mi plan». Tu agente solo cambia una página si dices que sí |
| Procesar un archivo, una página web, un correo o un chat | «procesa este PDF: <ruta>», «procesa esta página: <url>», «procesa este correo» (y pégalo) |
| Traer el correo que etiquetaste en Gmail | «empieza a traer mis correos con la etiqueta Para el cerebro» (una vez), y después «trae mi correo etiquetado» o «ponte al día»; «deja de traer Gmail» |
| Traer una carpeta de Drive, un canal de Slack o de Teams, o un calendario de Google | «empieza a traer mi carpeta de Drive Para el cerebro» (una vez), y después «trae mi carpeta de Drive»; «trae mi canal de Slack», «trae mi canal de Teams», «trae mi calendario» |
| Que una nota no salga a Notion | «deja esta nota en mi equipo»; «vuelve a compartir esta nota». Tu copia de seguridad la sigue guardando |
| Sacar de tu cerebro para siempre un correo, un archivo, un mensaje, un evento o una fila | «saca de mi cerebro el correo del presupuesto de Acme»; «saca de mi cerebro todo lo de Slack» |
| Que el cerebro lea una base de datos tuya de Notion | «conecta mi base de datos Lista de lecturas» |
| Procesar las capturas rápidas | «procesa mi bandeja de entrada» |
| Procesar lo que hay en la carpeta para tus archivos | «procesa la carpeta para mis archivos» |
| Decidir lo que el cerebro está esperando | «qué tengo que decidir», y después «más» o «basta» |
| Dar seguimiento como tarea a una pregunta o un riesgo abierto | «da seguimiento a la pregunta sobre la puesta en marcha» (o escribe `Seguimiento: En espera —` en su línea de las notas); «convierte en tareas mis preguntas que son cosas por hacer» |
| Que te pregunte si algo pasó antes de su fecha | «sigue si Priya envía el contrato firmado antes del 12 de diciembre» |
| Llevar al cerebro tus cambios y filas nuevas de Notion, y publicar los suyos | «sincroniza con Notion» (con la conexión alojada de Notion hace falta tu token de Notion) |
| Volver a lo de antes en un cambio que entró desde Notion | «deshaz 3», o «deshaz 3b» para uno solo de varios |
| Elegir si tus cambios en Notion entran sin preguntarte | «toma mis cambios sin preguntar»; «pregúntame antes de tomar mis cambios»; «solo yo puedo editarlo» |
| Volver a ver lo que había en tu Notion antes de tu cerebro y se quedó ahí | «muéstrame otra vez lo que se quedó en Notion» |
| Elegir qué traer de una carpeta | «¿qué conviene traer de esta carpeta?»; «¿qué dejé fuera?», «míralos otra vez» |
| Traer lo que otra IA sabe de tu trabajo | «esto es lo que ChatGPT sabe de mí» |
| Corregir algo que tu cerebro tiene mal | «eso está mal: …», con lo que es correcto |
| Contar cómo terminó algo | «el cliente lo pasó al 15 de mayo» |
| Poner a prueba un plan o una decisión | «ponme a prueba con el lanzamiento de Atlas», «pon a prueba mi plan», «cuestiona esta decisión» |
| Saber qué preguntarle a alguien | «¿qué tengo que preguntarle a Marta?» |
| Buscar algo en la web | «investiga esto», «búscalo en internet» |
| Volver a oír la última respuesta, más sencilla | «espera, ¿qué?», «explícamelo otra vez» |
| Preguntar lo que sabe el cerebro | «¿qué decidimos sobre …?», «¿quién es …?», «¿cuándo es el lanzamiento de …?» |
| Un reporte sobre un tema: en qué punto está, una cronología, decisiones, preguntas abiertas, personas y lo que falta saber | «haz un reporte sobre el lanzamiento de Acme». Incluye notas que no has revisado, marcadas como *(sin revisar)*, y se publica en Documentos como reporte. «actualiza el reporte del lanzamiento de Acme» lo reescribe con lo que se sabe hoy. Sobre una persona u organización: «todo sobre María López» |
| Guardar un documento, o una parte, como página | «guarda el brief de Acme como documento», «guarda solo el presupuesto del documento de Acme» (o haz clic en **Guardar como documento** en su fila de la bandeja de entrada). Una parte se escribe primero en tu bandeja de entrada para que la revises |
| Cambiar un documento antes de que entre | «procesa este PDF, pero conserva solo la parte del piloto», «quita el apéndice», «los almacenes son 11, no 9»; después revisa la versión con cambios en tu bandeja de entrada y di «adelante» |
| Guardar la página de una tarea como documento | «guarda la tarea de la puesta en marcha como documento» (o haz clic en **Guardar como documento** en la tarea) |
| Convertir una decisión en una página en la que escribes | «convierte Usar Supabase para la autenticación en un documento» |
| Activar o desactivar un módulo | «activa los documentos», «activa los dominios», «activa las fábricas», «desactiva la planificación», «¿qué módulos tengo?» |
| Llevar al cerebro lo que hay en un repo | «enlaza el repo de <ruta>»; «¿qué está enlazado?», «revisa mis repos enlazados», «muestra las tareas del repo», «cambia lo que el cerebro lee en <repo>», «desenlaza <repo>» |
| Crear un repo nuevo para un proyecto | «crea un repo nuevo para <proyecto> en <ruta>» |
| Ver las carpetas donde se está construyendo algo | «muestra mis fábricas» (o la pestaña **Fábricas** de la página de un área o de un dominio) |
| Decir qué quieres que se haga en una carpeta | una Tarea en Notion con esa **Fábrica**; después, en una sesión en la carpeta, «vamos con la siguiente tarea» o «¿qué tareas están abiertas aquí?» |
| Saber cómo va el trabajo de una carpeta y qué falta | «¿cómo va este trabajo?», en una sesión en la carpeta |
| Dar una tarea a tu IA | pon **Quién la hace** en **IA** en la tarea, y después «¿qué tareas tengo para la IA?» |
| Aprobar cómo se hace un tipo de trabajo, o retirarlo | «aprueba este proceso»; «ya no apruebo Informe mensual» |
| Llevar en Notion el trabajo de una carpeta | «conecta este trabajo con Notion» (desde esa carpeta); «adopta este proyecto» (para que entren las tareas que ya tienes en Notion); «mueve el trabajo de acme-api a su fábrica» (un trabajo que conectaste antes a un proyecto o un área) |
| Trabajar en él | «vamos con la siguiente tarea», «publica el plan», «deja esto solo en mi equipo», «termina el flujo de trabajo» |
| Ver lo atrasado, lo que no se mueve, lo que no tiene próximo paso o está fuera de lugar, y decidir qué hacer | «revisa mis proyectos», «¿qué está sin movimiento en Clientes?», y después «sí 1, 2b», «propón 5», «salta 4 porque …», «ya está» (o `claude --agent ultimate-assistant`) |
| Poner área a las filas que no la tienen | «¿qué no tiene lugar?», «dales un lugar» (o «revisa mis proyectos»), y después «sí 1», «2: ponla en Clientes»; o pon el área en cada fila |
| Una lectura nueva de un área al principio de su resumen | «actualiza el resumen de esta área», «actualiza el resumen de Clientes» |
| Pasar lo que tienes en la cabeza a tareas, proyectos y capturas | cuéntaselo a Ultimate Assistant en unas frases, y después «sí a todo» |
| Encontrar contradicciones, datos desactualizados, notas duplicadas y temas que se repiten, y decidir qué hacer | «ordena el cerebro», «¿hay duplicados?», y después «sí 2», «1a», «más tarde 4», «salta 5 porque …», «ya está» |
| Comprobar que tu cerebro está preparado para algo | «audita mi conocimiento», «¿está mi cerebro preparado para el relanzamiento de Acme?» |
| Dividir una nota que abarca demasiado | «divide la nota del piloto de Harbour» |
| Una revisión corta de tu semana, con Acciones y una limpieza para marcar | «revisión semanal»; «más de la revisión semanal» para ver el resto; «correcciones de la revisión semanal»; «deshaz la limpieza U1»; «haz A1 de mi revisión semanal», para la única acción de la primera revisión; «revisa mi semana todos los lunes», «quita la revisión semanal del horario»; «no limpies por tu cuenta» |
| Preguntar cómo funciona el sistema | «¿cómo hago para …?», «¿por qué no …?» |
| Cambiar cómo te habla el agente | «háblame más sencillo», «respuestas más cortas», «más detalle», «ve al grano», «vuelve a lo normal» |
| Cambiar el idioma en el que te habla el cerebro | «háblame en español», «háblame en inglés» |
| Que el cerebro haga siempre algo a tu manera | «a partir de ahora, que las notas de reunión no pasen de una página»; «olvida esa regla» |
| Ver qué usa el cerebro sobre ti | «¿qué usas sobre mí aquí?» |
| Retirar memorias que ya no necesitas | «revisa mis memorias»; «revisa esta memoria el 1 de marzo» |
| Usar tu cerebro en Notion desde la aplicación de Claude o de ChatGPT, también en el teléfono | «dame el texto para ChatGPT», «dame el texto para Claude» |
| Ver lo esencial | «muestra lo esencial» |
| Ver debajo del prompt lo que te espera, en Claude Code | «muestra mi cerebro en la línea de estado» |
| Dejar de ver lo que te espera, en la primera respuesta y debajo del prompt | «desactiva la línea de estado»; «quítala» |
| Ocuparte de un aviso | «muestra los avisos de mi cerebro», «ya lo sé», «arregla mi copia de seguridad», «guarda mis cambios», «ese cambio es mío» |
| Tener una copia de seguridad de tu cerebro, o dejarlo en este equipo | «haz mi copia privada»; «sigue sin ella» |
| Que el propio programa de tu cerebro lea y actualice Notion | «configura mi token de Notion» |
| Reportar un fallo de Sentina PCS | «reporta este problema» |
| Cambiar la estructura de Notion (una propiedad, una opción, una vista) | «añade una propiedad a Proyectos …». Lo que añades es tuyo. La estructura del producto cambia con una versión nueva |
| Revisar tu espacio de Notion | «revisa mi espacio de Notion» |
| Cambiar tu menú | «oculta Plan del menú», «pon Proyectos primero en el menú» |
| Tener una página tuya para una parte de tu trabajo | «hazme un espacio para mis cursos»; «deshaz el espacio Cursos» |
| Cambiar cómo funciona una skill, solo en tu cerebro | «cambia cómo funciona Ponte al día»; «muestra qué cambió en brain-catch-up»; «vuelve a la del producto»; «deja que mi brain-catch-up se ejecute solo»; «revisa mis skills» |
| Actualizar el programa del cerebro | «actualiza mi cerebro» |
| Volver a la versión anterior | «lleva mi cerebro de vuelta a la 0.25.0» |
| Continuar o deshacer una actualización de Notion que se detuvo | «continúa la actualización de Notion 0034», «deshaz la actualización de Notion 0034» |

---

## Cuando algo no parece ir bien

| Qué ves | Por qué | Qué hacer |
|---|---|---|
| «Todavía no puedo guardar eso: tu cerebro está solo en este equipo» | La configuración no ha terminado, y no has hecho tu copia privada ni has dicho que no la quieres | «haz mi copia privada», o «sigue sin ella»; lo que pediste sigue justo después |
| «No pude comprobar tu copia privada» | GitHub no respondió, así que no entra nada nuevo. No significa que la copia haya desaparecido | Revisa tu conexión a internet y di «inténtalo otra vez» |
| «No pude leer tu Notion ni publicar tus notas en él» | Este cerebro no tiene un token de Notion, y la conexión de Notion de tu agente no puede hacerlo | «configura mi token de Notion», o sigue sin él: tus notas están a salvo en este equipo |
| Un área o un proyecto dice «sin empezar» | Ahí todavía no hay nada más que tu primer mapa | Nada. Se va llenando mientras trabajas |
| Tu agente no programa nada en tu Mac | Tu cerebro está en una carpeta que macOS protege, como Documentos | Di «ponte al día» tú; para tener un horario, tu cerebro tiene que estar en otra carpeta, como `~/Brain` |
| No se procesó una reunión | Sigue en Nuevo u Omitido, o no se ha procesado nada desde que la marcaste | Ponla en **Listo** y di «procesa mis reuniones revisadas» |
| No se hizo una ejecución programada | El equipo estaba apagado o en reposo, o no tenías la sesión iniciada | Mantén la sesión iniciada: se ejecuta unos 15 minutos después, como mucho. O «ponte al día», «revisión semanal» o «sáltalo» |
| «Las ejecuciones programadas no pueden iniciar sesión en Claude Code» | Caducó su inicio de sesión | En una terminal, en la carpeta de tu cerebro, `brain schedule sign-in`, y después di «prueba mi horario» |
| «La carpeta para tus archivos está en Documentos, un lugar que macOS protege» | Ahí macOS pide un permiso, y en una ejecución programada nadie responde | «mueve la carpeta para mis archivos»: tú arrastras los archivos y tu agente hace el resto |
| La línea de estado está vacía | No hay nada pendiente, estás en otra carpeta o aún no confiaste en la carpeta del cerebro | Abre Claude Code en la carpeta de tu cerebro y acepta su pregunta de confianza |
| Se detuvo un guardado (un commit) | La revisión de claves encontró una, o no se pudo ejecutar | «Cuando el cerebro te necesita», arriba |
| No entró un correo etiquetado | Ninguna sesión lo ha traído: una ejecución programada nunca lee el correo. O Gmail no está conectado en tu agente | «trae mi correo etiquetado» |
| Se rechazó todo lo que venía de una aplicación | En la lista había algo de fuera de la carpeta, el canal o el calendario que nombraste | No se tomó nada. Vuelve a decir de dónde traerlo, u «olvida la regla de Slack» |
| Se detuvo un guardado porque cambia una skill | Las skills son del producto, y una actualización te preguntaría por ese cambio | Consérvalo como tu propia versión o descártalo: tu agente pregunta |
| Una ejecución programada no empezó por tu versión de una skill | No has dicho que pueda ejecutarse sin ti | «deja que mi brain-catch-up se ejecute solo» |
| Una nota que dejaste en tu equipo sigue en Notion | Su página estaba ahí de antes, y el cerebro nunca la borra; o un resumen la nombra hasta la próxima vez que se publique | Borra tú la página en Notion; para lo demás, «publica el cerebro», o bórralo tú ahí si tu cerebro no tiene un token de Notion |
| Pone que el título se oculta hasta que se limpie («title withheld: awaiting cleanup») junto a una nota | Excluiste algo que esa nota puede conservar todavía, o el cerebro no sabe de qué parte de tu entrada salió, así que no muestra el nombre | «qué tengo que decidir», y responde qué quitar |
| Una reunión que creaste para la semana que viene está solo en Calendario | Las reuniones futuras no entran en la cola de revisión | Nada; aparece en Reuniones → Por revisar desde su fecha |
| Desapareció lo que escribiste en el Resumen del proyecto | Antes de la versión 0.26.0, el cerebro reescribía el Resumen del proyecto y el Registro de decisiones en cada sincronización; ahora cambia solo sus propias líneas | Actualiza el cerebro. Tus notas se encuentran mejor en la página, fuera de esos desplegables (en una página anterior a la versión 0.19.0, en **Mis notas**) |
| Una tarea no está en la página de su dominio | No tiene área, o su área no tiene dominio; o está en En espera o Algún día y no vence | Ponle un proyecto o una fábrica y «ponte al día»; o ponle el área |
| El área de una tarea sigue vacía después de un Ponte al día | Sus proyectos están en áreas distintas (el reporte la nombra), no tiene proyecto ni fábrica, está en Completado o Descartada, o el Ponte al día no publicó | Ponle el área en Notion |
| Desapareció de la lista una fila que añadiste en la página de un dominio | No tiene área, así que tampoco dominio | Búscala en su espacio y ponle el área |
| La sesión de la carpeta no muestra una tarea que escribiste para una fábrica | No tiene puesta su **Fábrica**, su estado no es Por hacer ni En curso, o el trabajo de la carpeta no está conectado | Ponle la fábrica y el estado; o «conecta este trabajo con Notion» en la carpeta |
| Una sesión dice que la fábrica está en pausa | Su **Flujo de trabajo** está en Estándar o vacío | Pon Flujo de trabajo en **Conectado**, en su fila |
| La vista general de una fábrica es antigua | Está tan al día como la última sesión o el último Ponte al día; desde entonces no cambió nada, sus últimos cambios no tienen commit, la carpeta no está en tu equipo o este cerebro no tiene un token de Notion para escribirla | «ponte al día» en el equipo que tiene la carpeta; «configura mi token de Notion» si tu agente dice que falta |
| La vista general de una fábrica dice «Plan: no encontrado» | No conoce ningún archivo de plan, o el que conoce no está ahí | Di dónde está el plan, en una sesión en esa carpeta |
| Ya no está un desplegable **Tareas del repo** | Fábricas está activado: sus recuentos están en la vista general de la fábrica | Abre la fábrica, o «muestra las tareas del repo» |
| Una reunión o un Documento no muestra dominio | No tiene área: sus proyectos están en áreas distintas, o aún no se ha procesado | Ponle el área en Notion |
| Lo que cambiaste en un Resumen o un Rol volvió a su valor anterior | Rechazaste la corrección o la deshiciste, o nunca se sincronizó | «sincroniza con Notion», y acéptala cuando tu agente pregunte |
| Lo que cambiaste en un Resumen o un Rol aún no está en el cerebro | Entra en un Ponte al día o una sincronización, y algunos cambios esperan a que digas que sí | «sincroniza con Notion», y después «qué tengo que decidir» |
| Un proyecto o una persona nuevos no están en el cerebro | Entran en la próxima sincronización | «sincroniza con Notion» |
| Volvió un cambio que habías rechazado | Una fuente posterior lo dijo otra vez | Recházalo otra vez, o di el valor correcto |
| Una ficha está en Borrador | Todavía no la revisaste | Léela; ponla en **Revisado**, o en **En duda** si está mal |
| Una decisión o una pregunta nueva no está en su Resumen | Espera a que digas que sí | «qué tengo que decidir» |
| La página de un área no muestra una decisión | El área de una decisión es la de su proyecto | Enlaza con el área el proyecto de la decisión, y «sincroniza con Notion» |
| La tarea de una pregunta está en Completado, pero la pregunta sigue abierta | El agente pregunta antes si ya tiene respuesta | «qué tengo que decidir» |
| No se procesó una captura | Sigue en **Nuevo**: el cerebro solo procesa las filas en Listo | Ponla en **Listo** y «ponte al día» |
| Corregiste las notas después de procesarlas y no cambió nada | La reunión sigue en Completado | Vuelve a ponerla en **Listo** y «ponte al día» |
| Quieres ver qué sacó el cerebro de un documento | Cada entrada tiene una fila en Conocimiento → Recibido, en Inicio, en **¿Qué ha procesado el cerebro?**, y en la pestaña Bandeja de entrada de su proyecto | Abre la fila: en su página está la síntesis, y Documentos y Personas muestran lo que salió de ella; sus decisiones y preguntas están en el Resumen del proyecto |
| Un Resumen dice que aún no hay nada revisado | Sus notas siguen en Borrador | «qué tengo que decidir» |
| La fila de un documento solo muestra la síntesis | Las filas de la bandeja de entrada llevan una síntesis; el texto completo está en un Documento | Haz clic en **Guardar como documento** en la fila, y «ponte al día» |
| Una versión con cambios (Tipo Con cambios) sigue en Nuevo | Espera a que la revises | Revisa su texto y di «adelante», o ponla en **Listo** para el próximo Ponte al día |
| Volviste a poner en Listo la fila de un documento y no se procesó | Su versión con cambios espera a que la revises | Di «adelante» sobre la versión con cambios, o «mejor procesa el original entero» |
| Una captura está en Completado, pero no salió nada de ella | Repite una fuente que el cerebro ya tiene; su Resumen dice «Se saltó: igual que …» | Nada, o di «procésala de todas formas» si añade algo |
| La casilla de un botón sigue marcada | No ha habido un Ponte al día desde entonces, o el módulo está desactivado | «ponte al día»; si el reporte dice que el módulo está desactivado, «activa los documentos» (o los reportes) |
| Los objetivos, las tareas o los documentos ya no se actualizan | Su módulo está desactivado | «¿qué módulos tengo?», y después «activa …» |
| No se leyó un archivo adjunto a una captura | Su formato no se puede leer, o el archivo está dañado | La línea de comprobación del Ponte al día nombra el archivo y dice cómo arreglarlo |
