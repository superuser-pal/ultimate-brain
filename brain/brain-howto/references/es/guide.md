# Cómo funciona tu cerebro

Para la rutina de cada día, las peticiones que puedes copiar, los botones de Notion y los prompts de Notion AI, empieza por la [Guía diaria](everyday-guide.md).

Tu cerebro tiene tres partes:
- **El cerebro en sí:** notas en Markdown en un repo privado de Git. Es la fuente de la verdad: cada dato se puede rastrear hasta una reunión o un documento, y se conserva el historial.
- **Notion:** donde miras el cerebro y actúas sobre él: tus tareas, reuniones, capturas y proyectos.
- **Tu agente** (Claude Code o Codex): hace el trabajo y es con quien decides. Lee tus reuniones y documentos, te pregunta lo que necesita que decidas, escribe notas y las publica en Notion.

Nunca editas el Markdown a mano. Trabajas en Notion y hablas con tu agente.

**Módulos.** El espacio tiene una base que siempre está (Bandeja de entrada, Reuniones, Proyectos, Áreas, Personas) y los módulos que tú elijas:

| Módulo | Qué añade | ¿Activado en un cerebro nuevo? |
|---|---|---|
| **Dominios** | Agrupa las áreas por ámbito de tu trabajo o de tu vida; la página de cada dominio es su página de inicio, y puedes enlazarla desde el bloque destacado Dominios de Inicio («La página de cada dominio», más abajo) | no |
| **Organizaciones** | Clientes y organizaciones con las que trabajas | sí |
| **Documentos** | Un documento, o parte de uno, guardado como página que puedes leer, y lo que aprendió el cerebro (ideas, métodos, definiciones) | no |
| **Reportes** | Consulta al cerebro desde la bandeja de entrada y recibe en Documentos un reporte que puedes actualizar (necesita Documentos) | no |
| **Tareas** | Lo que hay que hacer, como tareas de Notion, y las preguntas y los riesgos a los que das seguimiento | no |
| **Planificación** | Objetivos y Resultados clave | no |
| **Fábricas** | Una fila por cada carpeta donde construyen los agentes (un repo enlazado o una carpeta conectada), con las tareas que quieres que se hagan ahí y una vista general de lo que se está construyendo («Fábricas», más abajo) | no: se ofrece una vez, cuando enlazas tu primer repo o conectas tu primera carpeta |

Las decisiones y las preguntas abiertas están en todos los cerebros: aparecen en el **Resumen** y en el **Registro de decisiones** de cada proyecto y área, y no tienen base de datos propia (desde la versión 0.16.0). Cambia los módulos cuando quieras pidiéndoselo a tu agente: «activa los documentos», «no uso objetivos, desactiva la planificación», «¿qué módulos tengo?». Al activar uno, te guía por sus pasos en Notion; al desactivarlo no se borra nada: el cerebro solo deja de leer y escribir en sus bases de datos. Esta guía los describe todos; sáltate los que no tengas activados.

**Dónde están los archivos para construir el espacio de Notion.** La lista de pasos que lo construye (`notion/CHECKLIST.md`), sus prompts de Notion AI, los pasos de cada módulo y las migraciones para un espacio creado con una versión anterior se instalan con el programa. `brain status --json` dice en qué carpeta están, en `product.path`; con una instalación global es `$(npm root -g)/ultimate-brain`, así que la lista está en `$(npm root -g)/ultimate-brain/notion/CHECKLIST.md`. Siempre que te mande a uno de ellos, tu agente te da la ruta completa.

---

## Los espacios

La navegación que hay a la izquierda de cada página enumera los espacios. Cada uno tiene sus propias pestañas.

| Espacio | Para qué | Pestañas |
|---|---|---|
| **Inicio** (la página principal) | Empezar el día | A la izquierda: el bloque destacado **Dominios** (los accesos directos que pongas a tus dominios o áreas), los espacios y **Sistema** (Primeros pasos, Cómo funciona, Habilidades, Datos del cerebro, Archivo, Guía diaria). A la derecha: **Empieza aquí**, los botones (Captura rápida, Consultar al cerebro, Nueva reunión, Nuevo proyecto, Nueva tarea) con **¿Qué hay en mi bandeja de entrada?** (las capturas en Nuevo o Listo, primero la más antigua) y después las pestañas: **Áreas** (una línea por área, como «Agencia · 4 por revisar · 1 reunión» o «todo al día», y después lo que vence) · **Proyectos** (¿Qué proyectos están activos?) · **Tareas** · **Documentos** · **Calendario**. Al final, **¿Qué ha procesado el cerebro?**, cerrado (Recibido, Reuniones) |
| **Tareas** | Hacer el trabajo | Hoy · Próximas · Sin fecha · En espera · Algún día · Completadas. Una pregunta o un riesgo al que das seguimiento es una tarea de ese Tipo, en las mismas pestañas |
| **Reuniones** | Preparar reuniones y llevar sus notas al cerebro | Calendario · Por revisar (notas que te falta revisar) · Próximas · Listo · Procesadas |
| **Proyectos** | Que los proyectos avancen | Activos · Fechas límite · Por área · Sin movimiento · Completados (¿Qué proyectos terminaron?) |
| **Plan** | Comprobar que tu trabajo sirve a tus objetivos | Objetivos · Resultados clave · Áreas · Proyectos por objetivo |
| **Conocimiento** | Encontrar lo que sabe el cerebro | Documentos · Personas · Organizaciones |
| **Por organizar** | Dar un lugar a las filas abiertas que no tienen área | Reuniones · Bandeja de entrada · Documentos · Proyectos · Objetivos · Tareas (Reuniones y Bandeja de entrada muestran los últimos 90 días) |
| **Archivo** (enlazado desde Sistema) | Encontrar lo terminado y lo archivado | Proyectos · Documentos · Objetivos · Áreas · Personas · Organizaciones |

