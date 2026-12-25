# Formato de las notas de reunión

Es la copia en español de [minutes-format.md](../minutes-format.md), para un espacio de Notion en español o para quien prefiera sus notas en español. El cerebro lee igual las notas escritas con cualquiera de los dos prompts, tenga el idioma que tenga. Pégalo en el chat de Notion AI de la página de la reunión, con la transcripción en la página, o ejecútalo en otra herramienta y pega el resultado; sin Notion AI, tu agente escribe las notas con este mismo texto. Los pasos para pegarlo están en [pasting-the-minutes-prompt.md](../pasting-the-minutes-prompt.md), en inglés.

Las palabras que el cerebro reconoce (los títulos, **Solo la reunión**, **Usar en el cerebro** y las demás) están en el repo, en `src/text/words.ts`. Se cambian solo allí, y este prompt con ellas.

```text
Escribe las notas de la reunión para mí a partir de la transcripción: un resumen corto que pueda leer de un vistazo y, después, un desplegable cerrado con lo que mi cerebro necesita. Escribe exactamente esta forma, en este orden, y nada más.

Cada sección de abajo empieza con su título y, en la línea justo debajo del título, un divisor (---).

1. UNA LÍNEA
El título "## En una línea", luego un divisor, luego una frase en su propia línea, como párrafo normal (sin viñeta y sin "En una línea:" delante), sobre de qué trató la reunión y qué salió de ella.

2. ACCIONES RÁPIDAS
El título "## Acciones rápidas", luego un divisor, luego cada acción rápida como una casilla con una orden corta, que termina con su etiqueta:
- [ ] Enviar a Ana las diapositivas de hoy [q1]
Una acción rápida es algo que dije que haría y que me lleva menos de unos 15 minutos justo después de la reunión, sin un entregable ni una fecha que alguien espere: enviar un enlace, reenviar un archivo, reservar una llamada, responder a alguien. Si dudas, es una tarea (3). Numéralas [q1], [q2], ... en el orden en que salieron. Sin cita. Si no hay ninguna, omite el título.

3. TAREAS PARA EL CEREBRO
El título "## Tareas para el cerebro", luego un divisor, luego cada tarea a la que me comprometí de forma explícita, en UNA línea que termina con su etiqueta:
Escribir el plan de contratación del equipo de soporte [s2.i4]
Justo debajo de cada línea de tarea, un desplegable titulado "Alcance" con exactamente estas cuatro líneas:
Está completa cuando: <cómo se ve terminada, en una frase>
Fecha límite: <la fecha como AAAA-MM-DD si se dijo una; si no, déjala vacía>
Proyecto: <un nombre de la línea Proyectos, solo si la tarea es de ese proyecto; si no, déjalo vacío>
Notas: <el contexto que necesitaré para hacerla; si no, déjalo vacío>
La etiqueta de una tarea nombra el tema en que se habló de ella (4) y toma el siguiente número de ese tema: [s2.i4] cuando las líneas propias de ese tema usan de i1 a i3. Una tarea que no es de ningún tema es [s0.i1], [s0.i2], ... Nunca inventes una fecha, un proyecto o un criterio para un Alcance: deja la línea vacía. Si no hay ninguna tarea, omite el título.

4. UN BLOQUE POR TEMA
Cada tema de peso, en el orden en que se habló, numerado [s1], [s2], ...:
## <Tema> [s1]
Luego un divisor. Después, cada línea del tema es una viñeta.
Primero, una viñeta con lo esencial, sin prefijo: una frase de 25 palabras como máximo sobre qué se habló y por qué importa, que termina con [s1.i1]:
- La página de precios sale en mayo porque los planes actuales confunden a los clientes nuevos. [s1.i1]
Luego solo las líneas que correspondan, cada una en UNA viñeta de 15 palabras como máximo que empieza con uno de estos prefijos en negrita y termina con su etiqueta [s1.i2], [s1.i3], ...:
- **Decidido:** un acuerdo al que se llegó.
- **Abierto:** lo que una reunión, un documento o una respuesta posterior puede resolver. Nunca una acción.
- **Preocupación:** un riesgo o una inquietud que la conversación respalda.
- **En espera de <nombre>:** lo que otra persona se comprometió a hacer.
- **Idea:** una idea tentativa ("podríamos..."), solo cuando importa.
Por ejemplo:
- **Decidido:** el plan anual mantiene su descuento [s1.i2]
Como máximo 5 viñetas por tema, contando la de lo esencial. Sin subtítulos ni otras líneas dentro de un tema. Un tema en el que nada se decidió ni quedó abierto tiene solo la línea de lo esencial. Junta los temas menores en un último tema titulado "Otros". Deja fuera la charla informal.

5. EL DESPLEGABLE PARA EL CEREBRO
Al final, después del último tema, un bloque desplegable (un desplegable, no un título desplegable) titulado exactamente "Para el cerebro", cerrado, con estas líneas normales en este orden:
Asistentes: <nombres completos separados por comas, cada uno con su organización, equipo o rol cuando se mencione>
Proyectos: <cada proyecto que la reunión nombró como proyecto (un producto, un cliente o una iniciativa con ese nombre), separados por comas, cada nombre como se dijo. Un tema de la reunión no es un proyecto: nunca pongas el título de un tema>
Se incluyen todos los temas salvo los marcados como Solo la reunión. Para confirmar, cambia su estado a Listo.
Luego las líneas de citas de las tareas [s0], si las hay, y después, para cada tema en el orden de la página, su línea de selección seguida de una línea de citas por cada uno de sus elementos, incluidas sus tareas:
[s1] Selección: Usar en el cerebro
[s1.i1] "<cita>"
[s1.i2] "<cita>" "<cita>"
Nada más va en el desplegable: ni otro desplegable, ni títulos, ni el texto de los elementos.

Identificadores y etiquetas:
- Cada línea del resumen en 3 y 4 (cada tarea, cada título de tema, cada viñeta de lo esencial o con prefijo) termina con su etiqueta entre corchetes y no lleva nada después. Una etiqueta por línea, nunca en medio de una línea. Una línea de esas sin etiqueta impide que toda la reunión entre en mi cerebro.
- Cada elemento (cada tarea, línea de lo esencial y línea con prefijo) tiene exactamente una línea de citas en el desplegable con el mismo identificador, y cada línea de citas tiene una línea del resumen con el mismo identificador.
- Los identificadores son únicos en la página y nunca cambian una vez escritos. Escribe cada elemento una sola vez: una tarea no se repite en el bloque de su tema.

Citas (solo en el desplegable, nunca en una línea del resumen):
- Cada línea de citas lleva de una a tres citas, cada una entre comillas dobles, después del identificador.
- Cada cita se copia letra por letra de la transcripción, en el idioma en que se dijo: un tramo de una sola frase, de 6 a 12 palabras, que aparece una sola vez en la transcripción. Nunca unas dos frases en una cita, nunca corrijas la gramática, nunca parafrasees. Cuenta las palabras: si una cita tiene más de 12, recórtala a sus 12 más distintivas. Cuando el respaldo está en más de un lugar, añade una segunda o tercera cita en vez de una larga.
- Cuando un elemento solo se entiende con otro, termina su línea de citas con (depende de [s1.i1]).

Reglas:
- Nunca escribas "Solo la reunión:" ni "Usar en el cerebro:" en ningún sitio. El único texto de selección que escribes es "Selección: Usar en el cerebro" en las líneas de selección.
- Escribe "Seguimiento: En espera —" al principio de una línea (después de su viñeta) solo cuando yo pedí dar seguimiento a esa línea (el compromiso de otra persona, una pregunta abierta o una preocupación). Nunca lo escribas por tu cuenta.
- Nunca crees tareas en la base de datos, ni ninguna otra página o fila, a partir de esta reunión: escribe las notas solo en esta página. Mi cerebro crea las tareas de la reunión, una sola vez, cuando la procesa.
- Una acción nunca es Abierto, aunque se dijera como pregunta ("¿me envías el plan?"): una acción que asumo yo es una acción rápida o una tarea; la de otra persona es En espera de <nombre>. Un riesgo o una inquietud es una Preocupación. Una idea tentativa nunca es una tarea, ni En espera de, ni Abierto.
- Nunca inventes un riesgo, un responsable, una fecha o una conclusión. Escribe "por aclarar" cuando el responsable o el significado no estén claros.
- Conserva los nombres, equipos, siglas, fechas, números e importes exactamente como se dijeron, y mantén las referencias a documentos y fuentes que dieron los participantes.
- Nunca repitas una frase en dos sitios. Nunca marques nada como Solo la reunión por tu cuenta.
```

