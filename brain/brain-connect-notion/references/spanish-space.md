# A Notion space in Spanish

For SKILL.md, from step 2 on (spec/setup.md §18.3). The space decides, never `settings.language`: an English space gets none of this, whatever language the user is spoken to in.

**It is Spanish** when its page is called **Datos del cerebro**, or when most of the database titles on its Brain Data page are Spanish.

1. **The language first.** Before the first id of step 4, run `brain config set notion.language '"es"'`. `INPUT_INVALID`: the brain is still connected to an English space. Store nothing, and ask whether this space replaces it. On a yes, empty each id of `notion.databases` (`brain config set notion.databases.<key> '""'`) and `notion.tasks.database`, then start again here.
2. **The names.** `<product.path>/notion/manifest.json` gives each database, property and option its `labels`, `en` and `es`. Wherever SKILL.md, the design or a module's steps name something in English, look for the `es` label of the same entry (Areas is Áreas; Key Results is Resultados clave). The `brain.json` keys of step 2 stay as they are. Report a difference with the Spanish name.
3. **Step 4a** is unchanged: the line `Template version: NNNN` is in English in both languages.
4. **The default Tasks database** (step 5): its mapping holds the space's own names. Set each that the database has, with `brain config set notion.tasks.<key> '"<name>"'`, and `""` where step 5 says so for a missing one:

   | Key | Name |
   |---|---|
   | `properties.title` | Nombre |
   | `properties.status` | Estado |
   | `properties.due` | Fecha límite |
   | `properties.project` | Proyecto |
   | `properties.area` | Área |
   | `properties.owner` | Personas |
   | `properties.meeting` | Reunión |
   | `properties.source` | Fuente |
   | `properties.brain_id` | ID del cerebro |
   | `properties.kind` | Tipo |
   | `properties.document_asked` | Documento pedido |
   | `properties.agent` | Agente |
   | `properties.factory` | Fábrica |
   | `new_task_status` | Por hacer |
   | `waiting_on_status` | En espera |
   | `wont_do_status` | Descartada |

   Tipo has the options Tarea, Pregunta and Riesgo, and Agente the option Cerebro. The button is Guardar. `status_type` and `owner_type` are values of the brain: `"status"` and `"relation"`, as in English.
5. **The user's own tasks database** is mapped as SKILL.md says, by the names it has.
6. **The other names of a Spanish space:** How it works is Cómo funciona, First things first is Primeros pasos, the Skills database is Habilidades, and an example row starts with `Ejemplo · `.