Todos los espacios, y también Archivo, tienen arriba a la izquierda un botón **Inicio**. **Un espacio anterior a la versión 0.20.0** se ve así cuando se ha aplicado su migración 0033 (`brain upgrade` la nombra). Hasta entonces, Inicio puede ser una página aparte, no existe Por organizar y algunas pestañas tienen otro nombre u otro orden.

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

**El bloque destacado Dominios de Inicio.** Inicio es igual con los dominios activados o sin ellos. Su columna izquierda empieza con el bloque destacado **Dominios**, para tener accesos directos a tus dominios o áreas: escribe @ y elige la página. Los añades a mano, uno por uno, porque el cerebro nunca escribe en Inicio. En un duplicado de una plantilla anterior a la versión 0.20.0, pon los tuyos en lugar del enlace de ejemplo. Las áreas sin dominio están en Plan → Áreas. Las tareas de hoy, las reuniones y la bandeja de entrada siguen en Inicio, con todos los dominios juntos.

---

## El recorrido de una reunión

Cada reunión va pasando por los valores de **Estado del cerebro**:

1. **Antes de la reunión (opcional):** créala con **Nueva reunión**, en Inicio. Aparece en Reuniones → Próximas. Pídele a Notion AI que te prepare para ella.
2. **Durante la reunión:** Notion AI toma notas en la página de la reunión (u otra herramienta escribe ahí la transcripción).
3. **Después de la reunión:** aparece en Reuniones → Por revisar (con el estado **Nuevo**). Recorre la lista «Antes de marcar Listo» de la página:
   - asistentes enlazados;
   - proyecto enlazado;
   - las notas siguen el formato;
   - notas revisadas y corregidas.

   Revisa las notas, corrígelas, marca las acciones rápidas que ya hiciste y pon el Estado del cerebro en **Listo**. Lo que las notas digan mal, corrígelo aquí: cuesta menos que corregir lo que el cerebro leyó de ellas.
4. **Procesar:** dile a tu agente «procesa mis reuniones revisadas» (o «ponte al día»). El cerebro lee las notas y te enseña lo que llegó, un tema cada vez («Decidir en el chat», más abajo). Cuando respondes, escribe y pone la reunión en **Completado**:
   - entra lo que aceptaste: decisiones, preguntas y Documentos nuevos, añadidos y enlaces, los cambios a los que dijiste que sí y la respuesta que encontró a alguna de tus preguntas abiertas;
   - lo que dejaste para más tarde espera a «qué necesita mi decisión»; las personas nuevas llegan enseguida, como **Borrador**, para que la reunión pueda mostrarlas;
   - lo que hay que hacer se convierte en **Tareas** (con el estado Por hacer). Solo el cerebro crea las tareas de una reunión, y una sola vez: no pidas también a Notion AI ni a otra aplicación que las cree.
5. Las reuniones tienen un estado más, **Omitido**, para la que quieres conservar sin que entre en el cerebro: el cerebro nunca la lee.
6. **¿Corregiste las notas después de que el cerebro las leyera?** Vuelve a poner el Estado del cerebro en **Listo**. El próximo Ponte al día lee otra vez la reunión, la compara con lo que leyó antes y te pregunta solo por lo que cambió. La versión anterior queda en el historial del cerebro.

El cerebro solo procesa las reuniones que marcas como **Listo**, y solo cuando se lo pides o cuando se ejecuta un horario que activaste. Nunca edita la página de la reunión. Las reuniones usan los mismos nombres que la bandeja de entrada: Nuevo, Listo y Completado; en un espacio creado antes de la versión 0.16.2 se llamaban Not Reviewed, Reviewed e Ingested hasta que su migración de la 0.16.2 los cambió, y el cerebro lee unos y otros.