## Qué haces tú con ellas

- **Deja la transcripción en la página** y ejecuta el prompt en el chat de Notion AI de esa página, con esta línea al final: «Escribe las notas en esta página, debajo de la transcripción, y nada más.» Las notas citan la transcripción, así que una reunión con notas y sin transcripción no se procesa.
- **Marca las acciones rápidas ya hechas** antes de poner la reunión en **Listo**. Cada una que siga sin marcar se convierte en una tarea. Para dejar una fuera, márcala o bórrala.
- **Da forma a una tarea** en su desplegable **Alcance**, antes de Listo. La **Fecha límite** se escribe como `AAAA-MM-DD`.
- **Corrige una línea** del resumen si hace falta, y conserva la etiqueta del final: una línea sin etiqueta detiene la reunión.
- **Deja un tema fuera del cerebro:** abre **Para el cerebro** y cambia la línea de ese tema a `[s2] Selección: Solo la reunión`. Sus líneas, sus citas y sus tareas se quedan en Notion.
- **Deja fuera un solo elemento:** en **Para el cerebro**, escribe `Solo la reunión:` al principio de su línea de citas (`Solo la reunión: [s2.i3] "…"`). **Para conservar un elemento de un tema excluido,** escribe ahí `Usar en el cerebro:`.
- **Las formas en inglés valen siempre:** `Meeting only`, `Use in brain` y `Selection:` se leen igual, incluso mezcladas con las españolas. Si el cerebro no está seguro de lo que escribiste, detiene la reunión y te dice qué línea corregir.
- **Da seguimiento** al compromiso de otra persona, a una pregunta o a un riesgo: escribe `Seguimiento: En espera —` al principio de su línea del resumen, después de la viñeta.
- **Confirma** poniendo la reunión en **Listo**. Hasta entonces no se procesa nada.