**Sin Notion AI** (0.17.0), la página de la reunión puede tener una transcripción de cualquier origen: de una aplicación que toma notas (Granola, Fireflies), mediante su integración con Notion o una automatización; una que pegues bajo un título o en un desplegable llamado **Transcripción**; o un archivo que pongas en la carpeta `meetings/` de tu carpeta de entrada (o cualquier archivo `.vtt` o `.srt` de la carpeta de entrada), que se convierte en una fila de Reuniones, en Nuevo. Cuando una reunión en Nuevo tiene transcripción y no tiene notas, «ponte al día» se ofrece a escribirlas: tu agente las escribe con el mismo prompt, comprueba que cada cita está en la transcripción y las añade debajo, sin cambiar nada más de la página. Las notas de una página las escribe una sola vez; para que las escriba de nuevo, di «escribe las notas de <reunión>». Un Ponte al día programado las escribe sin preguntar cuando publica por su cuenta. La reunión sigue en **Nuevo**: revisa las notas, marca lo que se queda fuera y ponla en **Listo**, como en el paso 3. Un texto pegado sin el título **Transcripción** es un resumen, salvo que le digas al agente que es una transcripción; un resumen, y las notas que otra herramienta escribió a su manera, se procesan enteros cuando marcas la reunión como Listo, sin que se pueda dejar nada fuera. Las notas que escribiste con el prompt en otra herramienta y pegaste en la página se leen como las de Notion AI.

**¿Por qué mi reunión no está en Reuniones → Por revisar?** Las reuniones con fecha futura están en Próximas hasta que pasa su fecha.

---

## Elegir qué entra en el cerebro

Las notas de una reunión (notion/minutes-format.md; pide a Notion Brain Assistant «revisar notas») son un resumen corto para ti: **En una línea**, tus **Acciones rápidas** (casillas con las etiquetas `[q1]`, `[q2]`, …), las **Tareas para el cerebro** y después un bloque por tema. Cada sección es un título con una línea divisoria debajo. Las líneas de un tema son puntos: primero lo esencial, y luego líneas que empiezan en negrita con **Decidido:**, **Abierto:**, **Preocupación:**, **En espera de <nombre>:** o **Idea:**, cada una con un identificador al final, como `[s2.i3]`. Las notas hechas con el prompt de la versión 0.14.0 (un párrafo «En una línea:», sin líneas divisorias, con los comienzos sin negrita) se leen igual. Al final, un desplegable cerrado, **Para el cerebro**, guarda los Asistentes y los Proyectos, la línea de cada tema, `[s2] Selección: Usar en el cerebro`, y las citas de la transcripción en las que se apoya cada línea. Si corriges una línea del resumen, el cerebro lee tus palabras; conserva la etiqueta del final. Una nota de voz («Resumen de voz») se escribe en **temas**, cada uno con una línea `Selección: Usar en el cerebro`, y **puntos**, uno por línea, con un identificador y una cita corta de la transcripción. Entra todo salvo lo que marques:

- **Dónde van la transcripción y las notas:** la transcripción se queda en la página de la reunión: en Transcripción, dentro del bloque de notas de reunión, si la grabó Notion, o en el texto de la página si la pegas. Ejecuta el prompt en el chat de Notion AI de esa página, con la línea «Escribe las notas en esta página, debajo de la transcripción, y nada más». Así las notas quedan debajo. Una reunión con notas y sin transcripción no se procesa: el agente la deja en Listo y te pide que vuelvas a poner la transcripción encima de las notas (con el historial de versiones de Notion, o pegándola otra vez).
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

---

## Decidir en el chat

**Las decisiones se toman en el chat de tu agente** (Claude Code o Codex), no en Notion (desde la versión 0.16.0). La única excepción es la fila semanal: en ella marcas sus Acciones y los puntos de la limpieza y la pones en Listo, y un Ponte al día los aplica («La revisión semanal», más abajo). Aceptar hace que las notas del cerebro sean **de confianza**: las notas aceptadas aparecen en tus resúmenes y en las respuestas del cerebro; hasta entonces, el cerebro las trata como sin confirmar. El cerebro nunca cambia lo que ya sabe sin que digas que sí.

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

Primero, un vistazo a lo que el cerebro ya tiene sobre el tema; después, lo que se añade (las líneas con `+`); luego, las preguntas sobre lo que sustituiría o no tiene claro, cada una con opciones con letra y la que recomienda; y al final, si aceptas la parte. Responde con letras («1a») o con tus palabras («11, pero di almacenes, no sedes»). Para la parte: **sí**, **«todo menos …»**, **no** o **más tarde**. **«Basta»** deja esperando el resto; **«para»** no escribe nada, y la entrada se queda como está en Notion para la próxima ejecución. No se escribe nada hasta que has respondido.

**Lo que espera.** Lo que dejas para más tarde, lo que trajo una ejecución programada mientras no estabas y lo que dejaron para después la revisión semanal, «ordena el cerebro» o Ultimate Assistant te está esperando. Di **«qué necesita mi decisión»** (un Ponte al día también termina así): el agente hace como mucho **cinco preguntas por ronda**, primero las más importantes:
1. cambios en lo que el cerebro tiene: primero **tus cambios en Notion** a valores que son del cerebro, todos en una pregunta («3 correcciones desde Notion: ¿las aceptas todas, todas menos … o las rechazas?»), y después los datos que cambian, una decisión que sustituye a otra o una nota que se mueve;
2. fusiones, respuestas a tus preguntas abiertas, posibles duplicados y preguntas cuya tarea terminaste;
3. las notas nuevas y los añadidos de una fuente, en una pregunta por fuente que enumera sus temas.

«Más» pasa a la siguiente ronda; «basta» para, y el resto sigue esperando.

**Tus cambios en Notion** a un Resumen, un Rol, un dato de Datos clave u otro valor que es del cerebro se te preguntan antes de entrar, porque el cerebro no puede distinguir un cambio tuyo de uno hecho por Notion AI u otra herramienta. Si rechazas uno, el valor del cerebro vuelve a Notion la próxima vez que se publique; hasta que respondas, tu cambio se queda en Notion como está.

**Una pregunta a la que das seguimiento como tarea.** Cuando su tarea está en **Completado**, el agente pregunta: a) la pregunta ya tiene respuesta (di cuál), b) descartar la pregunta, c) dejarla abierta. Pregunta lo mismo con una tarea en **Descartada**, una que se movió a la papelera de Notion (dejar la pregunta abierta la separa de la tarea, así que puedes darle seguimiento otra vez) o una que el cerebro ya no puede ver (se borró o dejó de estar compartida con él). Cuando una reunión o un documento responde a una pregunta que tiene tarea, el agente pregunta si anota la respuesta y pone la tarea en Completado.

**Las correcciones son tuyas y constan como tuyas.** Si corriges un dato (15 de marzo por 18 de marzo), tu valor pasa a ser el vigente y el cerebro lo registra como corrección tuya; el valor de la fuente se conserva en el historial, atribuido a la fuente.

Un cambio que rechazaste puede volver si una reunión posterior dice otra vez lo mismo. Lo que se apoya solo en contenido que excluiste se cierra sin aplicar nada.

---

## Corregir lo que entró

**¿Cómo corrijo lo que salió de una reunión?** Depende de dónde esté el error:
- **Las notas están mal** (un nombre mal oído, una fecha equivocada): corrígelas en la página de la reunión y vuelve a poner el Estado del cerebro en **Listo**. El próximo Ponte al día lee otra vez la reunión y te pregunta solo por lo que cambió. Con una captura es igual: corrige su texto y pon su Estado del cerebro en **Listo**.
- **Las notas están bien, pero el cerebro las leyó mal** (el proyecto equivocado, una sugerencia tomada por decisión): dilo cuando pregunte («eso es una sugerencia, no una decisión», «va en Aplicación de Acme»), y lo redacta de nuevo y vuelve a preguntar. Si ya entró, dile a tu agente qué está mal («eso está mal: …») o pon el Ciclo de vida de la nota en **En duda**.

**¿Cómo actualizo un reporte?** De dos maneras. **Haz clic en Actualizar reporte** en la página del reporte, en Documentos: Notion Brain Assistant añade al final de la página un desplegable, «Actualización propuesta · según Notion», con una versión nueva escrita a partir de las páginas del cerebro en Notion (el texto del reporte se queda como está, y un segundo clic solo sustituye el desplegable). Para usarla, cambia el texto del reporte por el del desplegable, borra el desplegable y haz clic en **Aceptar**; el siguiente «ponte al día» te enseña qué cambia y lo procesa. **O** marca a mano **Actualización pedida** (o di «actualiza el reporte del lanzamiento de Acme») para que el cerebro lo reescriba a partir de sus notas en Git; espera mientras haya en la página una actualización propuesta o un cambio sin aceptar. Una fila nueva de **Consultar al cerebro** siempre crea un reporte nuevo. Las versiones anteriores se conservan en el historial del cerebro.

**Un reporte desactualizado** lo dice en su primera línea, en Notion y cuando tu agente lo abre: «Desactualizado: … Actualiza este reporte». Significa que ha cambiado una nota que cita. «No se sabe si está al día; actualiza el reporte para saberlo.» aparece en un reporte anterior a esta comprobación. En los dos casos, actualízalo.

**Un reporte sobre una persona o una organización:** «todo sobre María López», «haz un reporte sobre Acme». Dice quién es, qué acordaron, qué está abierto, qué dijo y cuándo, su último contacto contigo y qué no sabe el cerebro.

**¿Qué pasa cuando acepto?** El texto de Notion Brain Assistant vive en Notion hasta que lo aceptas. Haz clic en **Aceptar** cuando el texto sea definitivo. El próximo Ponte al día compara la página con el cerebro, te enseña exactamente qué sustituirá a la versión del cerebro y lo procesa cuando dices que sí. No entra nada mientras siga en la página un desplegable «Revisión propuesta» o «Actualización propuesta», y si editas la página después de hacer clic en Aceptar, vuelve a hacer clic: un cambio hecho en un minuto posterior cancela la aceptación. (Un cambio en el mismo minuto que tu clic, antes de que el Ponte al día lea la página por primera vez, no se puede detectar, así que no toques la página durante ese minuto). Una ejecución programada solo procesa una aceptación que tenga al menos dos minutos. El Ponte al día también puede proponer para un Documento una lista de «Conocimiento relacionado», que se pregunta junto con lo que necesita tu decisión; en un reporte, solo te dice lo que el cerebro sabe y la actualización no recoge.

**¿Un reporte dice algo que no es?** Escríbelo en **Qué corregir** (en la página del reporte, en Documentos) («Lucía dejó Acme en junio»). El error está en las notas en las que se apoya el reporte, así que el próximo Ponte al día lo convierte en cambios sobre esas notas y te los pregunta en el chat. Cuando los has decidido, actualiza el reporte.

---

## Qué puedes editar y qué es del cerebro

Pasa el cursor sobre el nombre de una propiedad para ver de quién es. Cada descripción empieza por «Dueño: tú», «Dueño: cerebro» o «Dueño: sistema».

| Dueño | Ejemplos | Qué pasa cuando la editas |
|---|---|---|
| **Tú** | Estado, Prioridad, Fechas, Ciclo de vida, Archivado, el Flujo de trabajo de una fábrica, la Fábrica de una tarea, el Área de una tarea (el cerebro solo la rellena si está vacía), Qué corregir en un reporte, el Estado del cerebro en las reuniones, Proyecto, Área, Tipo y Guardar solo en una fila de la bandeja de entrada, el texto de una versión con cambios (Tipo Con cambios) antes de que entre, los botones y las casillas que marcan (Documento pedido; Actualización pedida, si la marcas a mano), Aceptado y Aceptado el (los rellena el botón Aceptar) | Tu valor se respeta. El cerebro lo lee pero nunca lo sobrescribe; cuando ya hizo lo que pedías, desmarca la casilla de un botón y vacía el Qué corregir de un reporte, y pone en Completado la fila que procesó. Solo rellena Tipo si lo dejaste vacío |
| **Cerebro** | Resumen, Rol, Cliente, Datos clave, Por qué, valoración | La próxima sincronización lee tu cambio como una **corrección**, y tu agente te pregunta antes de que entre (el cerebro no puede distinguir un cambio tuyo de uno hecho por Notion AI u otra herramienta). Si la aceptas, los nombres, los resúmenes y las relaciones cambian en su sitio, y un dato clave recibe una entrada con fecha en su historial; si la rechazas, vuelve el valor del cerebro. Los juicios, como la valoración, no se pueden editar: díselo a tu agente |
| **Sistema** | ID del cerebro, Última sincronización, Procesado el | No los edites. El cerebro los usa para emparejar cada fila con su nota |

**El texto de las páginas:**
- El cerebro reescribe en cada sincronización el **Resumen del proyecto y el Registro de decisiones** de las páginas de proyecto, y el **Resumen del área** de las páginas de área. Lo que escribas dentro se pierde.
- El cerebro reescribe la **Vista general** de la página de una fábrica y nunca la lee de vuelta. El resto de la fila, menos Flujo de trabajo, también es suyo: se cambia desde el enlace de la carpeta, en una sesión.
- **Mis notas**, y todo lo demás de una página, es tuyo.
- Las decisiones y las preguntas no tienen página propia: aparecen en el Resumen y el Registro de decisiones de su proyecto o área, que escribe el cerebro. Una decisión que tomó el autor de un documento dice de quién es, como `(de Reporte del proveedor)`: no es tuya. La página de un Documento también la escribe el cerebro, salvo la que salió de una decisión («Botones», más abajo): una vez creada, su texto es tuyo.
- El texto de una captura es tuyo; el cerebro solo añade su Tipo, su Resumen y lo que salió de ella. El texto de una fila Consulta también es tuyo.
- **Las filas que el cerebro crea en la bandeja de entrada** (un documento, un correo, una página web, un archivo de un repo) llevan en su página una **síntesis**: qué es la entrada, un resumen y los puntos principales, con las cifras y fechas tal como están. Se escribe una sola vez y nunca se lee de vuelta, así que lo que cambies ahí se queda en Notion. Para leer la entrada completa en Notion, guárdala como Documento («Botones», más abajo). La copia que vale es el archivo original. Un desplegable **Full text** en una fila antigua se queda como está.
- Una tarea que da seguimiento a una pregunta (de Tipo Pregunta o Riesgo) es tuya, como cualquier otra: cuando la pones en Completado o Descartada, tu agente pregunta si la pregunta ya tiene respuesta. El cerebro solo la pone en Completado si dices que sí, cuando una reunión o un documento responde a la pregunta.

El **Ciclo de vida** te dice cuánto puedes fiarte de una nota:
- **Borrador:** es nueva y aún no la aceptaste (solo en las personas: una decisión, una pregunta o un Documento nuevos esperan en el chat a que digas que sí);
- **Revisado:** la comprobaste, normalmente al aceptar su parte en el chat;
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
| **Actualizar reporte** | Los reportes (Documentos) | nada (envía un mensaje a Notion Brain Assistant) | Propone en un desplegable una versión actualizada, a partir de las páginas del cerebro en Notion; la aceptas con **Aceptar** |
| **Refinar captura** | Las filas de Tipo Captura con el Estado del cerebro en Nuevo | nada (envía un mensaje a Notion Brain Assistant) | Reescribe el texto de la captura con frases claras y conserva todos los nombres, cifras, fechas y citas; la fila sigue en Nuevo, y después la pones tú en Listo |
| **Redactar** | Documentos (los que salieron de una decisión) | nada (envía un mensaje a Notion Brain Assistant) | Desarrolla la página en Propósito, Contenido principal, Preguntas abiertas y Fuentes, a partir de las páginas del cerebro que enlaza; un segundo clic conserva tus cambios y añade un desplegable «Revisión propuesta» |
| **Aceptar** | Documentos (un texto redactado o un reporte) | Aceptado y Aceptado el | Marca el texto de la página como definitivo. El próximo Ponte al día te enseña el cambio comparado con Git y, cuando dices que sí, lleva al cerebro exactamente ese texto y desmarca la casilla |

**Documentos** (el módulo Documentos). Un Documento es una página que lees, enlazada con su fuente, su proyecto y su área:
- **la entrada completa:** el texto exactamente como llegó. No necesita revisión y empieza en Revisado;
- **una versión con cambios que revisaste** (con Guardar solo relleno, o «guarda solo el presupuesto del documento de Acme»): la parte que pediste, que primero se escribe en tu bandeja de entrada para que la revises; cuando dices *adelante* o la pones en Listo, su texto entra completo, palabra por palabra, en Revisado;
- **una tarea** que guardaste (con Guardar como documento en la tarea, o «guarda la tarea de la puesta en marcha como documento»): la página de la tarea, palabra por palabra, con una sección **Del cerebro** al final que solo tiene las líneas a las que dijiste que sí;
- **aprendido:** una idea, un método o una definición que el cerebro aprendió de lo que leyó (antes de la versión 0.9.1, un concepto). Espera en el chat a que digas que sí, como una nota nueva, y recibe su página cuando la aceptas;
- **decisión:** sale de una decisión. Dile a tu agente «convierte la decisión sobre … en un documento». Empieza con la nota, y después escribes tú en él.

El cerebro sigue leyendo todas las entradas en busca de decisiones, preguntas y personas, las guardes o no como Documento. Si después llega una versión nueva del archivo, propone solo las líneas que cambiaron.

---

## Cambiar un documento antes de que entre

Las reuniones tienen Revisar notas, y las capturas, Refinar captura. Un documento (un archivo, un correo, una página web, un texto pegado) se revisa así: pide a tu agente que lo cambie antes de que entre.

- **Pídelo en el chat:** «procesa ops-plan.pdf, pero conserva solo la parte del piloto, y los almacenes son 11, no 9». O haz clic en **Guardar como documento** con **Guardar solo** relleno.
- **El cerebro no procesa nada todavía.** Conserva el original como fuente y escribe el texto cambiado en una fila nueva de la bandeja de entrada, **Ops plan (con cambios)**, con el Estado del cerebro en Nuevo. En **Qué cambió** está la lista de lo que se quitó o se modificó (`Dropped: Contratación (sección 3)`, `Altered: número de almacenes 9 → 11`; esas dos palabras se escriben siempre en inglés), y **Original** enlaza con la fila del original.
- **Revísala en Notion** y edita su texto si quieres. Es tu versión.
- **Después di «adelante»** en el chat: el cerebro procesa la fila tal como está ahora, un tema cada vez, como cualquier entrada. O pon la fila en **Listo**: el próximo Ponte al día la procesa, y si es uno programado, deja sus notas en Borrador y sus preguntas para tu próxima sesión (Listo aprueba el texto, no las notas).
- **Lo que entra cita tu versión.** El original queda enlazado, para que todo se pueda rastrear, y nunca se procesa por su cuenta. Si al final lo quieres entero, dilo: el cerebro mueve a la papelera la fila con cambios y procesa el original.
- **¿Cambiaste de idea?** Borra la fila; no cambia nada más. Mientras no la revises, el Ponte al día te lo recuerda: «1 documento con cambios por revisar».

**Guardar una tarea como documento.** Lo que reuniste en una tarea (lo que investigaste para ella, la respuesta a la pregunta a la que da seguimiento) puede convertirse en un Documento: haz clic en **Guardar como documento** en la tarea, o di «guarda la tarea de la puesta en marcha como documento». La página de la tarea se guarda palabra por palabra, enlazada con su proyecto o área, con la pregunta a la que da seguimiento y con la tarea. Después el cerebro te ofrece lo que ya tiene sobre el tema («Del cerebro, ¿lo añado al final? a) El sitio se pone en marcha el 4 de marzo … b) …»), y añade solo las líneas a las que dices que sí, en una sección **Del cerebro** al final. Tu texto, encima, no cambia nunca. Una ejecución programada guarda la tarea y deja para tu próxima sesión la pregunta sobre qué añadir del cerebro. Si la guardas otra vez después de editar la página, pregunta antes de sustituir el Documento. Necesita el módulo Documentos.

---

## Añadir cosas

| Quieres añadir | Haz esto |
|---|---|
| Un pensamiento, un enlace o una idea | **Captura rápida**, en Inicio. Va a la bandeja de entrada (en Inicio, **¿Qué hay en mi bandeja de entrada?**) como **Listo**. En la página de un área, el mismo botón rellena también el área. Si sabes su **Proyecto**, ponlo, para que el agente no te pregunte. Una fila que creas a mano empieza en **Nuevo**: ponla en Listo cuando esté terminada. Después, «ponte al día» (o «procesa mi bandeja de entrada») |
| Una reunión | **Nueva reunión**, en Inicio, o deja que Notion AI la cree cuando empieza a tomar notas |
| Un proyecto, un área, un objetivo, una persona o una organización | Crea la fila en Notion (los proyectos, con **Nuevo proyecto**, en Inicio). La próxima sincronización la lleva al cerebro. O pide al agente un proyecto nuevo: escribe la nota, y al publicar se crea la página con la plantilla de Proyectos |
| Un documento (PDF, Word, PowerPoint, Excel, una página HTML guardada, una imagen) | Ponlo en tu carpeta de entrada y di a tu agente «procesa mi carpeta de entrada». Te enseña los archivos y pregunta una vez cuáles procesar y, con Documentos activado, si **guarda cada uno como documento**: «no» (lo habitual: el cerebro solo lo lee), «todos» o «solo los requisitos» (entra solo esa parte, después de que la revises: «Cambiar un documento antes de que entre»). Si después llega una versión nueva de un documento, propone solo las líneas que cambiaron. Al terminar, cada archivo procesado pasa a `processed/`, dentro de la carpeta, así que lo que queda arriba es lo que el cerebro no ha leído. O nombra un solo archivo: «procesa este PDF: ~/Documents/brain-dropbox/proposal.pdf». Los archivos de Word, PowerPoint, Excel y HTML necesitan que instales MarkItDown una vez: `pipx install 'markitdown[all]'` |
| Una página web | Dale el enlace a tu agente: «procesa esta página: https://…». Si la página pide iniciar sesión, guárdala mejor como PDF en tu carpeta de entrada |
| Un archivo de tu teléfono | Adjúntalo a una **Captura rápida** (o a la página de la reunión), con el Proyecto puesto si lo sabes. Para conservar el propio archivo como Documento, haz clic en **Guardar como documento** (y escribe en **Guardar solo** si quieres solo una parte: esa parte vuelve como versión con cambios para que la revises primero). La fila está en Listo; el próximo Ponte al día lee el archivo junto con la fila. Los archivos de las páginas de proyecto y de área no se leen |
| Lo que sabe un repo (decisiones, documentación, registro de cambios) | «enlaza el repo de ~/code/acme-api». El agente propone un kit de enlace (qué leer y qué no leer nunca, dónde están las tareas del repo, su Área y sus Proyectos) y lo escribe en el repo solo si dices que sí («Proyectos en otras carpetas», más abajo); el mismo mensaje puede mostrarlo en Notion como fábrica y conectar su trabajo. Después, cada Ponte al día lee los archivos que cambiaron desde el anterior; la primera vez, pregunta cuáles procesar. Aparte del kit, el cerebro nunca escribe en el repo |
| Una pregunta que pide un reporte completo | **Consultar al cerebro**, en Inicio: escribe la pregunta en Nombre («¿En qué punto está el lanzamiento de Acme?»). El próximo Ponte al día responde con un reporte en **Documentos**, enlazado desde tu fila y visible en Conocimiento → Documentos, «¿Qué reportes tengo?». Para ponerlo al día más adelante, haz clic en su botón **Actualizar reporte** («Corregir lo que entró»). Necesita el módulo Reportes (y Documentos) |
| Un correo, una conversación o una nota | Pégalo en una **Captura rápida** (deja quién lo envió y cuándo). Si es un hilo, pon la fila en **Nuevo** (Captura rápida la crea en Listo, y Limpiar correo solo funciona con una captura en Nuevo, porque el cerebro puede estar ya procesando una en Listo) y pide a Notion Brain Assistant, en esa página, que **ejecute Limpiar correo**: pone a cada mensaje un título con los nombres y la fecha («Tomás Vidal → Lucía Fernández · 3 dic 2026»), debajo su texto, palabra por palabra, y una línea divisoria antes del siguiente, el más reciente primero. Quita direcciones, firmas, avisos legales, copias citadas y bloques de Teams, Zoom o Meet, y reescribe la página en el momento (el historial de la página conserva el original); solo pregunta antes si algo no está nada claro. Después pon la fila en **Listo** y «ponte al día». O pégaselo directamente a tu agente: «procesa este correo» |
| Trabajo que quieres que se haga en una carpeta enlazada o conectada | Añade una **Tarea** y elige su **Fábrica** («Fábricas», más abajo) |
| Una tarea | Añádela en Tareas. Lo que hay que hacer según las reuniones, y lo que te toca a ti en documentos, correos y capturas, se crea sin que hagas nada |

**Tareas:**
- Las tareas nuevas que crea el cerebro empiezan en **Por hacer**.
- Elige **Descartada** para lo que ya no vas a hacer. Sale de las vistas y los recordatorios de lo que vence, y puedes reabrirla cuando quieras; se cuenta aparte del trabajo completado. El progreso de un proyecto no cuenta las tareas descartadas en su total, y no muestra porcentaje cuando no queda nada activo.
- **Lo que te enseñó una tarea.** Cuando pones una tarea en Completado o Descartada, el próximo Ponte al día lee lo que escribiste en ella y te ofrece, en una sola pregunta, lo que vale la pena conservar: una respuesta, un dato, por qué la descartaste. No tienes que marcar nada, y en la tarea no cambia nada. Si dices que sí, se procesa como cualquier captura; el motivo de una Descartada se convierte en una decisión de su proyecto. Cada tarea se ofrece una vez, y otra solo si la editas. Si el texto lo escribió un agente, se dice. No se ofrecen las tareas que cerraste antes de tener esta función, las de una fábrica ni las que dan seguimiento a una pregunta.
- **En curso**, **En espera**, **Algún día** y **Completado** son para ti; el cerebro no pone ninguno, y lee Completado solo para saber lo que te enseñó una tarea.
- Una tarea sin fecha límite aparece en Tareas → Sin fecha.

---

## Pregunta a Notion Brain Assistant

**Notion Brain Assistant** (Brain Assistant antes de la versión 0.17.0) es un agente de Notion AI que lee Ultimate Brain y responde. Cuando dices que sí a un cambio que te nombra con su valor, rellena tus propias propiedades: el estado o la fecha límite de una tarea; el estado, la prioridad o las fechas de un proyecto; el estado de un objetivo; el avance de un resultado clave. Nunca cambia tu conocimiento ni crea tareas a partir de una reunión: las crea el cerebro, una sola vez, al procesarla. Notion Brain Assistant y sus botones necesitan el plan Business (o Enterprise) con créditos de Notion. **Al duplicar la plantilla no recibes un Notion Brain Assistant configurado:** crea el tuyo, dale acceso, pega sus instrucciones y elígelo en los tres botones, como explica la página **Primeros pasos** (enlazada desde Empieza aquí). Después di «configura mi cerebro» (o «comprueba otra vez Notion Brain Assistant»): tu agente lo comprueba con Hoy y con una página de muestra para cada botón, y solo dice que está preparado cuando esas pruebas salen bien.

Abre su chat (Agentes → Notion Brain Assistant, o menciónalo con @ en una página) y pide una habilidad por su nombre («Ejecuta Hoy», no `/Today`), o haz una pregunta; si le preguntas «¿cómo hago para …?», responde con esta guía. Cómo se ejecuta cada habilidad y qué hace está en la [Guía diaria](everyday-guide.md), en **Prompts de Notion AI**.

Notion Brain Assistant lee, y rellena esas propiedades cuando dices que sí; quien escribe lo que sabe el cerebro es tu agente, en Claude Code o Codex. Para llevar algo *al* cerebro, usa las frases de más abajo.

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

**Qué comprueba,** con los mismos límites para todos: una tarea que pasó su fecha límite hace 3 días o más (atrasada) o que nadie editó en 14 días (sin movimiento); un proyecto Activo sin nada hecho ni mencionado en el cerebro en 21 días, sin próximo paso, o con todas las tareas terminadas y todavía abierto; un proyecto con la mayoría de sus notas en otra área; dos proyectos que parecen el mismo; un área sin nada activo o sin dominio; y una tarea, reunión, Documento o fila de la bandeja de entrada que está abierta y sin área, para la que sugiere una según sus proyectos o las notas relacionadas, o te pregunta cuál (si el cerebro puede colocarla solo, porque sus proyectos comparten área, lo hace en el próximo Ponte al día sin decir nada). «dales un lugar» muestra solo esas. No insiste con las tareas en En espera o Algún día, y un proyecto en Completado o Cancelado está cerrado. Muestra los 10 resultados más importantes, primero lo peor, y «más» enseña los siguientes.

**No cambia nada sin que digas que sí.** Respondes en el chat:
- **«sí 1, 2b»** hace esos cambios en el momento: «sí 1» es la primera sugerencia (a), y «2b», la segunda. «sí a todo» acepta todas las a). Si un cambio necesita algo de ti (una nueva fecha límite, qué dominio), pregunta antes. También puedes decir tú el cambio: «1: vence el viernes», «3: márcala como En espera».
- **«propón 5»** deja el cambio esperando para que lo decidas después: te lo pregunta «qué necesita mi decisión». Cuando lo aceptas, se hace.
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
- **Un tema** se convierte en el borrador de un Documento, que cita las reuniones y fuentes en las que se apoya y que aceptas como cualquier nota nueva («qué necesita mi decisión»).
- **«más tarde 4»** lo deja esperando para «qué necesita mi decisión».
- **«salta 5 porque …»** lo oculta. Una fusión que saltaste no vuelve: dos notas que dijiste que son distintas siguen siendo distintas. Una contradicción, un dato desactualizado o una regla que saltaste vuelve solo cuando una reunión o fuente más reciente menciona esa nota, y un tema, solo cuando se habla de él en más reuniones. Rechazarlo después también cuenta como saltarlo.
- **«ya está»** termina la sesión: publica lo que cambió y lo dice: «Terminado: 3 cambiados, 1 en espera, 1 saltado, 1 en borrador».

Solo se ejecuta cuando lo pides. Si no hay nada que ordenar, dice «No hay nada que ordenar.» y no escribe nada. El subagente de Ultimate Assistant también lo hace: `claude --agent ultimate-assistant`, y después «ordena el cerebro».

---
